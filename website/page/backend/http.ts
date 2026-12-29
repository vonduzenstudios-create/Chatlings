import type { Appearance, ItemId, PetKind, Slot } from '../../../src/shared';
import type { CharacterView, ChangeReply, Session } from '../../shared/api';
import type { Backend, Watcher } from './backend';

const RETRY_AFTER = 5000;

/** For the site that the town program serves to its own computer. */
export class HttpBackend implements Backend {
  async signIn(): Promise<void> {}

  async session(): Promise<Session> {
    const response = await fetch('/api/session');
    if (!response.ok) throw new Error(`Session: ${response.status}`);
    return response.json();
  }

  async signInAsDemo(userId: string): Promise<void> {
    await post('/auth/demo', { userId });
  }

  async signInByName(name: string): Promise<boolean> {
    const response = await post('/auth/name', { name });
    if (!response.ok) throw new Error(`Sign-in: ${response.status}`);
    return ((await response.json()) as { ok: boolean }).ok;
  }

  async signOut(): Promise<void> {
    await post('/auth/signout', {});
  }

  async equip(slot: Slot, item: ItemId | null): Promise<ChangeReply> {
    return change('equip', { slot, item });
  }

  async restyle(part: keyof Appearance, value: string): Promise<ChangeReply> {
    return change('restyle', { part, value });
  }

  async follow(pet: PetKind | null): Promise<ChangeReply> {
    return change('follow', { pet });
  }

  watch({ onCharacter, onContact, onSignedOut }: Watcher): () => void {
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const connect = () => {
      source = new EventSource('/api/character/live');
      source.onopen = () => onContact('live');
      source.onmessage = (e) => onCharacter(JSON.parse(e.data) as CharacterView | null);
      source.onerror = () => {
        onContact('lost');
        // Browsers reconnect by themselves after a dropped line, but give up when the server answers with an error.
        if (source.readyState === EventSource.CLOSED) retry = setTimeout(reconnect, RETRY_AFTER);
      };
    };
    const reconnect = async () => {
      const session = await this.session().catch(() => null);
      if (stopped) return;
      if (session && session.name === null) onSignedOut();
      else connect();
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      source.close();
    };
  }
}

async function change(what: string, body: object): Promise<ChangeReply> {
  const response = await post(`/api/character/${what}`, body);
  // 409 is the town saying no, with a reason.
  if (!response.ok && response.status !== 409) throw new Error(`${what}: ${response.status}`);
  return response.json();
}

function post(url: string, body: unknown): Promise<Response> {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
