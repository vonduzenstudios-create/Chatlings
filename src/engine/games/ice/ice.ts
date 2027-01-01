import { PLACE_NAMES, type GameBoard } from '../../../shared';
import type { Point } from '../../brawl/ground';
import { between, pick } from '../../sim/rng';
import { CROWN } from '../../sim/crown';
import { lineFor, type Dress, type Climax, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import { BOLT_SPEED, CRACKS_FOR, edgeOf, GIVES_WAY, holeAt, ICE_TOP, iceField, type IceFacts, type IceField } from './field';

/**
 * Thin ice, on the lake of the Frozen Crown. Everybody waits in the middle until the ice cracks into floes, and spreads out over
 * them. Ice wears away under people's feet, faster the more of them stand on it, so nobody can stay where they are for long.
 * Whoever falls in swims to the solid ice round the hole, climbs out and gets a blanket. The last one dry wins.
 */

/** `wobble` is on ice that is about to go, `cling` hangs on to the edge of a floe. */
export type IcePose = 'wobble' | 'leap' | 'cling' | 'haul-out' | 'swim' | 'shiver';

export type IcePart = 'crack' | 'run' | 'shelf' | 'ice' | 'bolt';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// --- How long everything takes, in seconds --------------------------------

const CRACK = CRACKS_FOR + 1.6;
/** After somebody has won. The lake has to be frozen over before people go home, which they do WON_FOR seconds later. */
const CLOSES_AFTER = 2.5;
const SHELF_SHOWS = 3.6;
/** A bolt is seen coming for this long, and then it gets the camera a little longer. */
const BOLT_WARNS = 1.3;
const BOLT_SHOWS = 4.6;
/** The game is steered towards this length, however many play. */
const lasts = (players: number) => 100 + 13 * Math.log10(players);
/** At these shares of it, a bolt runs through the ice. */
const BOLTS = [0.24, 0.52, 0.76];

// --- What wears the ice down ----------------------------------------------

/** Some of it is thin to begin with. A sound floe has 1. */
const THIN: [number, number] = [0.35, 1];
/** Health that a floe loses per second under one person, and how much faster it goes with each further one. */
const UNDER_ONE = 0.009;
const CROWDED = 1.35;
/** Feet alone wear it down this far, and no further. */
const WORN = 0.3;
/**
 * Besides, one floe after another starts to crack and is gone after this many seconds. They are drawn by lot, at an even pace,
 * so a game takes as long with ten people as with a thousand, and a camera has time to get there.
 */
const DOOMED_FOR: [number, number] = [3, 6.5];
/** How much of the ice should be left, `u` being the share of the time that has passed. */
const iceAt = (u: number) => clamp(1 - u, 0, 1) ** 0.85;
/** How many people should be. A big crowd has to thin out sooner. While there are more, the lot falls on crowded floes, and while there are fewer, on empty ones. */
const peopleAt = (players: number, u: number) => Math.max(1.6, players * clamp(1 - u, 0, 1) ** (1 + Math.log10(players) / 3));
/** Below this, people see that they had better leave. Everybody has a limit of their own, and below 0 they notice nothing until it gives way. */
const NERVE: [number, number] = [-0.25, 0.42];

// --- What people can do ---------------------------------------------------

const TIPTOE = 1;
const HURRY = 3.5;
const LEAP_TAKES = 0.75;
/** From the first crack until they do something about it. */
const REACTION: [number, number] = [0.3, 2.2];
const SLIPS = { running: 0.09, landing: 0.2, bolt: 0.55 };
/** Chance that a leap ends in the water, or with both hands on the edge. */
const SHORT = 0.13;
/** Lying on their back, and then getting up. */
const LIES = 1.1;
/** Climbing back up from the edge: how long it takes, and how much farther forward it ends. */
const HAULS_FOR = 1.4;
const HAULS_BY = 0.7;
const CATCHES_BREATH = 1.5;
const GETS_UP = 2.4;
/** Chance to grab the edge of the next floe, once per game, and to get back up from there. The last three hold on for dear life. */
const GRABS = 0.36;
const HAULS_OUT = 0.6;
/** Feet, when only head and shoulders are above the water. */
const SWIM_Y = ICE_TOP - 1.52;
export const DIVE_Y = ICE_TOP - 2.4;
const CLING_Y = ICE_TOP - 1.25;
const SWIMS = 1.9;

/** The last floe doesn't break. It tips people off, one at a time, after so many seconds. */
const TIPS: [number, number] = [2.5, 5];

type Mode = 'waits' | 'run' | 'still' | 'move' | 'leap' | 'down' | 'cling' | 'haul' | 'fall' | 'swim' | 'climb' | 'ashore' | 'dry';

interface Skater {
  p: Player;
  mode: Mode;
  since: number;
  until: number;
  /** The floe under their feet. While they cling, the one they hang on to. */
  floe: number;
  /** Where they are going, and the floe that is on. */
  to: Point;
  toFloe: number;
  from: Point;
  speed: number;
  thinksAt: number;
  /** They will slip once they have this many metres left to go. Below 0 is never. */
  slipsAt: number;
  nerve: number;
  /** 0 to 1, from Stealth and from Toughness. */
  feet: number;
  grit: number;
  grabbed: boolean;
  /** Game time that they land in the water, once their floe has gone. */
  dropsAt: number;
  out: boolean;
}

const COUNT = new Intl.NumberFormat('en');
const ORDINALS = new Intl.PluralRules('en', { type: 'ordinal' });
const ENDINGS: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
const ordinal = (n: number) => `${COUNT.format(n)}${ENDINGS[ORDINALS.select(n)]}`;

/** Skills run to 1,000, but even a great one only helps a little. */
const share = (skill: number) => skill / (skill + 400);

export class ThinIce implements Game {
  part: IcePart = 'crack';
  partAt: number;
  spots: GameSpot[] = [];
  result: GameResult | null = null;
  readonly field: IceField;
  private all: Skater[] = [];
  private byId = new Map<number, Skater>();
  /** Everybody who is still in it. */
  private dry: Skater[] = [];
  /** In the order they fell in. */
  private wet: Skater[] = [];
  private readonly beganAt: number;
  private runsAt: number;
  private goesAt = Infinity;
  private closesAt = Infinity;
  /** Where the ones who are out stand and watch, in rows round the hole: how many are in each place. */
  private watching = new Map<string, number>();
  private health: Float32Array;
  private wears: Float32Array;
  /** How much stands on each floe, and how many. */
  private load: Float32Array;
  private heads: Uint16Array;
  /** Infinity for a floe that is still sound. */
  private breaksAt: Float64Array;
  private whole: number;
  private seed: number;
  /** The field thaws towards this point. */
  private heart: Point;
  private bolts: number[];
  private bolt: IceFacts['bolt'] = null;
  private struck: { floe: number; at: number }[] = [];
  /** Health per second that a floe loses once the lot has fallen on it. */
  private dooms: Float32Array;
  private tipsAt = Infinity;
  private looksAt = 0;
  private hold: IceFacts['hold'];
  private scenes: { spot: GameSpot; until: number }[] = [];

  constructor(private host: GameHost, players: Player[]) {
    const { time, random } = host;
    this.beganAt = this.partAt = time;
    this.runsAt = time + CRACK;
    this.seed = Math.floor(random() * 1e6);
    this.field = iceField(this.seed, players.length);
    const { x, z, r, count } = this.field;
    this.health = Float32Array.from({ length: count }, () => between(random, ...THIN));
    this.dooms = new Float32Array(count);
    this.wears = Float32Array.from({ length: count }, () => between(random, 0.5, 1.6));
    this.load = new Float32Array(count);
    this.heads = new Uint16Array(count);
    this.breaksAt = new Float64Array(count).fill(Infinity);
    this.whole = count;
    const a = random() * Math.PI * 2, d = r * 0.45 * Math.sqrt(random());
    this.heart = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d };
    this.bolts = players.length < 5 ? [] : BOLTS.map((b) => b + between(random, -0.05, 0.05));
    this.hold = { x, z, r };
    for (const p of players) this.add(p);
  }

  get left() { return this.dry.length; }

  /** The last six, or more of them if nearly all stand on ice that will be gone in a moment: the very last ones often go within three seconds. */
  get climax(): Climax | null {
    const { dry, host: { time } } = this;
    if (this.part === 'bolt' || this.result || time < this.goesAt || dry.length > 24) return null;
    const safe = dry.filter((s) => s.floe >= 0 && this.lastsFor(s.floe) > 7).length;
    return dry.length <= 6 || safe <= 4 ? { ids: dry.map((s) => s.p.c.id), within: dry.length <= 2 ? 1 : 3 } : null;
  }

  /** Seconds until a floe is gone, as far as anybody can know. */
  private lastsFor(i: number) { return this.going(i) ? this.breaksAt[i] - this.host.time : this.dooms[i] ? GIVES_WAY + this.health[i] / this.dooms[i] : Infinity; }

  add(p: Player) {
    const { host } = this, { random } = host;
    const s: Skater = {
      p, mode: 'waits', since: host.time, until: 0, floe: -1, to: p.meet, toFloe: -1, from: p.meet, speed: 0, thinksAt: 0, slipsAt: -1,
      nerve: between(random, ...NERVE), feet: share(host.skill(p.c, 'Stealth')), grit: share(host.skill(p.c, 'Toughness')), grabbed: false, dropsAt: Infinity, out: false,
    };
    p.held = null;
    p.place = PLACE;
    p.doing = 'waiting on the ice';
    this.all.push(s);
    this.dry.push(s);
    this.byId.set(p.c.id, s);
    if (this.part !== 'crack') this.sendOut([s]);
  }

  // --- The ice ------------------------------------------------------------

  private gone(i: number) { return this.breaksAt[i] <= this.host.time; }
  private going(i: number) { return this.breaksAt[i] < Infinity; }

  private crack(i: number, in_ = GIVES_WAY) {
    // One floe always stays, or there would be nobody left to win.
    if (this.going(i) || this.whole === 1) return;
    this.whole--;
    this.health[i] = 0;
    this.breaksAt[i] = this.host.time + in_;
    if (!this.heads[i]) return;
    const { daze } = this;
    for (const s of this.dry) if (s.floe === i && s.mode === 'still') {
      s.thinksAt = this.host.time + between(this.host.random, ...REACTION) * (1 - 0.25 * s.feet) * daze;
      this.act(s, 'wobble', 'on ice that is giving way');
    }
  }

  /** 0 as the shelf goes, 1 when it should be over. */
  private get progress() { return (this.host.time - this.goesAt) / lasts(this.all.length); }

  /** Above 1 while there are too many people for this moment. */
  private get surplus() { return this.left / peopleAt(this.all.length, this.progress); }

  /** In too big a crowd people are slower to see what is going on, and the last few are wide awake. It is the same for everybody. */
  private get daze() { return clamp(this.surplus ** 0.7, 0.55, 2.2); }

  /** Draws the next floe that is to go, as soon as one is due. */
  private draw() {
    const { host, field, health, load, dooms } = this, { count } = field;
    let sound = 0;
    for (let i = 0; i < count; i++) if (!this.going(i) && !dooms[i]) sound++;
    let due = Math.min(12, Math.floor(sound - Math.max(1, count * iceAt(this.progress))));
    if (due < 1) return;
    const taste = clamp(0.7 + 2.5 * Math.log(this.surplus), -1.5, 2.5);
    const lots: { i: number; key: number }[] = [];
    for (let i = 0; i < count; i++) {
      if (this.going(i) || dooms[i]) continue;
      const f = field.floes[i], out = Math.hypot(f.x - this.heart.x, f.z - this.heart.z) / field.r;
      // Thin ice goes first, and the rim before the middle, so that the last few end up together.
      const weight = (1.2 - health[i]) * (0.25 + out * out) * (0.3 + load[i]) ** taste;
      lots.push({ i, key: host.random() ** (1 / Math.max(1e-6, weight)) });
    }
    lots.sort((a, b) => b.key - a.key);
    for (const { i } of lots.slice(0, due)) dooms[i] = Math.max(0.05, health[i]) / between(host.random, ...DOOMED_FOR);
  }

  private wear(dt: number) {
    const { host, health, load, heads, field, dooms } = this, { time } = host;
    load.fill(0);
    heads.fill(0);
    for (const s of this.dry) if (s.floe >= 0) {
      load[s.floe] += (1 - 0.2 * s.feet) * (s.mode === 'cling' ? 0.4 : 1);
      heads[s.floe]++;
    }
    if (this.result || time < this.goesAt) return;
    for (const hit of this.struck) if (hit.at <= time) this.strike(hit.floe);
    this.struck = this.struck.filter((h) => h.at > time);
    this.draw();
    for (let i = 0; i < field.count; i++) {
      if (this.going(i)) continue;
      const least = this.whole === 1 ? 0.08 : dooms[i] ? 0 : Math.min(health[i], WORN);
      health[i] = Math.max(least, health[i] - (dooms[i] + (load[i] ? this.wears[i] * UNDER_ONE * load[i] ** CROWDED : 0)) * dt);
      if (health[i] <= 0) this.crack(i);
    }
  }

  // --- A bolt through the ice ----------------------------------------------

  private callBolt() {
    const { host, hold, field } = this, { random } = host;
    const a = random() * Math.PI, off = between(random, -0.35, 0.35) * hold.r, reach = field.r * 2.1;
    const x = hold.x + Math.cos(a) * off, z = hold.z - Math.sin(a) * off, dx = Math.sin(a), dz = Math.cos(a);
    // Clip it to the field, so that it starts at one end and ends at the other.
    const inside = (k: number) => Math.hypot(x + dx * k - field.x, z + dz * k - field.z) < field.r * 1.04;
    let k0 = 0, k1 = 0;
    while (k0 > -reach && inside(k0 - 1)) k0--;
    while (k1 < reach && inside(k1 + 1)) k1++;
    const at = host.time + BOLT_WARNS;
    this.bolt = { at, x0: x + dx * k0, z0: z + dz * k0, x1: x + dx * k1, z1: z + dz * k1 };
    for (let i = 0; i < field.count; i++) {
      const f = field.floes[i], along = (f.x - x) * dx + (f.z - z) * dz, beside = Math.abs((f.x - x) * dz - (f.z - z) * dx);
      if (beside < 1.75) this.struck.push({ floe: i, at: at + (along - k0) / BOLT_SPEED });
    }
    this.setPart('bolt');
  }

  private strike(i: number) {
    const { random } = this.host;
    if (this.going(i)) return;
    this.health[i] -= between(random, 0.45, 0.95);
    for (const s of this.dry) if (s.floe === i && (s.mode === 'still' || s.mode === 'move') && random() < SLIPS.bolt) this.slip(s, random() * Math.PI * 2);
    if (this.health[i] <= 0) this.crack(i);
  }

  // --- Moving everybody ---------------------------------------------------

  private act(s: Skater, pose: Player['pose'], doing: string) {
    s.p.pose = pose;
    s.p.doing = doing;
  }

  private set(s: Skater, mode: Mode, until = Infinity) {
    s.mode = mode;
    s.since = this.host.time;
    s.until = until;
    s.p.speed = 0;
  }

  /** Everybody gets a floe of their own if there are enough, and runs more or less straight out from the middle to reach it. */
  private sendOut(who: Skater[]) {
    const { random } = this.host, { field } = this;
    const way = ({ x, z }: Point) => Math.atan2(x - field.x, z - field.z);
    const floes = Array.from({ length: field.count }, (_, i) => ({ i, key: random() })).sort((a, b) => a.key - b.key);
    const theirs = who.map((_, k) => floes[k % floes.length].i).sort((a, b) => way(field.floes[a]) - way(field.floes[b]));
    [...who].sort((a, b) => way(a.p.c) - way(b.p.c)).forEach((s, k) => {
      s.toFloe = theirs[k];
      s.to = this.roomOn(s.toFloe);
      const far = Math.hypot(s.to.x - s.p.c.x, s.to.z - s.p.c.z);
      s.slipsAt = random() < SLIPS.running ? between(random, 0.15, 0.6) * far : -1;
      s.speed = clamp(far / ((this.goesAt - this.host.time) * between(random, 0.5, 0.8)), 3, 8);
    });
  }

  /** A free place to stand on a floe. */
  private roomOn(i: number): Point {
    const { random } = this.host, f = this.field.floes[i];
    const others = this.heads[i] ? this.dry.filter((s) => s.floe === i || s.toFloe === i) : [];
    let best: Point = f, bestD = -1;
    for (let k = 0; k < 6; k++) {
      const a = random() * Math.PI * 2, d = Math.sqrt(random()) * Math.max(0.3, f.room - 0.25);
      const q = { x: f.x + Math.sin(a) * d, z: f.z + Math.cos(a) * d };
      const free = Math.min(3, ...others.map((o) => Math.hypot(o.to.x - q.x, o.to.z - q.z)));
      if (free > bestD) [best, bestD] = [q, free];
    }
    return best;
  }

  private stand(s: Skater) {
    const { host } = this;
    this.set(s, 'still');
    [s.toFloe, s.slipsAt] = [-1, -1];
    s.to = { x: s.p.c.x, z: s.p.c.z };
    s.thinksAt = host.time + between(host.random, 0.4, 1.3);
    this.settle(s);
  }

  /** How they stand, from the state of the ice under them. */
  private settle(s: Skater) {
    const h = this.health[s.floe];
    if (h < 0.34) this.act(s, 'wobble', this.going(s.floe) ? 'on ice that is giving way' : 'on cracking ice');
    else if (h < 0.6) this.act(s, 'freeze', 'keeping very still on thin ice');
    else this.act(s, 'stand', 'on the ice');
  }

  private walkTo(s: Skater, floe: number, speed: number) {
    const { random } = this.host;
    this.set(s, 'move');
    s.toFloe = floe;
    s.to = this.roomOn(floe);
    s.speed = speed;
    s.slipsAt = speed > 2 && random() < SLIPS.running ? between(random, 0.3, 1.6) : -1;
    if (speed > 2) this.act(s, 'run', 'running for better ice');
    else this.act(s, 'sneak', 'tiptoeing to better ice');
  }

  private leapTo(s: Skater, floe: number) {
    const { host } = this, { c } = s.p;
    s.to = this.roomOn(floe);
    // Long leaps end just over the edge.
    const e = edgeOf(this.field.floes[floe], c.x, c.z), far = Math.hypot(s.to.x - c.x, s.to.z - c.z);
    if (far > 3) s.to = { x: e.x - e.outX * 0.45, z: e.z - e.outZ * 0.45 };
    this.set(s, 'leap', host.time + LEAP_TAKES * Math.max(1, Math.hypot(s.to.x - c.x, s.to.z - c.z) / 4.5));
    [s.toFloe, s.floe, s.from] = [floe, -1, { x: c.x, z: c.z }];
    c.heading = Math.atan2(s.to.x - c.x, s.to.z - c.z);
    this.act(s, 'leap', 'leaping for the next floe');
  }

  /** Down on their back. They slide on a bit, and take others with them. */
  private slip(s: Skater, way: number, by: Skater | null = null) {
    const { host } = this, { c } = s.p, f = this.field.floes[s.floe];
    this.set(s, 'down', host.time + LIES);
    this.act(s, 'floored', by ? `flat on the ice, thanks to ${by.p.c.name}` : 'flat on the ice');
    s.from = { x: c.x, z: c.z };
    const d = between(host.random, 0.6, 1.9);
    const to = { x: c.x + Math.sin(way) * d, z: c.z + Math.cos(way) * d };
    // Not over the edge.
    const out = Math.hypot(to.x - f.x, to.z - f.z), most = Math.max(0.3, f.room - 0.2);
    s.to = out > most ? { x: f.x + ((to.x - f.x) * most) / out, z: f.z + ((to.z - f.z) * most) / out } : to;
    s.toFloe = -1;
    if (by) {
      if (host.time < this.goesAt) return;
      this.scene('bowled', [by, s], 74, `${by.p.c.name} slid into ${c.name}`, 4);
      return;
    }
    if (this.dry.length < 400 || c.userId) this.scene('slip', [s], 56, `${c.name} slipped on the ice`, 3.5);
    for (const o of this.dry) if (o !== s && o.floe === s.floe && o.mode === 'still' && Math.hypot(o.p.c.x - s.to.x, o.p.c.z - s.to.z) < 0.9 && host.random() < 0.6) this.slip(o, way, s);
  }

  /** Stay, tiptoe to somewhere better, or run for it. */
  private think(s: Skater) {
    const { host, health, field } = this, { random, time } = host;
    const f = field.floes[s.floe], h = health[s.floe], breaking = this.going(s.floe);
    s.thinksAt = time + between(random, 0.5, 1.2);
    const crowd = this.load[s.floe];
    const worried = breaking || h < s.nerve / Math.max(1, this.surplus) || (crowd > 3 && random() < 0.3);
    if (!worried && random() > 0.05) return this.settle(s);
    // Nobody can tell exactly how thick the ice is.
    const looks = (i: number) => health[i] - 0.13 * this.load[i] + between(random, -0.22, 0.22) * (1 - 0.4 * s.feet);
    const best = (choices: number[]) => {
      let found = -1, worth = -Infinity;
      for (const i of choices) if (!this.going(i)) { const w = looks(i); if (w > worth) [found, worth] = [i, w]; }
      return { found, worth };
    };
    const step = best(f.links);
    if (breaking) {
      const to = step.found >= 0 ? step.found : best(f.leaps).found;
      if (to >= 0) {
        this.leapTo(s, to);
        if (this.breaksAt[f.i] - time < 0.6) this.scene('leap', [s], 70, `${s.p.c.name} got off just in time`, 3);
      }
      return;
    }
    if (step.found >= 0 && step.worth > h - 0.13 * (crowd - 1) + 0.08) {
      const hurried = h < 0.34;
      return this.walkTo(s, step.found, hurried ? HURRY * between(random, 0.85, 1.15) : TIPTOE * between(random, 0.8, 1.2));
    }
    // Cut off, with the ice going: it takes some nerve to jump over open water.
    if (step.found < 0 && h < s.nerve * 0.7) {
      const far = best(f.leaps);
      if (far.found >= 0) return this.leapTo(s, far.found);
    }
    this.settle(s);
  }

  /** Towards `to` over the ground. True once they are there. Gives back what is left. */
  private go(s: Skater, speed: number, dt: number): number {
    const { c } = s.p, dx = s.to.x - c.x, dz = s.to.z - c.z, far = Math.hypot(dx, dz), step = speed * dt;
    s.p.speed = speed;
    if (far <= step) {
      this.host.put(s.p, s.to.x, c.y, s.to.z);
      return 0;
    }
    this.host.put(s.p, c.x + (dx / far) * step, c.y, c.z + (dz / far) * step, Math.atan2(dx, dz));
    return far - step;
  }

  private move(s: Skater, dt: number) {
    const { host } = this, { time, random } = host, { p } = s, { c } = p;
    switch (s.mode) {
      case 'waits':
        p.pose = Math.sin(time * 1.3 + c.id * 2.4) > 0.7 ? 'cheer' : 'stand';
        if (this.part !== 'crack' && s.toFloe >= 0) {
          this.set(s, 'run');
          this.act(s, 'run', 'spreading out over the ice');
        }
        return;
      case 'run': {
        const far = Math.hypot(s.to.x - c.x, s.to.z - c.z);
        // Everybody has to be on their floe before the ring goes.
        const left = this.go(s, Math.max(s.speed, Math.min(14, far / Math.max(0.3, this.goesAt - time - 0.8))), dt);
        c.y = ICE_TOP;
        if (left === 0) {
          s.floe = s.toFloe;
          this.stand(s);
        } else if (left < s.slipsAt) {
          s.slipsAt = -1;
          this.set(s, 'down', time + LIES);
          this.act(s, 'floored', 'flat on the ice');
          s.from = { x: c.x + Math.sin(c.heading) * 2.2, z: c.z + Math.cos(c.heading) * 2.2 };
        }
        return;
      }
      case 'still':
        // The winner has nothing left to think about, unless their floe goes after all.
        if (time >= s.thinksAt && (!this.result || this.going(s.floe))) this.think(s);
        return;
      case 'move': {
        // The floe they were heading for went under before they got there.
        if (s.floe !== s.toFloe && this.gone(s.toFloe)) return this.stand(s);
        const left = this.go(s, s.speed, dt), at = this.field.at(c.x, c.z);
        if (at && (at.i === s.toFloe || at.i === s.floe)) s.floe = at.i;
        if (left === 0) {
          s.floe = s.toFloe;
          this.stand(s);
        } else if (left < s.slipsAt) this.slip(s, c.heading);
        return;
      }
      case 'leap': {
        const u = clamp((time - s.since) / (s.until - s.since), 0, 1), long = s.until - s.since;
        host.put(p, s.from.x + (s.to.x - s.from.x) * u, ICE_TOP + 4 * u * (1 - u) * 0.95 * long, s.from.z + (s.to.z - s.from.z) * u);
        if (u < 1) return;
        s.floe = s.toFloe;
        if (this.gone(s.floe) || (!this.result && random() < SHORT)) return this.drop(s);
        this.stand(s);
        if (random() < SLIPS.landing) this.slip(s, c.heading);
        // The ice feels it when they land.
        else if (!this.result) this.health[s.floe] = Math.max(Math.min(this.health[s.floe], 0.12), this.health[s.floe] - 0.05);
        return;
      }
      case 'down': {
        const age = time - s.since;
        if (p.pose === 'floored') {
          const u = Math.min(1, age / 0.8), e = 1 - (1 - u) ** 3;
          if (s.floe >= 0) host.put(p, s.from.x + (s.to.x - s.from.x) * e, c.y, s.from.z + (s.to.z - s.from.z) * e);
          else {
            // On the way out they slide on towards their floe.
            const k = Math.min(1, dt * 3);
            host.put(p, c.x + (s.from.x - c.x) * k, ICE_TOP, c.z + (s.from.z - c.z) * k);
          }
          if (time < s.until) return;
          p.pose = 'get-up';
          s.until = time + GETS_UP;
        } else if (time >= s.until) {
          if (s.floe >= 0) return this.stand(s);
          this.set(s, 'run');
          this.act(s, 'run', 'spreading out over the ice');
        }
        return;
      }
      case 'cling':
        if (this.gone(s.floe)) return this.splash(s);
        if (time < s.until && !this.result) return;
        if (this.result || random() < HAULS_OUT + 0.15 * s.grit) {
          this.set(s, 'haul', time + HAULS_FOR);
          this.act(s, 'haul-out', 'climbing back onto the ice');
          host.tell(lineFor(c), [c], 'climbed back onto the ice', { group: 'ice-back', plural: 'climbed back onto the ice' });
          this.scene('back', [s], 72, `${c.name} made it back onto the ice`, 3);
        } else this.splash(s);
        return;
      case 'haul':
        if (time < s.until) return;
        host.put(p, c.x + Math.sin(c.heading) * HAULS_BY, ICE_TOP, c.z + Math.cos(c.heading) * HAULS_BY);
        this.stand(s);
        this.act(s, 'hide', 'getting their breath back');
        s.thinksAt = time + CATCHES_BREATH;
        return;
      case 'fall': {
        const u = clamp((time - s.since) / 0.4, 0, 1);
        host.put(p, c.x, s.from.x + (SWIM_Y - 0.35 - s.from.x) * u * u, c.z);
        if (u === 1) {
          this.set(s, 'swim');
          this.act(s, 'swim', 'swimming for the edge');
        }
        return;
      }
      case 'swim': return this.swim(s, dt);
      case 'climb':
        if (time < s.until) return;
        host.put(p, c.x + Math.sin(c.heading) * HAULS_BY, ICE_TOP, c.z + Math.cos(c.heading) * HAULS_BY);
        p.dress = BLANKET;
        this.set(s, 'ashore');
        this.act(s, 'walk', 'getting wrapped in a blanket');
        s.to = this.placeToWatch(c);
        return;
      case 'ashore':
        if (this.go(s, 1.5, dt) > 0) return;
        this.set(s, 'dry');
        c.heading = Math.atan2(this.field.x - c.x, this.field.z - c.z);
        this.act(s, 'shiver', 'shivering in a blanket');
        return;
      case 'dry': {
        const warm = time - s.since > 9 && Math.sin(time * 0.5 + c.id * 1.7);
        this.act(s, warm && warm > 0.3 ? 'cheer' : 'shiver', warm && warm > 0.3 ? 'cheering on the ones still on the ice' : 'shivering in a blanket');
      }
    }
  }

  /** The nearest free place in the rows round the hole. The front one fills up first. */
  private placeToWatch({ x, z }: Point): Point {
    const { field, watching, host } = this, a = Math.atan2(x - field.x, z - field.z);
    for (let full = 0; ; full++) for (let row = 0; row < 12; row++) {
      const r = field.hole + 1.9 + row * WATCH_APART;
      if (r > CROWN.lake - 0.9) break;
      const n = Math.floor((Math.PI * 2 * r) / WATCH_APART), k0 = Math.round((a / (Math.PI * 2)) * n);
      for (let j = 0; j < 9; j++) {
        const k = (k0 + (j % 2 ? 1 : -1) * ((j + 1) >> 1) + n) % n, key = `${row}/${k}`;
        if ((watching.get(key) ?? 0) > full) continue;
        watching.set(key, full + 1);
        const at = ((k + (row % 2) / 2) / n) * Math.PI * 2, d = r + between(host.random, -0.12, 0.12);
        return { x: field.x + Math.sin(at) * d, z: field.z + Math.cos(at) * d };
      }
    }
  }

  private swim(s: Skater, dt: number) {
    const { time } = this.host, { c } = s.p;
    // They need a moment to come up and get their breath back.
    const started = time - s.since > 1.3;
    const { x, z, hole } = this.field, a = Math.atan2(c.x - x, c.z - z), out = Math.hypot(c.x - x, c.z - z);
    s.to = { x: x + Math.sin(a) * (hole + 1), z: z + Math.cos(a) * (hole + 1) };
    const floe = this.field.at(c.x, c.z);
    // Whoever has ice over their head goes under it, and comes up on the far side.
    const under = floe !== null && !floe.shelf && !this.gone(floe.i);
    const ahead = this.field.at(c.x + Math.sin(c.heading) * 0.9, c.z + Math.cos(c.heading) * 0.9);
    const dives = under || (ahead !== null && !ahead.shelf && !this.gone(ahead.i));
    if (started) this.go(s, under ? SWIMS * 1.7 : SWIMS, dt);
    const y = dives && started ? DIVE_Y : SWIM_Y;
    c.y += clamp(y - c.y, -2.6 * dt, 2.6 * dt);
    // Out where the solid ice begins, which comes to meet them once the lake freezes over again.
    const edge = holeAt({ cracksAt: this.beganAt, closesAt: this.closesAt }, hole, time) - 0.35;
    if (out < edge) return;
    this.host.put(s.p, x + Math.sin(a) * Math.max(0, edge), CLING_Y, z + Math.cos(a) * Math.max(0, edge), a);
    this.set(s, 'climb', time + HAULS_FOR);
    this.act(s, 'haul-out', 'climbing out of the water');
  }

  // --- Falling in ----------------------------------------------------------

  /** Nothing under their feet any more. Some manage to grab the edge of the next floe. */
  private drop(s: Skater) {
    const { host } = this, { c } = s.p, { random } = host;
    s.dropsAt = Infinity;
    if (this.dry.length === 1) return this.rescue(s);
    const here = this.field.at(c.x, c.z) ?? this.field.floes[Math.max(0, s.floe)];
    // Whoever leapt too short is right in front of the floe they wanted.
    const near = [here.i, ...here.links].filter((i) => !this.going(i)).map((i) => ({ i, e: edgeOf(this.field.floes[i], c.x, c.z) }))
      .map((o) => ({ ...o, d: Math.hypot(o.e.x - c.x, o.e.z - c.z) })).sort((a, b) => a.d - b.d)[0];
    if (!s.grabbed && near && near.d < 2.3 && random() < GRABS + 0.15 * s.grit + (this.dry.length <= 3 ? 0.35 : 0)) {
      s.grabbed = true;
      this.set(s, 'cling', host.time + between(random, 2.2, 4));
      [s.floe, s.toFloe] = [near.i, -1];
      const { e } = near;
      host.put(s.p, e.x + e.outX * 0.35, CLING_Y, e.z + e.outZ * 0.35, Math.atan2(-e.outX, -e.outZ));
      this.act(s, 'cling', 'hanging on to the edge of the ice');
      return this.scene('cling', [s], 82, `${c.name} is hanging on to the edge of the ice`, 5);
    }
    this.splash(s);
  }

  private splash(s: Skater) {
    const { host } = this, { c } = s.p;
    if (this.dry.length === 1) return this.rescue(s);
    s.out = true;
    [s.floe, s.toFloe] = [-1, -1];
    s.from = { x: c.y, z: 0 };
    this.set(s, 'fall');
    this.act(s, 'swim', 'in the freezing water');
    const place = this.dry.length;
    this.dry.splice(this.dry.indexOf(s), 1);
    this.wet.push(s);
    host.gain(c, 'Toughness', 1.5);
    if (place <= 3 && this.all.length > 6) host.tell(lineFor(c) - 1, [c], `came ${ordinal(place)} on the thin ice`);
    else host.tell(lineFor(c), [c], 'fell through the ice', { group: 'ice-in', plural: 'fell through the ice' });
    if (c.userId || this.dry.length < 20) this.scene('splash', [s], 48, `${c.name} fell in and came ${ordinal(place)}`, 3);
    if (this.dry.length === 1) this.win(this.dry[0]);
  }

  private win(s: Skater) {
    this.result = {
      places: [s, ...[...this.wet].reverse()].map((o) => [o.p.c]),
      won: 'was the last one dry on the thin ice', note: 'The last one dry',
    };
    this.closesAt = this.host.time + CLOSES_AFTER;
    this.bolt = null;
    this.struck = [];
    if (this.part === 'bolt') this.setPart('ice');
    if (s.dropsAt < Infinity || (s.floe >= 0 && this.gone(s.floe))) this.rescue(s);
  }

  /** The last one never gets wet. The leap of their life takes them to ice that holds. */
  private rescue(s: Skater) {
    s.dropsAt = Infinity;
    const { c } = s.p, { floes, count } = this.field;
    let best = -1, bestD = Infinity;
    for (let i = 0; i < count; i++) {
      const d = this.going(i) ? Infinity : Math.hypot(floes[i].x - c.x, floes[i].z - c.z);
      if (d < bestD) [best, bestD] = [i, d];
    }
    this.leapTo(s, best);
  }

  /** With one floe left there is nowhere to run, so it tips until only one of them is still on it. */
  private tip() {
    const { host } = this, { random, time } = host;
    if (this.whole > 1 || this.result) return;
    if (this.tipsAt === Infinity) this.tipsAt = time + between(random, ...TIPS);
    if (time < this.tipsAt) return;
    this.tipsAt = time + between(random, ...TIPS) / Math.max(1, this.dry.length / 6);
    const on = this.dry.filter((s) => s.mode === 'still' || s.mode === 'down');
    if (on.length) this.drop(pick(random, on));
  }

  // --- One step -----------------------------------------------------------

  private setPart(part: IcePart) {
    this.part = part;
    this.partAt = this.host.time;
  }

  private direct() {
    const { time } = this.host;
    if (this.part === 'crack' && time >= this.runsAt) {
      this.setPart('run');
      this.goesAt = time + clamp(5 + (7 + 2 * this.field.r) / 9, 8, 14);
      this.sendOut(this.all);
    } else if (this.part === 'run' && time >= this.goesAt) this.setPart('shelf');
    else if (this.part === 'shelf' && time >= this.partAt + SHELF_SHOWS) this.setPart('ice');
    else if (this.part === 'bolt' && time >= this.partAt + BOLT_SHOWS) {
      this.setPart('ice');
      this.bolt = null;
    } else if (this.part === 'ice' && !this.result && this.bolts.length && time > this.goesAt + this.bolts[0] * lasts(this.all.length)) {
      this.bolts.shift();
      if (this.left > 5 && this.whole > 12) this.callBolt();
    }
  }

  step(dt: number) {
    const { host } = this, { time } = host;
    this.direct();
    this.wear(dt);
    for (const s of this.dry) if (s.floe >= 0 && this.gone(s.floe) && s.dropsAt === Infinity && s.mode !== 'leap' && s.mode !== 'cling' && s.mode !== 'haul') s.dropsAt = time + host.random() * 0.35;
    for (const s of [...this.dry]) if (s.dropsAt <= time) this.drop(s);
    this.tip();
    for (const s of this.all) if (s.p.task === 'playing') {
      this.move(s, dt);
      s.p.inTown = false;
    }
    if (this.result) {
      const [winner] = this.dry;
      if (winner.mode === 'still') {
        this.act(winner, 'cheer', 'the last one dry');
        // With the palace behind them, for the camera.
        winner.p.c.heading = CROWN.gate;
      }
    }
    if (time < this.looksAt) return;
    this.looksAt = time + 0.25;
    this.look();
  }

  // --- For the cameras and the screen -------------------------------------

  private scene(kind: string, who: Skater[], score: number, caption: string, seconds: number) {
    if (this.host.time < this.goesAt) return;
    this.scenes.push({ spot: { kind, subjects: who.map((s) => s.p.c.id), score: score + (who[0].p.c.userId ? 8 : 0), caption }, until: this.host.time + seconds });
  }

  private look() {
    const { host, dry } = this, { time } = host;
    // Where they still are, for a camera that wants them all in the picture.
    const near = dry;
    if (time > this.goesAt) {
      const x = near.reduce((a, s) => a + s.p.c.x, 0) / near.length, z = near.reduce((a, s) => a + s.p.c.z, 0) / near.length;
      const r = Math.max(5, ...near.map((s) => Math.hypot(s.p.c.x - x, s.p.c.z - z)));
      const k = 0.15;
      this.hold = { x: this.hold.x + (x - this.hold.x) * k, z: this.hold.z + (z - this.hold.z) * k, r: this.hold.r + (r - this.hold.r) * k };
    }
    this.scenes = this.scenes.filter((s) => s.until > time && s.spot.subjects.every((id) => this.byId.get(id)));
    if (this.scenes.length > 40) this.scenes = this.scenes.slice(-40);
    if (this.result || time < this.goesAt) { this.spots = []; return; }
    const spots = this.scenes.map((s) => s.spot);
    if (dry.length === 2) {
      const [a, b] = dry.map((s) => s.p.c.name);
      spots.push({ kind: 'last-two', subjects: dry.map((s) => s.p.c.id), score: 95, caption: `${a} or ${b}?`, title: { text: 'The last two', note: `${a} and ${b}` } });
    }
    // Best of all is a floe that is about to go, before it does.
    const on = new Map<number, Skater[]>();
    for (const s of dry) if (s.floe >= 0 && s.mode !== 'cling' && s.mode !== 'haul') on.set(s.floe, [...(on.get(s.floe) ?? []), s]);
    for (const [i, who] of on) {
      const goesIn = this.lastsFor(i);
      if (goesIn < 0.4 || goesIn > 9) continue;
      const star = who.find((s) => s.p.c.userId) ?? who[0], { name } = star.p.c;
      const others = who.length - 1;
      spots.push({
        kind: others ? 'crowd' : 'alone', subjects: [star.p.c.id],
        score: 44 + Math.min(20, who.length * 4) + who.filter((s) => s.p.c.userId).length * 3 - Math.abs(goesIn - 3.5) * 3,
        caption: others ? `${name} and ${others === 1 ? 'one other' : `${others} others`} are on cracking ice` : `${name} is on cracking ice`,
      });
    }
    // Something calm to fall back on.
    if (spots.length < 6) for (const s of dry.slice(0, 6)) spots.push({ kind: 'alone', subjects: [s.p.c.id], score: 26, caption: `${s.p.c.name} is ${s.p.doing}` });
    this.spots = spots.sort((a, b) => b.score - a.score).slice(0, 14);
  }

  board(): GameBoard {
    const { left, all, part } = this, over = this.result !== null;
    const name = (s: Skater) => ({ name: s.p.c.name, player: s.p.c.userId !== null });
    const blocks: GameBoard['blocks'] = [];
    if (part === 'crack' || part === 'run') return { name: 'Thin ice', value: COUNT.format(all.length), note: part === 'run' ? 'Everybody onto the ice' : 'The ice is cracking', until: 'players', blocks };
    if (over) blocks.push({ heading: 'Best three', rows: this.result!.places.slice(0, 3).map(([c], i) => ({ rank: String(i + 1), name: c.name, player: c.userId !== null, text: i ? '' : 'stayed dry' })) });
    else if (left <= 5) blocks.push({ heading: 'Still on the ice', rows: this.dry.map((s) => ({ ...name(s), text: s.mode === 'cling' ? 'hanging on' : s.floe >= 0 && this.health[s.floe] < 0.34 ? 'cracking ice' : '' })) });
    const latest = this.wet.slice(-4).reverse();
    if (!over && latest.length) blocks.push({ heading: 'Just fell in', rows: latest.map((s) => ({ ...name(s), text: ordinal(all.length - this.wet.indexOf(s)) })) });
    return { name: 'Thin ice', value: over ? 'Over' : `${COUNT.format(left)} left`, note: 'The last one dry wins', until: over ? '' : `of ${COUNT.format(all.length)}`, blocks };
  }

  facts(): IceFacts {
    const { time } = this.host;
    let health = '';
    const breaks: IceFacts['breaks'] = [];
    for (let i = 0; i < this.field.count; i++) {
      const at = this.breaksAt[i];
      health += at <= time ? 'x' : Math.min(9, Math.floor(this.health[i] * 10));
      if (at < Infinity && time - at < 4) breaks.push([i, +at.toFixed(2)]);
    }
    const { x, z, r } = this.hold;
    return { seed: this.seed, players: this.field.players, health, breaks, cracksAt: this.beganAt, shelfGoesAt: Math.min(1e9, this.goesAt), closesAt: Math.min(1e9, this.closesAt), bolt: this.bolt, hold: { x: +x.toFixed(1), z: +z.toFixed(1), r: +r.toFixed(1) } };
  }
}

export const PLACE = PLACE_NAMES.crown;
/** Metres between the people who watch. */
const WATCH_APART = 0.84;
const BLANKET: Dress = { look: {}, off: [], blanket: true };

export const ICE: GameRules = {
  id: 'ice',
  fewest: 12,
  /** In the middle of the lake, close together, like the seeds of a sunflower. */
  meet(i, { world, random }): Meeting {
    const a = i * 2.39996, d = 0.45 * Math.sqrt(i + 0.6);
    return {
      x: CROWN.x + Math.sin(a) * d + between(random, -0.08, 0.08), y: ICE_TOP, z: CROWN.z + Math.cos(a) * d + between(random, -0.08, 0.08),
      node: world.spots.busstation[0].node, heading: CROWN.gate + between(random, -0.6, 0.6),
    };
  },
  home: 'walk',
  bus: 'crown',
  start: (host, players) => new ThinIce(host, players),
};
