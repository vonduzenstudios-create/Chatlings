import { PRIORITY, type GameBoard } from '../../../shared';
import type { Pose } from '../../feed';
import type { Character } from '../../sim/character';
import { between, pick } from '../../sim/rng';
import { lineFor, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import { TEAMS, teamsFor } from '../paintball/field';
import { CART, cartAt, cartLength, floorAt, glareAt, HALF, HISS, hitsAt, inGlare, onCart, stepAt, THRONE, type CookoffFacts, type Glare, type Haul, type Step, type Taste } from './gaze';
import { across, angleOf, chefDoor, DOORS, INSIDE, KITCHEN, laneOf, LANES, lengthOf, outOf, PASS, passAngle, polar, RINGS, ringsFor, route, sees, SPOTS, spotsBy, WALK, wayFromGate, wrap, type Job, type Point, type Spot } from './kitchen';
import { dishName, MISTAKES, VERDICTS } from './menu';

/**
 * The cook-off in the Gorgon's Kitchen. Teams put out as many dishes as they can, while Gorgon Ramsay walks round in the
 * labyrinth and turns to stone whoever is still standing when he glares at them. Porters wheel the statues out. When the
 * time is up, the team with the most dishes wins, all of it together. Three of its cooks who are still standing show him what they have made.
 * No three.js in here.
 */

// --- Numbers to play with ---------------------------------------------------

/**
 * True for five, four, three or two teams that count dishes. False for everybody by themselves: then he goes on until only
 * three are left, and those three show their dishes.
 */
export const TEAM_PLAY = true;

/** Seconds from the start: the lid opens, he shouts, the teams are drawn, and off they go. */
export const OPENING = { lid: 0.9, up: 2.6, roar: 3.4, draw: 5.4, cook: 11.2 };
/** Seconds of cooking, for this many people. */
const lasts = (players: number) => 112 + 12 * Math.log10(players);
/** The last seconds of it, when he goes faster and so does everybody else. */
export const RUSH = 30;
/** The share of all people who are still standing when time is up. In each team it is never fewer than that share either, up to three. */
const STANDING = 0.3, FLOOR = 3;
/** How far his eyes reach, in metres, for few and for many people. */
const rangeFor = (players: number) => Math.min(20, 12.5 + 2.6 * Math.log10(players));
/** Metres per second of his walk, at first and in the rush. He goes a little faster through a full kitchen. */
const PROWL = { usual: 3.5, rush: 4.6 };
/** Seconds that a glare lasts, and how far he turns his head in it, in radians. */
const SWEEP = { takes: 2.3, turns: 1.15 };
/** The most that skills do, near 1000: they take this share off the chance to be too slow, or off the time that a dish takes. */
const TILT = { Stealth: 0.18, Luck: 0.06, Cooking: 0.16 };
/** Seconds of work on each part of a dish. */
const WORK: Record<Job, [number, number]> = { fetch: [2, 3.2], chop: [3.4, 5], cook: [4.6, 7] };
/** Metres per second of people with a dish to finish, and of people who run for cover. */
const PACE: [number, number] = [3.3, 4.3], FLEES = 5.4;
/** In every other round or so, somebody's pan is so shiny that he turns himself to stone. */
const SHINY = 0.6, STIFF = 4.2;
/** Seconds after time is up until the first taste, at the soonest, and for each taste. */
const JUDGE = { walk: 6.6, runs: 6.4, each: 3.9, verdict: 1.6 };
const STEPS: Job[] = ['fetch', 'chop', 'cook'];

type Mode = 'wait' | 'walk' | 'work' | 'serve' | 'flee' | 'hop' | 'duck' | 'rooted' | 'stone' | 'cart' | 'climb' | 'out' | 'stop' | 'crowd' | 'show' | 'won';

interface Cook {
  p: Player;
  c: Character;
  /** Index into TEAMS, or -1 before the teams are drawn. */
  team: number;
  mode: Mode;
  since: number; until: number;
  /** The way that they are on, and how far from the middle of a lane they keep. */
  way: Point[]; aside: number; v: number;
  spot: Spot | null;
  /** Which part of the dish comes next, and seconds of work left on it. */
  step: number; togo: number;
  dish: string;
  dishes: number;
  /** The best they have put out, and how good it was, from 0 to 1. */
  best: { dish: string; good: number };
  nimble: number; hand: number;
  /** Where to duck, and whether that is on the other side of the counter that they run to. */
  cover: { x: number; z: number; over: boolean; until: number } | null;
  hop: { x0: number; z0: number; x1: number; z1: number; then: 'duck' | 'back' } | null;
  /** They won't make it this time, and why. */
  slow: string | null;
  shiny: boolean;
  outAt: number;
  haul: Haul | null;
  y0: number;
}
interface Team { cooks: Cook[]; left: number; dishes: number; good: number }

const COUNT = new Intl.NumberFormat('en');
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const share = (skill: number) => skill / (skill + 300);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

const BY_JOB = Object.fromEntries(STEPS.map((j) => [j, SPOTS.filter((s) => s.job === j)])) as Record<Job, Spot[]>;
const BUSY: Record<Job, { pose: Pose; doing: string }> = {
  fetch: { pose: 'rummage', doing: 'looking for something to cook' }, chop: { pose: 'dice', doing: 'chopping as fast as they can' }, cook: { pose: 'cook', doing: 'cooking' },
};

export class Cookoff implements Game {
  /** `rise` is the opening and `cook` the round. In `rush` time is nearly up, `stop` is the end of it, and `judge` the tasting. */
  part: 'rise' | 'cook' | 'rush' | 'stop' | 'judge' = 'rise';
  partAt: number;
  spots: GameSpot[] = [];
  result: GameResult | null = null;
  readonly all: Cook[] = [];
  teams: Team[] = [];
  private readonly beganAt: number;
  private cookAt: number;
  private endsAt = Infinity;
  private agenda: { at: number; run: () => void }[] = [];
  private walk: Step[] = [];
  private glares: Glare[] = [];
  private stiff: [number, number] | null = null;
  private wasStiff = false;
  private range = 14;
  private rings = 2;
  private started = 0;
  private hauls: Haul[] = [];
  private stones: { r: Cook; at: number; why: string }[] = [];
  private free: number[] = [];
  private taken = new Uint16Array(SPOTS.length);
  private hits = 0;
  private glared = 0;
  private walked = [0, 0];
  private tastes: Taste[] = [];
  private finalists: Cook[] = [];
  private served: { r: Cook; at: number; dish: string }[] = [];
  private shine: { r: Cook; at: number } | null = null;
  private winners = -1;
  private asked = false;
  private looksAt = 0;

  constructor(private host: GameHost, players: Player[], private readonly teamPlay = TEAM_PLAY) {
    const { time } = host;
    this.beganAt = this.partAt = time;
    this.cookAt = time + OPENING.cook;
    this.walk = [[time, THRONE.x, THRONE.z - 0.6], [time + OPENING.up, THRONE.x, THRONE.z - 0.6], [time + OPENING.up + 0.8, THRONE.x, THRONE.z]];
    for (const p of players) this.add(p);
    this.on(time + OPENING.draw, () => this.draw());
    this.on(this.cookAt, () => this.begin());
  }

  private get playing() { return this.all.filter((r) => r.outAt === Infinity); }
  get left() { let n = 0; for (const r of this.all) if (r.outAt === Infinity) n++; return n; }

  add(p: Player) {
    const { host } = this, { random } = host;
    p.held = null;
    p.place = KITCHEN.name;
    p.inTown = false;
    p.doing = 'waiting for the chef';
    const tilt = (s: 'Stealth' | 'Luck' | 'Cooking') => TILT[s] * share(host.skill(p.c, s));
    const r: Cook = {
      p, c: p.c, team: -1, mode: 'wait', since: host.time, until: 0, way: [], aside: between(random, -0.85, 0.85), v: between(random, ...PACE), spot: null, step: 0, togo: 0, dish: dishName(random), dishes: 0,
      best: { dish: '', good: 0 }, nimble: tilt('Stealth') + tilt('Luck'), hand: tilt('Cooking'), cover: null, hop: null, slow: null, shiny: false, outAt: Infinity, haul: null, y0: 0,
    };
    this.all.push(r);
    if (this.teams.length) this.assign(r, this.teams.reduce((a, t, i) => (t.cooks.length < this.teams[a].cooks.length ? i : a), 0));
  }

  private on(at: number, run: () => void) {
    this.agenda.push({ at, run });
    this.agenda.sort((a, b) => a.at - b.at);
  }
  private setPart(part: Cookoff['part']) {
    this.part = part;
    this.partAt = this.host.time;
  }

  // --- Teams ------------------------------------------------------------------

  /** Five teams if everybody can be shared out evenly, or else four, three or two. */
  private draw() {
    const { host, all } = this, { random } = host;
    if (this.teamPlay && !this.asked && teamsFor(all.length) === null) {
      this.asked = true;
      host.recruit?.();
    }
    const n = all.length, count = !this.teamPlay ? 1 : teamsFor(n) ?? (n >= 25 ? 5 : n >= 9 ? 3 : 2);
    this.teams = Array.from({ length: count }, () => ({ cooks: [], left: 0, dishes: 0, good: 0 }));
    const luck = new Map(all.map((r) => [r, random() + (r.c.userId ? 0 : 1)]));
    [...all].sort((a, b) => luck.get(a)! - luck.get(b)!).forEach((r, i) => this.assign(r, i % count));
  }

  private assign(r: Cook, team: number) {
    r.team = team;
    this.teams[team].cooks.push(r);
    this.teams[team].left++;
    r.p.crew = this.teamPlay ? team : TEAMS.length;
    r.p.doing = this.teamPlay ? `cooking for ${this.name(team)}` : 'ready to cook';
  }
  /** How they are called: "the Red team". */
  private name(team: number) { return `the ${TEAMS[team].name} team`; }
  /** This many of a team always stay on their feet. */
  private floor(t: Team) { return this.teamPlay ? clamp(Math.round(t.cooks.length * STANDING * 1.2), 1, FLOOR) : 3; }

  private begin() {
    const { all, host: { time } } = this, n = (this.started = all.length);
    this.setPart('cook');
    this.cookAt = time;
    this.endsAt = time + lasts(n);
    this.range = rangeFor(n);
    this.rings = ringsFor(n);
    this.free = Array.from({ length: clamp(Math.ceil(n / 7), 2, 22) }, (_, i) => i);
    this.on(this.endsAt - RUSH, () => this.setPart('rush'));
    if (this.teamPlay) this.on(this.endsAt, () => this.timeUp());
    // Down from the stage, between the serving counters.
    const door = polar(LANES[0], chefDoor(this.teams.length));
    this.stroll([door], 3.2, time + 0.3);
    this.prowl();
  }

  // --- What he does -----------------------------------------------------------

  /** Lays down his next steps, from the end of the last ones. Gives back when he is there. */
  private stroll(way: Point[], speed: number, from: number): number {
    const last = this.walk[this.walk.length - 1];
    let [at, x, z] = [Math.max(from, last[0]), last[1], last[2]];
    if (at > last[0]) this.walk.push([at, x, z]);
    for (const p of way) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < 0.05) continue;
      at += d / speed;
      this.walk.push([at, p.x, p.z]);
      [x, z] = [p.x, p.z];
    }
    return at;
  }

  /** How many should be left by then. It goes down by the same share all the time. */
  private due(time: number) {
    const k = clamp((time - this.cookAt) / (this.endsAt - 4 - this.cookAt), 0, 1), end = this.teamPlay ? Math.max(this.teams.reduce((sum, t) => sum + this.floor(t), 0), this.started * STANDING) : 3;
    return this.started * (Math.min(1, end / this.started) ** k);
  }

  /** On to where he finds people, and there he glares at them. */
  private prowl() {
    const { host: { time, random }, playing } = this, last = this.walk[this.walk.length - 1];
    const here = { x: last[1], z: last[2] }, rush = this.part === 'rush' || time > this.endsAt - RUSH, speed = (rush ? PROWL.rush : PROWL.usual) + 0.35 * Math.log10(this.started / 16 + 1);
    // A look at some of them is enough to know where most are.
    const prey = playing.filter((r) => r.p.task === 'playing'), some = prey.length > 160 ? Array.from({ length: 160 }, () => pick(random, prey)) : prey, each = prey.length / Math.max(1, some.length);
    const want = Math.max(1, this.left - this.due(time + 8)) * 3.2;
    let best = -Infinity, way: Point[] = [], yaw = 0;
    for (let i = 0; i < 26; i++) {
      const who = pick(random, some.length ? some : this.all), lane = clamp(laneOf(outOf(who.c)) + Math.floor(random() * 3) - 1, 0, this.rings);
      const at = polar(LANES[lane], angleOf(who.c) + ((random() - 0.5) * 16) / LANES[lane]), path = route(here, at), long = lengthOf(here, path);
      if (long < 6 || long > (rush ? 26 : 38)) continue;
      const seen = some.filter((r) => far(r.c, at) < this.range - 1 && sees(at, r.c, false)).map((r) => Math.atan2(r.c.x - at.x, r.c.z - at.z));
      let most = 0, toward = random() * 6;
      for (const a of seen.length > 24 ? seen.slice(0, 24) : seen) {
        const n = seen.filter((b) => Math.abs(wrap(a - b)) < SWEEP.turns / 2 + HALF * 0.8).length;
        if (n > most) [most, toward] = [n, a];
      }
      const score = (10 * Math.min(want, most * each)) / want - long * 0.13 + random() * 1.5;
      if (score > best) [best, way, yaw] = [score, path, toward];
    }
    if (best === -Infinity) way = route(here, polar(LANES[Math.floor(random() * (this.rings + 1))], random() * 6.3));
    const from = this.stroll(way, speed, time) + 0.1, side = random() < 0.5 ? 1 : -1, hit = from + (rush ? 0.85 : 1) * HISS;
    const g: Glare = { from, hit, until: hit + SWEEP.takes, a: yaw - (side * SWEEP.turns) / 2, b: yaw + (side * SWEEP.turns) / 2 };
    // Not when time is up already.
    if (this.teamPlay && g.until > this.endsAt - 0.3) return;
    this.glares = [...this.glares.slice(-1), g];
    this.on(g.from, () => this.hiss(g));
    this.on(g.hit, () => { this.hits = 0; });
  }

  private danger(g: Glare, r: Cook, chef: Point) {
    const d = far(r.c, chef), a = Math.atan2(r.c.x - chef.x, r.c.z - chef.z), middle = g.a + wrap(g.b - g.a) / 2;
    return d < this.range + 2 && Math.abs(wrap(a - middle)) < Math.abs(wrap(g.b - g.a)) / 2 + HALF + 2.2 / Math.max(3, d);
  }

  /** His snakes hiss. Whoever is quick enough is behind something before he looks. */
  private hiss(g: Glare) {
    const { host, playing } = this, { random } = host, chef = stepAt(this.walk, g.hit);
    this.glared++;
    const near = playing.filter((r) => r.p.task === 'playing' && this.danger(g, r, chef));
    const seen = near.filter((r) => hitsAt(g, chef, this.range - 0.3, r.c) !== null && sees(chef, r.c, false));
    // Somebody with a very clean pan.
    if (!this.wasStiff && this.glared > 2 && this.started > 5 && g.until < this.endsAt - 8 && random() < SHINY / 3) {
      const r = seen.filter((o) => { const d = far(o.c, chef); return d > 3.5 && d < 11; }).sort((a, b) => Number(!!b.c.userId) - Number(!!a.c.userId) || random() - 0.5)[0];
      if (r) this.reflect(g, r, hitsAt(g, chef, this.range, r.c)!);
    }
    const wanted = this.left - this.due(g.until), exact = clamp(wanted, 0, seen.length);
    let n = Math.floor(exact) + (random() < exact % 1 ? 1 : 0);
    if (this.left - n < 3) n = Math.max(0, this.left - 3);
    const spare = this.teams.map((t) => t.left - this.floor(t));
    const lots = seen.filter((r) => !r.shiny).map((r) => ({ r, key: random() ** (1 / (1 - r.nimble)) })).sort((a, b) => b.key - a.key);
    for (const { r } of lots) {
      const at = hitsAt(g, chef, this.range, r.c)!;
      if (n <= 0 || spare[r.team] <= 0 || at > g.until - 0.05) continue;
      spare[r.team]--;
      n--;
      r.slow = pick(random, MISTAKES);
    }
    for (const r of near) {
      if (r.slow) {
        // Rooted to the spot, or still busy.
        if (r.mode !== 'work') this.set(r, 'rooted', random() < 0.5 ? 'panic' : 'found', 'staring at the chef');
      } else if (!r.shiny) this.evade(r, g, chef);
    }
    this.on(g.until, () => this.calm());
  }

  private reflect(g: Glare, r: Cook, at: number) {
    r.shiny = true;
    this.wasStiff = true;
    g.b = g.a + wrap(g.b - g.a) * clamp((at + 0.25 - g.hit) / (g.until - g.hit), 0.1, 1);
    g.until = Math.max(g.hit + 0.35, at + 0.25);
    this.stiff = [g.until - 0.05, g.until + STIFF];
    this.set(r, 'duck', 'guard', 'holding up a very shiny pan', g.until + 1.2 - this.host.time);
    r.p.held = 'frying-pan';
    r.c.heading = Math.atan2(stepAt(this.walk, g.hit).x - r.c.x, stepAt(this.walk, g.hit).z - r.c.z);
    this.on(g.until, () => {
      this.shine = { r, at: g.until };
      this.host.tell(PRIORITY.big, [r.c], 'held up a shiny pan, and Gorgon Ramsay turned himself to stone');
      this.host.gain(r.c, 'Luck', 1);
    });
  }

  /** The glare is over, and everybody takes a breath. */
  private calm() {
    for (const r of this.all) { r.slow = null; r.shiny = false; if (r.mode === 'rooted') this.resume(r); }
    const { stiff, host: { time } } = this, over = this.teamPlay ? time > this.endsAt - 1 : this.left <= 3;
    if (!this.teamPlay && (over || time > this.endsAt + lasts(this.started) * 0.6)) return this.timeUp();
    if (stiff && stiff[1] > time) return this.on(stiff[1] + 0.5, () => this.prowl());
    this.on(time + (this.part === 'rush' ? 0.2 : 0.7), () => this.prowl());
  }

  // --- Out of his sight -------------------------------------------------------

  private evade(r: Cook, g: Glare, chef: Point) {
    const { host: { time, random } } = this, { c } = r;
    const hidden = (p: Point) => !sees(chef, p, true) || far(chef, p) > this.range + 1.5;
    if (r.mode === 'hop' || r.mode === 'flee') return;
    let best = Infinity, cover: Cook['cover'] = null;
    const consider = (x: number, z: number, over: boolean, d: number) => { if (d < best && hidden({ x, z })) [best, cover] = [d, { x, z, over, until: 0 }]; };
    if (r.mode === 'work' || r.mode === 'duck') consider(c.x, c.z, false, 0);
    for (const s of spotsBy(c)) {
      // On this side of the ring only. From here they get no further than that.
      const d = far(s, c) + this.taken[s.n] * 0.15;
      if (d > 4 || s.lane !== laneOf(outOf(c))) continue;
      consider(s.x, s.z, false, d);
      if (!s.unit.tall) { const o = across(s); consider(o.x, o.z, true, d + 1.6); }
    }
    const wait = between(random, 0.08, 0.5), soon = (hitsAt(g, chef, this.range + 2, c) ?? g.hit) - time;
    if (!cover || wait + best / FLEES > soon) return this.shield(r, chef, g.until);
    const to: NonNullable<Cook['cover']> = cover;
    to.until = g.until + between(random, 0.1, 0.8);
    r.cover = to;
    this.on(time + wait, () => {
      if (r.outAt < Infinity || r.cover !== to || this.part === 'stop' || this.part === 'judge' || r.mode === 'hop') return;
      r.way = [{ x: to.x, z: to.z }];
      if (to.over) {
        // Up to this side of the counter first.
        const inward = outOf(to) < outOf(c), ring = RINGS[clamp(laneOf(outOf(c)) - (inward ? 1 : 0), 0, RINGS.length - 1)];
        r.way = [polar(ring + (inward ? 0.97 : -0.97), angleOf(to))];
      }
      this.set(r, 'flee', 'run', 'running for cover');
    });
  }

  /** Nothing to hide behind. A pan will have to do. */
  private shield(r: Cook, chef: Point, until: number) {
    this.set(r, 'duck', 'hide', 'hiding behind a frying pan', until + 0.3 - this.host.time);
    r.p.held = 'frying-pan';
    r.c.heading = Math.atan2(chef.x - r.c.x, chef.z - r.c.z);
  }

  private jump(r: Cook, to: Point, then: 'duck' | 'back') {
    const { c } = r;
    r.hop = { x0: c.x, z0: c.z, x1: to.x, z1: to.z, then };
    c.heading = Math.atan2(to.x - c.x, to.z - c.z);
    this.set(r, 'hop', 'leap', 'jumping over a counter');
  }

  /** Back to work, wherever they are. */
  private resume(r: Cook) {
    const { c, spot } = r;
    r.cover = null;
    r.p.held = null;
    if (!spot || r.togo <= 0) return r.step < STEPS.length ? this.next(r) : this.serve(r);
    // On the wrong side of their counter.
    const side = across(spot);
    if (far(side, c) < 1.2) return this.jump(r, spot, 'back');
    this.go(r, spot, 'walk', 'on the way back to the stove');
  }

  // --- Dishes -----------------------------------------------------------------

  private set(r: Cook, mode: Mode, pose: Pose, doing: string, seconds = Infinity) {
    const { time } = this.host;
    r.mode = mode;
    r.since = time;
    r.until = time + seconds;
    r.p.pose = pose;
    r.p.doing = doing;
    r.p.speed = 0;
  }

  private go(r: Cook, to: Point, mode: 'walk' | 'serve', doing: string) {
    r.way = route(r.c, to, r.aside);
    this.set(r, mode, mode === 'serve' ? 'serve' : 'run', doing);
  }
  private leave(r: Cook) {
    if (r.spot) this.taken[r.spot.n]--;
    r.spot = null;
  }

  /** To the next place that they need, in their own team's part of the kitchen if there is one. */
  private next(r: Cook) {
    const { random } = this.host, job = STEPS[r.step], list = BY_JOB[job], home = passAngle(r.team, this.teams.length), wide = Math.PI / this.teams.length;
    this.leave(r);
    let best = Infinity, spot = list[0];
    for (const s of list) {
      if (s.unit.ring >= this.rings) break;
      // Rather in the same lane, because the way into another may be long.
      const cost = far(s, r.c) + (s.lane === laneOf(outOf(r.c)) ? 0 : 4) + this.taken[s.n] * 40 + 9 * Math.max(0, Math.abs(wrap(s.a - home)) - wide) + random() * 7;
      if (cost < best) [best, spot] = [cost, s];
    }
    this.taken[spot.n]++;
    r.spot = spot;
    r.togo = between(random, ...WORK[job]) * (1 - r.hand) * (0.9 + 0.14 * Math.log10(this.started)) * (this.part === 'rush' ? 0.8 : 1);
    this.go(r, spot, 'walk', job === 'fetch' ? 'on the way to the pantry' : job === 'chop' ? 'looking for a free board' : 'on the way to the stove');
  }

  private serve(r: Cook) {
    this.leave(r);
    const a = passAngle(r.team, this.teams.length) + between(this.host.random, -0.85, 0.85) * PASS.half;
    this.go(r, polar(KITCHEN.pass + PASS.d / 2 + 0.5, a), 'serve', `carrying a ${r.dish} to the counter`);
  }

  private deliver(r: Cook) {
    const { random, time } = this.host, good = clamp(0.25 + 0.55 * random() + r.hand * 1.2, 0, 1), t = this.teams[r.team];
    r.dishes++;
    t.dishes++;
    t.good += good;
    if (good > r.best.good) r.best = { dish: r.dish, good };
    this.served.push({ r, at: time, dish: r.dish });
    if (this.served.length > 40) this.served.splice(0, 20);
    r.dish = dishName(random);
    r.step = 0;
    this.next(r);
  }

  // --- Stone --------------------------------------------------------------------

  private petrify(r: Cook) {
    const { host } = this, { time } = host, why = r.slow!;
    this.leave(r);
    r.slow = null;
    r.outAt = time;
    this.teams[r.team].left--;
    this.hits++;
    r.p.stone = 1;
    r.p.held = null;
    this.set(r, 'stone', 'statue', 'a statue now');
    this.stones.push({ r, at: time, why });
    host.tell(lineFor(r.c), [r.c], `${why}, and was turned to stone`, { group: 'cookoff-stone', plural: 'were turned to stone by Gorgon Ramsay' });
    host.gain(r.c, 'Cooking', 1 + r.dishes * 0.4);
  }

  /** Sends out the porters who are free. The dish that somebody was working on is lost. */
  private dispatch() {
    const { time } = this.host, g = glareAt({ glares: this.glares }, time), most = this.started > 120 ? 3 : 1;
    if (!this.free.length) return;
    const waiting = this.stones.filter(({ r, at }) => r.mode === 'stone' && !r.haul && time - at > 1.5).sort((a, b) => Number(!!b.r.c.userId) - Number(!!a.r.c.userId) || a.at - b.at);
    for (const { r } of waiting) {
      if (!this.free.length) return;
      if (r.haul) continue;
      // Nobody walks into a glare for a statue.
      if (g && far(stepAt(this.walk, time), r.c) < 9) continue;
      const long = [cartLength(0, r.c), cartLength(1, r.c)], door = long[0] < long[1] ? 0 : 1;
      const group = [r, ...waiting.filter((o) => o.r !== r && !o.r.haul && far(o.r.c, r.c) < 4 && laneOf(outOf(o.r.c)) === laneOf(outOf(r.c))).map((o) => o.r)].slice(0, most);
      const there = time + long[door] / CART.empty, back = there + CART.lifts;
      const h: Haul = { n: this.free.shift()!, door, who: group.map((o) => o.c.id), x: +r.c.x.toFixed(1), z: +r.c.z.toFixed(1), out: time, there, back, home: back + long[door] / CART.full };
      for (const o of group) o.haul = h;
      this.hauls.push(h);
      this.on(h.home, () => {
        this.hauls = this.hauls.filter((o) => o !== h);
        this.free.push(h.n);
        if (!this.result) for (const o of group) this.climbOut(o);
      });
    }
  }

  /** Fresh out of the dishwasher, and up to the others who watch. */
  private climbOut(r: Cook) {
    const h = r.haul!, list = WALK[h.door], n = this.walked[h.door]++, to = list[n % list.length], door = DOORS[h.door];
    r.haul = null;
    r.p.stone = 0;
    const out = KITCHEN.walk - 0.4, from = angleOf(r.c), by = wrap(to.a - from), steps = Math.ceil(Math.abs(by) / 0.1);
    r.way = [polar(out, door + Math.sign(wrap(to.a - door)) * 0.11), ...Array.from({ length: steps }, (_, i) => polar(out, from + (by * (i + 1)) / steps)).filter((p) => Math.abs(wrap(angleOf(p) - door)) > 0.11), { x: to.x, z: to.z }];
    r.y0 = KITCHEN.up;
    this.set(r, 'climb', 'run', 'fresh out of the dishwasher');
  }

  // --- The end --------------------------------------------------------------------

  private timeUp() {
    const { host, teams } = this, { time, random } = host;
    if (this.part === 'stop' || this.part === 'judge') return;
    this.setPart('stop');
    this.endsAt = time;
    this.agenda = this.agenda.filter(({ at }) => at > time && this.hauls.some((h) => h.home === at));
    this.glares = this.glares.filter((g) => g.from <= time);
    for (const r of this.playing) if (r.p.task === 'playing') { this.leave(r); r.p.held = null; r.slow = null; r.c.y = 0; this.set(r, 'stop', 'hands-up', 'keeping their hands off the food'); }
    const score = (t: Team) => t.dishes * 1000 + t.left * 10 + t.good / Math.max(1, t.dishes);
    this.winners = teams.reduce((best, t, i) => (t.left && score(t) > score(teams[best]) || !teams[best].left ? i : best), 0);
    this.finalists = this.best(this.winners).slice(0, 3);
    // Back up to the stage, where three of them wait with a plate.
    this.walk = this.walk.filter(([at]) => at < time);
    const now = stepAt(this.walk, time), door = polar(LANES[0], chefDoor(teams.length)), way = outOf(now) < LANES[0] - 0.5 ? [] : route(now, door), long = lengthOf(now, [...way, THRONE]);
    if (!this.walk.length) this.walk.push([time, now.x, now.z]);
    this.walk.push([time, now.x, now.z]);
    // Nobody has to wait long for whoever is the furthest away.
    const ways = this.finalists.map((r) => [...(outOf(r.c) < LANES[0] - 0.5 ? [] : route(r.c, door, r.aside * 0.5)), polar(KITCHEN.stage - 1.2, chefDoor(teams.length))]);
    const takes = Math.max(JUDGE.walk, long / JUDGE.runs + 1.4, ...ways.map((w, i) => lengthOf(this.finalists[i].c, w) / JUDGE.runs + 2.6));
    const home = this.stroll([...way, THRONE], Math.max(3.4, long / (takes - 1.4)), time + 1.2);
    this.finalists.forEach((r, i) => {
      r.way = [...ways[i], this.podium(i)];
      r.v = Math.max(3.2, lengthOf(r.c, r.way) / (takes - 2.2));
    });
    this.on(time + 1.4, () => { for (const r of this.finalists) if (r.p.task === 'playing') this.set(r, 'show', 'serve', `carrying a ${r.best.dish || r.dish} up to the chef`); });
    // The rest of the team comes to cheer for them.
    this.on(time + 1.8, () => {
      for (const r of this.best(this.winners).slice(3, 90)) {
        const a = angleOf(r.c) * 0.55 + between(random, -0.5, 0.5);
        this.go(r, polar(between(random, 10, 12), Math.abs(wrap(a)) > 2.5 ? a * 0.6 : a), 'walk', 'running to the stage');
        r.mode = 'crowd';
      }
    });
    const first = Math.max(home, time + takes) + 0.4;
    this.on(first - 1.2, () => this.setPart('judge'));
    // From one side to the other. Nobody is any better than the others: they have won together.
    const words = [...VERDICTS].map((v) => ({ v, key: random() })).sort((a, b) => a.key - b.key);
    let at = first;
    for (const i of [1, 0, 2]) {
      if (!this.finalists[i]) continue;
      const r = this.finalists[i], stand = this.podium(i);
      this.tastes.push({ id: r.c.id, at: at + 0.9, dish: r.best.dish || r.dish, verdict: words[i].v });
      this.stroll([{ x: stand.x, z: THRONE.z + 0.55 }], 3.4, at);
      at += JUDGE.each;
    }
    this.on(at + JUDGE.verdict - 0.9, () => this.finish());
  }

  /** Where the i-th of the three stands, looking out of the open side of the stage.  */
  private podium(i: number): Point { return { x: KITCHEN.x + [0, -2.9, 2.9][i], z: KITCHEN.z + 2 }; }

  /** The cooks of a team who are still standing, best first. */
  private best(team: number) {
    return this.teams[team].cooks.filter((r) => r.outAt === Infinity && r.p.task === 'playing').sort((a, b) => b.dishes - a.dishes || b.best.good - a.best.good);
  }

  private finish() {
    const { host, teams, winners, finalists } = this;
    if (this.result) return;
    const { dishes } = teams[winners], rank = teams.map((_, i) => i).sort((a, b) => teams[b].dishes - teams[a].dishes), place = new Map(rank.map((t, i) => [t, i]));
    // Everybody in the best team has won, also whoever is a statue by now. The three on the stage are only the first to be seen.
    const mates = [...finalists, ...teams[winners].cooks.filter((r) => !finalists.includes(r))];
    const rest = this.all.filter((r) => r.team !== winners).sort((a, b) => Number(b.outAt === Infinity) - Number(a.outAt === Infinity) || (a.outAt === Infinity ? place.get(a.team)! - place.get(b.team)! || b.dishes - a.dishes : b.outAt - a.outAt));
    this.result = this.teamPlay
      ? { places: [mates.map((r) => r.c), ...rest.map((r) => [r.c])], won: `won the cook-off with ${this.name(winners)}`, note: `With ${COUNT.format(dishes)} dishes`, team: `The ${TEAMS[winners].name} team` }
      : { places: [...finalists, ...mates.filter((r) => !finalists.includes(r)).sort((a, b) => b.outAt - a.outAt)].map((r) => [r.c]), won: 'won the cook-off', note: 'The last one standing with the most dishes' };
    // Water from above washes everybody who is still a statue.
    const { time, random } = host;
    this.hauls = [];
    for (const r of this.all) {
      if (r.outAt === Infinity) host.gain(r.c, 'Cooking', 2 + r.dishes * 0.5), host.gain(r.c, 'Stealth', 1);
      if (r.mode === 'stone' || r.mode === 'cart') this.on(time + between(random, 0.6, 2.6), () => {
        r.p.stone = 0;
        const inside = outOf(r.c) < KITCHEN.wall - 0.5;
        host.put(r.p, r.c.x, inside ? 0 : KITCHEN.up, r.c.z);
        this.set(r, 'won', 'cheer', 'soft again');
      });
    }
  }

  // --- Moving everybody -------------------------------------------------------

  /** Along their way. True once they are there. */
  private follow(r: Cook, v: number, dt: number): boolean {
    const { c, p } = r;
    let left = v * dt, { x, z } = c;
    while (left > 0 && r.way.length) {
      const [to] = r.way, d = Math.hypot(to.x - x, to.z - z);
      if (d > 0.01) c.heading = Math.atan2(to.x - x, to.z - z);
      if (d <= left) { [x, z] = [to.x, to.z]; left -= d; r.way.shift(); } else { x += ((to.x - x) * left) / d; z += ((to.z - z) * left) / d; left = 0; }
    }
    p.speed = v;
    this.host.put(p, x, r.mode === 'climb' ? r.y0 : r.mode === 'show' ? floorAt(x, z) : 0, z, c.heading);
    if (r.way.length) return false;
    p.speed = 0;
    return true;
  }

  private work(r: Cook) {
    const { spot } = r;
    if (!spot) return this.next(r);
    const { pose, doing } = BUSY[spot.job];
    this.host.put(r.p, spot.x, 0, spot.z, spot.heading);
    this.set(r, 'work', pose, spot.job === 'cook' ? `cooking a ${r.dish}` : doing);
  }

  private move(r: Cook, dt: number) {
    const { host, part } = this, { time } = host, { p, c } = r;
    if (p.task !== 'playing') return;
    const over = part === 'stop' || part === 'judge';
    switch (r.mode) {
      case 'wait':
        if (over) return this.set(r, 'stop', 'stand', 'too late to cook');
        if (part === 'rise') { p.pose = time - this.beganAt < OPENING.up + 1.5 ? 'stand' : Math.sin(time * 1.3 + c.id * 2.4) > 0.7 ? 'cheer' : 'stand'; c.heading = Math.atan2(KITCHEN.x - c.x, KITCHEN.z - c.z); }
        else if (time > this.cookAt + (c.id % 10) * 0.07) this.next(r);
        return;
      case 'walk': if (this.follow(r, r.v * (part === 'rush' ? 1.15 : 1), dt)) this.work(r); return;
      case 'serve': if (this.follow(r, r.v * 0.95, dt)) this.deliver(r); return;
      case 'work':
        r.togo -= dt;
        if (r.togo > 0 || r.slow) return;
        r.step++;
        return r.step < STEPS.length ? this.next(r) : this.serve(r);
      case 'flee':
        if (!this.follow(r, FLEES, dt)) return;
        if (r.cover?.over) return this.jump(r, r.cover, 'duck');
        return this.duck(r);
      case 'hop': {
        const h = r.hop!, k = Math.min(1, (time - r.since) / 0.55);
        host.put(p, h.x0 + (h.x1 - h.x0) * k, 1.15 * 4 * k * (1 - k), h.z0 + (h.z1 - h.z0) * k, c.heading);
        if (k < 1) return;
        r.hop = null;
        host.put(p, h.x1, 0, h.z1, c.heading);
        return h.then === 'duck' ? this.duck(r) : this.work(r);
      }
      case 'duck': if (time >= r.until && !r.shiny) this.resume(r); return;
      case 'stone': case 'cart': {
        const h = r.haul;
        if (!h || this.result || time < h.there) return;
        const cart = cartAt(h, time);
        if (!cart) return;
        const on = onCart(cart, h.who.indexOf(c.id), h.who.length), k = clamp((time - h.there) / (CART.lifts * 0.7), 0, 1);
        if (r.mode === 'stone') { r.mode = 'cart'; r.way = [{ x: c.x, z: c.z }]; p.doing = 'on the way out as a statue'; }
        const [from] = r.way;
        host.put(p, from.x + (on.x - from.x) * k, on.y * k + Math.sin(k * Math.PI) * 0.7, from.z + (on.z - from.z) * k, k < 1 ? c.heading : cart.yaw);
        const stone = 1 - Math.round(cart.washed * 5) / 5;
        if (stone !== p.stone) { p.stone = stone; if (stone < 0.5) p.pose = 'shiver'; }
        return;
      }
      case 'climb': if (this.follow(r, 3, dt)) { host.put(p, c.x, KITCHEN.up, c.z, angleOf(c) + Math.PI); this.set(r, 'out', 'stand', 'watching from above the wall'); } return;
      case 'out': {
        const mood = Math.sin(time * 0.6 + c.id * 1.9);
        p.pose = this.result ? 'cheer' : mood > 0.72 ? 'cheer' : mood < -0.8 ? 'film' : 'stand';
        return;
      }
      case 'crowd': if (this.follow(r, Math.max(r.v, 4.4), dt)) this.set(r, 'stop', 'cheer', 'cheering for their team'); return;
      case 'stop':
        if (this.result) return this.set(r, 'won', 'cheer', 'cheering for the winners');
        if (time - r.since > 2.6) {
          c.heading = Math.atan2(KITCHEN.x - c.x, KITCHEN.z - c.z);
          p.pose = r.team === this.winners && Math.sin(time * 1.1 + c.id * 2.2) > 0 ? 'cheer' : 'stand';
          p.doing = 'watching the chef taste';
        }
        return;
      case 'show': {
        if (r.way.length && !this.follow(r, r.v, dt)) return;
        const t = this.tastes.find((o) => o.id === c.id)!, i = this.finalists.indexOf(r), { x, z } = this.podium(i);
        if (p.pose !== 'present' && p.pose !== 'cheer') host.put(p, x, KITCHEN.high, z, 0);
        p.speed = 0;
        p.pose = this.result ? 'cheer' : time > t.at + 1.5 ? 'cheer' : 'present';
        p.doing = `showing a ${t.dish} to the chef`;
        return;
      }
    }
  }

  private duck(r: Cook) {
    const chef = stepAt(this.walk, this.host.time);
    this.set(r, 'duck', 'hide', 'hiding from the chef');
    r.until = Math.max(r.cover?.until ?? 0, this.host.time + 0.2);
    r.c.heading = Math.atan2(chef.x - r.c.x, chef.z - r.c.z);
  }

  // --- One step ---------------------------------------------------------------

  step(dt: number) {
    const { time } = this.host;
    while (this.agenda.length && this.agenda[0].at <= time) this.agenda.shift()!.run();
    for (const r of this.all) this.move(r, dt);
    const g = this.glares[this.glares.length - 1];
    if (g && time >= g.hit && time <= g.until) {
      const chef = stepAt(this.walk, time);
      for (const r of this.all) {
        if (r.outAt < Infinity || r.p.task !== 'playing' || r.shiny || r.mode === 'duck' || r.mode === 'hop' || r.mode === 'stop' || r.mode === 'show' || !inGlare(g, chef, this.range, time, r.c) || !sees(chef, r.c, false)) continue;
        if (r.slow) this.petrify(r);
        else if (r.mode !== 'flee' || sees(chef, r.c, true)) this.shield(r, chef, g.until);
      }
    }
    // Only his last steps are of any use, for his tail.
    while (this.walk.length > 2 && this.walk[1][0] < time - 6) this.walk.shift();
    if (time < this.looksAt) return;
    this.looksAt = time + 0.25;
    if (this.part === 'cook' || this.part === 'rush') this.dispatch();
    this.report();
  }

  // --- For the cameras and the screen -----------------------------------------

  private report() {
    const { host: { time }, part } = this, spots: GameSpot[] = [];
    const add = (kind: string, r: Cook, score: number, caption: string, title?: GameSpot['title'], seconds?: number) => spots.push({ kind, subjects: [r.c.id], score: score + (r.c.userId ? 8 : 0), caption, title, seconds });
    this.spots = spots;
    if (this.result || part === 'rise' || part === 'stop') return;
    if (part === 'judge') {
      const t = [...this.tastes].reverse().find((o) => time > o.at - 1.2) ?? this.tastes[0], r = this.finalists.find((o) => o.c.id === t.id)!;
      if (time < t.at + 0.8) add('taste', r, 95, `Gorgon Ramsay tastes the ${t.dish}`);
      else add('taste', r, 97, t.verdict, { text: t.verdict, note: `${t.dish}, by ${r.c.name}` });
      return;
    }
    if (this.shine && time - this.shine.at < 4) add('shine', this.shine.r, 90, `${this.shine.r.c.name} turned the chef to stone`, { text: 'Right back at him', note: `${this.shine.r.c.name} has a very shiny pan` });
    for (const { r, at, why } of this.stones.slice(-10)) if (time - at < 3 && r.mode === 'stone') add('stone', r, 70 - (time - at) * 3, `${r.c.name} ${why}`);
    let ducks = 0, carts = 0;
    const chef = stepAt(this.walk, time);
    for (const r of this.all) {
      if (ducks > 4 && carts > 1) break;
      if (r.mode === 'duck' && ducks <= 4 && far(r.c, chef) < 9) { ducks++; add('duck', r, 64 - far(r.c, chef), `${r.c.name} is ${r.p.doing}`); }
      if (r.mode === 'cart' && carts <= 1) { carts++; add('cart', r, 46, `${r.c.name} is wheeled out`); }
    }
    for (const { r, at, dish } of this.served.slice(-3)) if (time - at < 2.5) add('dish', r, 42, `${r.c.name} served a ${dish}`);
    const top = this.playing.sort((a, b) => b.dishes - a.dishes || b.best.good - a.best.good).slice(0, 3);
    for (const r of top) if (r.dishes) add('cook', r, 38, `${r.c.name} has served ${r.dishes} ${r.dishes === 1 ? 'dish' : 'dishes'}`);
    const player = this.all.find((r) => r.c.userId && r.outAt === Infinity && r.mode === 'work' && !top.includes(r));
    if (player) add('cook', player, 26, `${player.c.name} is ${player.p.doing}`);
    spots.sort((x, y) => y.score - x.score);
  }

  board(): GameBoard {
    const { all, teams, part, left, host: { time } } = this;
    const row = (r: Cook) => ({ name: r.c.name, player: r.c.userId !== null });
    if (part === 'rise') return { name: 'Cook-off', value: COUNT.format(all.length), note: teams.length > 1 ? `${teams.length} teams` : 'The most dishes win', until: 'cooks', blocks: [] };
    const cooking = part === 'cook' || part === 'rush', togo = Math.max(0, Math.ceil(this.endsAt - time)), over = this.result !== null;
    const blocks: GameBoard['blocks'] = [];
    if (part === 'judge' || over) blocks.push({ heading: 'On the stage', rows: this.tastes.map((t) => ({ ...row(this.finalists.find((r) => r.c.id === t.id)!), text: t.dish })) });
    if (this.teamPlay) blocks.push({ heading: 'Dishes', rows: teams.map((t, i) => ({ t, i })).sort((a, b) => b.t.dishes - a.t.dishes || b.t.left - a.t.left).map(({ t, i }) => ({ name: TEAMS[i].name, player: false, text: cooking ? `${COUNT.format(t.dishes)}, ${COUNT.format(t.left)} left` : COUNT.format(t.dishes) })) });
    if (cooking) {
      const top = all.filter((r) => r.dishes).sort((a, b) => b.dishes - a.dishes || Number(!!b.c.userId) - Number(!!a.c.userId)).slice(0, this.teamPlay ? 3 : 5);
      if (top.length) blocks.push({ heading: 'Best cooks', rows: top.map((r) => ({ ...row(r), text: `${r.dishes} ${r.dishes === 1 ? 'dish' : 'dishes'}${r.outAt < Infinity ? ', stone' : ''}` })) });
    }
    const clock = `${Math.floor(togo / 60)}:${String(togo % 60).padStart(2, '0')}`;
    return {
      name: 'Cook-off', value: over ? 'Over' : cooking && this.teamPlay ? clock : cooking ? `${COUNT.format(left)} left` : 'Time is up',
      note: over ? '' : cooking ? (glareAt({ glares: this.glares }, time) ? 'Hide!' : this.teamPlay ? 'The most dishes win' : 'The last three win') : 'Hands off the pans',
      until: over || !cooking ? '' : this.teamPlay ? `${COUNT.format(left)} of ${COUNT.format(all.length)} standing` : `of ${COUNT.format(all.length)}`, blocks,
    };
  }

  facts(): CookoffFacts {
    const round = (v: number) => +v.toFixed(2);
    return {
      dishes: this.teams.map((t) => t.dishes), walk: this.walk.map(([at, x, z]): Step => [round(at), round(x), round(z)]),
      glares: this.glares.map((g) => ({ from: round(g.from), hit: round(g.hit), until: round(g.until), a: round(g.a), b: round(g.b) })), range: round(this.range),
      stone: this.stiff && [round(this.stiff[0]), round(this.stiff[1])], hauls: this.hauls.map((h) => ({ ...h, out: round(h.out), there: round(h.there), back: round(h.back), home: round(h.home) })),
      tastes: this.tastes.map((t) => ({ ...t, at: round(t.at) })), hits: this.hits, began: round(this.beganAt), cook: round(this.cookAt), ends: this.endsAt === Infinity ? 0 : round(this.endsAt),
    };
  }
}

export const COOKOFF: GameRules = {
  id: 'cookoff',
  fewest: 16,
  bus: 'cookoff',
  way: wayFromGate,
  /** Everybody finds a place at a counter, close to the stage. */
  meet(i, { random, nodeBy }): Meeting {
    const s = MEETS[i % MEETS.length], squeeze = i < MEETS.length ? 0.05 : 0.3;
    return { x: s.x + between(random, -squeeze, squeeze), y: 0, z: s.z + between(random, -squeeze, squeeze), node: nodeBy(INSIDE.x, INSIDE.z), heading: s.a + Math.PI };
  },
  home: 'beam',
  start: (host, players) => new Cookoff(host, players),
};
/** The outer sides of the first ring, then the inner ones, and so on, each from the south round to the north. */
const MEETS = [...SPOTS].sort((a, b) => a.unit.ring - b.unit.ring || b.side - a.side || Math.abs(a.a) - Math.abs(b.a));
