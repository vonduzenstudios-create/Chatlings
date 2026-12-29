import type { TickerLine } from '../shared';
import type { Person, TownFeed, TownStatus } from './feed';
import type { Moment } from './sim/sim';
import { unpackPlaces, type PageMessage, type Place, type TownMessage } from './wire';

const RETRY_MS = 2000;
/** Slightly longer than the gap between position updates, so movement never has to wait. */
const GLIDE = 0.13;
const TELEPORT = 6;
const LINES_AHEAD = 2;

/** Watches a town that runs in its own program. Reconnects by itself, and starts afresh if the town did. */
export class RemoteFeed implements TownFeed {
  time = 0;
  readonly people: Person[] = [];
  onStatus?: (connected: boolean) => void;
  private rate = 1;
  private townTime = 0;
  private run: string | null = null;
  private glides: { from: Place; to: Place; t: number }[] = [];
  private latest: TownStatus = { upcoming: [], live: null, entrants: [], pool: null, results: null, arena: null, battle: null, game: null, board: null, brawls: [], felled: [], stretchers: [], project: null, event: null, dog: { mood: 'asleep', since: 0, until: 0, target: null, clatter: null }, meadow: { herd: [], won: [] }, liveLeaders: [], abed: 0, population: { residents: 0, players: 0, asleep: 0 }, opened: 0 };
  private moments: Moment[] = [];
  private lines: TickerLine[] = [];
  private asked = 0;
  private socket: WebSocket | null = null;
  private ready: () => void = () => {};
  /** Settles once the first people have arrived. */
  readonly arrived = new Promise<void>((done) => (this.ready = done));

  constructor(private url: string, private startAfresh: () => void) { this.connect(); }

  private connect() {
    const socket = new WebSocket(this.url);
    socket.binaryType = 'arraybuffer';
    socket.onmessage = ({ data }) => (typeof data === 'string' ? this.hear(JSON.parse(data) as TownMessage) : this.shift(data as ArrayBuffer));
    socket.onopen = () => { this.socket = socket; this.asked = 0; this.onStatus?.(true); };
    socket.onclose = () => {
      this.socket = null;
      this.onStatus?.(false);
      setTimeout(() => this.connect(), RETRY_MS);
    };
  }

  private hear(m: TownMessage) {
    switch (m.type) {
      case 'hello':
        if (this.run && this.run !== m.run) return this.startAfresh();
        this.run = m.run;
        this.rate = m.rate;
        this.time = this.townTime = m.time;
        break;
      case 'people':
        for (const p of m.people) {
          const known = this.people[p.id];
          if (known) {
            const { x, y, z, yaw, speed } = known;
            Object.assign(known, p, { x, y, z, yaw, speed });
          } else this.people[p.id] = p;
        }
        this.ready();
        break;
      case 'status': this.latest = m.status; break;
      case 'moments': this.moments.push(...m.moments); break;
      case 'line':
        this.lines.push(m.line);
        this.asked = Math.max(0, this.asked - 1);
        break;
    }
  }

  private shift(data: ArrayBuffer) {
    const { time, places } = unpackPlaces(data);
    this.townTime = time;
    for (const to of places) {
      const p = this.people[to.id];
      if (!p) continue;
      p.speed = to.speed;
      if (Math.hypot(to.x - p.x, to.z - p.z) > TELEPORT) Object.assign(p, to);
      this.glides[to.id] = { from: { id: p.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: p.speed }, to, t: 0 };
    }
  }

  /** Move everyone smoothly towards where the town last said they were. Returns the game time that passed. */
  update(dt: number): number {
    const before = this.time;
    this.townTime += dt * this.rate;
    const next = this.time + dt * this.rate;
    // Drift back into step with the town, unless we are far behind it.
    this.time = Math.abs(this.townTime - next) > 1 ? this.townTime : next + (this.townTime - next) * 0.05;
    for (const [id, g] of this.glides.entries()) {
      if (!g || g.t >= 1) continue;
      g.t = Math.min(1, g.t + dt / GLIDE);
      const p = this.people[id];
      p.x = g.from.x + (g.to.x - g.from.x) * g.t;
      p.y = g.from.y + (g.to.y - g.from.y) * g.t;
      p.z = g.from.z + (g.to.z - g.from.z) * g.t;
      p.yaw = g.from.yaw + Math.atan2(Math.sin(g.to.yaw - g.from.yaw), Math.cos(g.to.yaw - g.from.yaw)) * g.t;
    }
    return Math.max(0, this.time - before);
  }

  tellOnScreen(shown: { main: number[]; alt: number[] }) { this.send({ type: 'on-screen', ...shown }); }

  private send(m: PageMessage) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m)); }

  status() { return this.latest; }

  takeMoments() {
    const m = this.moments;
    this.moments = [];
    // Only film people this page has heard of.
    return m.filter((x) => x.subjects.every((id) => this.people[id]));
  }

  nextTickerLine() {
    if (this.lines.length + this.asked < LINES_AHEAD && this.socket) {
      this.asked++;
      this.send({ type: 'want-line' });
    }
    return this.lines.shift() ?? null;
  }
}
