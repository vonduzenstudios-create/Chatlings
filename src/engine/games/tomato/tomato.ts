import type { GameBoard } from '../../../shared';
import { Ground, type Point } from '../../brawl/ground';
import { between, pick } from '../../sim/rng';
import type { World } from '../../sim/world';
import { FIGHT_IN, WORDS, type FightKind, type FightWords } from './kinds';
import { lineFor, type Climax, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import {
  angleOf, ARRIVES, at, blocked, Field, FOUNT, fromMiddle, GIANT, giantAt, HEAP, heapOf, makeGiant, POURS, turnTo, washedTo, YARD,
  type Giant, type Lorry, type TomatoFacts,
} from './yard';

/**
 * The tomato fight, which is a water balloon fight in summer and a snowball fight in winter: see kinds.ts. Two lorries tip
 * a mountain of tomatoes each into the town square, and everybody throws at everybody.
 * The third splat puts somebody out, but they go on throwing from where they sit. The last one standing wins.
 */

/** `slump` sits in the pulp, `lob` throws from there. `scoop` picks tomatoes up, and `scrub` is a bath in the fountain. */
export type TomatoPose = 'slump' | 'lob' | 'scoop' | 'scrub';

export type TomatoPart = 'lorries' | 'grab' | 'fight' | 'empty' | 'refill' | 'giant' | 'duel';

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

// --- How long everything takes, in seconds ---------------------------------

const LOOKS_AT_LORRIES = 0.8;
const GRABS = 4;
/** From the first throw to the last two, however many play. */
const lasts = (players: number) => 92 + 14 * Math.log10(players);
/** At these shares of it, the tomatoes run out, and the giant one comes. If only a few are left before that, it comes sooner. */
const EMPTY_AT = 0.3, GIANT_AT = 0.62;
const STAYS_EMPTY = 4.5;
/** With this many left or fewer, neither happens any more. */
const TOO_FEW = 4;

// --- Splats ----------------------------------------------------------------

/** This many put somebody out. */
export const LIVES = 3;
/** How much of somebody is red, wet or white after so many splats. Whoever is still in it can be told from those who are out. */
const REDNESS = [0, 0.34, 0.6, 1];
/**
 * How many splats everybody left should still be able to take, all together, `u` being the share of the time that has passed.
 * While there are more, throws hit more often, and while there are fewer, less often. That is what makes a round as long with
 * ten people as with a thousand.
 */
const livesAt = (players: number, u: number) => Math.max(1.5, LIVES * players * clamp(1 - u) ** (1.1 + 0.36 * Math.log10(players)));
const HITS = { usual: 0.27, least: 0.05, most: 0.75 };
/** Nobody is out before this many seconds have passed. */
const SPARED = 12;
/** A throw that misses may still get somebody next to them. */
const STRAY = 0.12;
/** Whoever is out throws too, but not nearly as well, and all of them together less often than the ones who are in. */
const SITTING = { share: 0.35, aim: 0.55, every: [7, 18] as [number, number] };
/**
 * In a crowd, whoever is out soon goes to sit at the edge of the square, so that the middle belongs to those who are still in it.
 * With fewer people than this there is room for everybody, and they stay where they fell.
 */
const CROWD = 50, RESTS: [number, number] = [2.5, 7];
/** Quick feet help a little. It has to be very little, because it counts for every single throw. */
const NIMBLE = 0.12;

// --- What people do ----------------------------------------------------------

/** The arm needs this long before a tomato leaves the hand. */
const WINDS_UP = 0.55, THROW = 1.15;
const LOB = { leaves: 0.42, takes: 0.95 };
const FLIES = 15;
const REACH: [number, number] = [2.4, 13];
const RUN = 3.7;
const REELS = 0.55, SCOOPS = 1.15, DOWN = 1.5, GETS_UP = 2.4;
const HOLDS: [number, number] = [2, 5];
const SLIPS = { dry: 0.02, soaked: 0.09 };
/** Out of all who are in, as long as there are enough of them, this share has an umbrella. It takes a few tomatoes, and then it has had enough. */
const UMBRELLAS = { share: 0.035, takes: [3, 6] as [number, number], every: 9 };
/** A bath in the fountain takes one splat off again, once for each person. Only so many get one. */
const BATHS = { chance: 0.16, near: 11, share: 0.1, until: 0.82, leaps: 0.8, scrubs: 2.3 };
/** Everybody goes for one person for a while. */
const GANG = { every: [13, 22] as [number, number], lasts: 4.5, within: 12 };
/** The last two run round the step of the fountain, stop, throw, and run on. */
const DUEL = { runs: 3, stops: 3.1, hits: 0.36, tired: 3 };
/** Seconds after the fountain goes up that the sun has dried everybody, in summer. They are still cheering then. */
const DRIES = 5.2;

type Mode =
  | 'wait' | 'stand' | 'run' | 'scoop' | 'throw' | 'reel' | 'dodge' | 'down' | 'rise' | 'duck'
  /** Into the fountain, in it, and out again. */
  | 'leap-in' | 'scrub' | 'leap-out'
  | 'out' | 'lob' | 'off' | 'duel';

interface Thrower {
  p: Player;
  mode: Mode;
  since: number;
  until: number;
  splats: number;
  ammo: number;
  way: Point[];
  goal: 'heap' | 'spot' | 'water' | 'step';
  speed: number;
  from: Point & { y: number };
  to: Point & { y: number };
  /** Whoever got them last, and when. */
  foe: Thrower | null;
  hits: number;
  /** What their umbrella can still take. */
  umbrella: number;
  bathed: boolean;
  /** That bath has taken its splat off. */
  rinsed: boolean;
  /** 0 to 1. */
  nimble: number;
  /** Next time that they throw something from where they sit. */
  lobsAt: number;
  /** When they get up and go to sit at the side. */
  goesAt: number;
  /** The giant tomato has been over them. */
  flat: boolean;
  /** Their angle on the step of the fountain in the duel. */
  angle: number;
}

/** On its way. Whether it hits has been decided already, so that the picture and the rules agree. */
interface Flying { by: Thrower; to: Thrower | null; x: number; z: number; lands: number }

const COUNT = new Intl.NumberFormat('en');
const ORDINALS = new Intl.PluralRules('en', { type: 'ordinal' });
const ENDINGS: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
const ordinal = (n: number) => `${COUNT.format(n)}${ENDINGS[ORDINALS.select(n)]}`;
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const share = (skill: number) => skill / (skill + 400);

export class TomatoFight implements Game {
  part: TomatoPart = 'lorries';
  partAt: number;
  spots: GameSpot[] = [];
  result: GameResult | null = null;
  readonly kind: FightKind;
  readonly field: Field;
  private readonly words: FightWords;
  private all: Thrower[] = [];
  private byId = new Map<number, Thrower>();
  /** Everybody who is still in it. */
  private fresh: Thrower[] = [];
  /** In the order they went out. */
  private outs: Thrower[] = [];
  private lorries: Lorry[];
  /** How many have gone to sit at the side. */
  private aside = 0;
  private giant: Giant | null = null;
  private burstAt = Infinity;
  /** The page goes on needing it for a while after it has burst, to draw the mess. */
  private lastGiant: Giant | null = null;
  /** The first throw. */
  private from: number | null = null;
  private readonly startsAt: number;
  private flying: Flying[] = [];
  private refilled = false;
  private gianted = false;
  private refilledAt = Infinity;
  private buried = false;
  private baths = 0;
  private umbrellasAt: number;
  private gang: { on: Thrower; until: number } | null = null;
  private gangsAt = Infinity;
  private splatted = 0;
  private wonAt: number | null = null;
  private washAt: number | null = null;
  private duel: { began: number; ready: boolean; phase: 'run' | 'stop'; until: number; round: number; turns: [number, number]; throwsAt: [number, number][] } | null = null;
  private hold: TomatoFacts['hold'] = { x: YARD.x, z: YARD.z, r: 14 };
  private looksAt = 0;
  private scenes: { spot: GameSpot; until: number }[] = [];
  private atHeap: Record<string, number> = {};

  constructor(private host: GameHost, players: Player[]) {
    const { time } = host;
    this.partAt = time;
    this.kind = FIGHT_IN[host.season];
    this.words = WORDS[this.kind];
    this.field = fieldOf(host);
    this.startsAt = time + LOOKS_AT_LORRIES + ARRIVES;
    // Not quite at once, so that both can be seen.
    this.lorries = [{ side: -1, at: this.startsAt, load: 'tomatoes' }, { side: 1, at: this.startsAt + 0.7, load: 'tomatoes' }];
    this.umbrellasAt = this.startsAt + 9;
    for (const p of players) this.add(p);
  }

  get left() { return this.fresh.length; }

  /** The last three, and then the last two on the step of the fountain. */
  get climax(): Climax | null {
    return (this.part === 'duel' || (this.part === 'fight' && this.fresh.length <= 3)) && !this.result ? { ids: this.fresh.map((t) => t.p.c.id), within: 1 } : null;
  }

  splatsOn(id: number) { return this.byId.get(id)?.splats ?? 0; }

  add(p: Player) {
    const { host } = this;
    const t: Thrower = {
      p, mode: 'wait', since: host.time, until: 0, splats: 0, ammo: 0, way: [], goal: 'spot', speed: 0, from: { ...p.meet }, to: { ...p.meet }, foe: null, hits: 0, umbrella: 0, bathed: false, rinsed: false,
      nimble: share(Math.max(host.skill(p.c, 'Running'), host.skill(p.c, 'Stealth'))), lobsAt: 0, goesAt: Infinity, flat: false, angle: 0,
    };
    p.held = null;
    p.stain = 0;
    p.doing = `waiting for the ${this.words.things}`;
    this.all.push(t);
    this.fresh.push(t);
    this.byId.set(p.c.id, t);
  }

  // --- The pace ---------------------------------------------------------------

  /** 0 at the first throw, 1 when only two should be left. */
  private get progress() { return this.from === null ? 0 : (this.host.time - this.from) / lasts(this.all.length); }

  private chance = HITS.usual;
  private pace() {
    let lives = 0;
    for (const t of this.fresh) lives += LIVES - t.splats;
    this.chance = clamp(HITS.usual * (lives / livesAt(this.all.length, this.progress)) ** 1.8, HITS.least, HITS.most);
  }

  /** In the middle of something that everybody should see, so nobody is to win meanwhile. */
  private get busy() { return this.part === 'refill' || this.part === 'giant'; }

  /** How much there is to throw. It drops until the lorry comes back, and then again until the end. */
  private get supply() {
    const u = this.progress, since = this.refilledAt;
    if (this.from === null) return 1;
    if (this.host.time < since) return clamp(1 - u / EMPTY_AT, 0.03);
    return clamp(1 - (this.host.time - since) / (lasts(this.all.length) * 0.62), 0.14);
  }

  // --- What everybody is up to ------------------------------------------------

  private act(t: Thrower, pose: Player['pose'], doing: string) {
    t.p.pose = pose;
    t.p.doing = doing;
  }

  private set(t: Thrower, mode: Mode, until = Infinity) {
    t.mode = mode;
    t.since = this.host.time;
    t.until = until;
    t.p.speed = 0;
  }

  private stand(t: Thrower, seconds = between(this.host.random, 0.3, 1.5)) {
    this.set(t, 'stand', this.host.time + seconds);
    this.act(t, t.umbrella ? 'stand' : 'guard', t.umbrella ? `under an umbrella in the ${this.words.fight}` : `in the ${this.words.fight}`);
  }

  private runTo(t: Thrower, to: Point, goal: Thrower['goal'], speed = RUN * between(this.host.random, 0.85, 1.15)) {
    this.set(t, 'run');
    t.way = this.field.route(t.p.c, to);
    t.goal = goal;
    t.speed = speed;
    this.act(t, 'run', goal === 'heap' ? `running for more ${this.words.things}` : goal === 'water' ? this.words.bath.dash : `in the ${this.words.fight}`);
  }

  /** Somewhere they can go in a straight line. */
  private elsewhere(t: Thrower, least = 2.5, most = 7): Point | null {
    const { random } = this.host, { c } = t.p;
    for (let k = 0; k < 7; k++) {
      const q = pick(random, this.field.places), d = gap(q, c);
      if (d > least && d < most && this.field.clear(c, q)) return q;
    }
    return null;
  }

  private fetch(t: Thrower) {
    const { random } = this.host, { c } = t.p;
    const side = c.x < YARD.x ? -1 : 1, heap = heapOf(side), far = gap(c, heap);
    const eager = this.part === 'grab' || this.part === 'refill';
    // Only so many fit round a heap. The others pick up what has rolled all over the square.
    if (this.supply > 0.12 && far < (eager ? 18 : 9) && (this.atHeap[side] ?? 0) < 34) {
      for (let k = 0; k < 5; k++) {
        const a = random() * Math.PI * 2, d = HEAP.r * (0.75 + 0.35 * this.supply) + random() * 0.9, q = { x: heap.x + Math.sin(a) * d, z: heap.z + Math.cos(a) * d };
        if (!this.field.free(q)) continue;
        if (gap(c, q) < 1) break;
        this.atHeap[side] = (this.atHeap[side] ?? 0) + 1;
        return this.runTo(t, q, 'heap');
      }
    }
    const q = far > HEAP.r + 1.6 && random() < 0.5 ? this.elsewhere(t, 1.2, 4) : null;
    if (q) return this.runTo(t, q, 'heap');
    this.scoop(t);
  }

  private scoop(t: Thrower) {
    const { random, time } = this.host, short = this.part === 'empty';
    this.set(t, 'scoop', time + SCOOPS * between(random, 0.8, 1.3) * (short ? 1.8 : 1));
    this.act(t, 'scoop', short ? `looking for ${this.words.lastOne}` : `picking up ${this.words.things}`);
  }

  /** What to do next. */
  private think(t: Thrower) {
    const { host, part } = this, { random, time } = host, { c } = t.p;
    if (part === 'lorries') return;
    if (this.result) return this.act(t, 'cheer', this.fresh[0] === t ? `${this.words.best} one left` : 'cheering');
    if (part === 'refill' && random() < 0.75 && t.goal !== 'heap') {
      // Everybody wants to be the first there.
      const heap = heapOf(this.lorries[this.lorries.length - 1].side), a = random() * Math.PI * 2, d = 0.6 + 3.4 * Math.sqrt(random()) * Math.min(2, 1 + this.left / 400);
      const q = { x: heap.x + Math.sin(a) * d, z: heap.z + Math.cos(a) * d };
      if (this.field.free(q)) return this.runTo(t, q, 'heap', RUN * 1.25);
    }
    if (t.umbrella) {
      const q = random() < 0.5 ? this.elsewhere(t, 1.5, 5) : null;
      return q ? this.runTo(t, q, 'spot', 1.6) : this.stand(t);
    }
    if (!t.ammo) return this.fetch(t);
    if (t.splats === LIVES - 1 && !t.bathed && !this.busy && this.progress < BATHS.until && this.left > TOO_FEW && this.baths < Math.max(2, this.all.length * BATHS.share)
      && fromMiddle(c) < BATHS.near && random() < BATHS.chance) {
      const a = angleOf(c), edge = at(a, FOUNT.edge + 0.15);
      if (this.field.clear(c, edge)) {
        t.bathed = true;
        this.baths++;
        this.runTo(t, edge, 'water', RUN * 1.3);
        return this.scene('dash', [t], 68, `${c.name} is ${this.words.bath.dash}`, 4);
      }
    }
    if (random() < 0.24) {
      const q = this.elsewhere(t);
      if (q) return this.runTo(t, q, 'spot');
    }
    if (random() < 0.07) {
      this.set(t, 'duck', time + between(random, 0.7, 1.7));
      return this.act(t, 'hide', 'keeping their head down');
    }
    const target = this.choose(t);
    if (target) return this.throwAt(t, target);
    // Nobody in reach: go and find somebody.
    const near = this.nearest(t);
    if (!near) return this.stand(t);
    const a = Math.atan2(c.x - near.p.c.x, c.z - near.p.c.z) + between(random, -0.5, 0.5), q = { x: near.p.c.x + Math.sin(a) * 7, z: near.p.c.z + Math.cos(a) * 7 };
    this.runTo(t, this.field.free(q) ? q : (this.elsewhere(t, 3, 12) ?? near.p.c), 'spot');
  }

  private nearest(t: Thrower): Thrower | null {
    let best: Thrower | null = null, bestD = Infinity;
    for (const o of this.fresh) { const d = o === t ? Infinity : gap(o.p.c, t.p.c); if (d < bestD) [best, bestD] = [o, d]; }
    return best;
  }

  private inReach(t: Thrower, o: Thrower, most = REACH[1]) {
    const d = gap(t.p.c, o.p.c);
    return o !== t && o.p.task === 'playing' && d > REACH[0] && d < most && !blocked(t.p.c, o.p.c);
  }

  private choose(t: Thrower): Thrower | null {
    const { random } = this.host, { gang, fresh } = this;
    if (gang && gang.on !== t && gang.on.splats < LIVES && random() < 0.8 && this.inReach(t, gang.on, GANG.within)) return gang.on;
    if (t.foe && t.foe.splats < LIVES && random() < 0.4 && this.inReach(t, t.foe)) return t.foe;
    let best: Thrower | null = null, worth = -Infinity;
    // In a large crowd a few looks around are enough.
    const looks = Math.min(fresh.length, 14);
    for (let k = 0; k < looks; k++) {
      const o = fresh.length <= looks ? fresh[k] : pick(random, fresh);
      if (!this.inReach(t, o)) continue;
      const w = random() * 5 - gap(t.p.c, o.p.c) * 0.3;
      if (w > worth) [best, worth] = [o, w];
    }
    return best;
  }

  // --- Throwing ----------------------------------------------------------------

  private throwAt(t: Thrower, target: Thrower) {
    const { random, time } = this.host;
    t.ammo--;
    this.set(t, 'throw', time + THROW);
    this.act(t, 'throw', `throwing ${this.words.things}`);
    const far = gap(t.p.c, target.p.c);
    const chance = this.chance * (1.2 - far / 32) * (1 - NIMBLE * target.nimble) * (target.mode === 'duck' ? 0.6 : 1);
    this.launch(t, target, WINDS_UP, random() < chance);
  }

  /** `after` is how long the arm takes. */
  private launch(t: Thrower, target: Thrower, after: number, hits: boolean) {
    const { random, time } = this.host, { c } = t.p, o = target.p.c;
    c.heading = Math.atan2(o.x - c.x, o.z - c.z);
    const far = gap(c, o), leaves = time + after, lands = leaves + clamp(far / FLIES, 0.24, 1.1);
    let to: Thrower | null = hits ? target : null, x = o.x, z = o.z;
    if (!hits) {
      const a = c.heading + between(random, -0.16, 0.16), d = far + between(random, 0.2, 3.4);
      [x, z] = [c.x + Math.sin(a) * d, c.z + Math.cos(a) * d];
      // Sometimes it gets whoever stands behind them.
      if (this.left > 8 && random() < STRAY) to = this.fresh.find((q) => q !== t && q !== target && Math.abs(q.p.c.x - x) < 1.2 && Math.abs(q.p.c.z - z) < 1.2) ?? null;
      if (target.mode === 'stand' && random() < 0.45 && !target.umbrella) this.dodge(target, lands);
    }
    t.p.shot = { missile: 'tomato', at: leaves, lands, x, y: this.floorAt(x, z), z, hits: to ? to.p.c.id : null };
    this.flying.push({ by: t, to, x, z, lands });
    if (to && this.left < 60 && gap(c, to.p.c) > 3.4) this.scene('throw', [t, to], 42 + to.splats * 4, `${c.name} is aiming at ${to.p.c.name}`, 2.4);
  }

  /** Whatever flies too far ends up on the ground, in the water or on the monument. */
  private floorAt(x: number, z: number) {
    const r = fromMiddle({ x, z });
    return r < 2.8 ? YARD.y + 2.6 : r < FOUNT.wall ? FOUNT.surface : r < 6.6 ? FOUNT.stepY : YARD.y;
  }

  private dodge(t: Thrower, lands: number) {
    const { random } = this.host, { c } = t.p, a = c.heading + (random() < 0.5 ? 1 : -1) * between(random, 1.2, 1.9);
    const to = { x: c.x + Math.sin(a) * 1.7, z: c.z + Math.cos(a) * 1.7 };
    if (!this.field.clear(c, to) || random() < 0.35) {
      this.set(t, 'duck', lands + 0.25);
      return this.act(t, 'hide', 'keeping their head down');
    }
    c.heading = a;
    this.set(t, 'dodge', this.host.time + 0.8);
    [t.from, t.to] = [{ x: c.x, y: c.y, z: c.z }, { ...to, y: c.y }];
    this.act(t, 'dodge', `dodging ${this.words.things}`);
  }

  private land() {
    const { time } = this.host;
    const due = this.flying.filter((f) => f.lands <= time);
    if (!due.length) return;
    this.flying = this.flying.filter((f) => f.lands > time);
    for (const f of due) {
      this.splatted++;
      if (f.to) this.splat(f.to, f.by);
    }
  }

  /** One more splat on somebody. `floors` knocks them over as well. */
  private splat(t: Thrower, by: Thrower | null, floors = false) {
    const { host } = this, { c } = t.p;
    if (t.splats >= LIVES || this.result || t.p.task !== 'playing') return;
    // The water takes care of it.
    if (t.mode === 'scrub' || t.mode === 'leap-in' || t.mode === 'leap-out') return;
    if (t.umbrella && by) {
      if (--t.umbrella) return;
      t.p.held = null;
      this.scene('umbrella', [t], 62, `${c.name}'s umbrella has had enough`, 3.5);
      return this.stand(t, 1);
    }
    const last = t.splats === LIVES - 1;
    // Everybody gets to throw a few first, and the last few stay in for as long as something big is going on.
    if (last && ((this.busy && this.left <= 3) || this.left < 2 || this.from === null || host.time < this.from + SPARED)) return;
    t.splats++;
    t.p.stain = REDNESS[t.splats];
    if (by) {
      const back = by.foe === t && by.splats < LIVES;
      by.hits++;
      host.gain(by.p.c, 'Weapons', 0.12);
      if (back && t.p.c.userId) this.scene('revenge', [t, by], 60, `${by.p.c.name} got ${c.name} back`, 3);
      t.foe = by;
    }
    if (last) return this.knockOut(t, by);
    if (this.left < 80 || c.userId) this.scene('splat', [t], 40 + t.splats * 6, by ? `${by.p.c.name} got ${c.name}` : `${c.name} is ${this.words.hitLook}`, 2.6);
    if (t.mode === 'duel') {
      t.until = host.time + REELS;
      return this.act(t, 'hit', this.words.hitLook);
    }
    if (floors) return this.floor(t);
    this.set(t, 'reel', host.time + REELS);
    this.act(t, 'hit', this.words.hitLook);
  }

  /** Flat on their back. They get up again if they are still in it. */
  private floor(t: Thrower) {
    this.set(t, 'down', this.host.time + DOWN);
    this.act(t, 'floored', `flat on their back ${this.words.onGround}`);
  }

  private knockOut(t: Thrower, by: Thrower | null) {
    const { host } = this, { c } = t.p, place = this.left, inDuel = this.part === 'duel';
    this.fresh.splice(this.fresh.indexOf(t), 1);
    this.outs.push(t);
    t.umbrella = 0;
    t.p.held = null;
    host.gain(c, 'Toughness', 1.5);
    if (place <= 3 && this.all.length > 6) host.tell(lineFor(c) - 1, [c], `came ${ordinal(place)} in the ${this.words.fight}`);
    else if (by && by.p.c !== c) host.tell(lineFor(c), [by.p.c], `knocked ${c.name} out of the ${this.words.fight}`, { group: 'tomato-out', plural: `are knocking people out of the ${this.words.fight}` });
    if (c.userId || place < 24) this.scene('out', [t], 50 + (place < 10 ? 8 : 0), `${c.name} is out and came ${ordinal(place)}`, 3.5);
    this.set(t, 'out', host.time + DOWN);
    this.act(t, 'floored', this.words.outLook);
    t.lobsAt = host.time + between(host.random, ...SITTING.every);
    if (!inDuel && this.all.length > CROWD) t.goesAt = host.time + DOWN + between(host.random, ...RESTS);
    if (inDuel) {
      // Backwards into the soup.
      this.stay(t);
      t.to = { ...at(angleOf(c), FOUNT.water - 0.1), y: FOUNT.waterY };
    } else this.stay(t);
    if (this.left === 1) this.win(this.fresh[0]);
  }

  private win(t: Thrower) {
    const best = [...this.all].sort((a, b) => b.hits - a.hits)[0];
    this.result = {
      places: [t, ...[...this.outs].reverse()].map((o) => [o.p.c]),
      won: `won the ${this.words.fight}`, note: t.splats ? `${capital(this.words.best)} one left` : `Not a single ${this.words.hit[0]}`,
    };
    if (best.hits > 2) this.host.tell(lineFor(best.p.c), [best.p.c], `hit the most people in the ${this.words.fight}, ${best.hits} of them`);
    this.gang = null;
    this.wonAt = this.host.time;
    this.washAt = this.wonAt + 3.6;
    if (t.mode !== 'duel') this.stand(t, 0);
  }

  // --- Moving everybody -----------------------------------------------------------

  /** One step along their way. True once they are there. */
  private go(t: Thrower, dt: number): boolean {
    const { c } = t.p;
    let left = t.speed * dt;
    t.p.speed = t.speed;
    while (t.way.length) {
      const [to] = t.way, dx = to.x - c.x, dz = to.z - c.z, far = Math.hypot(dx, dz);
      if (far > left) {
        this.host.put(t.p, c.x + (dx / far) * left, YARD.y, c.z + (dz / far) * left, Math.atan2(dx, dz));
        return false;
      }
      this.host.put(t.p, to.x, YARD.y, to.z);
      left -= far;
      t.way.shift();
    }
    return true;
  }

  /** Where they are now is where they stay. */
  private stay(t: Thrower) {
    const { x, y, z } = t.p.c;
    [t.from, t.to] = [{ x, y, z }, { x, y, z }];
  }

  /** Between `from` and `to`, `height` metres up in the middle. */
  private hop(t: Thrower, u: number, height: number) {
    const k = clamp(u), { from, to } = t;
    this.host.put(t.p, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k + 4 * k * (1 - k) * height, from.z + (to.z - from.z) * k);
  }

  private leap(t: Thrower, mode: 'leap-in' | 'leap-out', to: Point, y: number, doing: string) {
    const { c } = t.p;
    this.set(t, mode, this.host.time + BATHS.leaps);
    [t.from, t.to] = [{ x: c.x, y: c.y, z: c.z }, { ...to, y }];
    c.heading = Math.atan2(to.x - c.x, to.z - c.z);
    this.act(t, 'leap', doing);
  }

  private move(t: Thrower, dt: number) {
    const { host } = this, { time, random } = host, { p } = t, { c } = p, age = time - t.since;
    switch (t.mode) {
      case 'wait':
        if (this.part !== 'lorries') return this.fetch(t);
        // Whoever was still on the way when the countdown ended.
        if (gap(c, p.meet) > 0.6 && !t.way.length) t.way = [p.meet];
        if (t.way.length) {
          t.speed = RUN;
          p.pose = 'run';
          if (this.go(t, dt)) p.speed = 0;
          return;
        }
        p.pose = Math.sin(time * 1.4 + c.id * 2.4) > 0.55 ? 'cheer' : 'stand';
        return;
      case 'stand': case 'duck':
        if (time >= t.until) this.think(t);
        return;
      case 'run': {
        if (!this.go(t, dt)) {
          if (random() < dt * (SLIPS.dry + SLIPS.soaked * clamp(this.progress * 1.6)) * (t.umbrella ? 0 : 1)) {
            this.floor(t);
            if (this.left < 150 || c.userId) this.scene('slip', [t], 50, `${c.name} ${this.words.slipped}`, 3);
          }
          return;
        }
        p.speed = 0;
        const { goal } = t;
        t.goal = 'spot';
        if (goal === 'water') return this.leap(t, 'leap-in', at(angleOf(c), FOUNT.water), FOUNT.waterY, 'jumping into the fountain');
        if (goal === 'heap') return this.scoop(t);
        return this.stand(t, between(random, 0.1, 0.7));
      }
      case 'scoop':
        if (time < t.until) return;
        t.ammo = Math.round(between(random, ...HOLDS));
        // Hardly anything left to throw.
        if (this.part === 'empty') t.ammo = random() < 0.4 ? 1 : 0;
        return this.stand(t, between(random, 0, 0.5));
      case 'throw':
        if (time >= t.until) this.stand(t, between(random, 0, 1.3));
        return;
      case 'reel':
        if (time >= t.until) this.stand(t, between(random, 0.1, 0.6));
        return;
      case 'dodge':
        this.hop(t, age / 0.7, 0);
        if (time >= t.until) this.stand(t, 0.2);
        return;
      case 'down':
        if (time < t.until) return;
        this.set(t, 'rise', time + GETS_UP);
        return this.act(t, 'get-up', 'getting up again');
      case 'rise':
        if (time >= t.until) { t.flat = false; this.stand(t, 0.2); }
        return;
      case 'leap-in':
        this.hop(t, age / BATHS.leaps, 0.95);
        if (time < t.until) return;
        this.set(t, 'scrub', time + BATHS.scrubs);
        this.act(t, 'scrub', this.words.bath.doing);
        return this.scene('bath', [t], 72, `${c.name} ${this.words.bath.caption}`, 4);
      case 'scrub':
        if (!t.rinsed && age > BATHS.scrubs * 0.6) {
          t.rinsed = true;
          t.splats--;
          // Nobody comes out of a fountain any drier.
          if (this.kind !== 'balloon') p.stain = REDNESS[t.splats];
          host.tell(lineFor(c), [c], this.words.bath.news, { group: 'tomato-bath', plural: this.words.bath.newsOfMany });
        }
        if (time < t.until) return;
        return this.leap(t, 'leap-out', at(angleOf(c), FOUNT.edge + 0.15), YARD.y, `back in the ${this.words.fight}`);
      case 'leap-out':
        this.hop(t, age / BATHS.leaps, 1);
        if (time < t.until) return;
        t.ammo = 0;
        return this.stand(t, 0.1);
      case 'out':
        if (t.to.x !== t.from.x || t.to.y !== t.from.y) this.hop(t, age / 0.6, 0.7);
        if (p.pose === 'floored') {
          if (time < t.until) return;
          this.act(t, 'slump', `sitting ${this.words.onGround}`);
        }
        if (this.result) return;
        if (time > t.goesAt && this.part !== 'refill') return this.stepAside(t);
        if (this.part === 'duel' || time < t.lobsAt) return;
        t.lobsAt = time + between(random, ...SITTING.every);
        // All of them together never throw more than a part of what the others do.
        if (random() < (this.left * SITTING.share * 4) / Math.max(1, this.outs.length)) this.lob(t);
        return;
      case 'off':
        if (!this.go(t, dt)) return;
        this.set(t, 'out', 0);
        this.stay(t);
        c.heading = Math.atan2(YARD.x - c.x, YARD.z - c.z) + between(random, -0.4, 0.4);
        return this.act(t, 'slump', `sitting ${this.words.onGround}`);
      case 'lob':
        if (time < t.until) return;
        this.set(t, 'out', 0);
        this.stay(t);
        return this.act(t, 'slump', `sitting ${this.words.onGround}`);
    }
  }

  /** To the next free place at the edge, if there still is one. */
  private stepAside(t: Thrower) {
    t.goesAt = Infinity;
    const { sides } = this.field, from = this.aside;
    // The nearest of the next few, so that hardly anybody has to cross the whole square.
    let best = -1, bestD = Infinity;
    for (let k = from; k < Math.min(sides.length, from + 40); k++) { const d = gap(sides[k], t.p.c); if (d < bestD) [best, bestD] = [k, d]; }
    if (best < 0) return;
    const to = sides[best];
    [sides[best], sides[from]] = [sides[from], sides[best]];
    this.aside++;
    this.set(t, 'off');
    t.way = this.field.route(t.p.c, to);
    t.speed = between(this.host.random, 1.3, 1.8);
    this.act(t, 'walk', this.words.leaves);
  }

  private lob(t: Thrower) {
    const { random, time } = this.host;
    let target: Thrower | null = null;
    for (let k = 0; k < 10 && !target; k++) { const o = pick(random, this.fresh); if (this.inReach(t, o, 9) && gap(t.p.c, o.p.c) > 1.6) target = o; }
    if (!target) return;
    this.set(t, 'lob', time + LOB.takes);
    this.act(t, 'lob', 'still throwing from where they sit');
    this.launch(t, target, LOB.leaves, random() < this.chance * SITTING.aim);
  }

  /** Nobody stands inside anybody else, if there is room. Only those who are in it move. */
  private spread() {
    const cells = new Map<number, Thrower[]>(), key = (x: number, z: number) => Math.floor(x) * 4096 + Math.floor(z);
    for (const t of this.all) {
      if (t.p.task !== 'playing' || t.mode === 'leap-in' || t.mode === 'leap-out' || t.mode === 'scrub' || t.mode === 'duel' || t.mode === 'off') continue;
      const k = key(t.p.c.x, t.p.c.z), list = cells.get(k);
      if (list) list.push(t); else cells.set(k, [t]);
    }
    for (const t of this.fresh) {
      if (t.mode !== 'stand' && t.mode !== 'run' && t.mode !== 'duck' && t.mode !== 'scoop') continue;
      const { c } = t.p;
      let x = 0, z = 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cells.get(key(c.x + i, c.z + j)) ?? []) {
        if (o === t) continue;
        const dx = c.x - o.p.c.x, dz = c.z - o.p.c.z, d = Math.hypot(dx, dz), room = o.splats < LIVES ? 0.62 : 0.55;
        if (d >= room) continue;
        const push = ((room - d) / room) * 0.13, a = d > 0.01 ? Math.atan2(dx, dz) : c.id;
        x += Math.sin(a) * push;
        z += Math.cos(a) * push;
      }
      if (!x && !z) continue;
      const long = Math.hypot(x, z), k = Math.min(1, 0.16 / long), to = { x: c.x + x * k, z: c.z + z * k };
      if (this.field.free(to)) this.host.put(t.p, to.x, YARD.y, to.z);
    }
  }

  // --- The giant one -------------------------------------------------------------------

  private roll() {
    const { giant, host } = this, { time, random } = host;
    if (!giant) return;
    if (time >= giant.burstsAt) return this.burst(giant);
    const g = giantAt(giant, time);
    if (!g) return;
    for (const t of this.all) {
      if (t.p.task !== 'playing' || t.flat || t.mode === 'scrub' || t.mode === 'leap-in' || t.mode === 'leap-out') continue;
      const { c } = t.p, d = gap(c, g), r = fromMiddle(c), out = t.splats >= LIVES;
      if (d < GIANT.r + 0.1) {
        if (out) {
          t.flat = true;
          this.set(t, 'out', time + DOWN + 0.6);
          this.stay(t);
          this.act(t, 'floored', `flattened by a ${this.words.giant}`);
          continue;
        }
        t.flat = true;
        if (random() < 0.4) this.flee(t);
        else {
          this.floor(t);
          this.splat(t, null, true);
          if (t.splats < LIVES) t.p.doing = `flattened by a ${this.words.giant}`;
          host.tell(lineFor(c), [c], `was flattened by a ${this.words.giant}`, { group: 'tomato-giant', plural: `were flattened by a ${this.words.giant}` });
          this.scene('flat', [t], 66, `${c.name} was flattened by the ${this.words.giant}`, 3.5);
        }
        continue;
      }
      if (out || (t.mode !== 'stand' && t.mode !== 'run' && t.mode !== 'scoop' && t.mode !== 'duck') || t.p.pose === 'panic') continue;
      // It is coming their way.
      const ahead = turnTo(g.angle, angleOf(c)) * giant.way * GIANT.ring;
      if (g.s > -2 && r < GIANT.ring + GIANT.r + 0.7 && ahead > 0 && ahead < 8 && random() < 0.35) this.flee(t);
    }
  }

  /** Away from the middle, screaming. */
  private flee(t: Thrower) {
    const { random } = this.host, { c } = t.p;
    for (let k = 0; k < 6; k++) {
      const q = at(angleOf(c) + between(random, -0.35, 0.35), between(random, 11, 13.4));
      if (!this.field.free(q) || !this.field.clear(c, q)) continue;
      this.runTo(t, q, 'spot', 5);
      return this.act(t, 'panic', `running from a ${this.words.giant}`);
    }
  }

  private burst(g: Giant) {
    const { host } = this, { random } = host, where = at(g.side * (Math.PI / 2) + g.way * g.laps * Math.PI * 2, GIANT.ring);
    this.splatted += 30;
    for (const t of [...this.fresh]) {
      const d = gap(t.p.c, where);
      if (d < 7 && random() < 0.85 - d * 0.07) this.splat(t, null, d < 4.5);
    }
    for (const t of this.all) t.flat = false;
    this.giant = null;
    this.burstAt = host.time;
    this.lastGiant = g;
  }

  // --- The duel ------------------------------------------------------------------------

  private startDuel() {
    const { time } = this.host;
    this.setPart('duel');
    this.gang = null;
    this.scenes = [];
    for (const f of this.flying) if (f.to && f.to.splats < LIVES) f.to = null;
    for (const t of this.fresh) {
      if (t.umbrella) t.p.held = null;
      t.umbrella = 0;
      if (t.mode === 'leap-in' || t.mode === 'scrub' || t.mode === 'leap-out') continue;
      this.toStep(t);
    }
    this.duel = { began: time, ready: false, phase: 'run', until: 0, round: 0, turns: [0, 0], throwsAt: [] };
  }

  private toStep(t: Thrower) {
    this.runTo(t, at(angleOf(t.p.c), FOUNT.edge), 'step', RUN * 1.2);
    t.p.doing = `in the last duel of the ${this.words.fight}`;
  }

  private fence(dt: number) {
    const { duel, host, fresh } = this, { time, random } = host;
    if (!duel || this.result) return;
    const [a, b] = fresh;
    if (!duel.ready) {
      for (const t of fresh) {
        if (t.mode === 'duel') continue;
        if (t.mode === 'run' && t.goal === 'step') {
          if (!this.go(t, dt)) continue;
          t.angle = angleOf(t.p.c);
          this.set(t, 'duel');
          this.act(t, 'guard', `in the last duel of the ${this.words.fight}`);
        } else if (time >= t.until && t.mode !== 'leap-in' && t.mode !== 'scrub' && t.mode !== 'leap-out') this.toStep(t);
        else this.move(t, dt);
      }
      if (fresh.some((t) => t.mode !== 'duel')) return;
      duel.ready = true;
      this.runRound(a, b);
    }
    // Up onto the step, whatever else they do.
    for (const t of fresh) {
      const r = fromMiddle(t.p.c), to = Math.max(FOUNT.step, r - 1.6 * dt), p = at(t.angle, to), k = clamp((6.95 - to) / 0.35);
      host.put(t.p, p.x, YARD.y + (FOUNT.stepY - YARD.y) * k, p.z);
    }
    if (duel.phase === 'run') {
      const left = Math.max(dt, duel.until - time);
      fresh.forEach((t, i) => {
        const turn = duel.turns[i] * Math.min(1, dt / left), speed = Math.abs(turn / dt) * FOUNT.step;
        t.angle += turn;
        duel.turns[i] -= turn;
        t.p.speed = speed;
        if (speed > 0.2) t.p.c.heading = t.angle + (Math.sign(turn) * Math.PI) / 2;
        this.act(t, speed > 2.5 ? 'run' : speed > 0.2 ? 'walk' : 'guard', `in the last duel of the ${this.words.fight}`);
      });
      if (time < duel.until) return;
      duel.phase = 'stop';
      duel.until = time + DUEL.stops;
      duel.throwsAt = [];
      const first = random() < 0.5 ? 0 : 1;
      // One throws, then the other, and then whoever is quicker.
      [first, 1 - first, random() < 0.5 ? 0 : 1].forEach((who, k) => duel.throwsAt.push([time + 0.15 + k * 0.62 + (k === 2 ? 0.55 : 0), who]));
      for (const t of fresh) this.set(t, 'duel');
      return;
    }
    for (const [i, t] of fresh.entries()) {
      const o = fresh[1 - i].p.c;
      t.p.speed = 0;
      t.p.c.heading = Math.atan2(o.x - t.p.c.x, o.z - t.p.c.z);
      if (t.p.pose === 'run' || t.p.pose === 'walk' || time >= t.until) { t.until = Infinity; this.act(t, 'guard', `in the last duel of the ${this.words.fight}`); }
    }
    for (const [when, who] of duel.throwsAt) if (time >= when) {
      const t = fresh[who];
      t.until = time + THROW;
      this.act(t, 'throw', `in the last duel of the ${this.words.fight}`);
      this.launch(t, fresh[1 - who], WINDS_UP, random() < (duel.round > DUEL.tired ? 0.75 : DUEL.hits));
    }
    duel.throwsAt = duel.throwsAt.filter(([when]) => when > time);
    if (time >= duel.until) this.runRound(a, b);
  }

  /** Both run on, and end up where they can see each other past the monument. */
  private runRound(a: Thrower, b: Thrower) {
    const { random, time } = this.host, duel = this.duel!;
    duel.round++;
    duel.phase = 'run';
    duel.until = time + DUEL.runs;
    const way = random() < 0.5 ? -1 : 1, apart = turnTo(a.angle, b.angle), goal = between(random, 0.72, 1.25) * (random() < 0.5 ? -1 : 1);
    // One runs, and the other runs after them.
    const turn = way * between(random, 0.7, 1.6);
    let after = turnTo(apart, goal);
    if (Math.abs(after) > 2.4) after = turnTo(apart, -goal);
    duel.turns = [turn - after / 2, turn + after / 2];
  }

  // --- One step ------------------------------------------------------------------------

  private setPart(part: TomatoPart) {
    this.part = part;
    this.partAt = this.host.time;
  }

  private direct() {
    const { host, part, progress } = this, { time, random } = host;
    if (this.result) return;
    if (part === 'lorries') {
      if (time < this.startsAt + POURS[1] + 0.3) return;
      this.from = time;
      this.gangsAt = time + between(random, 16, 24);
      return this.setPart('grab');
    }
    if (part === 'grab' && time >= this.partAt + GRABS) return this.setPart('fight');
    if (part === 'empty' && time >= this.partAt + STAYS_EMPTY) {
      this.lorries.push({ side: random() < 0.5 ? -1 : 1, at: time + ARRIVES, load: 'tomatoes' });
      return this.setPart('refill');
    }
    if (part === 'refill') {
      const l = this.lorries[this.lorries.length - 1], heap = heapOf(l.side);
      if (time >= l.at + POURS[0] + 0.5 && !this.buried) {
        this.buried = true;
        this.refilledAt = time;
        // Whoever wanted to be first gets all of it.
        for (const t of [...this.fresh]) if (gap(t.p.c, heap) < HEAP.r + 0.2 && t.mode !== 'down') {
          if (random() < 0.5) this.splat(t, null, true);
          else this.floor(t);
          this.scene('buried', [t], 64, `${t.p.c.name} wanted to be the first at the ${this.words.things}`, 3.5);
        }
      }
      if (time >= l.at + POURS[1] + 1.2) this.setPart('fight');
      return;
    }
    if (part === 'giant') {
      if (time >= this.burstAt + 2.6) this.setPart('fight');
      return;
    }
    if (this.left === 2 && part !== 'duel' && part !== 'grab') return this.startDuel();
    if (part !== 'fight') return;
    if (!this.refilled && progress > EMPTY_AT && this.left > TOO_FEW) {
      this.refilled = true;
      this.gang = null;
      return this.setPart('empty');
    }
    if (this.refilled && !this.gianted && (progress > GIANT_AT || this.left <= TOO_FEW + 2) && this.left > TOO_FEW - 1) {
      this.gianted = true;
      this.gang = null;
      const side = random() < 0.5 ? -1 : 1;
      this.lorries.push({ side, at: time + ARRIVES, load: 'giant' });
      this.giant = makeGiant(side, random() < 0.5 ? -1 : 1, time + ARRIVES + POURS[0] + 0.35);
      return this.setPart('giant');
    }
    if (this.gang && (time > this.gang.until || this.gang.on.splats >= LIVES)) this.gang = null;
    if (time < this.gangsAt || this.left < 9) return;
    this.gangsAt = time + between(random, ...GANG.every);
    // Somebody whom everybody can see, and who is still rather clean.
    const choice = this.fresh.filter((t) => t.splats < 2 && t.mode !== 'scrub' && !t.umbrella);
    if (!choice.length) return;
    const on = pick(random, choice);
    this.gang = { on, until: time + GANG.lasts };
    this.scene('gang', [on], 74, `Everybody is after ${on.p.c.name}`, GANG.lasts);
  }

  private handUmbrellas() {
    const { random, time } = this.host;
    if (time < this.umbrellasAt || this.left < 7 || this.busy) return;
    this.umbrellasAt = time + UMBRELLAS.every;
    const most = Math.max(1, Math.round(this.left * UMBRELLAS.share)), have = this.fresh.filter((t) => t.umbrella).length;
    const free = this.fresh.filter((t) => t.mode === 'stand' && !t.umbrella);
    for (let k = have; k < most && free.length; k++) {
      const [t] = free.splice(Math.floor(random() * free.length), 1);
      t.umbrella = Math.round(between(random, ...UMBRELLAS.takes));
      t.p.held = 'umbrella';
      this.stand(t);
      if (k === have) this.scene('umbrella', [t], 56, `${t.p.c.name} has come prepared`, 4);
    }
  }

  step(dt: number) {
    const { host } = this, { time } = host;
    this.direct();
    this.pace();
    this.land();
    this.roll();
    if (this.from !== null && !this.result && this.part !== 'duel') this.handUmbrellas();
    this.atHeap = {};
    for (const t of this.fresh) if (t.mode === 'run' && t.goal === 'heap') { const side = t.way[t.way.length - 1]?.x < YARD.x ? -1 : 1; this.atHeap[side] = (this.atHeap[side] ?? 0) + 1; }
    const duelling = this.part === 'duel' && !this.result;
    for (const t of this.all) if (t.p.task === 'playing' && !(duelling && t.splats < LIVES)) this.move(t, dt);
    this.fence(dt);
    this.spread();
    if (this.result) this.party();
    if (time < this.looksAt) return;
    this.looksAt = time + 0.25;
    this.look();
  }

  /** The winner cheers, and the fountain washes everybody clean. */
  private party() {
    const { host, fresh: [winner] } = this, since = host.time - this.wonAt!;
    if (winner.mode === 'duel' || winner.mode === 'stand') {
      winner.p.speed = 0;
      this.act(winner, 'cheer', `${this.words.best} one left`);
    }
    const washes = host.time - this.washAt!, wet = washedTo(washes);
    // After a water balloon fight the fountain soaks even the driest of them, and then the sun dries everybody.
    const stain = this.kind === 'balloon' && washes < DRIES ? 1 : 0;
    if (wet) for (const t of this.all) if (fromMiddle(t.p.c) < wet) t.p.stain = stain;
    // Nobody is left standing in the water, or up on the step, when they go home.
    if (since > 8.6) for (const t of this.all) {
      const r = fromMiddle(t.p.c);
      if (t.p.task !== 'playing' || r > FOUNT.edge - 0.05 || t.mode === 'leap-out') continue;
      this.leap(t, 'leap-out', at(angleOf(t.p.c), FOUNT.edge + 0.15), YARD.y, 'on the way home');
    }
    if (since > 5) for (const t of this.outs) if (t.p.pose === 'slump' && fromMiddle(t.p.c) > FOUNT.edge - 0.1 && (host.time * 0.7 + t.p.c.id * 0.618) % 1 < 0.03) {
      this.set(t, 'rise', host.time + GETS_UP);
      this.act(t, 'get-up', 'getting up again');
    }
  }

  // --- For the cameras and the screen --------------------------------------------------

  private scene(kind: string, who: Thrower[], score: number, caption: string, seconds: number) {
    if (this.part === 'duel') return;
    this.scenes.push({ spot: { kind, subjects: who.map((t) => t.p.c.id), score: score + (who[0].p.c.userId ? 8 : 0), caption }, until: this.host.time + seconds });
  }

  private look() {
    const { host, fresh } = this, { time } = host;
    if (fresh.length) {
      const x = fresh.reduce((a, t) => a + t.p.c.x, 0) / fresh.length, z = fresh.reduce((a, t) => a + t.p.c.z, 0) / fresh.length;
      const r = Math.max(6, ...fresh.map((t) => gap(t.p.c, { x, z }))), k = 0.12, { hold } = this;
      this.hold = { x: hold.x + (x - hold.x) * k, z: hold.z + (z - hold.z) * k, r: hold.r + (r - hold.r) * k };
    }
    this.scenes = this.scenes.filter((s) => s.until > time).slice(-60);
    if (this.result || this.from === null) { this.spots = []; return; }
    const spots = this.scenes.map((s) => s.spot);
    if (this.part === 'duel') {
      const names = fresh.map((t) => t.p.c.name);
      spots.push({ kind: 'last-two', subjects: fresh.map((t) => t.p.c.id), score: 95, caption: `${names[0]} or ${names[1]}?`, title: { text: 'The last two', note: `${names[0]} and ${names[1]}` } });
    }
    if (fresh.length <= 6 && this.part !== 'duel') for (const t of fresh) spots.push({ kind: 'last', subjects: [t.p.c.id], score: 52 + t.splats * 3, caption: `${t.p.c.name} is one of the last ${fresh.length}` });
    // Whoever is only sitting there, but won't give up.
    const sore = this.outs.find((t) => t.mode === 'lob');
    if (sore) spots.push({ kind: 'sore', subjects: [sore.p.c.id], score: 46, caption: `${sore.p.c.name} is out, and still throwing` });
    if (spots.length < 6) for (const t of fresh.slice(0, 6)) spots.push({ kind: 'busy', subjects: [t.p.c.id], score: 28, caption: `${t.p.c.name} is ${t.p.doing}` });
    this.spots = spots.sort((a, b) => b.score - a.score).slice(0, 14);
  }

  board(): GameBoard {
    const { left, all, part, fresh, words } = this, over = this.result !== null;
    const name = (t: Thrower) => ({ name: t.p.c.name, player: t.p.c.userId !== null });
    const blocks: GameBoard['blocks'] = [];
    if (part === 'lorries') return { name: words.title, value: COUNT.format(all.length), note: `Here come the ${words.things}`, until: 'players', blocks };
    if (over) blocks.push({ heading: 'Best three', rows: this.result!.places.slice(0, 3).map(([c], i) => ({ rank: String(i + 1), name: c.name, player: c.userId !== null, text: i ? '' : words.best })) });
    else if (left <= 5) blocks.push({ heading: 'Still in it', rows: [...fresh].sort((a, b) => a.splats - b.splats).map((t) => ({ ...name(t), text: t.splats ? `${t.splats} ${words.hit[t.splats === 1 ? 0 : 1]}` : words.spotless })) });
    const arms = [...all].sort((a, b) => b.hits - a.hits).slice(0, 3).filter((t) => t.hits);
    if (arms.length) blocks.push({ heading: 'Best arm', rows: arms.map((t, i) => ({ rank: String(i + 1), ...name(t), text: `${t.hits} ${t.hits === 1 ? 'hit' : 'hits'}` })) });
    const latest = this.outs.slice(-3).reverse();
    if (!over && left > 5 && latest.length) blocks.push({ heading: 'Just out', rows: latest.map((t) => ({ ...name(t), text: ordinal(all.length - this.outs.indexOf(t)) })) });
    return { name: words.title, value: over ? 'Over' : `${COUNT.format(left)} left`, note: `Three ${words.hit[1]} and you are out`, until: over ? '' : `of ${COUNT.format(all.length)}`, blocks };
  }

  facts(): TomatoFacts {
    const { x, z, r } = this.hold, { time } = this.host;
    return {
      kind: this.kind, lorries: this.lorries.map((l) => ({ ...l, at: +l.at.toFixed(2) })), supply: +this.supply.toFixed(2), giant: this.giant ?? (time < this.burstAt + 8 ? this.lastGiant : null), from: this.from, splats: this.splatted,
      soup: +clamp(this.splatted / (this.all.length * 14) + this.baths * 0.04).toFixed(2), washAt: this.washAt, hold: { x: +x.toFixed(1), z: +z.toFixed(1), r: +r.toFixed(1) },
    };
  }
}

// --- Where people wait ---------------------------------------------------------------

let known: { world: World; field: Field } | null = null;
const fieldOf = ({ world, ground }: GameHost): Field => {
  if (known?.world !== world) known = { world, field: new Field(ground instanceof Ground ? ground : new Ground(world)) };
  return known.field;
};

export const TOMATO: GameRules = {
  id: 'tomato',
  fewest: 14,
  meet(i, host): Meeting {
    const { random, nodeBy } = host, { waits } = fieldOf(host), spot = waits[i % waits.length], squeeze = i < waits.length ? 0.08 : 0.4;
    const x = spot.x + between(random, -squeeze, squeeze), z = spot.z + between(random, -squeeze, squeeze);
    // They look out for the lorries.
    return { x, y: YARD.y, z, node: nodeBy(x, z), heading: Math.atan2(Math.sign(x || 1), between(random, -0.3, 0.5)) };
  },
  home: 'walk',
  start: (host, players) => new TomatoFight(host, players),
};
