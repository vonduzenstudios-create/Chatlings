import type { ItemId, Slot } from '../../../src/shared';
import type { CharacterView, EquipReply, Session } from '../../shared/api';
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

  async equip(slot: Slot, item: ItemId | null): Promise<EquipReply> {
    const response = await post('/api/character/equip', { slot, item });
    // 409 is the town saying no, with a reason.
    if (!response.ok && response.status !== 409) throw new Error(`Equip: ${response.status}`);
    return response.json();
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

function post(url: string, body: unknown): Promise<Response> {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
