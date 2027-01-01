import { PRIORITY, type GameBoard, type Vec3 } from '../../../shared';
import type { Pose } from '../../feed';
import { byHill, HILL, hillAt, hillHeight, LANDING, onHill, steepness } from '../../sim/cheeseHill';
import type { Character } from '../../sim/character';
import { ordinal } from '../../sim/prizes';
import { between } from '../../sim/rng';
import type { Climax, Game, GameHost, GameResult, GameRules, GameSpot, Meeting, Player } from '../game';
import { REST_AT, rolled, TOPPLES, WHEEL, wheelAt, type Leg, type WheelAt } from './wheel';

/**
 * The cheese roll: a wheel of cheese goes down Cheese Mountain, and everybody runs after it. The first over the line wins.
 * Hardly anybody stays on their feet. Whoever leads trips more often and whoever is behind runs a little faster.
 * The cheese never stops on its way. It bounds along just in front of them, lets the leaders catch up where the hill gets level,
 * ploughs through them where it gets steep again, and is always the first at the bottom.
 * No three.js in here.
 */

// --- Numbers to play with ---------------------------------------------------

/** Seconds from the start of the game until the cheese is let go, and from then until people run. People are still landing before that. */
export const LET_GO = 8.6;
export const HEAD_START = 1.6;
/** Metres per second, before anything else. */
const PACE: [number, number] = [3.75, 4.25];
/** Falls per second of running, for somebody in the middle of the field on ordinary slope. */
const TRIPS = 0.105;
/** Multiplies that for the leader, and for whoever is last. */
const TRIPS_FIRST = 1.7, TRIPS_LAST = 0.55;
/** How much faster somebody runs when they are 45 m behind the front. */
const CATCH_UP = 0.24;
/** The chance of a bad landing after a hump. */
const HUMP_TRIP = 0.24;
/** How many falls are a slide on the belly, which costs next to nothing. */
const SLIDES = 0.24;
/** How many people somebody can take down with them, and how likely each of those is. */
const TAKES_DOWN = 2, TAKE_DOWN = 0.4;
/** The most that skills do, at 1000: Toughness gets people up sooner, Luck keeps them on their feet, both by this share. */
const TILT = 0.08;
/**
 * How many metres the cheese wants to be in front of the leader, by how far down it is. Less than 0 is behind them: they pass it on the upper ledge,
 * and it comes after them on the steep part below. Then it goes ahead again, where everybody can be seen running after it.
 */
const AHEAD: [s: number, ahead: number][] = [[0, 6], [22, 5], [34, -9], [79, -9], [81, 8], [178, 8]];
/** Metres per second down the hill that it does at least: on the level until it has come after the leaders, and from then on, for every metre that it gets steeper, and at most. Never let the first two be 0, or it gets stuck. */
const SLOWEST = [2.3, 3],  STEEPER = 2, FASTEST = 9.4;
/** And at least this much for the last metres, where it gets level: it has to be lying there when the winner wants to climb onto it. */
const LAST = 4.2;
/** So many metres before the finish the main camera stays for the end. */
const STRETCH = 36;
/** Seconds from one swerve to the next, how far to the side those go, and how long ahead each is planned. */
const SWERVE = 2.1, SWINGS: [number, number] = [2.5, 6], PLANNED = 1.2;
/** The result stands once three are home, or this long after the first. */
const MEDALS = 3.6;
/** The share of the field that the wide shots have to show at least. */
const PACK = 0.8;
const GRAVITY = 13;
/** Runners start this far apart, unless there are too many for that. */
const APART = { s: 1, u: 0.95 };
/** People in each row of the start. */
const WIDE = 25;

type Task = 'wait' | 'run' | 'tumble' | 'slide' | 'lie' | 'rise' | 'home';

interface Runner {
  p: Player;
  c: Character;
  s: number; u: number;
  /** Metres per second down the hill and to the right. */
  v: number; w: number;
  /** Above the ground, and how fast that changes. */
  air: number; rise: number;
  task: Task;
  until: number;
  pace: number;
  /** Shifts their good and bad spells. */
  beat: number;
  tough: number; lucky: number;
  /** How many they may still take down in this fall. */
  takes: number;
  falls: number;
  hitAt: number;
  /** Place in the race right now, from 0, and what it was some seconds ago. */
  rank: number;
  was: number;
  /** Once over the line. */
  place: number | null;
  slot: { s: number; u: number } | null;
}

interface Wipeout { r: Runner; at: number; how: string }

/** What the cameras, the view and the sound get. */
export interface CheeseFacts {
  /** Game time that the cheese is let go. */
  letGo: number;
  legs: Leg[];
  /** The three in front, best first. */
  front: number[];
  /** Metres that the first has run, and how far all but the last few have come. */
  lead: number; pack: number;
  /** Game time that the first crossed the line. */
  wonAt: number | null;
  /** The latest people whom the cheese ran over. */
  hits: { id: number; at: number }[];
}

export const cheeseRoll: GameRules = {
  // To the castle and home with the express. Afterwards everybody has to go up the grass again.
  id: 'cheese', fewest: 14, home: 'walk', bus: 'cheese', way: fromCastle,
  meet(i, host): Meeting {
    // Shoulder to shoulder on the summit, the first to enter in front.
    const { s, u } = gridAt(i), p = onHill(s, u);
    return { x: p.x, y: p.y, z: p.z, node: host.world.spots.busstation[0].node, heading: p.heading };
  },
  start: (host, players) => new CheeseRoll(host, players),
};

/** From the yard of the castle through its gate, and down the run as far as somebody has come. */
function fromCastle(x: number, z: number): Vec3[] {
  const s = hillAt(x, z)?.s ?? HILL.finish;
  if (s < 6) return [];
  const yard = [[-28, -6], [-14, 0]].map(([a, u]) => ({ ...byHill(a, u), y: LANDING.y + 0.05 })), down = Array.from({ length: Math.ceil(Math.min(s, HILL.finish - 4) / 8) + 1 }, (_, i) => { const a = -6 + i * 8; return { ...byHill(a, 0), y: hillHeight(a, 0) }; });
  return [...yard, ...down];
}

/** The place on the starting grid. Nobody knows yet how many will come. */
function gridAt(i: number) {
  const row = Math.floor(i / WIDE), column = i % WIDE;
  // From the middle outwards.
  const u = Math.ceil(column / 2) * (column % 2 ? 1 : -1) * APART.u;
  // A field of thousands starts in as many layers as it takes.
  return { s: -4.5 - ((row * APART.s) % (HILL.back - 6)), u: u + (row % 2 ? 0.4 : 0) };
}

const FALLS = ['tripped over their own feet', 'found a molehill', 'ran faster than their legs', 'looked back', 'went head over heels', 'lost a shoe'];

export class CheeseRoll implements Game {
  part = 'land';
  partAt: number;
  result: GameResult | null = null;
  spots: GameSpot[] = [];
  readonly runners: Runner[] = [];
  /** How often somebody else took the lead. */
  leadChanges = 0;
  private letGo: number;
  private legs: Leg[];
  /** The side to which the cheese swerves next. */
  private side: 1 | -1;
  /** Whether it has come after the leaders yet. */
  private hunted = false;
  private home: Runner[] = [];
  private order: Runner[] = [];
  private wipeouts: Wipeout[] = [];
  private hits: { id: number; at: number }[] = [];
  private wonAt: number | null = null;
  /** Whom the cheese is after, while it is behind them. They only look back when it is too late. */
  private prey: Runner | null = null;
  private aim = 0;
  /** Where the cheese is in this step. */
  private wheel: WheelAt;
  /** Whom the cheese is about to run over. */
  private chased: Runner | null = null;
  private nextLook = 0;
  private nextRemember = 0;
  private cells = new Map<number, Runner[]>();
  private slots = 0;

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = host.time;
    this.letGo = host.time + LET_GO;
    this.side = host.random() < 0.5 ? 1 : -1;
    this.legs = [{ kind: 'wait', at: host.time, takes: LET_GO, gone: 0.5, s: 0.5, u: 0 }];
    // Over the edge, and straight on until it has picked up some speed.
    this.legs.push({ kind: 'roll', at: this.letGo, takes: 3.4, gone: 0.5, s: [0.5, 10], u: [0, this.side * 1.5], v: [0.8, 4.8] });
    this.wheel = wheelAt(this.legs, host.time);
    players.forEach((p) => this.add(p));
  }

  add(p: Player) {
    const { random } = this.host, r = this.runners.length;
    const { s, u } = hillAt(p.meet.x, p.meet.z)!;
    p.place = HILL.name;
    p.held = null;
    p.inTown = false;
    p.doing = 'waiting for the cheese to go';
    const runner: Runner = {
      p, c: p.c, s, u, v: 0, w: 0, air: 0, rise: 0, task: 'wait', until: this.letGo + HEAD_START + random() * 0.5, pace: between(random, ...PACE), beat: random() * 100,
      tough: this.host.skill(p.c, 'Toughness') / 1000, lucky: this.host.skill(p.c, 'Luck') / 1000,
      takes: 0, falls: 0, hitAt: -Infinity, rank: r, was: r, place: null, slot: null,
    };
    this.runners.push(runner);
    this.order.push(runner);
  }

  get left() { return this.runners.length - this.home.length; }

  /** The last stretch, until the medals are decided. */
  get climax(): Climax | null {
    if (this.result) return null;
    const [a, ...rest] = this.order.filter((r) => r.task !== 'home' && r.task !== 'wait'), toGo = HILL.finish - (a?.s ?? 0), close = a ? [a, ...rest.slice(0, 3).filter((r) => a.s - r.s < 12)] : [];
    if (this.wonAt !== null) return { ids: [this.home[0], ...close].map((r) => r.c.id), within: 0 };
    return a && toGo < STRETCH ? { ids: close.map((r) => r.c.id), within: toGo / FASTEST } : null;
  }

  // --- The cheese ---------------------------------------------------------

  /** Decides what the cheese does next, shortly before it does it. */
  private plan() {
    const { host: { time }, legs } = this, last = legs[legs.length - 1], at = last.at + last.takes;
    if (time < at - PLANNED) return;
    if (last.kind === 'topple') legs.push({ kind: 'flat', at, takes: 1e6, gone: last.gone, s: last.s, u: last.u });
    else if (last.kind === 'roll') {
      const { s: [, s], u: [, u], v: [, v] } = last, gone = last.gone + rolled(last, last.takes);
      if (s >= REST_AT) legs.push({ kind: 'topple', at, takes: TOPPLES, gone, s, u });
      // Out onto the field, and slower and slower there.
      else if (s > HILL.finish - 9) legs.push({ kind: 'roll', at, gone, takes: (REST_AT - s) / (v * 0.55), s: [s, REST_AT], u: [u, clampU(u * 0.5, 3)], v: [v, 0.4] });
      else legs.push(this.swerve(at, gone, s, u, v));
    }
    if (legs.length > 5) legs.shift();
  }

  /** The next stretch down the hill. However the race goes, it is at least a few metres. */
  private swerve(at: number, gone: number, s: number, u: number, v: number): Leg {
    const { random, time } = this.host, first = this.order[0], pace = 4.1, lead = first.s + pace * (at - time);
    if (!this.hunted && s > HILL.ledges[0].to - 3) {
      this.hunted = true;
      if (lead > s + 2) this.prey = first;
    }
    const wish = pace + (lead + along(AHEAD, s) - s) * 0.45;
    const faster = Math.max(s > HILL.finish - 20 ? LAST : SLOWEST[this.hunted ? 1 : 0] + STEEPER * Math.max(0, steepness(s + 4)), v - 3.2, Math.min(FASTEST, v + 4.5, wish)), goal = s + ((v + faster) / 2) * SWERVE;
    this.side = this.side > 0 ? -1 : 1;
    // Through the gate at the end, and until then from one side to the other, unless it is after somebody.
    const most = Math.min(SWINGS[1], roomAt(goal) - 3);
    const across = this.prey ? clampU(this.prey.u + this.prey.w * 0.5, most + 2) : Math.min(most, between(random, ...SWINGS)) * this.side;
    this.aim = across;
    return { kind: 'roll', at, gone, takes: SWERVE, s: [s, goal], u: [u, across], v: [v, faster] };
  }

  // --- The race -----------------------------------------------------------

  step(dt: number) {
    const { time } = this.host;
    this.plan();
    if (this.part === 'land' && time >= this.letGo - 3.8) this.go('ready');
    else if (this.part === 'ready' && time >= this.letGo) this.go('away');
    else if (this.part === 'away' && time >= this.letGo + HEAD_START + 3) this.go('race');
    this.sortOut();
    const wheel = (this.wheel = wheelAt(this.legs, time));
    // It has got past them.
    if (this.prey && (wheel.s > this.prey.s + 1.5 || this.prey.place !== null)) this.prey = null;
    for (const r of this.runners) if (r.p.task === 'playing') this.move(r, dt);
    if (wheel.kind === 'roll') this.mow(wheel);
    for (const r of this.runners) if (r.p.task === 'playing') this.place(r);
    if (time >= this.nextLook) {
      this.nextLook = time + 0.4;
      this.look();
    }
    if (!this.result && this.wonAt !== null && (this.home.length >= Math.min(3, this.runners.length) || time > this.wonAt + MEDALS)) this.finish();
  }

  private go(part: string) {
    this.part = part;
    this.partAt = this.host.time;
  }

  /** Who is near whom, and who is where in the race. */
  private sortOut() {
    this.cells.clear();
    for (const r of this.runners) {
      if (r.task === 'wait' || r.task === 'home') continue;
      const key = cellOf(r.s, r.u), cell = this.cells.get(key);
      if (cell) cell.push(r);
      else this.cells.set(key, [r]);
    }
    const first = this.order[0];
    // Nearly in order already, which makes this quick.
    this.order.sort((a, b) => (a.place ?? 1e6) - (b.place ?? 1e6) || b.s - a.s);
    this.order.forEach((r, i) => { r.rank = i; });
    if (this.order[0] !== first && !this.home.length && this.order[0].s > 8) this.leadChanges++;
    if (this.host.time < this.nextRemember) return;
    this.nextRemember = this.host.time + 9;
    for (const r of this.runners) r.was = r.rank;
  }

  private *near(r: Runner) {
    const s = Math.floor(r.s), u = Math.floor(r.u);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.cells.get((s + i) * 64 + u + j + 32) ?? []) if (o !== r) yield o;
  }

  private move(r: Runner, dt: number) {
    const { time, random } = this.host;
    // Through the air, whatever else they are doing.
    if (r.air > 0 || r.rise > 0) {
      r.rise -= GRAVITY * dt;
      r.air = Math.max(0, r.air + r.rise * dt);
      if (r.air === 0) r.rise = 0;
    }
    switch (r.task) {
      case 'wait':
        if (time < r.until) return;
        r.task = 'run';
        r.v = 1;
        return;
      case 'run': return this.run(r, dt);
      case 'tumble': case 'slide':
        r.v = Math.max(r.task === 'slide' ? 3 : 0.8, r.v - (r.task === 'slide' ? 0.8 : 1.7) * dt);
        r.s += r.v * dt;
        r.u = clampU(r.u + r.w * dt, roomAt(r.s));
        this.takeDown(r);
        if (r.s >= HILL.finish) return this.arrive(r);
        if (time < r.until || r.air > 0) return;
        r.v = r.w = 0;
        if (r.task === 'slide') {
          r.task = 'rise';
          r.until = time + 1.1;
        } else {
          r.task = 'lie';
          r.until = time + between(random, 0.3, 1.7) * (1 - TILT * 2 * r.tough);
        }
        return;
      case 'lie':
        if (time < r.until) return;
        r.task = 'rise';
        r.until = time + 2.2 * (1 - TILT * r.tough);
        return;
      case 'rise':
        if (time < r.until) return;
        r.task = 'run';
        r.v = 1.5;
        return;
      case 'home': return this.celebrate(r, dt);
    }
  }

  private run(r: Runner, dt: number) {
    const { time, random } = this.host, { order } = this;
    const front = order[Math.min(order.length - 1, 2)].s, steep = steepness(r.s);
    const spell = 1 + 0.13 * Math.sin(time * 0.55 + r.beat) + 0.05 * Math.sin(time * 1.7 + r.beat * 3);
    const goal = r.pace * spell * (0.84 + 0.42 * Math.max(0, steep)) * (1 + CATCH_UP * Math.min(1, Math.max(0, (front - r.s) / 45)));
    r.v += (goal - r.v) * Math.min(1, dt * 1.6);
    // Keep an arm's length from the others, and out of the way of the cheese.
    let push = 0;
    for (const o of this.near(r)) {
      const ds = o.s - r.s, du = o.u - r.u;
      if (Math.abs(du) > 0.85 || Math.abs(ds) > 1.1) continue;
      if (ds > 0.2 && (o.task === 'lie' || o.task === 'rise') && r.air === 0 && Math.abs(du) < 0.5) {
        // Over the top of them.
        r.rise = 4.4;
        r.air = 0.01;
      }
      push -= Math.sign(du || r.beat - o.beat) * (0.85 - Math.abs(du)) * 2.4;
    }
    const { wheel } = this, gap = r.s - wheel.s, beside = r.u - wheel.u;
    if (wheel.kind === 'roll' && r !== this.prey && gap > -5 && gap < (wheel.speed > r.v + 1.5 ? 13 : 4) && Math.abs(beside) < 2.4) push += Math.sign(beside || 1) * 1.8;
    // Straight ahead, of all the ways to run.
    if (r === this.prey && gap > 0) push = (this.aim - r.u) * 2;
    push -= r.u * 0.03;
    r.w += (Math.max(-2.8, Math.min(2.8, push)) - r.w) * Math.min(1, dt * 4);
    const before = r.s;
    r.s += r.v * dt;
    r.u = clampU(r.u + r.w * dt, roomAt(r.s));
    if (r.s >= HILL.finish) return this.arrive(r);
    if (r.air > 0) return;
    const luck = 1 - TILT * r.lucky;
    for (const h of HILL.humps) if (before < h && r.s >= h) {
      r.rise = 3.2 + random() * 1.6;
      r.air = 0.01;
      if (random() < HUMP_TRIP * luck) return this.fall(r, 'took off and forgot to land');
    }
    const back = order.length > 1 ? r.rank / (order.length - 1) : 0;
    // The line in sight makes the legs go wobbly.
    const nerves = r.rank < 4 && r.s > HILL.finish - 22 && r.s < HILL.finish - 5 ? 1.7 : 1;
    if (random() < TRIPS * dt * (0.5 + 1.1 * Math.max(0, steep)) * (TRIPS_FIRST + (TRIPS_LAST - TRIPS_FIRST) * Math.min(1, back * 1.6)) * luck * nerves)
      this.fall(r, FALLS[Math.floor(random() * FALLS.length)]);
  }

  private fall(r: Runner, how: string, by: Runner | null = null) {
    const { time, random } = this.host;
    const slides = !by && random() < SLIDES + 0.12 * Math.min(1, r.rank / Math.max(1, this.order.length));
    r.task = slides ? 'slide' : 'tumble';
    r.until = time + (slides ? between(random, 1.6, 2.8) : between(random, 1.2, 2.3));
    r.v = Math.max(r.v, 3) + (slides ? 2.2 : 1.1);
    r.w = between(random, -1, 1);
    r.takes = TAKES_DOWN;
    r.falls++;
    this.wipeouts.unshift({ r, at: time, how: slides ? 'slides on their belly' : how });
    this.wipeouts.length = Math.min(this.wipeouts.length, 24);
  }

  /** Whoever goes head over heels may take others along. */
  private takeDown(r: Runner) {
    if (r.takes <= 0) return;
    for (const o of this.near(r)) {
      if (o.task !== 'run' || o.air > 0.6 || Math.abs(o.s - r.s) > 0.8 || Math.abs(o.u - r.u) > 0.65) continue;
      r.takes--;
      if (this.host.random() > TAKE_DOWN) { if (o.air === 0) { o.rise = 4.6; o.air = 0.01; } return; }
      this.fall(o, `was bowled over by ${r.c.name}`, r);
      // No endless chains, or a big crowd would never get up again.
      o.takes = Math.max(0, r.takes - 1);
      return;
    }
  }

  /** The cheese runs over whoever is in its way. */
  private mow(wheel: WheelAt) {
    if (wheel.air > 1.7) return;
    const { time, random } = this.host;
    for (const r of this.runners) {
      if (r.task === 'wait' || r.task === 'home' || time - r.hitAt < 4 || Math.abs(r.u - wheel.u) > 0.95 || r.s < wheel.s - 0.6 || r.s > wheel.s + 1.3) continue;
      // Running along with it does nobody any harm.
      if (Math.hypot(wheel.speed - r.v, wheel.across - r.w) < 2.5) continue;
      r.hitAt = time;
      this.fall(r, 'was run over by the cheese', r);
      r.until = time + 2 + random() * 0.6;
      r.v = Math.max(3, wheel.speed * 0.75);
      r.w = (r.u > wheel.u ? 1 : -1) * between(random, 0.8, 2.6);
      r.rise = between(random, 7, 9.5);
      r.air = 0.01;
      r.takes = 1;
      this.hits.unshift({ id: r.c.id, at: time });
      this.hits.length = Math.min(this.hits.length, 8);
      this.host.tell(r.c.userId ? PRIORITY.milestone : PRIORITY.filler, [r.c], 'got run over by the cheese', { group: 'cheese-hit' });
    }
  }

  private arrive(r: Runner) {
    const { time } = this.host;
    r.place = this.home.push(r);
    r.task = 'home';
    r.until = time + 1.2;
    r.w = 0;
    this.wonAt ??= time;
    if (r.place > 1) {
      // Rows across the field, on either side of the cheese.
      const k = this.slots++, wide = 13;
      const row = Math.floor(k / wide), u = (Math.ceil((k % wide) / 2) * ((k % wide) % 2 ? 1 : -1)) * 1.35;
      const s = HILL.finish + 9 + ((row * 1.25) % 17);
      r.slot = { s, u: Math.abs(u) < 3 && s > HILL.finish + 8 && s < HILL.finish + 19 ? u + (u < 0 ? -9.4 : 9.4) : u };
    }
  }

  /** Runs on past the line and joins the party. The winner climbs onto the cheese. */
  private celebrate(r: Runner, dt: number) {
    const { time } = this.host, { wheel } = this;
    const flat = wheel.kind === 'flat';
    const goal = r.place === 1 ? { s: wheel.s - (flat ? 0 : 3.2), u: wheel.u } : r.slot!;
    const ds = goal.s - r.s, du = goal.u - r.u, far = Math.hypot(ds, du);
    const v = Math.min(far / Math.max(dt, 0.01), time < r.until ? 4.2 : 3.1);
    if (far > 0.05) {
      r.s += (ds / far) * v * dt;
      r.u += (du / far) * v * dt;
    }
    r.v = far > 0.3 ? (ds / far) * v : 0;
    r.w = far > 0.3 ? (du / far) * v : 0;
    if (r.place !== 1 || !flat) return;
    // Up onto the cheese in one jump.
    const on = far < WHEEL.radius + 0.2 ? WHEEL.width : 0;
    if (r.air < on) r.air = Math.min(on, r.air + 4 * dt);
    if (on) r.rise = 0;
    r.rise = Math.max(0, r.rise);
  }

  /** Puts somebody where they are on the hill, in the right pose. */
  private place(r: Runner) {
    const { p, c } = r, { x, y, z, heading } = onHill(r.s, r.u);
    c.x = x;
    c.y = y + r.air;
    c.z = z;
    // They walk home from wherever they are in the end.
    c.lastNode = -1;
    const speed = Math.hypot(r.v, r.w);
    p.speed = r.task === 'run' || r.task === 'home' ? speed : 0;
    const way = heading - Math.atan2(r.w, Math.max(r.v, r.task === 'home' ? -9 : 1));
    // The winner looks down the hill, where the camera is.
    if (r.place === 1) c.heading = heading;
    else if (r.task === 'home' && speed < 0.4) c.heading = heading - Math.atan2(-r.u, this.wheel.s - r.s + 0.01);
    else if (r.task !== 'lie' && r.task !== 'rise') c.heading = way;
    [p.pose, p.doing] = this.poseOf(r, speed);
  }

  private poseOf(r: Runner, speed: number): [Pose, string] {
    const { time } = this.host;
    switch (r.task) {
      case 'wait': return [time > this.letGo ? 'egg-on' : Math.sin(time * 0.9 + r.beat) > 0.75 ? 'cheer' : 'stand', 'waiting for the cheese to go'];
      case 'run': return [this.isChased(r) ? 'panic' : r.beat % 5 < 1.6 ? 'panic' : 'run', 'racing down Cheese Mountain'];
      case 'tumble': return ['tumble', 'tumbling down Cheese Mountain'];
      case 'slide': return ['slide', 'sliding down Cheese Mountain on their belly'];
      case 'lie': return ['out-cold', 'seeing stars on Cheese Mountain'];
      case 'rise': return ['get-up', 'getting back up on Cheese Mountain'];
      case 'home': return speed > 0.4 ? ['run', 'over the line'] : ['cheer', r.place === 1 ? 'standing on the cheese' : 'cheering at the finish'];
    }
  }

  private isChased(r: Runner) {
    const { wheel } = this;
    return wheel.kind === 'roll' && wheel.speed > r.v + 1 && r.s > wheel.s && r.s < wheel.s + 16;
  }

  // --- What there is to see -----------------------------------------------

  private look() {
    const { time } = this.host, { order, home } = this;
    const spots: GameSpot[] = [];
    const racing = order.filter((r) => r.place === null && r.p.task === 'playing' && r.task !== 'wait');
    const [a, b] = racing, { wheel } = this;
    const add = (kind: string, subjects: Runner[], score: number, caption: string, title?: GameSpot['title']) => spots.push({ kind, subjects: subjects.map((r) => r.c.id), score, caption, title });
    if (this.part === 'race' && a) {
      const toGo = HILL.finish - a.s;
      if (home.length) add('line', [home[0]], 96, `${home[0].c.name} is first over the line`);
      else if (toGo < 34) add('sprint', b && a.s - b.s < 6 ? [a, b] : [a], 92, b ? `${a.c.name} or ${b.c.name}?` : `${a.c.name} is nearly there`, { text: 'The last stretch', note: 'Anybody can still win this' });
      else if (b && a.s - b.s < 2.5) add('lead', [a, b], 52, `${a.c.name} and ${b.c.name} are neck and neck`);
      else add('lead', [a], 46, b ? `${a.c.name} leads by ${Math.round(a.s - b.s)} metres` : `${a.c.name} leads`);
      // The cheese is coming up behind them.
      if (this.prey) {
        const { chased } = this, away = (r: Runner) => r.s - wheel.s;
        if (!chased || away(chased) < -1 || chased.place !== null) this.chased = this.prey && away(this.prey) > 1 ? this.prey : racing.filter((r) => away(r) > 1 && away(r) < 30).sort((x, y) => x.s - y.s)[0] ?? null;
        if (this.chased) add('chased', [this.chased], 88, `The cheese is after ${this.chased.c.name}`, { text: 'Mind your backs!', note: 'They have overtaken the cheese, and it wants to be first' });
      }
      const climber = racing.filter((r) => r.task === 'run' && r.was - r.rank > Math.max(3, this.runners.length * 0.12) && r.rank < this.runners.length * 0.3).sort((x, y) => y.was - y.rank - (x.was - x.rank))[0];
      if (climber) add('climb', [climber], 56, `${climber.c.name} was ${ordinal(climber.was + 1)}, and is ${ordinal(climber.rank + 1)} now`);
      const last = racing[racing.length - 1];
      if (racing.length > 4) add('last', [last], 18, `${last.c.name} is last, but still going`);
    }
    for (const { r, at, how } of this.wipeouts.slice(0, 12)) {
      if (time - at > 2 || r.place !== null || spots.length > 9) continue;
      const hit = r.hitAt === at;
      add(hit ? 'hit' : r.task === 'slide' ? 'slide' : 'tumble', [r], (hit ? 78 : r.task === 'slide' ? 50 : 40) + (r.rank < 5 ? 14 : 0) + (r.c.userId ? 6 : 0), r.task === 'slide' ? `${r.c.name} is going down on their belly` : `${r.c.name} ${how}`);
    }
    this.spots = spots.sort((x, y) => y.score - x.score);
  }

  private finish() {
    // Whoever is still on the hill is ranked by how far down they have come.
    this.result = { places: this.order.map((r) => [r.c]), won: 'won the cheese roll', note: 'First down the hill, and the cheese is theirs' };
    for (const r of this.runners) this.host.gain(r.c, 'Toughness', 1 + r.falls * 0.25);
  }

  board(): GameBoard {
    const { order, home, host: { time } } = this, first = order[0];
    const row = (r: Runner) => ({ name: r.c.name, player: r.c.userId !== null });
    const down = (r: Runner) => r.task === 'tumble' || r.task === 'lie' || r.task === 'rise';
    const running = time > this.letGo + HEAD_START;
    const lead = Math.max(first.s, 0);
    return {
      name: 'Cheese roll',
      value: home.length ? (this.result ? 'Over' : 'Finish!') : running ? `${Math.max(1, Math.round(HILL.finish - lead))} m` : `${this.runners.length.toLocaleString('en')}`,
      note: home.length ? `${home[0].c.name} won` : running ? `${first.c.name} leads` : 'First to the bottom wins',
      until: home.length ? '' : running ? 'to go' : 'runners',
      blocks: [
        {
          heading: home.length ? 'At the finish' : 'In front',
          rows: !running ? [] : order.slice(0, 5).map((r, i) => ({
            rank: `${i + 1}`, ...row(r),
            text: r.place !== null ? 'home' : r.task === 'slide' ? 'sliding' : down(r) ? 'down!' : i === 0 ? 'leads' : `${Math.max(1, Math.round(lead - r.s))} m behind`,
          })),
        },
        { heading: 'Latest falls', rows: home.length ? [] : this.latestFalls().map((w) => ({ ...row(w.r), text: w.r.hitAt === w.at ? 'by the cheese' : `fall ${w.r.falls}` })) },
      ],
    };
  }

  /** Players first, because it's their names that people look for. */
  private latestFalls() {
    const fresh = this.wipeouts.filter((w) => this.host.time - w.at < 6);
    const worth = (w: Wipeout) => (w.r.c.userId ? 4 : 0) + (w.r.hitAt === w.at ? 5 : 0) + w.at - this.host.time;
    return fresh.sort((a, b) => worth(b) - worth(a)).slice(0, 4);
  }

  facts(): CheeseFacts {
    return { letGo: this.letGo, legs: this.legs, front: this.order.slice(0, 3).map((r) => r.c.id), lead: this.order[0].s, pack: this.order[Math.floor((this.order.length - 1) * PACK)].s, wonAt: this.wonAt, hits: this.hits };
  }
}

/** What a list of pairs says at `x`, in between its entries. */
function along(list: readonly (readonly [number, number])[], x: number): number {
  const i = list.findIndex(([at]) => at > x);
  if (i <= 0) return list[i < 0 ? list.length - 1 : 0][1];
  const [a, b] = [list[i - 1], list[i]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

const cellOf = (s: number, u: number) => Math.floor(s) * 64 + Math.floor(u) + 32;
/** How far from the middle people can run. The hill narrows towards the gate at the bottom. */
const roomAt = (s: number) => HILL.half - 0.8 - (HILL.half - 0.8 - HILL.gate) * Math.max(0, Math.min(1, (s - 142) / 32));
const clampU = (u: number, most: number) => Math.max(-most, Math.min(most, u));
