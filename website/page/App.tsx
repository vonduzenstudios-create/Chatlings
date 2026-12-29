import { useCallback, useEffect, useRef, useState, type Dispatch, type StateUpdater } from 'preact/hooks';
import type { Appearance, Gear } from '../../src/shared';
import type { ChangeReply, CharacterView, Contact, Session, SignIn } from '../shared/api';
import type { Backend } from './backend/backend';
import { Character } from './parts/Character';
import { Finder, Visit, visited } from './parts/Visit';
import { ChatPlace, Welcome } from './parts/Welcome';
import { changed, restyled } from './words';

const REFUSED = {
  'no-such-character': 'The town could not find your character. Try again in a moment.',
  'not-owned': 'That item is no longer yours.',
  'wrong-slot': 'That does not go there.',
  'no-such-look': 'The town does not know that look yet. Try again later.',
  'town-closed': 'The town is closed right now, so changes have to wait until it opens.',
};

export function App({ backend, onClose }: { backend: Backend; /** Set when the page is a panel that can be closed. */ onClose?: () => void }) {
  const [session, setSession] = useState<Session | 'loading' | 'failed'>('loading');
  const [notice, setNotice] = useState('');

  const [visiting, setVisiting] = useState(visited);
  useEffect(() => {
    const follow = () => {
      setVisiting(visited());
      scrollTo(0, 0);
    };
    addEventListener('hashchange', follow);
    return () => removeEventListener('hashchange', follow);
  }, []);

  const refresh = useCallback(async () => {
    setSession(await backend.session().catch(() => 'failed' as const));
  }, [backend]);
  useEffect(() => void refresh(), [refresh]);

  const signOut = async (everywhere = false) => {
    const left = await backend.signOut(everywhere).then(() => true, () => false);
    if (left) setNotice(everywhere ? 'Your character is closed on every page. Open it again with a new code.' : '');
    await refresh();
    return left;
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

  if (session.signIn.by === 'code' && visiting && visiting.toLowerCase() !== session.name?.toLowerCase())
    return (
      <Frame name={session.name ?? undefined} onSignOut={() => void signOut()} home>
        <Visit
          key={visiting}
          backend={backend}
          session={session}
          name={visiting}
          onOpened={async () => {
            setNotice('');
            await refresh();
            scrollTo(0, 0);
          }}
        />
      </Frame>
    );

  if (session.name === null)
    return (
      <Frame>
        <Welcome
          session={session}
          notice={notice}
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
    <Frame name={session.name} by={session.signIn.by} onSignOut={() => void signOut()} onClose={onClose}>
      <Home
        key={session.name}
        backend={backend}
        session={session}
        onSignedOut={() => {
          setNotice(session.signIn.by === 'code' ? 'Your character was closed on this page. Open it again with a new code.' : 'You were signed out. Sign in again to see your character.');
          void refresh();
        }}
        onLeaveEverywhere={session.signIn.by === 'code' ? () => signOut(true) : undefined}
      />
    </Frame>
  );
}

const SIGNED_IN: Record<SignIn['by'], [as: string, leave: string]> = {
  code: ['Signed in as', 'Sign out'],
  demo: ['Trying it as', 'Switch'],
  name: ['Playing as', 'Switch'],
  game: ['Chatting as', ''],
};

function Frame({ name, by = 'code', onSignOut, onClose, home, children }: {
  name?: string;
  by?: SignIn['by'];
  onSignOut?: () => void;
  onClose?: () => void;
  /** Whether the name of the game leads back to the front page or the player's own character. */
  home?: boolean;
  children: preact.ComponentChildren;
}) {
  const [as, leave] = SIGNED_IN[by];
  return (
    <>
      <header class="bar">
        {home ? <a class="brand" href="#">Chatlings</a> : <span class="brand">Chatlings</span>}
        {name && (
          <span class="who">
            <span><span class="as">{as} </span>{home ? <a href="#"><strong>{name}</strong></a> : <strong>{name}</strong>}</span>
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

function Home({ backend, session, onSignedOut, onLeaveEverywhere }: {
  backend: Backend;
  session: Session;
  onSignedOut: () => void;
  /** Resolves to false when that did not work. */
  onLeaveEverywhere?: () => Promise<boolean>;
}) {
  const [character, setCharacter] = useState<CharacterView | null | undefined>(undefined);
  const [contact, setContact] = useState<Contact>('live');
  /** Changes the town has not confirmed yet, shown at once so dressing up feels instant. */
  const [gear, tryGear] = useState<Partial<Gear>>({});
  const [look, tryLook] = useState<Partial<Appearance>>({});
  const [note, setNote] = useState('');
  const signedOut = useRef(onSignedOut);
  signedOut.current = onSignedOut;

  useEffect(
    () => backend.watch({ onCharacter: setCharacter, onPrivate: () => {}, onContact: setContact, onSignedOut: () => signedOut.current() }),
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

  /** Shows a change at once, and asks the town to make it. */
  const change = async <T,>(setTrying: Dispatch<StateUpdater<Partial<T>>>, key: keyof T, value: T[keyof T], said: string, ask: Promise<ChangeReply>) => {
    setTrying((t) => ({ ...t, [key]: value }));
    setNote(said);
    const reply = await ask.catch(() => null);
    // A later choice for the same thing is still on its way: leave that one showing.
    setTrying((t) => {
      if (t[key] !== value) return t;
      const { [key]: _, ...rest } = t;
      return rest as Partial<T>;
    });
    if (reply?.ok) setCharacter(reply.character);
    else setNote(reply ? REFUSED[reply.reason] : 'That did not reach the town. Check your connection and try again.');
  };

  return (
    <>
      <Character
        character={{ ...character, gear: { ...character.gear, ...gear }, appearance: { ...character.appearance, ...look } }}
        contact={contact}
        note={note}
        onWear={(slot, item) => void change<Gear>(tryGear, slot, item, changed(character.name, slot, item), backend.equip(slot, item))}
        onRestyle={(part, value) => void change<Appearance>(tryLook, part, value, restyled(character.name, part, value), backend.restyle(part, value))}
      />
      {onLeaveEverywhere && <Leave name={character.name} onLeave={onLeaveEverywhere} />}
    </>
  );
}

/** For somebody who typed a code from a page that isn't theirs, or left their character open somewhere. */
function Leave({ name, onLeave }: { name: string; onLeave: () => Promise<boolean> }) {
  const [failed, setFailed] = useState(false);
  return (
    <footer class="leave">
      <div class="wide">
        <Finder label="Look at another character" button="Open" />
        <p>
          Can {name} be changed on a device you don’t want?{' '}
          <button type="button" class="quiet" onClick={async () => setFailed(!(await onLeave()))}>Sign out on every device</button>
        </p>
        {failed && <p role="alert">That did not work. Check your connection and try again.</p>}
      </div>
    </footer>
  );
}
