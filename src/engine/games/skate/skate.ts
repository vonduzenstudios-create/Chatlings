import { PRIORITY, type GameBoard } from '../../../shared';
import { PLACE_NAMES } from '../../../shared/layout';
import type { Pose } from '../../feed';
import type { Character } from '../../sim/character';
import { ordinal } from '../../sim/prizes';
import { between, pick } from '../../sim/rng';
import {
  airTime, angleOf, clamp, ease, FINALISTS, FLAT, FLOOD, FOAM, HOME_A, inPool, LANDS, LIFT, liftY, LIP, onTower, outOf, PIPES, POOL, profile, rideAt, round, slotOf, SPAT, SPOUT,
  STAIRS, TAKES_OFF, upTo, waitsAt, waterQ, waterY,
} from '../../skate/pool';
import { halfFor, HOP, newSkater, poseFor, roll, skate, spread, whereIs, type Pack, type Skater, type Trick } from '../../skate/skater';
import { lineFor, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Player } from '../game';

/**
 * The big shred: everybody drops into the Deep End at once and skates until they fall. Whoever falls slides down the plughole,
 * comes flying out of the overflow into the foam, and walks back up to cheer. Half-way through, somebody turns on the tap. The last
 * few still rolling go up the tower, and each of them gets one jump from the top, in front of three judges who are ducks.
 * No three.js in here.
 */

// --- Numbers to play with ---------------------------------------------------

/** Seconds of the opening, and of the countdown after it. */
export const OPENING = 7, READY = 3.4;
/** Seconds of skating before the tap and after the flood, and until the first can fall. */
const FIRST = 27, SECOND = 29, GRACE = 4.5;
/** The share of them that is still rolling when the tap is turned on, and when the water is gone. */
const DRY = 0.56, WET = 0.32;
/** Seconds that somebody wobbles before they fall or don't, and the chance that they don't. */
const WOBBLES: [number, number] = [0.7, 1.3];
const SAVES = 0.34;
/** Chance that a body on the floor takes the legs from under somebody who skates into it. Otherwise they jump over it. */
const BOWLS = 0.45;
/** The most that skills do, at 1000 in all of Running, Toughness and Luck: this much less likely to be the next to fall, and to land badly. */
const TILT = 0.3;
/** Seconds of "four left", of the way up, and of each part of a jump. */
export const STEPS = 1.4;
const CUT = 3.6, LANDED = 2.6, SCORED = 4.2;
export const UP = 7.4;
/** Metres over the rim of the jumps off the tower. */
const HIGH: [number, number] = [8, 13];
const GRAVITY = 9.8;
/** Metres per second on the way back up from the foam. */
const RUNS = 5;

/** The big ones, off the tower. */
export const JUMPS: Trick[] = [
  { name: 'the Bath Towel', pose: 'skate-spread', spins: 0, hard: 0.1 },
  { name: 'the Rubber Duck Grab', pose: 'skate-grab', spins: 1, hard: 0.25 },
  { name: 'the Couch Potato', pose: 'skate-sofa', spins: 0, hard: 0.35 },
  { name: 'the Pancake Double', pose: 'skate-kick', spins: 1, hard: 0.5 },
  { name: 'the Washing Machine', pose: 'skate-grab', spins: 3, hard: 0.65 },
  { name: 'the Somersault', pose: 'skate-flip', spins: 0, hard: 0.75 },
  { name: 'the Tumble Dryer', pose: 'skate-flip', spins: 2, hard: 0.95 },
];
/** The judges, from left to right: what each of them adds, and how moody they are. */
export const DUCKS = [{ name: 'Sir Quacksalot', adds: -0.8, mood: 0.4 }, { name: 'Duchess', adds: 0.1, mood: 0.5 }, { name: 'Bill', adds: 0.7, mood: 1 }];

/**
 * `line` waits on the rim, `step` goes over it. `fall` is head over heels, `slide` on the way down to the plughole, `swept` is in the
 * water. `pipe` can't be seen, `spat` flies out of it, `foam` is in the foam, `walk` on the way back up, `watch` there again.
 * `pro` is in the final.
 */
type Task = 'line' | 'step' | 'ride' | 'wobble' | 'fall' | 'slide' | 'swept' | 'pipe' | 'spat' | 'foam' | 'walk' | 'watch' | 'pro';
type Why = 'wall' | 'speed' | 'trick' | 'crash' | 'bowled' | 'swept' | 'soap';

export interface Shredder {
  p: Player; c: Character; s: Skater;
  task: Task; since: number; until: number;
  /** Their place on the rim, and where they step off it. */
  home: { a: number; r: number };
  why: Why; by: Shredder | null;
  /** How many have fallen before them. Null while they are rolling. */
  out: number | null; outAt: number;
  tricks: number; best: Trick | null;
  /** Below 1 for somebody with skills. */
  clumsy: number;
  /** How far beside the middle they fly out of the pipe. */
  way: number;
  hit: boolean;
  bowled: number;
}

export interface Jump { id: number; high: number; trick: Trick; lands: boolean; marks: number[]; total: number }

/** What the cameras, the view and the sound get. */
export interface SkateFacts {
  players: number;
  /** Game times: when they drop in, when the tap begins to turn, and when the lift begins to go up. Null until it is known. */
  goAt: number; tapAt: number | null; liftAt: number | null;
  /** The middle of the pack, half of how wide it is, and when that was. */
  a: number; half: number; at: number;
  /** The jumps so far. The one that is on now is the last. Marks are only there once the judges have them. */
  jumps: { id: number; high: number; trick: string; lands: boolean; marks: number[] }[];
  /** Finalists in the order that they jump. */
  final: number[];
  /** The latest to fall, newest first, and the latest out of the pipe. */
  falls: { id: number; at: number; why: Why }[];
  spat: { id: number; at: number }[];
}

export const SKATE: GameRules = {
  id: 'skate', fewest: 16, home: 'beam',
  meet(i, host) {
    const { a, r } = slotOf(i);
    return { ...round(a, r), node: host.world.spots.deepend[0].node, heading: a + Math.PI };
  },
  bus: 'deepend',
  way: (x, z) => (outOf(x, z) < FLAT ? upTo(0, true) : outOf(x, z) < POOL.wall ? upTo(angleOf(x, z)) : z < STAIRS.foot + 6 ? [] : [{ x: LANDS.x, y: LANDS.y, z: LANDS.z }]),
  start: (host, players) => new Skate(host, players),
};

export class Skate implements Game {
  part = 'wake';
  partAt: number;
  result: GameResult | null = null;
  spots: GameSpot[] = [];
  readonly riders: Shredder[] = [];
  readonly pack: Pack = { a: HOME_A, half: 1, water: null, bold: 0.5 };
  readonly jumps: Jump[] = [];
  final: Shredder[] = [];
  /** How people fell, for trying out numbers. */
  readonly falls: Record<string, number> = {};
  private goAt: number;
  private tapAt: number | null = null;
  private liftAt: number | null = null;
  private gone = 0;
  private entered: number;
  private latest: SkateFacts['falls'] = [];
  private spat: SkateFacts['spat'] = [];
  private scenes: { spot: GameSpot; until: number }[] = [];
  private titles = new Set<string>();
  private nextLook = 0;
  private rolling: Shredder[] = [];

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = host.time;
    this.goAt = host.time + OPENING + READY;
    players.forEach((p, i) => this.enter(p, slotOf(i)));
    this.entered = this.riders.length;
  }

  private enter(p: Player, home: Shredder['home']) {
    const { random } = this.host, skills = (this.host.skill(p.c, 'Running') + this.host.skill(p.c, 'Toughness') + this.host.skill(p.c, 'Luck')) / 3000;
    // On the bus and on the way, whoever it is may still be anywhere.
    const at = p.task === 'dropping' ? home : { a: angleOf(p.c.x, p.c.z), r: clamp(outOf(p.c.x, p.c.z), POOL.r + 1, POOL.deck) };
    p.place = PLACE_NAMES.deepend;
    p.inTown = false;
    p.board = true;
    p.doing = 'on the edge of the Deep End';
    this.riders.push({
      p, c: p.c, s: newSkater(random, at.a), task: 'line', since: this.host.time, until: Infinity, home: at, why: 'wall', by: null, out: null, outAt: Infinity, tricks: 0, best: null,
      clumsy: 1 - TILT * skills, way: between(random, -1, 1), hit: false, bowled: 0,
    });
  }

  /** Latecomers go in at the top of the stairs, which is where they get to first. */
  add(p: Player) {
    const { random } = this.host, a = Math.PI + between(random, -0.16, 0.16), r = POOL.r + 1.3;
    Object.assign(p.meet, round(a, r), { heading: a + Math.PI });
    this.enter(p, { a, r });
    this.entered++;
  }

  get left() { return this.final.length ? Math.max(1, this.final.length - this.jumps.filter((j) => j.marks.length).length) : this.riders.length - this.gone; }

  // --- From one part to the next ------------------------------------------

  private go(part: string) {
    this.part = part;
    this.partAt = this.host.time;
  }

  step(dt: number) {
    const { host: { time }, part } = this, age = time - this.partAt;
    // Whoever is still running round the rim when it begins drops in from where they are.
    if (time >= this.goAt) for (const r of this.riders) if (r.p.task === 'dropping' && r.p.bus?.phase === 'off' && r.c.y > POOL.rim - 0.1 && !this.final.length) {
      r.p.bus = null;
      r.p.task = 'playing';
      r.home = { a: angleOf(r.c.x, r.c.z), r: clamp(outOf(r.c.x, r.c.z), POOL.r + 0.8, POOL.deck) };
      if (outOf(r.c.x, r.c.z) > POOL.deck) r.home = { a: Math.PI, r: POOL.r + 1.3 };
    }
    switch (part) {
      case 'wake': if (age > OPENING) this.go('ready'); break;
      case 'ready':
        if (time < this.goAt) break;
        this.go('drop');
        this.pack.a = HOME_A;
        this.pack.half = halfFor(this.riders.length);
        break;
      case 'drop': if (age > 4) this.go('session'); break;
      case 'session':
        if (time < this.goAt + FIRST) break;
        this.tapAt = time;
        this.go('tap');
        break;
      case 'tap': if (time > this.tapAt! + FLOOD.comes) this.go('flood'); break;
      case 'flood':
        if (time > this.tapAt! + FLOOD.gone - 1.2) this.go('slippery');
        break;
      case 'last': if (age > CUT) this.toTower(); break;
      case 'lift': if (age > UP) this.jump(); break;
      default: this.jumping(age);
    }
    this.pack.water = this.tapAt === null ? null : waterY(time - this.tapAt);
    this.pack.bold = part === 'slippery' ? 0.75 : 0.55;
    roll(this.pack, dt);
    this.rolling = this.riders.filter((r) => r.task === 'ride' || r.task === 'wobble');
    if (part !== 'lift' && !this.jumps.length) this.cull(time);
    this.meet();
    for (const r of this.riders) if (r.p.task === 'playing') this.move(r, dt);
    if (part === 'slippery' && this.riders.length - this.gone <= FINALISTS) this.cut();
    if (time >= this.nextLook) {
      this.nextLook = time + 0.4;
      this.look();
    }
  }

  // --- Who falls -----------------------------------------------------------

  /** How many should still be rolling now. */
  private wanted(time: number): number {
    const n = this.riders.length, last = Math.min(FINALISTS, Math.max(1, n - 1)), dry = Math.max(last + 3, n * DRY), wet = Math.max(last + 1, n * WET);
    const since = time - this.goAt;
    if (since < FIRST) return n - (n - dry) * clamp((since - GRACE) / (FIRST - GRACE), 0, 1) ** 1.25;
    const flood = time - this.tapAt!;
    // Nothing happens while everybody wonders what that noise is.
    if (flood < FLOOD.gone) return dry - (dry - wet) * clamp((flood - FLOOD.comes - 1) / (FLOOD.sinks - FLOOD.comes), 0, 1);
    // Always the same share of them: hundreds go at first, and at the end one at a time.
    const k = clamp((flood - FLOOD.gone) / SECOND, 0, 1);
    return wet * (last / wet) ** k;
  }

  /** Makes somebody wobble whenever there are more of them left than there should be. */
  private cull(time: number) {
    const { random } = this.host, left = this.riders.length - this.gone, shaky = this.rolling.filter((r) => r.task === 'wobble').length;
    const sure = this.rolling.filter((r) => r.task === 'ride' && time - r.since > 2.4);
    let over = left - this.wanted(time) - shaky * (1 - SAVES);
    for (; over >= 0.98 && sure.length > 1; over -= 1 - SAVES) {
      const [a, b] = [pick(random, sure), pick(random, sure)];
      const r = random() * a.clumsy > random() * b.clumsy ? a : b, wet = this.pack.water !== null;
      if (r.task !== 'ride') continue;
      r.why = wet ? 'swept' : r.s.q > LIP ? 'trick' : this.part === 'slippery' && random() < 0.5 ? 'soap' : r.s.q > FLAT ? 'wall' : 'speed';
      this.set(r, 'wobble', time + between(random, ...WOBBLES));
      if (!wet) this.scene('wobble', [r], 44, `${r.c.name} is wobbling`, 1.4);
    }
  }

  /** May somebody fall who wasn't due? Only a few at a time, and never the last ones. */
  private get spare() { return this.riders.length - this.gone > Math.max(FINALISTS + 1, this.wanted(this.host.time) - 1 - this.riders.length * 0.03); }

  private set(r: Shredder, task: Task, until = Infinity) {
    r.task = task;
    r.since = this.host.time;
    r.until = until;
  }

  private fall(r: Shredder, why: Why, by: Shredder | null = null) {
    const { time } = this.host;
    r.out = this.gone++;
    r.outAt = time;
    r.why = why;
    r.by = by;
    r.p.board = false;
    r.s.trick = null;
    r.s.hop = 0;
    this.falls[why] = (this.falls[why] ?? 0) + 1;
    this.set(r, why === 'swept' ? 'swept' : 'fall');
    this.latest.unshift({ id: r.c.id, at: time, why });
    this.latest.length = Math.min(this.latest.length, 8);
    const left = this.riders.length - this.gone, say = this.says(r);
    if (r.c.userId || left < 12) this.host.tell(lineFor(r.c) - Number(left < 12), [r.c], say, { group: `skate-${why}`, plural: SAY_ALL[why] });
    this.scene(why === 'bowled' || why === 'crash' ? 'crash' : 'fall', by ? [r, by] : [r], (why === 'swept' ? 38 : 48) + (left < 12 ? 14 : 0) + (by ? 8 : 0), `${r.c.name} ${say}`, 2.2);
  }

  private says(r: Shredder) {
    switch (r.why) {
      case 'trick': return `fell off trying ${r.best?.name ?? 'to fly'}`;
      case 'crash': return `ran into ${r.by!.c.name}`;
      case 'bowled': return `was bowled over by ${r.by!.c.name}`;
      case 'swept': return 'was flushed down the plughole';
      case 'soap': return 'slipped on the wet tiles';
      case 'wall': return 'fell off the wall';
      case 'speed': return 'was too fast for their own feet';
    }
  }

  /** People who skate into each other, and into whoever is lying on the floor. */
  private meet() {
    const { random, time } = this.host;
    spread(this.rolling.map((r) => r.s));
    const down = this.riders.filter((r) => r.task === 'fall' || r.task === 'slide');
    if (!down.length || !this.rolling.length) return;
    const cells = new Map<number, Shredder[]>(), key = (x: number, z: number) => Math.floor(x / 2) * 4096 + Math.floor(z / 2);
    for (const r of this.rolling) {
      const k = key(r.c.x, r.c.z), list = cells.get(k);
      if (list) list.push(r); else cells.set(k, [r]);
    }
    for (const d of down) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of cells.get(key(d.c.x + i * 2, d.c.z + j * 2)) ?? []) {
      if (r.s.hop > 0 || r.s.q > FLAT + 4 || time - r.since < 0.4 || r.task !== 'ride' || Math.hypot(r.c.x - d.c.x, r.c.y - d.c.y, r.c.z - d.c.z) > 1.7) continue;
      if (this.spare && random() < BOWLS * r.clumsy) {
        d.bowled++;
        this.fall(r, 'bowled', d);
        if (d.bowled === 3) this.scene('crash', [d], 76, `${d.c.name} has taken ${d.bowled} people down`, 3, { text: 'Strike!', note: `${d.c.name} is taking everybody down` });
      } else {
        r.s.hop = HOP;
        this.scene('hop', [r, d], 46, `${r.c.name} jumps over ${d.c.name}`, 1.2);
      }
    }
  }

  // --- Moving --------------------------------------------------------------

  private move(r: Shredder, dt: number) {
    const { host, pack } = this, { time, random } = host, { s, c, p } = r, age = time - r.since;
    let pose: Pose, doing: string;
    p.speed = 0;
    switch (r.task) {
      case 'line': {
        const go = this.goAt + 0.15 + Math.max(0, r.home.r - POOL.r - 1.15) * 0.75 + ((c.id * 0.618) % 1) * 0.6;
        if (time >= go) {
          Object.assign(s, { a: r.home.a, q: LIP - 0.2, vq: -1.5, va: 3, heading: r.home.a + Math.PI });
          this.set(r, 'step');
        }
        c.heading = r.home.a + Math.PI;
        // They get ready for it: one after another round the rim, the arms go up.
        [pose, doing] = [Math.sin(time * 2.4 - r.home.a * 3) > 0.55 ? 'cheer' : 'stand', 'on the edge of the Deep End'];
        break;
      }
      case 'step': {
        const takes = 0.3 + (r.home.r - POOL.r) * 0.14, k = age / takes;
        const at = k < 1 ? round(r.home.a, r.home.r + (POOL.r - 0.12 - r.home.r) * k) : whereIs(s);
        [c.x, c.y, c.z] = [at.x, at.y, at.z];
        c.heading = r.home.a + Math.PI;
        [pose, doing] = ['skate-low', 'dropping in'];
        if (k >= 1) this.set(r, 'ride');
        break;
      }
      case 'ride': case 'wobble': {
        const { trick } = s;
        skate(s, pack, random, dt);
        if (s.trick && s.trick !== trick) {
          r.tricks++;
          if (!r.best || s.trick.hard >= r.best.hard) r.best = s.trick;
          if (s.flies > 1.1) this.scene('air', [r], 40 + s.flies * 6 + s.trick.hard * 14, `${c.name} does ${s.trick.name}`, s.flies);
        }
        const at = whereIs(s);
        [c.x, c.y, c.z] = [at.x, at.y, at.z];
        c.heading = s.heading;
        const wet = pack.water !== null;
        [pose, doing] = [r.task === 'wobble' ? 'skate-wobble' : poseFor(s), wet ? 'going round and round over the water' : s.trick ? `up in the air, doing ${s.trick.name}` : 'skating in the Deep End'];
        if (r.task === 'wobble' && time > r.until) {
          const left = this.riders.length - this.gone, safe = left <= FINALISTS;
          if (safe || random() < SAVES) {
            this.set(r, 'ride');
            if (!safe && !wet) this.scene('save', [r], 42, `${c.name} has saved it`, 1.6);
          } else if (r.why !== 'swept' && s.q < FLAT + 3) {
            // Whoever is right beside them comes along, now and then.
            const near = this.spare && random() < 0.35 && this.rolling.find((o) => o !== r && o.task === 'ride' && Math.abs(o.s.q - s.q) < 2 && Math.hypot(o.c.x - c.x, o.c.z - c.z) < 2.2);
            if (near) { this.fall(r, 'crash', near); this.fall(near, 'bowled', r); } else this.fall(r, r.why);
          } else this.fall(r, r.why === 'swept' && pack.water === null ? 'wall' : r.why);
        }
        break;
      }
      case 'fall': case 'slide': {
        const { r: far } = profile(s.q), wall = s.q > FLAT;
        if (wall) s.vq -= GRAVITY * (s.q > LIP ? 1 : Math.sin((s.q - FLAT) / POOL.bend)) * dt;
        else {
          // Down the slope to the plughole, slowly at first and round and round at the end.
          s.vq += (clamp(-(3 + age * 1.1), -8.5, 0) - s.vq) * Math.min(1, 1.5 * dt);
          s.va += (2.6 - s.va) * Math.min(1, 1.1 * dt);
        }
        s.q += s.vq * dt;
        s.a += (s.va / Math.max(1.6, far)) * dt;
        const at = inPool(Math.max(0.5, s.q), s.a);
        if (r.task === 'fall') at.y += Math.max(0, 1.1 * Math.sin(Math.PI * Math.min(1, age / 0.7)) * Number(!wall));
        if (r.task === 'fall' && age > 0.75 && s.q < FLAT + 4) this.set(r, 'slide');
        if (pack.water !== null && at.y < pack.water && r.task === 'slide') this.set(r, 'swept');
        s.heading = s.a + Math.atan2(s.va, s.vq);
        [pose, doing] = r.task === 'fall' ? ['tumble', 'flying through the air'] : ['slide', 'sliding down to the plughole'];
        if (s.q < POOL.hole + 0.2) this.down(r);
        [c.x, c.y, c.z, c.heading] = [at.x, at.y, at.z, s.heading];
        break;
      }
      case 'swept': {
        if (pack.water === null) { this.set(r, 'slide'); [pose, doing] = ['slide', 'sliding down to the plughole']; break; }
        const { water } = pack, { r: far } = profile(s.q);
        // The water turns, faster near the middle, and pulls.
        s.va += (Math.min(9, 60 / Math.max(6, far)) - s.va) * Math.min(1, 1.4 * dt);
        const pull = time > this.tapAt! + FLOOD.sinks - 2 ? 9 : 2.6;
        s.vq += (-pull - s.vq) * Math.min(1, 1.8 * dt);
        s.q = Math.max(0.5, Math.min(s.q + s.vq * dt, Math.max(4, waterQ(water) + 0.5)));
        s.a += (s.va / Math.max(1.8, far)) * dt;
        const at = inPool(s.q, s.a);
        at.y = Math.max(at.y, water - 1.12);
        c.heading = s.a + Math.atan2(s.va, s.vq);
        [c.x, c.y, c.z] = [at.x, at.y, at.z];
        p.speed = 1.8;
        [pose, doing] = ['swim', 'going round and round in the water'];
        if (s.q < POOL.hole) this.down(r);
        break;
      }
      case 'pipe': {
        p.visible = age < 0.25;
        c.y -= 9 * dt * Number(p.visible);
        [pose, doing] = ['tumble', 'somewhere in the pipes'];
        if (time < r.until) break;
        p.visible = true;
        this.set(r, 'spat');
        this.spat.unshift({ id: c.id, at: time });
        this.spat.length = Math.min(this.spat.length, 6);
        this.scene('spat', [r], 45, `${c.name} is back from the pipes`, 2.6);
      }
      // falls through
      case 'spat': {
        const k = clamp((time - r.since) / SPAT, 0, 1), side = r.way * FOAM.r * 0.55;
        const dx = Math.cos(SPOUT.a), dz = -Math.sin(SPOUT.a), far = 0.55 + 0.35 * ((c.id * 0.37) % 1);
        const to = { x: SPOUT.x + (FOAM.x - SPOUT.x) * 2 * far + dx * side, z: SPOUT.z + (FOAM.z - SPOUT.z) * 2 * far + dz * side };
        const land = 0.1, y = SPOUT.y - 0.6 + (land - SPOUT.y + 0.6) * k + 4 * 2.2 * k * (1 - k);
        [c.x, c.y, c.z] = [SPOUT.x + (to.x - SPOUT.x) * k, y, SPOUT.z + (to.z - SPOUT.z) * k];
        c.heading = SPOUT.a;
        [pose, doing] = ['tumble', 'flying out of the overflow'];
        if (k === 1) this.set(r, 'foam', time + between(random, 0.7, 2));
        break;
      }
      case 'foam':
        [pose, doing] = [age < 0.5 ? 'hide' : 'cheer', 'up to the neck in foam'];
        if (time < r.until) break;
        this.set(r, 'walk');
        p.board = true;
        host.send(p, null, [{ ...LANDS, z: LANDS.z + between(random, -2, 2) }, ...upTo(r.home.a), round(r.home.a, r.home.r)], RUNS / c.walkSpeed);
        break;
      case 'walk':
        if (host.stride(p, dt)) {
          this.set(r, 'watch');
          p.speed = 0;
        }
        [pose, doing] = [p.speed > 2.8 ? 'run' : p.speed > 0 ? 'walk' : 'stand', c.y > POOL.rim - 1 ? 'on the way back to the rim' : 'on the way back up, covered in foam'];
        break;
      case 'watch': {
        const now = time * 0.55 + c.id * 1.7, jumping = this.part.startsWith('air') || this.part.startsWith('score');
        c.heading = this.jumps.length ? Math.atan2(POOL.x + 14 - c.x, POOL.z - c.z) : r.home.a + Math.PI;
        [pose, doing] = [jumping || Math.sin(now) > 0.3 ? 'cheer' : Math.sin(now * 0.7) > 0.6 ? 'film' : 'stand', 'cheering from the rim'];
        break;
      }
      case 'pro': return this.perform(r);
    }
    [p.pose, p.doing] = [pose, doing];
  }

  private down(r: Shredder) { this.set(r, 'pipe', this.host.time + PIPES + between(this.host.random, 0, 0.8)); }

  // --- The final -----------------------------------------------------------

  private cut() {
    this.go('last');
    const { random } = this.host;
    // The one with the most tricks jumps last.
    this.final = this.riders.filter((r) => r.out === null).sort((a, b) => a.tricks - b.tricks || random() - 0.5);
    for (const r of this.final) if (r.task === 'wobble') this.set(r, 'ride');
    if (this.final.length === 1) return this.finish();
    this.host.tell(PRIORITY.big, this.final.map((r) => r.c), 'made it into the final at the Deep End', { plural: 'made it into the final at the Deep End' });
  }

  private toTower() {
    this.go('lift');
    this.liftAt = this.host.time;
    this.pack.half = 0.1;
    this.final.forEach((r) => { this.set(r, 'pro'); r.p.board = true; });
  }

  /** The next one, or the end of it. */
  private jump() {
    const k = this.jumps.length, r = this.final[k], { random } = this.host;
    if (!r) return this.finish();
    const best = Math.max(0, ...this.jumps.map((j) => j.total));
    // Whoever is far behind has to try something mad.
    const nerve = clamp(random() * 0.95 + (best > 24 ? 0.2 : 0), 0, 0.999), done = new Set(this.jumps.map((j) => j.trick));
    const trick = JUMPS.filter((t) => !done.has(t)).reduce((a, b) => (Math.abs(b.hard - nerve) < Math.abs(a.hard - nerve) ? b : a));
    const high = between(random, ...HIGH), sure = 0.93 - trick.hard * 0.42, lands = random() < 1 - (1 - sure) * r.clumsy;
    // Points for being hard, for being high, and for how it looked. The ducks see each of these in their own way.
    const looks = random() ** 0.7 * (2 - r.clumsy);
    const worth = lands ? 4.9 + trick.hard * 2.7 + ((high - HIGH[0]) / (HIGH[1] - HIGH[0])) * 0.9 + looks * 1.6 : 1.4 + trick.hard * 2;
    const marks = DUCKS.map((d) => clamp(Math.round((worth + d.adds + between(random, -d.mood, d.mood)) * 2) / 2, 0, 10));
    this.jumps.push({ id: r.c.id, high, trick, lands, marks: [], total: 0 });
    // Two of them with the same number of points would be hard to explain.
    const sum = () => marks.reduce((a, b) => a + b, 0), up = sum() < 28.5 ? 0.5 : -0.5;
    for (let i = 2; this.jumps.some((other) => other.id !== r.c.id && other.total === sum()); i = (i + 2) % 3) marks[i] = clamp(marks[i] + up, 0, 10);
    this.next = marks;
    this.go(`drop-${k}`);
  }
  private next: number[] = [];

  private jumping(age: number) {
    const [part, k] = this.part.split('-'), j = this.jumps[+k];
    if (part === 'drop' && age > STEPS + TAKES_OFF) this.go(`air-${k}`);
    else if (part === 'air' && age > airTime(j.high)) {
      this.go(`land-${k}`);
      if (!j.lands) this.final[+k].p.board = false;
    } else if (part === 'land' && age > LANDED) {
      j.marks = this.next;
      j.total = j.marks.reduce((a, b) => a + b, 0);
      this.final[+k].p.board = true;
      this.go(`score-${k}`);
      const { c } = this.final[+k];
      this.host.tell(lineFor(c) - 1, [c], j.lands ? `landed ${j.trick.name} from the tower for ${j.total} points` : `tried ${j.trick.name} from the tower, and fell`);
    } else if (part === 'score' && age > SCORED) this.jump();
  }

  /** Best first: by points, and then by the harder trick. */
  private get ranking() {
    return this.final.map((r) => ({ r, j: this.jumps.find((j) => j.id === r.c.id && j.marks.length) ?? null }))
      .sort((a, b) => (b.j?.total ?? -1) - (a.j?.total ?? -1) || (b.j?.trick.hard ?? 0) - (a.j?.trick.hard ?? 0) || b.r.tricks - a.r.tricks);
  }

  /** Somebody in the final: on the lift, on the tower, in the air, or back among the others. */
  private perform(r: Shredder) {
    const { c, p } = r, i = this.final.indexOf(r), { time } = this.host, k = this.jumps.length - 1, age = time - this.partAt, [part] = this.part.split('-');
    const put = (at: { x: number; y: number; z: number }, heading: number, pose: Pose, doing: string) => { [c.x, c.y, c.z, c.heading, p.pose, p.doing] = [at.x, at.y, at.z, heading, pose, doing]; };
    const east = Math.PI / 2;
    p.speed = 0;
    if (part === 'lift') {
      const up = clamp((time - this.liftAt! - 0.6) / (UP - 1.6), 0, 1);
      return put({ x: LIFT.x + ((i % 2) - 0.5) * 1.5, y: liftY(up), z: LIFT.z + (i < 2 ? -0.7 : 0.7) }, i % 2 ? east : east + 0.5, i === this.final.length - 1 ? 'cheer' : 'stand', 'on the way up the tower');
    }
    if (i < k || (i === k && part === 'score') || this.result) {
      // They have jumped. The best so far stands in the middle.
      const place = this.result ? this.result.places.findIndex(([who]) => who === c) : i, at = waitsAt(Math.max(0, place)), j = this.jumps[i];
      return put(at, at.heading, j && !j.lands && i === k ? 'sob' : 'cheer', this.result && place === 0 ? 'the champion of the Deep End' : 'waiting to hear who has won');
    }
    if (i > k) {
      const { x, y, z } = onTower(i - Math.max(0, k)), here = c.y > POOL.rim + 20;
      // They move up when somebody has gone.
      const at = here ? { x: c.x + clamp(x - c.x, -0.15, 0.15), y, z: c.z + clamp(z - c.z, -0.15, 0.15) } : { x, y, z };
      return put(at, east, part === 'air' ? 'cheer' : 'stand', 'waiting at the top of the tower');
    }
    const j = this.jumps[k], t = (part === 'drop' ? age : part === 'air' ? STEPS + TAKES_OFF + age : STEPS + TAKES_OFF + airTime(j.high) + age) - STEPS;
    if (t < 0) {
      const at = onTower(0), u = ease((t + 0.5) / 0.5);
      return put({ ...at, x: at.x + 0.7 * u }, east, t < -0.5 ? 'stand' : 'skate-low', 'at the edge of the tower');
    }
    const at = rideAt(t, j.high), failed = !j.lands && (at.on === 'back' || (at.on === 'air' && at.k > 0.8));
    const spun = at.on === 'air' ? ease(clamp((at.k - 0.08) / 0.84, 0, 1)) * (j.trick.spins * 2 * Math.PI + Math.PI) : 0;
    put(at, at.heading + spun, failed ? (at.on === 'back' && at.k > 0.35 ? 'slide' : 'tumble') : at.on === 'air' && at.k < 0.9 ? j.trick.pose : at.on === 'back' && at.k > 0.4 ? 'skate-cool' : 'skate-low',
      at.on === 'air' ? `high above the Deep End, doing ${j.trick.name}` : 'on the way down from the tower');
  }

  private finish() {
    const best = this.ranking, champion = best[0];
    this.result = {
      places: [...best.map(({ r }) => [r.c]), ...this.riders.filter((r) => r.out !== null).sort((a, b) => b.out! - a.out!).map((r) => [r.c])],
      won: 'won the big shred at the Deep End', note: champion.j ? `${champion.j.total} points for ${champion.j.trick.name}` : 'The last one rolling',
    };
    for (const r of this.riders) {
      this.host.gain(r.c, 'Running', 1);
      this.host.gain(r.c, 'Toughness', 1);
    }
    this.spots = [];
  }

  // --- What there is to see --------------------------------------------------

  private scene(kind: string, who: Shredder[], score: number, caption: string, seconds: number, title?: GameSpot['title']) {
    if (this.scenes.length > 50 && !who[0].c.userId && score < 70) return;
    if (title && this.titles.has(title.text)) title = undefined;
    else if (title) this.titles.add(title.text);
    this.scenes.push({ spot: { kind, subjects: who.map((r) => r.c.id), score: score + (who[0].c.userId ? 8 : 0), caption, title, seconds }, until: this.host.time + seconds });
  }

  private look() {
    const { time } = this.host;
    this.scenes = this.scenes.filter((s) => s.until > time);
    const spots = this.scenes.map((s) => s.spot);
    if (!['drop', 'session', 'tap', 'flood', 'slippery', 'last'].includes(this.part)) { this.spots = []; return; }
    // There is always somebody to look at.
    const riding = this.rolling.filter((r) => r.task === 'ride').sort((a, b) => b.tricks + (b.c.userId ? 2 : 0) - a.tricks - (a.c.userId ? 2 : 0));
    const wet = this.pack.water !== null, few = this.riders.length - this.gone < 12;
    for (const [i, r] of riding.slice(0, 5).entries()) {
      spots.push({ kind: wet ? 'cling' : 'skater', subjects: [r.c.id], score: (wet ? 52 : 40) - i * 2 + (few ? 20 : 0), caption: wet ? `${r.c.name} holds on over the water` : r.tricks > 1 ? `${r.c.name} has done ${r.tricks} tricks so far` : `${r.c.name} is still rolling` });
    }
    this.spots = spots.sort((a, b) => b.score - a.score).slice(0, 14);
  }

  board(): GameBoard {
    const { final, riders, host: { time } } = this, row = (r: Shredder, text: string, rank?: string) => ({ rank, name: r.c.name, player: r.c.userId !== null, text });
    if (this.jumps.length || this.part === 'lift') {
      const now = this.final[this.jumps.length - 1], j = this.jumps.at(-1);
      return {
        name: 'The big shred', value: j ? (j.marks.length ? `${j.total}` : `${this.jumps.length} of ${final.length}`) : 'Final', note: j ? `${now.c.name}: ${j.trick.name}` : 'One jump each off the tower', until: j ? (j.marks.length ? 'points' : 'jumping') : '',
        blocks: [{ heading: 'Off the tower', rows: this.ranking.map(({ r, j }, i) => row(r, j ? `${j.total}` : r === now ? 'jumping' : 'up next', j ? `${i + 1}` : '')) }],
      };
    }
    const left = riders.length - this.gone, fallen = this.latest.map(({ id }) => riders.find((r) => r.c.id === id)!), rolling = this.part !== 'wake' && this.part !== 'ready';
    return {
      name: 'The big shred', value: left.toLocaleString('en'), note: this.pack.water !== null ? 'Hold on!' : this.part === 'tap' ? 'What was that noise?' : `The last ${FINALISTS} rolling reach the final`, until: rolling ? 'still rolling' : 'skaters',
      blocks: rolling ? [
        { heading: 'Most tricks', rows: this.rolling.slice().sort((a, b) => b.tricks - a.tricks).slice(0, 4).map((r, i) => row(r, `${r.tricks}`, `${i + 1}`)) },
        { heading: 'Down the plughole', rows: fallen.slice(0, 4).filter((r) => time - r.outAt < 30).map((r) => row(r, ordinal(riders.length - r.out!))) },
      ].filter((b) => b.rows.length) : [],
    };
  }

  facts(): SkateFacts {
    return {
      players: this.entered, goAt: this.goAt, tapAt: this.tapAt, liftAt: this.liftAt, a: +this.pack.a.toFixed(3), half: +this.pack.half.toFixed(2), at: +this.host.time.toFixed(2),
      jumps: this.jumps.map(({ id, high, trick, lands, marks }) => ({ id, high: +high.toFixed(1), trick: trick.name, lands, marks })), final: this.final.map((r) => r.c.id),
      falls: this.latest, spat: this.spat,
    };
  }
}

const SAY_ALL: Record<Why, string> = {
  trick: 'fell off trying a trick', crash: 'ran into each other', bowled: 'were bowled over', swept: 'were flushed down the plughole', soap: 'slipped on the wet tiles', wall: 'fell off the wall', speed: 'were too fast for their own feet',
};
