import type { TickerLine } from '../shared';
import { carriedAt } from './carried';
import { seatAt } from './fair/rides';
import { footingAt, outOfFrame, within, type Footing, type Frame } from './footing';
import { AT_REST } from './arena/airship';
import type { Person, TownFeed, TownStatus } from './feed';
import { type Attitude, onShip } from './sea/charts';
import { attitudeById, STRANGERS } from './sea/fight';
import type { Moment } from './sim/sim';
import { unpackPlaces, type PageMessage, type TownMessage } from './wire';

const RETRY_MS = 2000;
/** Slightly longer than the gap between position updates, so movement never has to wait. */
const GLIDE = 0.13;
const TELEPORT = 6;
/** Milliseconds for which a line can wait for room on the ticker. */
const LINE_KEEPS = 10_000;

/** Watches a town that runs in its own program. Reconnects by itself, and starts afresh if the town did. */
export class RemoteFeed implements TownFeed {
  time = 0;
  readonly people: Person[] = [];
  readonly others: Person[] = [];
  onStatus?: (connected: boolean) => void;
  private rate = 1;
  private townTime = 0;
  private run: string | null = null;
  /** By id. On something that moves with them, both places are measured from it, and `base` is where it was last. */
  private glides = new Map<number, { from: Frame; to: Frame; t: number; on: Footing | null; base: Frame | null }>();
  private latest: TownStatus = { upcoming: [], live: null, entrants: [], pool: null, results: null, arena: null, battle: null, airship: AT_REST, game: null, trip: null, board: null, brawls: [], felled: [], stretchers: [], project: null, event: null, sea: { ships: [], yard: { type: 'sloop', progress: 0, logs: 0, need: 1, name: null, empty: Infinity }, fight: null, explore: { land: null, lands: 0, regions: 0, seas: 0 } }, dog: { mood: 'asleep', since: 0, until: 0, target: null, clatter: null }, wilds: { isle: true, herd: [], won: [] }, liveLeaders: [], abed: 0, population: { residents: 0, players: 0, asleep: 0, doing: [] }, opened: 0, watch: null };
  private moments: Moment[] = [];
  /** At most one line waits here. Another page may ask for more than this one has room for, and a queue of them would only ever get longer. */
  private line: { line: TickerLine; came: number } | null = null;
  private asked = false;
  private socket: WebSocket | null = null;
  private ready: () => void = () => {};
  /** Settles once the first people have arrived. */
  readonly arrived = new Promise<void>((done) => (this.ready = done));

  constructor(private url: string, private startAfresh: () => void) { this.connect(); }

  private connect() {
    const socket = new WebSocket(this.url);
    socket.binaryType = 'arraybuffer';
    socket.onmessage = ({ data }) => (typeof data === 'string' ? this.hear(JSON.parse(data) as TownMessage) : this.shift(data as ArrayBuffer));
    socket.onopen = () => { this.socket = socket; this.asked = false; this.onStatus?.(true); };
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
      case 'rate': this.rate = m.rate; break;
      case 'reload': return this.startAfresh();
      case 'people':
        for (const p of m.people) {
          const [list, i] = this.listOf(p.id), known = list[i];
          if (!known) list[i] = p;
          else {
            const { x, y, z, yaw, speed, deck, aboard } = known;
            // Stepping onto a ship or a lift, or off it, changes what their place is measured from.
            if (aboard !== p.aboard || known.footing?.on !== p.footing?.on || known.footing?.n !== p.footing?.n) this.glides.delete(p.id);
            Object.assign(known, p, { x, y, z, yaw, speed }, aboard === p.aboard ? { deck } : {});
          }
        }
        this.ready();
        break;
      case 'status': this.latest = m.status; break;
      case 'moments': this.moments.push(...m.moments); break;
      case 'line':
        if (!this.waiting || m.line.priority <= this.waiting.priority) this.line = { line: m.line, came: performance.now() };
        this.asked = false;
        break;
    }
  }

  /** Strangers are kept apart from the people of the town. */
  private listOf(id: number): [Person[], number] { return id >= STRANGERS ? [this.others, id - STRANGERS] : [this.people, id]; }

  private shift(data: ArrayBuffer) {
    const { time, places } = unpackPlaces(data);
    this.townTime = time;
    for (const to of places) {
      const [list, i] = this.listOf(to.id), p = list[i];
      if (!p) continue;
      p.speed = to.speed;
      // On a ship, their place is measured from the ship.
      const at = p.deck ?? p;
      if (Math.hypot(to.x - at.x, to.z - at.z) > TELEPORT) [at.x, at.y, at.z, at.yaw] = [to.x, to.y, to.z, to.yaw];
      // Where the thing under them was when the town looked, and where it is in the picture right now.
      const on = p.footing, was = on && footingAt(on, time, this.latest), base = was && footingAt(on!, this.time, this.latest);
      const from = { x: at.x, y: at.y, z: at.z, yaw: at.yaw };
      this.glides.set(to.id, base ? { from: within(base, from), to: within(was!, to), t: 0, on, base } : { from, to, t: 0, on: null, base: null });
    }
  }

  /** Move everyone smoothly towards where the town last said they were. Returns the game time that passed. */
  update(dt: number): number {
    const before = this.time;
    this.townTime += dt * this.rate;
    const next = this.time + dt * this.rate;
    // Drift back into step with the town, unless we are far behind it.
    this.time = Math.abs(this.townTime - next) > 1 ? this.townTime : next + (this.townTime - next) * 0.05;
    for (const [id, g] of this.glides) {
      if (g.t >= 1 && !g.on) continue;
      g.t = Math.min(1, g.t + dt / GLIDE);
      const [list, i] = this.listOf(id), p = list[i].deck ?? list[i];
      p.x = g.from.x + (g.to.x - g.from.x) * g.t;
      p.y = g.from.y + (g.to.y - g.from.y) * g.t;
      p.z = g.from.z + (g.to.z - g.from.z) * g.t;
      p.yaw = g.from.yaw + Math.atan2(Math.sin(g.to.yaw - g.from.yaw), Math.cos(g.to.yaw - g.from.yaw)) * g.t;
      if (!g.on) continue;
      g.base = footingAt(g.on, this.time, this.latest) ?? g.base;
      const { x, y, z, yaw } = outOfFrame(g.base!, p);
      [p.x, p.y, p.z, p.yaw] = [x, y, z, yaw];
    }
    this.carry();
    return Math.max(0, this.time - before);
  }

  /** Ships take everybody along who is aboard, and so do trains, buses, cable cars and the rides at Whirligig Pier. */
  private carry() {
    for (const p of this.people) if (p?.seat || p?.carried) {
      const { x, y, z, yaw } = p.seat ? seatAt(p.seat, this.time) : carriedAt(p.carried!, this.time, this.latest.trip);
      Object.assign(p, { x, y, z, yaw });
    }
    const { sea } = this.latest, where = new Map<number, Attitude | null>();
    if (!sea.ships.length) return;
    for (const list of [this.people, this.others]) for (const p of list) {
      if (!p?.deck || p.aboard === null) continue;
      let a = where.get(p.aboard);
      if (a === undefined) where.set(p.aboard, (a = attitudeById(p.aboard, sea, this.time)));
      if (!a) continue;
      Object.assign(p, onShip(a, p.deck));
      p.yaw = a.yaw + p.deck.yaw;
    }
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

  private get waiting() { return this.line && performance.now() - this.line.came < LINE_KEEPS ? this.line.line : null; }

  /** The town only chooses a line once there is room for it, so the first time this asks for one and returns null. */
  nextTickerLine() {
    const line = this.waiting;
    this.line = null;
    if (!line && !this.asked && this.socket) {
      this.asked = true;
      this.send({ type: 'want-line' });
    }
    return line;
  }
}
