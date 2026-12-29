import { useEffect, useState } from 'preact/hooks';
import type { CharacterView, Contact, Session } from '../../shared/api';
import type { Backend } from '../backend/backend';
import { Character } from './Character';
import { Claim } from './Code';
import { ChatPlace } from './Welcome';

/** The address of a character's page, which people can share. */
export const pageOf = (name: string) => `#${encodeURIComponent(name)}`;

/** Whose page the address asks for, if anyone's. */
export function visited(): string | null {
  try {
    return decodeURIComponent(location.hash.slice(1)).trim() || null;
  } catch {
    return null;
  }
}

/** Opens a character by name. */
export function Finder({ label, button }: { label: string; button: string }) {
  return (
    <form
      class="by-name"
      onSubmit={(e) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get('name')).trim().replace(/^@/, '');
        if (name) location.hash = pageOf(name);
      }}
    >
      <label for="find">{label}</label>
      <input id="find" name="name" maxLength={50} required autocomplete="off" spellcheck={false} />
      <button class="button">{button}</button>
    </form>
  );
}

/** Somebody's character, to look at. Its own player can go on from here to change it. */
export function Visit({ backend, session, name, onOpened }: { backend: Backend; session: Session; name: string; onOpened: () => void }) {
  const [character, setCharacter] = useState<CharacterView | null | 'private' | undefined>(undefined);
  const [contact, setContact] = useState<Contact>('live');
  useEffect(
    () => backend.watch({ onCharacter: setCharacter, onPrivate: () => setCharacter('private'), onContact: setContact, onSignedOut: () => {} }, name),
    [backend, name],
  );

  if (character === undefined)
    return contact !== 'lost' ? null : (
      <main class="message">
        <h1>The town is not answering</h1>
        <p>This page keeps trying, and will fill in by itself.</p>
      </main>
    );

  if (character === null)
    return (
      <main class="message">
        <h1>Nobody called {name} lives here yet</h1>
        <p>Is that you? Type <code>!birth</code> in <ChatPlace session={session} />, and this page fills in by itself a few seconds later.</p>
        <Finder label="Or look for another name" button="Open" />
      </main>
    );

  if (character === 'private')
    return (
      <main class="message">
        <Claim backend={backend} name={name} channelUrl={session.channelUrl!} onOpened={onOpened} />
      </main>
    );

  return (
    <>
      <Character character={character} contact={contact}>
        <Claim backend={backend} name={character.name} channelUrl={session.channelUrl!} onOpened={onOpened} />
      </Character>
      <footer class="leave"><div class="wide"><Finder label="Look at another character" button="Open" /></div></footer>
    </>
  );
}
