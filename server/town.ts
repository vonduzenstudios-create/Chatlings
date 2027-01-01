import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { Admin } from '../src/engine/admin/admin';
import { LocalFeed } from '../src/engine/feed';
import { Sim } from '../src/engine/sim/sim';
import { packPlaces, type PageMessage, type Place, type TownMessage } from '../src/engine/wire';
import { RESIDENTS, type ChatSource, type TownApi } from '../src/shared';

const TICK_MS = 50;
const SEND_MS = 100;
const STATUS_MS = 500;
/** After the computer has slept or stalled, don't try to live through all the missed time at once. */
const LONGEST_STEP = 1;
/** Stop queueing updates for a page that can't keep up. */
const MAX_BACKLOG = 4_000_000;

/** The town itself: it keeps living whether or not anybody is watching. */
export class Town {
  readonly sim = new Sim({ seed: Date.now(), residents: RESIDENTS });
  private feed = new LocalFeed(this.sim);
  readonly admin: Admin;
  /** Differs every time the town starts. */
  readonly run = `${Date.now()}`;
  private pages = new Set<WebSocket>();
  private shown = { main: [] as number[], alt: [] as number[] };
  private sentRev = new Map<number, number>();
  private sentPlace = new Map<number, Place>();
  private lineWanted = false;
  private sentUrgent = '';
  private sentRate = 0;
  private timers: NodeJS.Timeout[] = [];

  readonly api: TownApi = {
    profile: (id) => this.sim.profile(id),
    profileOfUser: (userId) => this.sim.profileOfUser(userId),
    equip: (id, slot, item) => this.sim.equip(id, slot, item),
    restyle: (id, part, value) => this.sim.restyle(id, part, value),
    onScreen: () => this.shown,
  };

  /** `live` when real viewers chat. */
  constructor(private chat: ChatSource, private speed = 1, live = false) {
    this.admin = new Admin(this.sim, { live, pages: () => this.pages.size, reload: () => this.broadcast({ type: 'reload' }) });
  }

  /** Game seconds per real second. */
  private get rate() { return this.speed * this.admin.pace; }

  start() {
    let last = performance.now();
    this.timers = [
      setInterval(() => {
        const now = performance.now();
        const dt = Math.min(LONGEST_STEP, (now - last) / 1000);
        last = now;
        for (const m of this.chat.drain()) this.sim.hear(m);
        const passed = this.admin.passes(dt * this.speed);
        this.sim.tick(passed);
        this.admin.step(passed);
      }, TICK_MS),
      setInterval(() => this.sendChanges(), SEND_MS),
      setInterval(() => this.sendStatus(), STATUS_MS),
    ];
  }

  stop() {
    this.timers.forEach(clearInterval);
    for (const p of this.pages) p.terminate();
  }

  /** Accept stream pages at /live on this web server. */
  listenOn(server: Server) {
    const sockets = new WebSocketServer({ server, path: '/live', maxPayload: 64_000, verifyClient: ({ req }: { req: IncomingMessage }) => sameSite(req) });
    sockets.on('connection', (page) => this.welcome(page));
  }

  private welcome(page: WebSocket) {
    this.feed.sync();
    this.send(page, { type: 'hello', run: this.run, rate: this.rate, time: this.sim.time });
    this.send(page, { type: 'people', people: [...this.feed.people, ...this.feed.others] });
    this.send(page, { type: 'status', status: this.feed.status() });
    this.pages.add(page);
    page.on('close', () => {
      this.pages.delete(page);
      if (!this.pages.size) this.shown = { main: [], alt: [] };
    });
    page.on('error', () => page.terminate());
    page.on('message', (data) => {
      try {
        this.hear(JSON.parse(String(data)) as PageMessage);
      } catch {
        page.terminate();
      }
    });
  }

  private hear(m: PageMessage) {
    if (m.type === 'want-line') this.lineWanted = true;
    if (m.type === 'on-screen') {
      const ids = (list: unknown) => (Array.isArray(list) ? list.filter((n): n is number => Number.isInteger(n)).slice(0, 50) : []);
      this.shown = { main: ids(m.main), alt: ids(m.alt) };
    }
  }

  private sendStatus() { this.broadcast({ type: 'status', status: this.feed.status() }); }

  private sendChanges() {
    if (this.rate !== this.sentRate) this.broadcast({ type: 'rate', rate: (this.sentRate = this.rate) });
    if (!this.pages.size) {
      this.sim.takeMoments();
      return;
    }
    this.feed.sync();
    const people = [...this.feed.people, ...this.feed.others];
    const changed = people.filter((p) => this.sentRev.get(p.id) !== p.rev);
    for (const p of changed) this.sentRev.set(p.id, p.rev);
    if (changed.length) this.broadcast({ type: 'people', people: changed });

    const moved: Place[] = [];
    for (const p of people) {
      // Whoever is on a ship moves with it by themselves, so only their place on deck counts.
      const { x, y, z, yaw } = p.deck ?? p, { id, speed } = p, was = this.sentPlace.get(id);
      if (was && was.x === x && was.y === y && was.z === z && was.yaw === yaw && was.speed === speed) continue;
      const place = { id, x, y, z, yaw, speed };
      this.sentPlace.set(id, place);
      moved.push(place);
    }
    const packed = packPlaces(this.sim.time, moved);
    for (const page of this.pages) if (page.bufferedAmount < MAX_BACKLOG) page.send(packed);

    const moments = this.feed.takeMoments();
    if (moments.length) this.broadcast({ type: 'moments', moments });
    // A health bar has to drop when the blow lands, not half a second later.
    const urgent = this.feed.urgentKey();
    if (urgent !== this.sentUrgent) {
      this.sentUrgent = urgent;
      this.sendStatus();
    }
    // Every page gets the same lines, so opening a second page doesn't use them up. One at a time, because pages that ask together share it.
    const line = this.lineWanted && this.feed.nextTickerLine();
    if (line) {
      this.lineWanted = false;
      this.broadcast({ type: 'line', line });
    }
  }

  private broadcast(m: TownMessage) {
    const text = JSON.stringify(m);
    for (const page of this.pages) page.send(text);
  }

  private send(page: WebSocket, m: TownMessage) { page.send(JSON.stringify(m)); }
}

/** Only pages served from this address may connect, not other websites open in the same browser. */
function sameSite(req: IncomingMessage): boolean {
  try {
    return new URL(req.headers.origin ?? '').host === req.headers.host;
  } catch {
    return false;
  }
}
