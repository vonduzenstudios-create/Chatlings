import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Gear, ItemId, Slot } from '../../src/shared';
import type { CharacterView, Contact, Session, SignIn } from '../shared/api';
import type { Backend } from './backend/backend';
import { Character } from './parts/Character';
import { ChatPlace, Welcome } from './parts/Welcome';
import { changed } from './words';

const REFUSED = {
  'no-such-character': 'The town could not find your character. Try again in a moment.',
  'not-owned': 'That item is no longer yours.',
  'wrong-slot': 'That does not go there.',
  'town-closed': 'The town is closed right now, so clothes have to wait until it opens.',
};

export function App({ backend, onClose }: { backend: Backend; /** Set when the page is a panel that can be closed. */ onClose?: () => void }) {
  const [session, setSession] = useState<Session | 'loading' | 'failed'>('loading');
  const [notice, setNotice] = useState(signInFailed);

  const refresh = useCallback(async () => {
    setSession(await backend.session().catch(() => 'failed' as const));
  }, [backend]);
  useEffect(() => void refresh(), [refresh]);

  const signOut = async () => {
    await backend.signOut().catch(() => {});
    setNotice('');
    await refresh();
  };

  if (session === 'loading') return <Frame>{null}</Frame>;
  if (session === 'failed')
    return (
      <Frame>
        <main class="message">
          <h1>The town is not answering</h1>
          <p>The website could not reach the game. Your character is safe.</p>
          <button type="button" class="button" onClick={refresh}>Try again</button>
        </main>
      </Frame>
    );

  if (session.name === null)
    return (
      <Frame>
        <Welcome
          session={session}
          notice={notice}
          onSignIn={() => {
            backend.signIn().catch(() => setNotice('Could not reach Twitch. Check your connection and try again.'));
          }}
          onDemo={async (userId) => {
            await backend.signInAsDemo(userId).catch(() => {});
            await refresh();
            scrollTo(0, 0);
          }}
          onName={async (name) => {
            const found = await backend.signInByName(name).catch(() => null);
            if (found) {
              setNotice('');
              await refresh();
              scrollTo(0, 0);
            } else
              setNotice(
                found === null
                  ? 'The town is not answering. Check that it is still running, then try again.'
                  : `Nobody called ${name} lives here yet. Type !birth in chat first.`,
              );
          }}
        />
      </Frame>
    );

  return (
    <Frame name={session.name} by={session.signIn.by} onSignOut={signOut} onClose={onClose}>
      <Home
        key={session.name}
        backend={backend}
        session={session}
        onSignedOut={() => {
          setNotice('You were signed out. Sign in again to see your character.');
          void refresh();
        }}
      />
    </Frame>
  );
}

function signInFailed(): string {
  const query = new URLSearchParams(location.search);
  const error = query.get('error');
  if (!error) return '';
  history.replaceState(null, '', location.pathname);
  return error === 'access_denied' ? 'You are not signed in, because you said no on Twitch.' : 'Twitch could not sign you in. Please try again.';
}

const SIGNED_IN: Record<SignIn['by'], [as: string, leave: string]> = {
  twitch: ['Signed in as', 'Sign out'],
  demo: ['Trying it as', 'Switch'],
  name: ['Playing as', 'Switch'],
  game: ['Chatting as', ''],
};

function Frame({ name, by = 'twitch', onSignOut, onClose, children }: {
  name?: string;
  by?: SignIn['by'];
  onSignOut?: () => void;
  onClose?: () => void;
  children: preact.ComponentChildren;
}) {
  const [as, leave] = SIGNED_IN[by];
  return (
    <>
      <header class="bar">
        <span class="brand">Chatlings</span>
        {name && (
          <span class="who">
            <span><span class="as">{as} </span><strong>{name}</strong></span>
            {onClose
              ? <button type="button" class="quiet" onClick={onClose}>Close</button>
              : <button type="button" class="quiet" onClick={onSignOut}>{leave}</button>}
          </span>
        )}
      </header>
      {children}
    </>
  );
}

function Home({ backend, session, onSignedOut }: { backend: Backend; session: Session; onSignedOut: () => void }) {
  const [character, setCharacter] = useState<CharacterView | null | undefined>(undefined);
  const [contact, setContact] = useState<Contact>('live');
  /** Changes the town has not confirmed yet, shown at once so dressing up feels instant. */
  const [trying, setTrying] = useState<Partial<Gear>>({});
  const [note, setNote] = useState('');
  const signedOut = useRef(onSignedOut);
  signedOut.current = onSignedOut;

  useEffect(
    () => backend.watch({ onCharacter: setCharacter, onContact: setContact, onSignedOut: () => signedOut.current() }),
    [backend],
  );

  if (character === undefined)
    return contact !== 'lost' ? null : (
      <main class="message">
        <h1>The town is not answering</h1>
        <p>This page keeps trying, and will fill in by itself.</p>
      </main>
    );

  if (character === null && contact === 'closed')
    return (
      <main class="message">
        <h1>The town is closed right now</h1>
        <p>Once it opens, type <code>!birth</code> in <ChatPlace session={session} /> and your character arrives in the town square.</p>
      </main>
    );

  if (character === null)
    return (
      <main class="message">
        <h1>You have not been born yet</h1>
        <p>
          Type <code>!birth</code> in <ChatPlace session={session} /> and
          your character arrives in the town square. This page will fill in by itself.
        </p>
      </main>
    );

  const wear = async (slot: Slot, item: ItemId | null) => {
    setTrying((t) => ({ ...t, [slot]: item }));
    setNote(changed(character.name, slot, item));
    const reply = await backend.equip(slot, item).catch(() => null);
    // A later choice for the same slot is still on its way: leave that one showing.
    setTrying((t) => {
      if (t[slot] !== item) return t;
      const { [slot]: _, ...rest } = t;
      return rest;
    });
    if (reply?.ok) setCharacter(reply.character);
    else setNote(reply ? REFUSED[reply.reason] : 'That did not reach the town. Check your connection and try again.');
  };

  return (
    <Character
      character={{ ...character, gear: { ...character.gear, ...trying } }}
      contact={contact}
      note={note}
      onWear={wear}
    />
  );
}
