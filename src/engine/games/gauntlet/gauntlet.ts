import type { GameBoard } from '../../../shared';
import { PLACE_NAMES } from '../../../shared/layout';
import type { Pose } from '../../feed';
import type { Character } from '../../sim/character';
import { ordinal } from '../../sim/prizes';
import { between } from '../../sim/rng';
import { lineFor, type Climax, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import {
  BALL, ballAt, BOUNCERS, BRIDGE, bridgeY, clockAt, DECK, FINISH, FISH, fishAngle, fishWay, floorAt, gapAt, HALF, inWorld, laneAt, MALLETS, malletAt,
  nearestGap, nearestLane, onCourse, openFor, SEA, slopeY, START, STRETCHES, type Ball, type Clock, type GauntletFacts, type Open, type Stretch,
} from './course';

/**
 * The gauntlet: everybody runs the obstacle course at Wallop Bay at once, and the first to the bell at the top wins.
 * Mallets, slapping fish, bridges that turn over, giant bouncy balls and a slope full of butter. What hits people is really there:
 * a mallet knocks off whoever is where it swings. Whoever goes into the water climbs out at the last platform and tries again,
 * so somebody at the back can still win. No three.js in here.
 */

// --- Numbers to play with ---------------------------------------------------

/** Seconds from the start of the game until the last three are counted down, and until people run. People may still be landing before that. */
export const READY = 6, GO = 9.4;
/** Metres per second. */
const PACE: [number, number] = [3.8, 4.3];
const BRIDGE_PACE = 2.3, CLIMB = 2.6, SWIMS = 2.7;
/** How much faster somebody is who is 40 m behind the front. */
const CATCH_UP = 0.14;
/** Chance to misjudge a mallet and run right into its way. */
const MISJUDGES = 0.3;
/** Chance to jump too late for a fish. */
const SLAPPED = 0.3;
/** Falls per second on a bridge that hardly moves. A full one is three times as bad. */
const TOPPLES = 0.045;
/** Chance to land badly on a bouncer, and to be thrown off again for every second on top of one. */
const MISSES = 0.16, BOUNCES_OFF = 0.08;
/** How many fit on one. */
const FITS = 2;
/** Slips per second on the slope while all the butter is still there, and once it has mostly been wiped off. */
const BUTTERY = 1.5, WIPED = 0.2;
/** Seconds after the first slide until most of the butter is gone, with a few people and with hundreds. */
const WIPES_OFF: [number, number] = [72, 100];
/** Multiplies all of these for the one in front and for the last, and once more for every fall at the same obstacle. */
const FAILS_FIRST = 1.25, FAILS_LAST = 0.7, LEARNS = 0.8, LEARNS_SLOPE = 0.94;
/** The most that skills do, at 1000: this share of the mistakes less, from Running, Toughness and Luck together. */
const TILT = 0.1;
/** The result stands once three are home, or this many seconds after the first. */
const MEDALS = 9;
/** Nobody has rung the bell after so many seconds of running: whoever got furthest wins. */
const LONGEST = 210;
/** Seconds between two beach balls, on the full width and on the narrowest course. */
const BALLS: [number, number] = [1.9, 4.2];
/** So many metres below the bell, somebody gets the main camera until they are up there or have slipped. */
const LAST_METRES = 12;
const GRAVITY = 13;
const APART = 0.8;
/** Where feet are while people swim, and while they hang on to an edge of this height. */
const SWIM_Y = SEA - 1.12, HANGS = 1.25;
const HAULS_FOR = 1.4, HAULS_BY = 0.7, GETS_UP = 2.2, LEAPS_FOR = 0.8;

/** `line` is waiting for the start, `bounce` is on top of a bouncer, and `cling` hangs on to an edge. */
type Task = 'line' | 'run' | 'hop' | 'bounce' | 'fly' | 'swim' | 'cling' | 'haul' | 'breath' | 'slide' | 'down' | 'rise' | 'home';
interface Spot3 { s: number; u: number; y: number }

interface Racer {
  p: Player; c: Character;
  s: number; u: number; y: number;
  /** Metres per second forwards and to the east. While sliding, `v` goes back down. */
  v: number; w: number;
  /** Height over the floor from a jump, and how fast that changes. */
  air: number; rise: number;
  task: Task; since: number; until: number;
  /** The next stretch, by its number, or the one they are on. */
  stage: number;
  lane: number;
  /** How far beside the middle of the lane they like to run. On the slope, the way they go up. */
  off: number;
  /** Falls at this stretch, and in all. */
  tries: number; falls: number;
  /** The next row of mallets, and whether they wait for the right moment. Null is not decided yet. */
  row: number; waits: boolean | null;
  /** Went without looking. */
  rash: boolean;
  hopAt: number;
  /** The bouncer they are on, or on their way to. */
  top: number;
  from: Spot3; to: Spot3; high: number;
  /** Hanging on to the side of a bridge, rather than to a platform. */
  onBridge: number;
  /** How many they may still take along on their way down. */
  takes: number;
  ball: number; sees: boolean;
  pace: number; beat: number;
  /** Multiplies their mistakes: a little below 1 for somebody with skills. */
  skilled: number;
  /** The furthest they have come. */
  far: number;
  rank: number; was: number;
  place: number | null;
  slot: { s: number; u: number };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const TAU = Math.PI * 2;
const wrap = (a: number) => ((a % TAU) + TAU) % TAU;
/** How far beside the middle people may be on each kind of stretch. */
const ROOM: Record<Stretch, number> = { mallets: 1.75, fish: 1.35, bridges: 0.5, bouncers: 0.5, slope: Infinity };
const SLOPE = STRETCHES.length - 1;
const PLACE = PLACE_NAMES.gauntlet;

// --- Where people wait ------------------------------------------------------

const ROW = 0.86;
/** On the big float at the beach, shoulder to shoulder behind the start line, the first to enter in front. */
const LINE_UP = Array.from({ length: 16 * Math.floor((HALF * 2 - 1.4) / APART) }, (_, i) => {
  const wide = Math.floor((HALF * 2 - 1.4) / APART), row = Math.floor(i / wide), k = i % wide;
  return { s: -1 - row * ROW, u: (k - (wide - 1) / 2) * APART + (row % 2 ? 0.2 : -0.2) };
}).sort((a, b) => Math.max(0, Math.abs(a.u) - 9) * 0.6 - a.s - Math.max(0, Math.abs(b.u) - 9) * 0.6 + b.s || Math.abs(a.u) - Math.abs(b.u));

export const GAUNTLET: GameRules = {
  id: 'gauntlet', fewest: 14, bus: 'gauntlet',
  /** Up the ramp to the first float. */
  way: () => [{ ...inWorld(START.from - 1.6, 0), y: -0.3 }, { ...inWorld(START.from + 1, 0), y: DECK }],
  meet(i, { world, random }): Meeting {
    const { s, u } = LINE_UP[i % LINE_UP.length], j = i < LINE_UP.length ? 0.06 : 0.3;
    const { x, z } = inWorld(s + between(random, -j, 0), u + between(random, -j, j));
    return { x, y: DECK, z, node: world.spots.gauntlet[0].node, heading: between(random, -0.2, 0.2) };
  },
  // Whoever is still on the first float runs back to the bus. There is no way back over the course for the others.
  home: (p) => (onCourse(p.c.x, p.c.z).s <= START.to && p.c.y > SEA ? 'walk' : 'beam'),
  start: (host, players) => new Gauntlet(host, players),
};

export class Gauntlet implements Game {
  part = 'wake';
  partAt: number;
  result: GameResult | null = null;
  spots: GameSpot[] = [];
  readonly racers: Racer[] = [];
  /** How often somebody else took the lead, and what sent people into the water or back down, for trying out numbers. */
  leadChanges = 0;
  readonly spills: Record<string, number> = {};
  readonly open: Open;
  private readonly entered: number;
  private wakesAt: number;
  private goAt: number;
  private order: Racer[] = [];
  private home: Racer[] = [];
  private cells = new Map<number, Racer[]>();
  /** How many are at each stretch, by lane, and on each bouncer. */
  private busy: number[][] = STRETCHES.map(() => Array<number>(8).fill(0));
  private onTop: number[][] = BOUNCERS.at.map(() => Array<number>(8).fill(0));
  private sway: number[];
  private flips: (number | null)[];
  private flipReady: number[];
  private thrown: number[];
  /** How many bridges have turned over. The first ones are news. */
  private turned = 0;
  private balls: Ball[] = [];
  private ballSpots: { b: Ball; s: number; u: number; speed: number }[] = [];
  private nextBall = Infinity;
  private ballCount = 0;
  private firstSlide: number | null = null;
  private reachedSlope = false;
  private hits: GauntletFacts['hits'] = [];
  private scenes: { spot: GameSpot; until: number }[] = [];
  private wonAt: number | null = null;
  /** Long flights are only shown one at a time. */
  private nextFlight = 0;
  private nextLook = 0;
  private nextRemember = 0;
  private clock: Clock;
  private before: Clock;

  constructor(private host: GameHost, players: Player[]) {
    const { time, random } = host;
    this.partAt = time;
    // The machinery needs a moment to get going, and the camera is there by then.
    this.wakesAt = time + 0.8;
    this.goAt = time + GO;
    this.entered = players.length;
    this.open = openFor(players.length);
    this.clock = this.before = clockAt(0);
    this.sway = Array<number>(7).fill(0);
    this.flips = Array<null>(7).fill(null);
    this.thrown = Array<number>(7).fill(-1);
    this.flipReady = Array.from({ length: 7 }, () => time + GO + between(random, 14, 24));
    players.forEach((p) => this.add(p));
  }

  add(p: Player) {
    const { random } = this.host, { c } = p, i = this.racers.length, { s, u } = onCourse(p.meet.x, p.meet.z);
    const skill = (n: 'Running' | 'Toughness' | 'Luck') => this.host.skill(c, n) / 1000;
    p.place = PLACE;
    p.held = null;
    p.inTown = false;
    p.doing = 'at the start of the gauntlet';
    const at = { s, u, y: DECK };
    const r: Racer = {
      p, c, ...at, v: 0, w: 0, air: 0, rise: 0, task: 'line', since: this.host.time, until: this.goAt + random() * 0.4 + Math.max(0, -s - 1) * 0.05,
      stage: 0, lane: 0, off: 0, tries: 0, falls: 0, row: 0, waits: null, rash: false, hopAt: -Infinity, top: 0, from: at, to: at, high: 0, onBridge: 0, takes: 0, ball: -1, sees: false,
      pace: between(random, ...PACE), beat: random() * 100, skilled: 1 - (TILT * (skill('Running') + skill('Toughness') + skill('Luck'))) / 3,
      far: s, rank: i, was: i, place: null, slot: { s: 0, u: 0 },
    };
    this.pickLane(r);
    this.racers.push(r);
    this.order.push(r);
  }

  get left() { return this.racers.length - this.home.length; }

  /** Somebody is on the last metres below the bell. Most of them slide back down, so it comes and goes. */
  get climax(): Climax | null {
    if (this.part !== 'race' || this.result) return null;
    const close = this.order.filter((r) => r.stage === SLOPE && r.task === 'run' && r.s > FINISH - LAST_METRES).sort((a, b) => b.s - a.s).slice(0, 4);
    const won = this.wonAt !== null && this.host.time < this.wonAt + 4 ? [this.home[0]] : [];
    if (this.wonAt !== null) return { ids: [...won, ...close].map((r) => r.c.id), within: 0 };
    return close.length ? { ids: close.map((r) => r.c.id), within: (FINISH - close[0].s) / CLIMB } : null;
  }
  private get butter() { return this.firstSlide === null ? 1 : 1 - 0.85 * clamp((this.host.time - this.firstSlide) / (WIPES_OFF[0] + (WIPES_OFF[1] - WIPES_OFF[0]) * Math.min(1, this.entered / 300)), 0, 1); }

  // --- One step ------------------------------------------------------------

  step(dt: number) {
    const { time } = this.host;
    this.before = this.clock;
    this.clock = clockAt(time - this.wakesAt);
    if (this.part === 'wake' && time >= this.partAt + READY) this.go('ready');
    else if (this.part === 'ready' && time >= this.goAt) this.go('away');
    else if (this.part === 'away' && time >= this.goAt + 3.6) this.go('race');
    this.sortOut();
    this.workBridges(dt);
    this.workBalls();
    for (const r of this.racers) if (r.p.task === 'playing') { this.move(r, dt); this.show(r); }
    if (time >= this.nextLook) {
      this.nextLook = time + 0.4;
      this.look();
    }
    if (this.result) return;
    const done = this.wonAt !== null && (this.home.length >= Math.min(3, this.racers.length) || time > this.wonAt + MEDALS);
    if (done || time > this.goAt + LONGEST) this.finish();
  }

  private go(part: string) {
    this.part = part;
    this.partAt = this.host.time;
  }

  /** Who is near whom, who is where, and who is in front. */
  private sortOut() {
    const { cells, busy, onTop } = this;
    cells.clear();
    for (const l of busy) l.fill(0);
    for (const l of onTop) l.fill(0);
    for (const r of this.racers) {
      if (r.task === 'home') continue;
      if (r.task === 'bounce') onTop[r.top][r.lane]++;
      if (r.task === 'hop' && r.top < BOUNCERS.at.length) onTop[r.top][r.lane]++;
      if (r.task === 'swim' || r.task === 'fly' || r.task === 'cling' || r.task === 'haul') continue;
      if (r.task !== 'line') busy[r.stage][r.lane]++;
      const key = cellOf(r.s, r.u), cell = cells.get(key);
      if (cell) cell.push(r);
      else cells.set(key, [r]);
    }
    const first = this.order[0];
    // Nearly in order already, which makes this quick.
    this.order.sort((a, b) => (a.place ?? 1e6) - (b.place ?? 1e6) || b.far - a.far);
    this.order.forEach((r, i) => { r.rank = i; });
    if (this.order[0] !== first && !this.home.length && this.order[0].far > 5) this.leadChanges++;
    if (this.host.time < this.nextRemember) return;
    this.nextRemember = this.host.time + 12;
    for (const r of this.racers) r.was = r.rank;
  }

  private *near(r: Racer) {
    const s = Math.floor(r.s), u = Math.floor(r.u);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.cells.get((s + i) * 128 + u + j + 64) ?? []) if (o !== r) yield o;
  }

  // --- The machinery --------------------------------------------------------

  private workBridges(dt: number) {
    const { host: { time, random }, open } = this;
    const { from, to } = STRETCHES[2];
    const crowd = Array<number>(7).fill(0);
    for (const r of this.racers) if (r.stage === 2 && r.task === 'run' && r.s > from && r.s < to) crowd[r.lane]++;
    const enough = clamp(this.racers.length * 0.06, 2, 9);
    for (let k = open.first; k <= open.last; k++) {
      this.sway[k] += (Math.min(1, crowd[k] / 9) - this.sway[k]) * Math.min(1, dt * 1.5);
      const at = this.flips[k];
      if (at === null || time > at + 3) {
        if (crowd[k] < enough || time < this.flipReady[k]) continue;
        this.flips[k] = time + BRIDGE.warns;
        this.flipReady[k] = time + between(random, 13, 24);
        const who = this.racers.filter((r) => r.stage === 2 && r.lane === k && r.task === 'run' && r.s > from && r.s < to);
        const star = who.find((r) => r.c.userId) ?? who[Math.floor(who.length / 2)];
        const news = this.turned++ < 2;
        this.scene('flip', [star], news ? 86 : 63, who.length > 1 ? `${star.c.name} and ${who.length - 1} more are on a bridge that is about to turn over` : `${star.c.name} is on a bridge that is about to turn over`, 4.2, news ? { text: 'Hold on tight', note: 'That bridge is about to turn over' } : undefined);
      } else if (time > at + 0.3 && this.thrown[k] !== at) {
        this.thrown[k] = at;
        // Everybody off, to both sides.
        for (const r of this.racers) if (r.stage === 2 && r.lane === k && r.s > from && r.s < to && (r.task === 'run' || ((r.task === 'cling' || r.task === 'haul') && r.onBridge))) {
          this.throw(r, random() < 0.5 ? -1 : 1, 'bridge', between(random, 1, 1.4), between(random, 1.8, 3.6));
        }
      }
    }
  }

  /** Is this bridge about to turn over, or doing it? */
  private isTurning(lane: number) {
    const at = this.flips[lane], { time } = this.host;
    return at !== null && time > at - BRIDGE.warns && time < at + BRIDGE.turns + 0.4;
  }

  private workBalls() {
    const { host: { time, random }, open } = this;
    if (time >= this.nextBall && !this.result) {
      const wide = (open.lanes - 3) / 4;
      this.nextBall = time + (BALLS[1] + (BALLS[0] - BALLS[1]) * wide) * between(random, 0.7, 1.4);
      // Only between two lanes in use, so that it goes into the water.
      const gap = open.first + 1 + Math.floor(random() * (open.lanes - 1));
      this.balls.push({ id: ++this.ballCount, at: +(time + 0.6).toFixed(2), gap, bend: +between(random, -3.4, 3.4).toFixed(2) });
    }
    this.ballSpots = [];
    this.balls = this.balls.filter((b) => {
      const at = ballAt(b, time);
      if (at && at.s > BALL.over) this.ballSpots.push({ b, s: at.s, u: at.u, speed: at.speed });
      return at || time < b.at;
    });
  }

  // --- Moving everybody ------------------------------------------------------

  /** The likelihood of a mistake for this person, compared to anybody's. */
  private clumsy(r: Racer) {
    const back = this.order.length > 1 ? r.rank / (this.order.length - 1) : 0;
    return r.skilled * (r.stage === SLOPE ? LEARNS_SLOPE : LEARNS) ** r.tries * (FAILS_FIRST + (FAILS_LAST - FAILS_FIRST) * Math.min(1, back * 1.8));
  }

  private set(r: Racer, task: Task, until = Infinity) {
    r.task = task;
    r.since = this.host.time;
    r.until = until;
  }

  /** The nearest lane, unless there is a queue. */
  private pickLane(r: Racer) {
    const { random } = this.host, { first, last, half, lanes } = this.open;
    r.row = 0;
    r.waits = null;
    r.rash = false;
    r.top = 0;
    if (r.stage === SLOPE) {
      r.lane = nearestLane(r.u);
      r.off = clamp(r.u + between(random, -5, 5), -half + 0.8, half - 0.8);
      return;
    }
    let best = Infinity;
    const each = 5 / Math.max(6, this.racers.length / lanes);
    for (let k = first; k <= last; k++) {
      const cost = Math.abs(laneAt(k) - r.u) * 0.28 + this.busy[r.stage][k] * each + random() * 1.5;
      if (cost < best) [best, r.lane] = [cost, k];
    }
    const room = ROOM[STRETCHES[r.stage].id];
    r.off = between(random, -room, room) * 0.9;
    // Not right into the pole in the middle.
    if (STRETCHES[r.stage].id === 'fish') r.off = (random() < 0.5 ? -1 : 1) * between(random, 0.75, 1.3);
  }

  private move(r: Racer, dt: number) {
    const { time, random } = this.host;
    if (r.air > 0 || r.rise > 0) {
      r.rise -= GRAVITY * dt;
      r.air = Math.max(0, r.air + r.rise * dt);
      if (r.air === 0) r.rise = 0;
    }
    switch (r.task) {
      case 'line':
        if (time < r.until) return;
        this.set(r, 'run');
        return;
      case 'run': return this.run(r, dt);
      case 'hop': return this.hop(r);
      case 'bounce': return this.balance(r, dt);
      case 'fly': {
        const k = this.along(r);
        if (k < 1) return;
        this.set(r, 'swim');
        r.y = SWIM_Y - 0.5;
        return;
      }
      case 'swim': return this.swim(r, dt);
      case 'cling':
        if (time < r.until) return;
        if (r.onBridge && random() < 0.45) return this.throw(r, r.onBridge, 'bridge', 0.5, 0.2);
        this.set(r, 'haul', time + HAULS_FOR);
        return;
      case 'haul':
        if (time < r.until) return;
        if (r.onBridge) {
          r.u -= r.onBridge * HAULS_BY;
          r.y = bridgeY(r.s);
          this.scene('back', [r], 60, `${r.c.name} made it back onto the bridge`, 2.5);
        } else {
          r.s -= HAULS_BY;
          r.y = DECK;
          this.pickLane(r);
        }
        this.set(r, 'breath', time + between(random, 0.3, 1.1));
        return;
      case 'breath':
        if (time < r.until) return;
        r.onBridge = 0;
        r.v = 0;
        return this.set(r, 'run');
      case 'slide': return this.slide(r, dt);
      case 'down':
        if (time < r.until) return;
        return this.set(r, 'rise', time + GETS_UP);
      case 'rise':
        if (time < r.until) return;
        this.pickLane(r);
        r.v = 0;
        return this.set(r, 'run');
      case 'home': return this.celebrate(r, dt);
    }
  }

  /** On a leap or a flight. Gives back how much of it is over. */
  private along(r: Racer): number {
    const k = clamp((this.host.time - r.since) / (r.until - r.since), 0, 1), { from, to } = r;
    r.s = from.s + (to.s - from.s) * k;
    r.u = from.u + (to.u - from.u) * k;
    r.y = from.y + (to.y - from.y) * k + 4 * r.high * k * (1 - k);
    return k;
  }

  private run(r: Racer, dt: number) {
    const { time } = this.host, part = STRETCHES[r.stage], { id, from, to } = part, on = r.s >= from;
    const front = this.order[Math.min(this.order.length - 1, 2)].far;
    let goal = r.pace * (1 + 0.1 * Math.sin(time * 0.6 + r.beat)) * (1 + CATCH_UP * clamp((front - r.s) / 40, 0, 1));
    if (on && id === 'bridges') goal = BRIDGE_PACE * (r.pace / 4) * (this.isTurning(r.lane) ? 1.5 : 1);
    if (on && id === 'slope') goal = CLIMB * (r.pace / 4) * (1 - 0.2 * this.butter);
    // Towards their lane, and round everybody else.
    const middle = id === 'slope' ? r.off : laneAt(r.lane) + r.off, room = ROOM[id];
    let push = clamp((middle - r.u) * 2.2, -3.2, 3.2), free = Infinity;
    for (const o of this.near(r)) {
      const ds = o.s - r.s, du = o.u - r.u, wide = Math.abs(du);
      if (wide > APART || Math.abs(ds) > 1.05) continue;
      push -= Math.sign(du || r.beat - o.beat) * (APART - wide) * (on ? 1.6 : 2.6);
      if (ds < 0.12 || wide > 0.45) continue;
      // Over the top of whoever lies in the way, and behind everybody who is on their feet.
      if (o.task === 'down' || o.task === 'rise' || o.task === 'slide') { if (r.air === 0 && id !== 'bridges') [r.rise, r.air] = [4.2, 0.01]; }
      else free = Math.min(free, ds - 0.5);
    }
    goal = Math.min(goal, Math.max(0, free * 5));
    r.v += (goal - r.v) * Math.min(1, dt * (goal < r.v ? 9 : 3));
    r.w += (clamp(push, -3, 3) - r.w) * Math.min(1, dt * 6);
    const was = r.s, before = r.u;
    let next = r.s + r.v * dt;
    r.u += r.w * dt;
    if (on && id !== 'slope') {
      const m = laneAt(r.lane), most = id === 'fish' ? 1.5 : room;
      r.u = clamp(r.u, m - most, m + most);
    } else {
      r.u = clamp(r.u, -HALF + 0.4, HALF - 0.4);
      // Not past the end of the float before they are in front of their lane, or while the bridge there turns over.
      const shut = id === 'bridges' && this.isTurning(r.lane), leaps = id === 'bouncers';
      const edge = from - (leaps ? 0.45 : 0.3);
      if (id !== 'slope' && was < from && next > edge && (leaps || shut || Math.abs(r.u - laneAt(r.lane)) > room)) {
        next = Math.max(was, edge);
        r.v = Math.min(r.v, 0.4);
        if (leaps && Math.abs(r.u - laneAt(r.lane)) <= room) return this.takeOff(r, next);
      }
    }
    if (id === 'mallets') next = this.mindMallets(r, was, next);
    r.s = next;
    r.v = Math.min(r.v, Math.max(0.2, (next - was) / dt + 0.4));
    r.y = floorAt(r.s, r.u) ?? r.y;
    if (r.y !== DECK && id === 'fish') r.y = DECK;
    r.far = Math.max(r.far, r.s);
    if (!on && r.s < from) return;
    if (id === 'mallets') this.mallets(r, before);
    else if (id === 'fish') this.fish(r, dt);
    else if (id === 'bridges') this.bridge(r, dt);
    else if (id === 'slope') this.climb(r, dt);
    if (r.task === 'run' && r.stage < SLOPE && r.s > to + 0.5) this.arrive(r);
  }

  /** On the next platform, with the last stretch behind them. */
  private arrive(r: Racer) {
    r.stage++;
    r.tries = 0;
    r.far = Math.max(r.far, r.s);
    this.pickLane(r);
    if (r.stage !== SLOPE || this.reachedSlope) return;
    this.reachedSlope = true;
    this.nextBall = this.host.time + 3.5;
    this.scene('slope', [r], 88, `${r.c.name} is the first at the butter slope`, 6, { text: 'The butter slope', note: 'First to ring the bell at the top wins' });
  }

  // --- Mallets --------------------------------------------------------------

  /** People stop in front of each row to wait for the right moment. Some only think that it is. */
  private mindMallets(r: Racer, was: number, next: number): number {
    const { random } = this.host, at = MALLETS.rows[r.row];
    if (at === undefined) return next;
    const gate = at - MALLETS.round - 0.55;
    if (next < gate) return next;
    if (was > gate + 0.6) { if (r.s > at) { r.row++; r.waits = null; } return next; }
    if (r.waits === null) {
      r.rash = random() < MISJUDGES * this.clumsy(r);
      r.waits = !r.rash;
      // Worth a look before it happens.
      if (r.rash && !this.isSafe(r)) this.scene('rash', [r], 64, `${r.c.name} thinks it's safe to go`, 1.2);
    }
    // The crowd behind them can't wait for ever.
    if (r.waits && random() < 0.004 * Math.min(6, this.busy[0][r.lane])) r.rash = true;
    if (r.rash || (r.waits && this.isSafe(r))) r.waits = false;
    if (!r.waits) return next;
    r.v = Math.min(r.v, 0.3);
    return Math.min(next, Math.max(was, gate));
  }

  /** Will the mallet be somewhere else for as long as it takes to get past? */
  private isSafe(r: Racer) {
    const since = this.host.time - this.wakesAt;
    return [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9].every((t) => Math.abs(malletAt(r.row, r.lane, clockAt(since + t)).off + laneAt(r.lane) - r.u) > MALLETS.long / 2 + 0.55);
  }

  private mallets(r: Racer, before: number) {
    const { random, time } = this.host;
    for (let row = 0; row < MALLETS.rows.length; row++) {
      if (Math.abs(r.s - MALLETS.rows[row]) > MALLETS.round + 0.25) continue;
      const now = malletAt(row, r.lane, this.clock), then = malletAt(row, r.lane, this.before), m = laneAt(r.lane), reach = MALLETS.long / 2 + 0.25;
      // Where it was between the last step and this one counts too.
      const a = then.off + m - before, b = now.off + m - r.u;
      if (Math.min(Math.abs(a), Math.abs(b)) > reach && a * b > 0) continue;
      const mighty = random() < 0.16;
      this.hits.unshift({ id: r.c.id, at: time, by: 'mallet' });
      this.throw(r, now.way, 'mallet', mighty ? 1.75 : between(random, 0.85, 1.15), mighty ? 5.5 : between(random, 1.4, 2.6), mighty ? 2 : 1);
      this.scene('flying', [r], this.flight(mighty, 72, 44), mighty ? `${r.c.name} is flying over a whole lane` : `A mallet got ${r.c.name}`, mighty ? 3 : 2);
      return;
    }
  }

  // --- Fish -----------------------------------------------------------------

  private fish(r: Racer, dt: number) {
    const { time, random } = this.host, m = laneAt(r.lane);
    for (let i = 0; i < FISH.floats.length; i++) {
      const ds = r.s - FISH.floats[i], du = r.u - m, d = Math.hypot(ds, du);
      if (d > FISH.reach || d < FISH.hub) continue;
      const way = fishWay(i, r.lane), mine = Math.atan2(du, ds), first = fishAngle(i, r.lane, this.clock);
      // Seconds until the next of the two comes round.
      const comes = Math.min(...[0, Math.PI].map((a) => wrap((mine - first - a) * way))) / (FISH.speed * Math.max(0.1, this.clock.power));
      if (comes > dt + 0.16 || time - r.hopAt < 0.7) continue;
      r.hopAt = time;
      if (random() > SLAPPED * this.clumsy(r)) {
        [r.rise, r.air] = [4.7, 0.01];
        continue;
      }
      this.hits.unshift({ id: r.c.id, at: time, by: 'fish' });
      // The way that the fish is going, which is across from where they stand.
      const side = Math.sign(way * Math.cos(mine) * 0.8 + Math.sin(mine)) || 1;
      this.throw(r, side as 1 | -1, 'fish', between(random, 0.8, 1.1), between(random, 1.2, 2.4), 1, -way * Math.sin(mine) * 2);
      this.scene('slapped', [r], 56, `${r.c.name} was slapped by a fish`, 2.2);
      return;
    }
  }

  // --- Bridges --------------------------------------------------------------

  private bridge(r: Racer, dt: number) {
    const { random, time } = this.host, { from, to } = STRETCHES[2];
    if (r.s < from + 0.5 || r.s > to - 0.3 || random() > TOPPLES * (1 + 2 * this.sway[r.lane]) * this.clumsy(r) * dt) return;
    const side = r.u > laneAt(r.lane) ? 1 : -1;
    if (random() > 0.5) return this.throw(r, side, 'bridge', 0.7, 0.5);
    // One hand on the ropes.
    this.set(r, 'cling', time + between(random, 1.4, 3));
    r.onBridge = side;
    r.u = laneAt(r.lane) + side * (BRIDGE.half + 0.35);
    r.y = bridgeY(r.s) - HANGS;
    r.v = r.w = r.air = r.rise = 0;
    this.scene('cling', [r], 60, `${r.c.name} is hanging on to the bridge`, 4);
  }

  // --- Bouncers -------------------------------------------------------------

  private takeOff(r: Racer, s: number) {
    r.s = s;
    r.y = DECK;
    r.far = Math.max(r.far, s);
    if (this.onTop[0][r.lane] >= FITS || this.host.random() > 0.2) return;
    r.top = 0;
    this.leap(r);
  }

  /** Over to bouncer number `r.top`, or to the platform behind the last one. */
  private leap(r: Racer) {
    const { random, time } = this.host, m = laneAt(r.lane), end = r.top >= BOUNCERS.at.length;
    if (!end) this.onTop[r.top][r.lane]++;
    r.from = { s: r.s, u: r.u, y: r.y };
    r.to = end ? { s: STRETCHES[3].to + between(random, 0.6, 1.4), u: r.u, y: DECK } : { s: BOUNCERS.at[r.top], u: m + between(random, -0.4, 0.4), y: BOUNCERS.top };
    r.high = 1.15;
    this.set(r, 'hop', time + LEAPS_FOR);
  }

  private hop(r: Racer) {
    const { random, time } = this.host;
    if (this.along(r) < 1) return;
    if (r.top >= BOUNCERS.at.length) {
      this.set(r, 'run');
      r.v = 2;
      return this.arrive(r);
    }
    if (random() < MISSES * this.clumsy(r)) return this.bounceOff(r);
    this.set(r, 'bounce', time + between(random, 0.35, 1.3));
    r.far = Math.max(r.far, r.s);
  }

  private balance(r: Racer, dt: number) {
    const { random, time } = this.host;
    // Up and down, less each time.
    const t = time - r.since;
    r.air = 0.42 * Math.abs(Math.sin(t * 6.5)) * Math.exp(-t * 1.2);
    if (random() < BOUNCES_OFF * this.clumsy(r) * dt) return this.bounceOff(r);
    if (time < r.until) return;
    if (r.top + 1 < BOUNCERS.at.length && this.onTop[r.top + 1][r.lane] >= FITS) return;
    r.top++;
    r.air = 0;
    this.leap(r);
  }

  /** A bouncer gives back everything it gets, and seldom in the right direction. */
  private bounceOff(r: Racer) {
    const { random } = this.host, mighty = random() < 0.2;
    this.throw(r, random() < 0.5 ? -1 : 1, 'bouncer', mighty ? 1.8 : between(random, 1, 1.35), mighty ? 5 : between(random, 1.8, 3.2), mighty ? 2 : 1, between(random, -1.6, 0.4));
    this.scene('flying', [r], this.flight(mighty, 74, 50), mighty ? `${r.c.name} was bounced right over a lane` : `${r.c.name} bounced the wrong way`, mighty ? 3 : 2.2);
  }

  // --- The slope ------------------------------------------------------------

  private climb(r: Racer, dt: number) {
    const { random } = this.host, { from, to } = STRETCHES[SLOPE];
    if (r.s >= FINISH) return this.ring(r);
    if (this.dodge(r)) return;
    if (r.s < from + 0.8 || r.s > to) return;
    const high = (r.s - from) / (to - from), { butter } = this;
    const slips = (WIPED + (BUTTERY - WIPED) * butter) * (0.65 + 0.7 * high) * this.clumsy(r);
    if (random() > slips * dt) return;
    this.slipDown(r, 1.2, null);
    if (high > 0.72) this.scene('so-close', [r], 80, `${r.c.name} was ${Math.max(1, Math.round(FINISH - r.s))} metres from the bell`, 3.5);
  }

  private slipDown(r: Racer, v: number, by: Racer | null) {
    const { time, random } = this.host;
    this.firstSlide ??= time;
    this.spill(r, by ? 'pile' : 'butter');
    this.set(r, 'slide');
    r.v = v;
    r.w = between(random, -0.7, 0.7);
    r.takes = 3;
  }

  /** Down on their belly, and everybody in the way comes along. */
  private slide(r: Racer, dt: number) {
    const { time, random } = this.host, { from } = STRETCHES[SLOPE];
    r.v = r.s > from ? Math.min(7.8, r.v + 5.5 * dt) : r.v - 9 * dt;
    r.s = Math.max(from - 7.3, r.s - Math.max(0, r.v) * dt);
    r.u = clamp(r.u + r.w * dt, -HALF + 0.5, HALF - 0.5);
    r.y = slopeY(r.s);
    if (r.takes > 0 && r.v > 2.5) for (const o of this.near(r)) {
      if (o.task !== 'run' || o.stage !== SLOPE || o.s < from || o.air > 0.5 || o.s > r.s || r.s - o.s > 0.9 || Math.abs(o.u - r.u) > 0.6) continue;
      r.takes--;
      if (random() > 0.45) { [o.rise, o.air] = [4.4, 0.01]; continue; }
      this.slipDown(o, r.v * 0.8, r);
      // No endless chains, or nobody in a big crowd would ever get to the top.
      o.takes = Math.max(0, r.takes - 1);
      this.scene('bowled', [o], 62, `${r.c.name} took ${o.c.name} along`, 2.6);
      break;
    }
    if (r.v > 0) return;
    r.v = r.w = 0;
    this.set(r, 'down', time + between(random, 0.1, 0.8));
  }

  /** Out of the way of the beach balls. True for whoever didn't make it. */
  private dodge(r: Racer): boolean {
    const { random, time } = this.host;
    for (const { b, s, u, speed } of this.ballSpots) {
      const ahead = s - r.s, side = r.u - u;
      if (ahead < -0.9 || ahead > 9 || Math.abs(side) > 1.7) continue;
      if (r.ball !== b.id) [r.ball, r.sees] = [b.id, random() > 0.42 * this.clumsy(r)];
      if (r.sees) r.w = clamp(r.w + Math.sign(side || 1) * 1.6, -3.4, 3.4);
      if (ahead > 1 || Math.abs(side) > 1.15 || r.air > 1.4) continue;
      this.hits.unshift({ id: r.c.id, at: time, by: 'ball' });
      this.slipDown(r, speed * 0.75, null);
      this.spills.butter--;
      this.spills.ball = (this.spills.ball ?? 0) + 1;
      r.w = Math.sign(side || 1) * between(random, 0.8, 2.4);
      [r.rise, r.air] = [between(random, 4.5, 6.5), 0.01];
      this.scene('bowled', [r], 70, `A beach ball got ${r.c.name}`, 2.6);
      return true;
    }
    return false;
  }

  /** What a flight is worth to the cameras. */
  private flight(mighty: boolean, long: number, short: number) {
    if (!mighty || this.host.time < this.nextFlight) return short;
    this.nextFlight = this.host.time + 13;
    return long;
  }

  // --- In the water ----------------------------------------------------------

  private spill(r: Racer, how: string) {
    r.tries++;
    r.falls++;
    this.spills[how] = (this.spills[how] ?? 0) + 1;
    if (this.hits.length > 10) this.hits.length = 10;
  }

  /** Off the lane and into the water. `over` is how many gaps further that is. */
  private throw(r: Racer, side: number, how: string, takes: number, high: number, over = 1, ahead = 0) {
    const { random, time } = this.host, k = nearestLane(r.u);
    this.spill(r, how);
    // Lane k has gap k to its west and gap k + 1 to its east.
    const gap = side < 0 ? k + 1 - over : k + over, { from, to } = STRETCHES[r.stage];
    // Past the last lane there is only the sea.
    const u = gap < 0 || gap > 7 ? gapAt(clamp(gap, 0, 7)) + side * 1.5 : gapAt(gap) + between(random, -0.4, 0.4);
    r.from = { s: r.s, u: r.u, y: r.y + r.air };
    r.to = { s: clamp(r.s + ahead + between(random, -0.6, 0.6), from + 0.9, to - 0.9), u, y: SWIM_Y };
    r.high = high;
    r.v = r.w = r.air = r.rise = 0;
    r.onBridge = 0;
    this.set(r, 'fly', time + takes);
    if (r.c.userId) this.host.tell(lineFor(r.c), [r.c], SAYS[how], { group: `gauntlet-${how}`, plural: SAYS_ALL[how] });
  }

  private swim(r: Racer, dt: number) {
    const { time, random } = this.host, { from } = STRETCHES[r.stage];
    r.y = Math.min(SWIM_Y, r.y + 1.3 * dt);
    // They need a moment to come up again.
    if (time - r.since < 0.7) return;
    const lane = nearestGap(r.u), out = gapAt(lane) + ((r.beat % 1) - 0.5) * 1.3, goal = { s: from + 0.35, u: out };
    // Out from between the bouncers first, and then along the gap.
    const beside = Math.abs(r.u - out) > 0.5 && STRETCHES[r.stage].id === 'bouncers' && r.s > from + 1;
    const ds = beside ? 0 : goal.s - r.s, du = goal.u - r.u, far = Math.hypot(ds, du), step = SWIMS * dt;
    r.v = far ? (ds / far) * SWIMS : 0;
    r.w = far ? (du / far) * SWIMS : 0;
    if (far > step) {
      r.s += (ds / far) * step;
      r.u += (du / far) * step;
      return;
    }
    r.u = goal.u;
    if (beside) return;
    r.s = goal.s;
    r.y = DECK - HANGS;
    r.v = r.w = 0;
    this.set(r, 'cling', time + between(random, 0.25, 0.8));
  }

  // --- At the top ------------------------------------------------------------

  private ring(r: Racer) {
    const { time } = this.host;
    r.place = this.home.push(r);
    r.far = FINISH + 1;
    r.air = r.rise = 0;
    this.set(r, 'home');
    this.wonAt ??= time;
    // The first has the bell to themselves. The others stand on either side of it.
    const k = r.place - 2, side = k % 2 ? 1 : -1;
    r.slot = r.place === 1 ? { s: BELL.s - 1.5, u: 0 } : { s: BELL.s - 1.2 + (Math.floor(k / 2) % 4) * 0.9, u: clamp(side * (2.6 + Math.floor(k / 8) * 1.1), -HALF + 1, HALF - 1) };
    if (r.place > 1) this.host.tell(lineFor(r.c) - 1, [r.c], `came ${ordinal(r.place)} on the gauntlet`);
  }

  private celebrate(r: Racer, dt: number) {
    const ds = r.slot.s - r.s, du = r.slot.u - r.u, far = Math.hypot(ds, du), v = Math.min(3.8, far / Math.max(dt, 0.01));
    if (far > 0.05) {
      r.s += (ds / far) * v * dt;
      r.u += (du / far) * v * dt;
    }
    [r.v, r.w] = far > 0.3 ? [(ds / far) * v, (du / far) * v] : [0, 0];
    r.y = slopeY(r.s);
  }

  // --- What there is to see --------------------------------------------------

  /** Puts somebody where they are on the course, in the right pose. */
  private show(r: Racer) {
    const { c, p } = r, { x, z } = inWorld(r.s, r.u), { time } = this.host;
    [c.x, c.y, c.z] = [x, r.y + r.air, z];
    const speed = Math.hypot(r.v, r.w), forward = Math.atan2(r.w, Math.max(r.v, 1.2));
    p.speed = 0;
    let look: [Pose, string];
    switch (r.task) {
      case 'line': look = [Math.sin(time * 0.9 + r.beat) > 0.7 ? 'cheer' : 'stand', 'at the start of the gauntlet']; break;
      case 'run': {
        const part = STRETCHES[r.stage], on = r.s > part.from - 0.4;
        c.heading = forward;
        if (speed < 0.45) look = [part.id === 'mallets' && on ? 'dodge' : 'stand', on ? `waiting for the right moment at ${part.name}` : `queueing for ${part.name}`];
        else {
          p.speed = speed;
          if (part.id === 'bridges' && on && r.s < part.to) look = [this.isTurning(r.lane) ? 'panic' : r.beat % 3 < 1.4 ? 'wobble' : 'walk', 'on a wobbly bridge'];
          else look = [part.id === 'mallets' && on && r.rash ? 'panic' : speed < 1.6 ? 'walk' : 'run', on ? `taking on ${part.name}` : `running for ${part.name}`];
        }
        if (look[0] === 'dodge') look[0] = 'egg-on';
        break;
      }
      case 'hop': c.heading = 0; look = ['leap', 'leaping from bouncer to bouncer']; break;
      case 'bounce': c.heading = 0; look = ['wobble', 'wobbling on a giant bouncer']; break;
      case 'fly': look = ['tumble', 'flying through the air']; break;
      case 'swim': c.heading = Math.atan2(r.w, r.v || -1); p.speed = speed; look = ['swim', 'swimming back to try again']; break;
      case 'cling': c.heading = r.onBridge ? -r.onBridge * (Math.PI / 2) : Math.PI; look = ['cling', r.onBridge ? 'hanging on to a bridge' : 'climbing out of the water']; break;
      case 'haul': look = ['haul-out', 'climbing back up']; break;
      case 'breath': look = ['hide', 'getting their breath back']; break;
      // Feet first or head first, but always down.
      case 'slide': c.heading = Math.PI + Math.atan2(-r.w, Math.max(1, r.v)); look = [r.air > 0.3 ? 'tumble' : 'slide', 'sliding down the butter slope']; break;
      case 'down': look = ['out-cold', 'flat on their face, covered in butter']; break;
      case 'rise': look = ['get-up', 'getting back up, covered in butter']; break;
      case 'home':
        c.heading = speed > 0.4 ? Math.atan2(r.w, r.v) : Math.PI;
        p.speed = speed;
        look = speed > 0.4 ? ['run', 'at the top'] : ['cheer', r.place === 1 ? 'at the bell' : 'cheering at the top'];
    }
    [p.pose, p.doing] = look;
  }

  private scene(kind: string, who: Racer[], score: number, caption: string, seconds: number, title?: GameSpot['title']) {
    // In a crowd only the best of them are worth keeping.
    if (this.scenes.length > 60 && !who[0].c.userId && score < 70) return;
    this.scenes.push({ spot: { kind, subjects: who.map((r) => r.c.id), score: score + (who[0].c.userId ? 8 : 0), caption, title }, until: this.host.time + seconds });
  }

  private look() {
    const { time } = this.host, { order, home } = this;
    this.scenes = this.scenes.filter((s) => s.until > time);
    if (this.part !== 'race' || this.result) { this.spots = []; return; }
    const spots = this.scenes.map((s) => s.spot);
    const add = (kind: string, subjects: Racer[], score: number, caption: string, title?: GameSpot['title']) => spots.push({ kind, subjects: subjects.map((r) => r.c.id), score, caption, title });
    if (home.length) add('bell', [home[0]], 97, `${home[0].c.name} rang the bell`);
    // Whoever is about to do it.
    const climbing = order.filter((r) => r.stage === SLOPE && r.task === 'run' && r.s > 86).sort((a, b) => b.s - a.s);
    const [best, second] = climbing;
    if (best && best.s > 92) add('top', second && best.s - second.s < 4 ? [best, second] : [best], 78 + (best.s - 92) * 2, second && best.s - second.s < 4 ? `${best.c.name} or ${second.c.name}?` : `${best.c.name} is ${Math.max(1, Math.round(FINISH - best.s))} metres from the bell`);
    // Every stretch with a crowd on it is worth a look. Whoever leads there is the one it is about.
    STRETCHES.forEach(({ id, name }, i) => {
      const there = this.racers.filter((r) => r.stage === i && (r.task === 'run' || r.task === 'bounce' || r.task === 'hop') && r.s > STRETCHES[i].from - 2);
      if (!there.length) return;
      const star = there.reduce((a, b) => (worth(b) > worth(a) ? b : a)), others = there.length - 1;
      add(id, [star], 38 + Math.min(14, there.length) + i * 2, others ? `${star.c.name} and ${others.toLocaleString('en')} ${others === 1 ? 'other' : 'others'} are at ${name}` : `${star.c.name} is at ${name}`);
    });
    const comeback = order.find((r) => r.task === 'run' && r.was - r.rank > Math.max(3, this.racers.length * 0.15) && r.rank < this.racers.length * 0.25);
    if (comeback) add('climber', [comeback], 54, `${comeback.c.name} was ${ordinal(comeback.was + 1)}, and is ${ordinal(comeback.rank + 1)} now`);
    this.spots = spots.sort((a, b) => b.score - a.score).slice(0, 14);
  }

  private finish() {
    const [first] = this.order;
    this.result = {
      places: this.order.map((r) => [r.c]),
      won: this.home.length ? 'was first through the gauntlet' : 'got furthest on the gauntlet', note: this.home.length ? 'First to ring the bell' : 'Nobody got any further',
    };
    if (!this.home.length) this.ring(first);
    this.nextBall = Infinity;
    for (const r of this.racers) {
      this.host.gain(r.c, 'Toughness', 1 + Math.min(6, r.falls) * 0.2);
      this.host.gain(r.c, 'Running', 1);
    }
  }

  board(): GameBoard {
    const { order, home, host: { time } } = this, [first] = order;
    const running = time > this.goAt, wet = this.racers.reduce((n, r) => n + Number(r.task === 'swim' || r.task === 'fly' || r.task === 'cling'), 0);
    const where = (r: Racer) => r.place !== null ? 'at the bell'
      : r.task === 'swim' || r.task === 'fly' ? 'in the water' : r.task === 'cling' || r.task === 'haul' || r.task === 'breath' ? 'climbing out'
        : r.task === 'slide' || r.task === 'down' || r.task === 'rise' ? 'sliding back' : SHORT[r.stage];
    return {
      name: 'The gauntlet',
      value: home.length ? (this.result ? 'Over' : 'Ding!') : running ? `${Math.max(1, Math.round(FINISH - Math.max(0, first.far)))} m` : this.racers.length.toLocaleString('en'),
      note: home.length ? `${home[0].c.name} rang the bell` : running ? `${wet.toLocaleString('en')} in the water` : 'First to ring the bell wins',
      until: home.length ? '' : running ? 'to the bell' : 'runners',
      blocks: running ? [{
        heading: home.length ? 'At the top' : 'Got furthest',
        rows: order.slice(0, 7).map((r, i) => ({ rank: `${i + 1}`, name: r.c.name, player: r.c.userId !== null, text: where(r) })),
      }] : [],
    };
  }

  facts(): GauntletFacts {
    const { order } = this;
    return {
      players: this.entered, wakesAt: this.wakesAt, goAt: this.goAt, sway: this.sway.map((s) => +s.toFixed(2)), flips: this.flips.map((f) => (f === null ? null : +f.toFixed(2))),
      balls: this.balls, butter: +this.butter.toFixed(2), front: order.slice(0, 3).map((r) => r.c.id), lead: +order[0].far.toFixed(1), wonAt: this.wonAt, hits: this.hits.slice(0, 10),
    };
  }
}

/** Where the bell hangs. */
export const BELL = { s: 105.5 };
const SAYS: Record<string, string> = { mallet: 'was knocked into the bay by a mallet', fish: 'was slapped into the bay by a fish', bridge: 'fell off a wobbly bridge', bouncer: 'was bounced into the bay' };
const SAYS_ALL: Record<string, string> = { mallet: 'were knocked into the bay by mallets', fish: 'were slapped into the bay by fish', bridge: 'fell off a wobbly bridge', bouncer: 'were bounced into the bay' };
const SHORT = ['at the mallets', 'at the fish', 'on the bridges', 'on the bouncers', 'on the slope'];
const worth = (r: Racer) => r.s + (r.c.userId ? 6 : 0) + (r.rash ? 3 : 0);
const cellOf = (s: number, u: number) => Math.floor(s) * 128 + Math.floor(u) + 64;
