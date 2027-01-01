import type { TickerLine } from '../shared';
import { carriedAt } from './carried';
import { seatAt } from './fair/rides';
import { footingAt, outOfFrame, within, type Footing, type Frame } from './footing';
import { AT_REST } from './arena/airship';
import type { Person, TownFeed, TownStatus } from './feed';
import { type Attitude, onShip } from './sea/charts';
import { attitudeById, STRANGERS } from './sea/fight';
import type { Moment } from './sim/sim';
import { Scout } from './scout';
import { timeOfPlaces, unpackPlaces, type PageMessage, type TownMessage } from './wire';

/** Slightly longer than the gap between position updates, so movement never has to wait. */
const GLIDE = 0.13;
const TELEPORT = 6;
/** Milliseconds for which a line can wait for room on the ticker. */
const LINE_KEEPS = 10_000;

/** How much later than it happens a message is shown, and in which second that is. */
interface Late { due: number; what: TownMessage | ArrayBuffer }

/** The share of an update's lateness that is taken to be there to stay, per second. A whole bunch that comes at once counts as one. */
const SETTLES = 0.1;
/** Seconds between two updates. */
const USUAL = 0.1;
/** When everything has been too late to be shown in time for so many seconds, it starts afresh. */
const GIVES_UP = 1;

/**
 * Works out in which second something has to be shown that arrives now. The town writes on its updates at what time of its own they happened,
 * and that is what counts. So if it stands still for a moment and then sends everything at once, each thing is still shown when it should be.
 */
class Timetable {
  /** An update that came as quickly as they ever do: when that was, and its time in the town. */
  private soonest: { at: number; time: number } | null = null;
  private rate = 1;
  private overdue = Infinity;
  private last = { time: 0, at: 0, due: -Infinity };

  constructor(private delay: number) {}

  /** The town goes faster or slower from now on. */
  changePace(rate: number) {
    // After a break it begins anew.
    this.soonest = this.soonest && this.rate > 0 ? { at: this.soonest.at + (this.last.time - this.soonest.time) / this.rate, time: this.last.time } : null;
    this.rate = rate;
  }

  /** `time` is what the town wrote on it, if it did. Something without a time belongs to what came just before it. */
  due(now: number, time: number | null): number {
    const { last, soonest, rate, delay } = this;
    if (time === null) return soonest ? (last.due = Math.max(last.due, last.due + Math.min(USUAL, now - last.at))) : now + delay;
    const late = soonest && rate > 0 ? now - soonest.at - (time - soonest.time) / rate : 0;
    if (late <= delay) this.overdue = Infinity;
    else this.overdue = Math.min(this.overdue, now);
    // The first of a bunch may be late beyond hope, and the last of it just in time. If it stays like that, the town has skipped some of its time.
    const lost = now - this.overdue > GIVES_UP;
    if (!soonest || late <= 0 || lost) this.soonest = { at: now, time };
    else soonest.at += late * SETTLES * Math.min(USUAL, now - last.at);
    this.last = { time, at: now, due: Math.max(last.due, now + delay - (lost ? 0 : Math.max(0, late))) };
    return this.last.due;
  }
}

/**
 * A copy of a town, kept up to date with what the town sends.
 *
 * With a `delay` it lives that many seconds behind the town: whatever arrives waits for its turn, so people, screen, sound and news all stay together.
 * What is still waiting is in `ahead`. That is how the cameras know what is about to happen.
 */
export abstract class Mirror implements TownFeed {
  time = 0;
  readonly people: Person[] = [];
  readonly others: Person[] = [];
  /** What has happened in the town and isn't shown yet. Null without a delay. */
  readonly ahead: Scout | null;
  private late: Late[] = [];
  private timetable: Timetable;
  /** Before the first positions are due there is nothing to move, so time stands still. */
  private begun = false;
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
  private ready: () => void = () => {};
  /** Settles once the first people have arrived. */
  readonly arrived = new Promise<void>((done) => (this.ready = done));

  /** `clock` gives real seconds. */
  constructor(private delay = 0, private clock = () => performance.now() / 1000) {
    this.ahead = delay ? new Scout(clock, delay) : null;
    this.timetable = new Timetable(delay);
  }

  /** Starts all over, because the town did, or somebody asked for it. */
  protected abstract startAfresh(): void;
  /** False while there is nobody to send it to. */
  protected abstract send(m: PageMessage): boolean;
  /** The line to the town has just been opened. */
  protected connected() { this.asked = false; }

  /** Something from the town has arrived. */
  receive(what: TownMessage | ArrayBuffer) {
    const told = what instanceof ArrayBuffer ? null : what;
    if (told?.type === 'reload' || (told?.type === 'hello' && this.run && this.run !== told.run)) return this.startAfresh();
    if (told?.type === 'rate' || told?.type === 'hello') this.timetable.changePace(told.rate);
    const due = this.timetable.due(this.clock(), told ? (told.type === 'hello' ? told.time : null) : timeOfPlaces(what as ArrayBuffer));
    if (told) this.ahead?.hear(told, due);
    // There is nothing to show yet, so what the town is like when the page opens can't wait.
    const first = !this.begun && (told?.type === 'hello' || told?.type === 'people' || told?.type === 'status') && !this.late.length;
    if (!this.delay || first) return this.take(what);
    this.late.push({ due, what });
    // While the page is hidden nobody calls update, and this would only ever get longer.
    this.catchUp();
  }

  private take(what: TownMessage | ArrayBuffer) { if (what instanceof ArrayBuffer) this.shift(what); else this.hear(what); }

  private catchUp() {
    const now = this.clock();
    let n = 0;
    for (; n < this.late.length && this.late[n].due <= now; n++) {
      const { what, due } = this.late[n];
      this.take(what);
      // It was due a little earlier than this picture, and the town has moved on since.
      if (what instanceof ArrayBuffer) this.townTime += (now - due) * this.rate;
    }
    if (n) this.late.splice(0, n);
  }

  private hear(m: TownMessage) {
    switch (m.type) {
      case 'hello':
        this.run = m.run;
        this.rate = m.rate;
        this.time = this.townTime = m.time;
        break;
      case 'rate': this.rate = m.rate; break;
      case 'reload': break;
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
    this.begun = true;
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
    this.catchUp();
    if (this.delay && !this.begun) return 0;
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

  status() { return this.latest; }

  takeMoments() {
    const m = this.moments;
    this.moments = [];
    // Only film people this page has heard of.
    return m.filter((x) => x.subjects.every((id) => this.people[id]));
  }

  private get waiting() { return this.line && performance.now() - this.line.came < LINE_KEEPS ? this.line.line : null; }

  /**
   * The town only chooses a line once there is room for it, so the first time this asks for one and returns null.
   * With a delay the next one has to be on its way by the time there is room for it, so this asks as soon as a line has gone.
   */
  nextTickerLine() {
    const line = this.waiting;
    this.line = null;
    if ((!line || this.delay) && !this.asked) this.asked = this.send({ type: 'want-line' });
    return line;
  }
}
