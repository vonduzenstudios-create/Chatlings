import type { AdminOrder, AdminState } from '../../../src/shared';
import { whileVisible } from '../whileVisible';

/** How things stand between this page and the town. */
export type Contact =
  | { is: 'waiting' }
  | { is: 'live'; state: AdminState }
  /** The town isn't running. */
  | { is: 'closed' }
  /** No connection to it right now. */
  | { is: 'lost' }
  | { is: 'signed-out' }
  /** Signed in as somebody else than the owner of the channel. */
  | { is: 'not-owner'; name: string };

/** However the page reaches a town. */
export interface Desk {
  /** Keeps telling how things stand. Returns the function that stops it. */
  watch(tell: (contact: Contact) => void): () => void;
  /** Rejects when the order didn't get through, with a reason to show. */
  order(order: AdminOrder): Promise<void>;
  signIn?(): Promise<void>;
  signOut?(): Promise<void>;
}

/** On the computer that runs the town. */
export class HttpDesk implements Desk {
  private tell: (contact: Contact) => void = () => {};

  watch(tell: (contact: Contact) => void) {
    this.tell = tell;
    return whileVisible(700, async (stopped) => {
      const contact: Contact = await this.ask().then((state) => ({ is: 'live' as const, state }), () => ({ is: 'lost' as const }));
      if (!stopped()) tell(contact);
    });
  }

  async order(order: AdminOrder) { this.tell({ is: 'live', state: await this.ask(order) }); }

  private async ask(order?: AdminOrder): Promise<AdminState> {
    const response = await fetch('/api/admin', { signal: AbortSignal.timeout(5_000), ...(order && { method: 'POST', body: JSON.stringify(order) }) });
    if (!response.ok) throw new Error('The town did not take that. Try again.');
    return response.json();
  }
}
