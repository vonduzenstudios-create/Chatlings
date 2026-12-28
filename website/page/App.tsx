import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Gear, ItemId, Slot } from '../../src/shared';
import type { CharacterView, Session } from '../shared/api';
import type { Backend } from './backend/backend';
import { Character } from './parts/Character';
import { Welcome } from './parts/Welcome';
import { changed } from './words';

const REFUSED = {
  'no-such-character': 'The town could not find your character. Try again in a moment.',
  'not-owned': 'That item is no longer yours.',
  'wrong-slot': 'That does not go there.',
};

export function App({ backend }: { backend: Backend }) {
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
          signInUrl={backend.signInUrl}
          onDemo={async (userId) => {
            await backend.signInAsDemo(userId).catch(() => {});
            await refresh();
            scrollTo(0, 0);
          }}
        />
      </Frame>
    );

  return (
    <Frame name={session.name} demo={session.demoPlayers !== null} onSignOut={signOut}>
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
  if (query.get('signin') !== 'failed') return '';
  history.replaceState(null, '', location.pathname);
  return 'Twitch could not sign you in. Please try again.';
}

function Frame({ name, demo, onSignOut, children }: {
  name?: string;
  demo?: boolean;
  onSignOut?: () => void;
  children: preact.ComponentChildren;
}) {
  return (
    <>
      <header class="bar">
        <span class="brand">Twitch Plays Life</span>
        {name && (
          <span class="who">
            <span><span class="as">{demo ? 'Trying it as' : 'Signed in as'} </span><strong>{name}</strong></span>
            <button type="button" class="quiet" onClick={onSignOut}>{demo ? 'Switch' : 'Sign out'}</button>
          </span>
        )}
      </header>
      {children}
    </>
  );
}

function Home({ backend, session, onSignedOut }: { backend: Backend; session: Session; onSignedOut: () => void }) {
  const [character, setCharacter] = useState<CharacterView | null | undefined>(undefined);
  const [connected, setConnected] = useState(true);
  /** Changes the town has not confirmed yet, shown at once so dressing up feels instant. */
  const [trying, setTrying] = useState<Partial<Gear>>({});
  const [note, setNote] = useState('');
  const signedOut = useRef(onSignedOut);
  signedOut.current = onSignedOut;

  useEffect(
    () => backend.watch({ onCharacter: setCharacter, onConnection: setConnected, onSignedOut: () => signedOut.current() }),
    [backend],
  );

  if (character === undefined)
    return connected ? null : (
      <main class="message">
        <h1>The town is not answering</h1>
        <p>This page keeps trying, and will fill in by itself.</p>
      </main>
    );

  if (character === null)
    return (
      <main class="message">
        <h1>You have not been born yet</h1>
        <p>
          Type <code>!birth</code> in {session.channelUrl ? <a href={session.channelUrl}>the channel’s chat</a> : 'the channel’s chat'} and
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
      connected={connected}
      note={note}
      onWear={wear}
    />
  );
}
