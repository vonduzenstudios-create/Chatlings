import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { Admin } from '../src/engine/admin/admin';
import { Sim } from '../src/engine/sim/sim';
import { Teller } from '../src/engine/teller';
import type { PageMessage, TownMessage } from '../src/engine/wire';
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
  private teller = new Teller(this.sim);
  readonly admin: Admin;
  /** Differs every time the town starts. */
  readonly run = `${Date.now()}`;
  private pages = new Set<WebSocket>();
  private shown = { main: [] as number[], alt: [] as number[] };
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
    this.send(page, { type: 'hello', run: this.run, rate: this.rate, time: this.sim.time });
    for (const m of this.teller.everything()) this.send(page, m);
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
    if (m.type === 'want-line') this.teller.wantLine();
    if (m.type === 'on-screen') {
      const ids = (list: unknown) => (Array.isArray(list) ? list.filter((n): n is number => Number.isInteger(n)).slice(0, 50) : []);
      this.shown = { main: ids(m.main), alt: ids(m.alt) };
    }
  }

  private sendStatus() { this.broadcast(this.teller.status()); }

  private sendChanges() {
    if (this.rate !== this.sentRate) this.broadcast({ type: 'rate', rate: (this.sentRate = this.rate) });
    if (!this.pages.size) {
      this.sim.takeMoments();
      return;
    }
    for (const m of this.teller.changes()) {
      if (!(m instanceof ArrayBuffer)) this.broadcast(m);
      else for (const page of this.pages) if (page.bufferedAmount < MAX_BACKLOG) page.send(m);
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
