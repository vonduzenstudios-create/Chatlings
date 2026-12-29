import type { AdminDesk } from './app';

/** Between two visits to the database: while the admin page is open somewhere, and while it isn't. */
const BUSY_MS = 1_500;
const QUIET_MS = 10_000;
const LONGEST_WAIT_MS = 60_000;

export interface AdminLinkOptions {
  admin: AdminDesk;
  url: string;
  secretKey: string;
  /** Differs every time the town starts. */
  run: string;
  /** The Twitch id of the channel's owner. Nobody else gets in, and nobody at all before it is known. */
  owner: () => string | null;
  fetch?: typeof fetch;
  log?: (line: string) => void;
}

interface Reply {
  busy?: true;
  watching: boolean;
  orders: { id: number; wanted: unknown }[];
}

/**
 * Lets the owner of the channel use the admin page from any computer. The town fetches the orders itself,
 * so nothing outside ever has to reach the computer it runs on. The database decides who may give them:
 * see the migration named admin_page.
 */
export class AdminLink {
  private watching = false;
  /** The last order carried out. Null until the first visit, which throws away whatever was meant for an earlier town. */
  private last: number | null = null;
  private failures = 0;
  private state = '';
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  private trip: Promise<unknown> = Promise.resolve();

  constructor(private options: AdminLinkOptions) {}

  start(): void {
    const again = async () => {
      const trip = this.sync();
      this.trip = trip;
      const wait = await trip;
      if (!this.stopped) this.timer = setTimeout(again, wait);
    };
    void again();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.trip;
  }

  /** One round trip. Returns how long to wait before the next one. */
  async sync(): Promise<number> {
    const { admin, url, secretKey, run, owner, fetch: request = fetch } = this.options;
    const channel_owner = owner();
    if (!channel_owner) return BUSY_MS;
    try {
      const response = await request(`${url}/rest/v1/rpc/town_admin`, {
        method: 'POST',
        signal: AbortSignal.timeout(15_000),
        headers: { apikey: secretKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ town_run: run, channel_owner, state: this.watching ? admin.state() : null, done: this.last }),
      });
      if (!response.ok) throw new Error(`the database answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
      const reply = (await response.json()) as Reply;
      this.failures = 0;
      if (reply.busy) return QUIET_MS;
      this.say('Online admin page: connected.');
      const news = reply.watching && !this.watching;
      this.watching = reply.watching;
      this.last ??= 0;
      for (const { id, wanted } of reply.orders) {
        // Should an answer get lost, the same orders come again.
        if (id <= this.last) continue;
        this.last = id;
        admin.order(wanted);
      }
      // Whoever has just opened the page, or pressed a button, is waiting to see what comes of it.
      return news || reply.orders.length ? 0 : this.watching ? BUSY_MS : QUIET_MS;
    } catch (error) {
      this.say(`Online admin page: not reachable, still trying (${error instanceof Error ? error.message : error}).`);
      return Math.min(LONGEST_WAIT_MS, QUIET_MS * 2 ** this.failures++);
    }
  }

  private say(line: string): void {
    if (line !== this.state) (this.options.log ?? console.log)(line);
    this.state = line;
  }
}
