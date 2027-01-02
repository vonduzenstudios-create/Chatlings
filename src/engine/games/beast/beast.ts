import { MAX_SKILL, PLACE_NAMES, PRIORITY, type GameBoard, type Skill } from '../../../shared';
import { BEAST, type BeastClip } from '../../../models/catalogue';
import { SWING } from '../../arena/battle';
import { fistsOf, MOVES, nextMove } from '../../fight/moves';
import { SHOTS } from '../../arena/weapons';
import { between, pickWeighted, shuffled } from '../../sim/rng';
import { knack } from '../../sim/skills';
import { landsCharge, summonToCharge, THROW_TAKES } from '../../taming/summons';
import { turnTo } from '../../sim/turn';
import { trainAt, TRAIN_LENGTH, TRAINS } from '../../sim/transit';
import { WATCHTOWER_HURTS } from '../../sim/projects';
import { RAIL } from '../../sim/rail';
import { ARCADES, RADIUS, WAYS } from '../../sim/square';
import { FOUNTAIN, inSquare, PIER, PLATFORM, RAIL_Z, sandHeight, SHORE_Z } from '../../sim/world';
import { lineFor, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import type { Character } from '../../sim/character';
import { armFor, farPost, NEAR_MOST, nearPost, type Defender, type Task } from './defender';
import { actAt, BACK, beastAt, blowOf, END_Z, FALLEN_HEAD, isOnTheRails, LIMB_R, LIMBS, NORTH, START_Z, toBeast, toWorld, wayLeft, type Act, type BeastFacts, type Placed } from './moves';

/**
 * The beast attack. Something gigantic wades ashore and heads for the monument in the square, and everybody who typed
 * !defend runs at it. It stamps, swipes and roars them out of its way, and they get up and run back in.
 * If its one long health bar is empty before it gets there, the whole town wins together.
 * If it isn't, the beast has a good look at the monument and goes home. Nobody loses anything.
 */

// --- What makes it easy or hard ---------------------------------------------

/** Damage that people do between them by the time it reaches the monument, for each of them.
 * In a big crowd more of them stand at the back and throw things, above all once its feet are full, so each does a little less.
 * From about 250 on it stays the same. Measured over many attacks, with the medics at work: the town wins about three in four, whatever its size. */
export const expected = (n: number) => Math.max(204, 320 - 21 * Math.log(Math.max(2, n)));
/** The beast has this much of that as health. It never matters much who plays: one beast is simply tougher than the next. */
const TOUGH = [0.82, 1.07] as const;
/** What skills are worth at 1000, see `knack`: so much more harm on top of what a beginner does. */
const SKILLED = 2;
const BLOW = 10;
/** From its back, people can reach the soft spots. */
const RIDER = 2.2;
/** Within so many metres of the monument, everybody fights harder. */
export const LAST_STAND = 9;
const FURY = 1.35;
/** Below this share of its health it stops pausing for breath. */
const ENRAGED = 0.3;
/** It staggers back when its health falls past these. */
const STAGGERS = [0.66, 0.33];
const TRAIN_HURTS = 0.04;
const MIDDLE_OF_LINE = RAIL.nearest(0, RAIL_Z, 5)!.s;

// --- How long things take ---------------------------------------------------

const RISES = BEAST.clips.rise.seconds, ROARS = BEAST.clips.roar.seconds;
export const OPENING = RISES + ROARS;
const FALLS = BEAST.clips.collapse.seconds;
/** After a win it lies there for the party, until the sky takes it. After a loss it has to walk all the way back. */
const LIES_FOR = 8.4, WALKS_OFF_FOR = 12.5;
/** Of its everyday walk. */
const PACE = 1;
/** Metres between two of its rests, and how far and how fast it goes when it loses its patience. */
const STEPS = [3.8, 6] as const, RUSH = { metres: 19.8, speed: 9 };
const LIE = [0.5, 1.5] as const, GET_UP = 2.4;

// --- Medics -----------------------------------------------------------------

/** Chance to be out cold after a hard landing, and for how long if no medic comes. */
const OUT_COLD = 0.3, COLD = [14, 24] as const;
/** One in so many defenders is a medic at least, and one in so many at most. */
const ONE_IN = 22, MOST_ONE_IN = 5;
/** Seconds that a beginner and a master need, and how far off they notice somebody. */
const TEND = [3.6, 1.6] as const, NOTICED = 34;
/** What it counts for in the ranking to get somebody back into the fight, in damage. */
const REVIVAL = 45;
const SPOTS_EVERY = 0.5;

/** Everyone wades from here on, up to their neck. */
const SEA = -0.5, NECK = 1.15;
const BODY = 0.7;
const CELL = 1.2;

/** What a mob does to the beast, for each point of health it would cost a person. */
const CHARGE = BLOW / 9;

const metres = (n: number) => `${Math.round(n)} metres`;
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Is this on the side of the arcades where the square is? */
const isWithin = (x: number, z: number) => Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < ARCADES.r;

/** Height of what people walk on. */
function floorAt(x: number, z: number): number {
  if (z > PIER.z0 && z < PIER.z1 && Math.abs(x - PIER.x) < PIER.halfWidth) return 0.5;
  if (x > PLATFORM.x0 && x < PLATFORM.x1 && z > PLATFORM.z0 && z < PLATFORM.z1) return PLATFORM.y;
  if (inSquare(x, z)) return 0.1;
  if (z > 42) return Math.max(SEA - NECK, sandHeight(x, z, -0.3 * Math.min(1, (z - 42) / 4)));
  return 0;
}

const placeName = (x: number, z: number) =>
  z > SHORE_Z + 1.5 ? 'In the sea' : z > 42 ? PLACE_NAMES.beach : inSquare(x, z) ? PLACE_NAMES.square : z > 26 ? 'The road from the beach' : 'Out in the streets';

const SKILLS: Skill[] = ['Weapons', 'Self-defense', 'Toughness'];

export class BeastAttack implements Game {
  part = 'rise';
  partAt: number;
  spots: GameSpot[] = [];
  result: GameResult | null = null;
  readonly all: Defender[] = [];
  most = 0;
  health = 0;
  private toughness: number;
  private acts: Act[] = [];
  /** The act whose blow has landed, and the one whose riders are off. */
  private struck: Act | null = null;
  private bucked: Act | null = null;
  private staggers = [...STAGGERS];
  private charges: number;
  private leaves: number | null = null;
  private champion: Defender | null = null;
  private lost = false;
  private train: number | null = null;
  private lastBlow: Defender | null = null;
  private spotsAt = 0;
  private nextLeap: number;
  private steps = 0;
  private near = 0;
  private medics = 0;
  /** The last medic who went to each of them. */
  private helpers = new Map<Defender, Defender>();
  private distant = 0;
  private flights: { d: Defender; metres: number }[] = [];
  /** Which spot titles have had their turn. */
  private firstRider: Defender | null = null;
  private charging: Act | null = null;

  /** `each` is for measuring: the damage that a tough crowd of this size gets done, for each of them. */
  constructor(private host: GameHost, players: readonly Player[], private each = expected) {
    const { time, random } = host;
    this.partAt = time;
    this.toughness = between(random, ...TOUGH) * (host.watchtower ? 1 - WATCHTOWER_HURTS : 1);
    this.charges = between(random, 0.35, 0.65);
    this.nextLeap = time + OPENING + between(random, 8, 14);
    const stand = { x: 0, z: START_Z, yaw: NORTH };
    this.push('rise', RISES, stand, { from: stand, at: time });
    this.push('roar', ROARS, stand);
    // The first thing it does is send somebody flying.
    this.push('idle', 2.2, stand);
    this.push('swipe', BEAST.clips.swipe.seconds, stand);
    // By lot, because the first ones get the places at its feet, and hit it the hardest.
    for (const p of shuffled(players, random)) this.add(p);
    this.callMedics();
  }

  get left() { return this.all.length; }

  add(p: Player) {
    const { random, time } = this.host;
    const own = p.c.gear.held;
    // Whoever is a medic in everyday life is one here too, up to a point.
    const medic = p.c.activity === 'heal' && this.medics < Math.max(1, Math.ceil((this.all.length + 1) / MOST_ONE_IN));
    // About a quarter keep their distance, and everybody for whom there is no room at its feet.
    const distant = medic || this.near >= NEAR_MOST || (this.near > this.distant * 3 + 2);
    const { held, aim } = armFor(random, own, distant);
    p.held = held;
    p.doing = 'staring at something in the sea';
    if (medic) this.medics++;
    this.all.push({
      p, medic, patient: null, revived: 0, cold: false, task: 'watch', since: time, until: time + OPENING + random() * 1.1, aim, post: distant ? farPost(random, 0, 1) : nearPost(random, this.near), legs: between(random, 4.1, 5.2),
      charged: p.c.mobs.length === 0, damage: 0, landsAt: 0, leavesAt: 0, flight: null, furthest: 0, thrown: 0, seat: -1, push: { x: 0, z: 0 },
    });
    if (distant) this.distant++; else this.near++;
    const before = this.most;
    this.most = Math.round((this.each(this.all.length) * this.all.length * this.toughness) / 10) * 10;
    this.health += this.most - before;
    // The more of them there are, the wider the circle.
    let i = 0;
    if (distant) for (const d of this.all) if (!d.post.near) d.post = farPost(random, i++, this.distant);
  }

  // --- The beast ------------------------------------------------------------

  private push(clip: BeastClip, seconds: number, to: { x: number; z: number; yaw: number }, first?: { from: Act['from']; at: number }) {
    const last = this.acts.at(-1);
    const at = first?.at ?? last!.until;
    const natural = BEAST.clips[clip];
    const pace = clip === 'walk' ? Math.max(0.3, far(first?.from ?? last!.to, to) / seconds / BEAST.walkSpeed) : natural.once ? natural.seconds / seconds : 1;
    this.acts.push({ clip, at, until: at + seconds, from: first?.from ?? last!.to, to, pace });
  }

  /** Whatever it was doing, it stops, right where it is. */
  private interrupt(): Placed {
    const { time } = this.host;
    const now = beastAt(this.acts, time), act = actAt(this.acts, time);
    this.acts = [{ ...act, until: time, to: { x: now.x, z: now.z, yaw: now.yaw } }];
    return now;
  }

  private get beast() { return beastAt(this.acts, this.host.time); }
  private get share() { return this.health / this.most; }

  /** Makes up its mind a little ahead, so that every page knows in time. */
  private decide() {
    const { random, time } = this.host;
    while (this.acts.length > 2 && this.acts[1].at < time - 1) this.acts.shift();
    if (this.acts.at(-1)!.until > time + 1.5) return;
    const { to } = this.acts.at(-1)!;
    const angry = this.share < ENRAGED;
    const done = (START_Z - to.z) / (START_Z - END_Z);
    const yaw = NORTH + between(random, -0.16, 0.16);
    const walk = (metres: number, speed: number) => {
      const z = Math.max(END_Z, to.z - metres);
      if (to.z - z > 0.01) this.push('walk', (to.z - z) / speed, { x: between(random, -0.6, 0.6), z, yaw });
    };
    if (done > this.charges) {
      // Once in every attack it loses its patience and just goes.
      this.charges = 2;
      this.push('roar', ROARS, { ...to, yaw: NORTH });
      walk(RUSH.metres, RUSH.speed);
      this.charging = this.acts.at(-1)!;
      this.push('idle', 2.4, this.acts.at(-1)!.to);
      return;
    }
    walk(between(random, ...STEPS), BEAST.walkSpeed * PACE * (angry ? 1.25 : 1));
    const here = this.acts.at(-1)!.to;
    const blows = random() < 0.35 ? 2 : 1;
    let last: BeastClip | null = null;
    for (let i = 0; i < blows; i++) {
      const clip: BeastClip = pickWeighted(random, ([['stomp', 1], ['swipe', 1.1], ['roar', 0.35]] as const).filter(([c]) => c !== last));
      last = clip;
      this.push(clip, BEAST.clips[clip].seconds, here);
      this.push('idle', between(random, 0.9, 1.9) * (angry ? 0.6 : 1), here);
    }
  }

  /** Reels back a few steps. The crowd loves it. */
  private stagger(metres: number) {
    const { time } = this.host;
    const b = this.interrupt();
    this.push('hurt', BEAST.clips.hurt.seconds, { x: b.x, z: Math.min(START_Z, b.z + metres), yaw: b.yaw });
    this.push('idle', 1.6, this.acts.at(-1)!.to);
    for (const d of this.all) if (d.task === 'ready' && this.host.random() < 0.5) this.set(d, 'party', time + between(this.host.random, 1.2, 2.2));
  }

  private setPart(part: string) { this.part = part; this.partAt = this.host.time; }

  private hurt(d: Defender | null, by: number) {
    if (this.part === 'fall' || this.part === 'lost') return;
    const amount = Math.min(this.health, by * (this.part === 'stand' ? FURY : 1));
    this.health -= amount;
    if (d) d.damage += amount;
    if (this.health <= 0) this.fall(d);
    else if (this.share < (this.staggers[0] ?? 0)) {
      this.staggers.shift();
      this.stagger(4.6);
    }
  }

  private fall(d: Defender | null) {
    const { time } = this.host;
    this.lastBlow = d;
    this.setPart('fall');
    const b = this.interrupt();
    this.push('collapse', FALLS, { x: b.x, z: b.z, yaw: b.yaw });
    // And there it stays. Not Infinity, because the town sends this on as JSON.
    this.acts.at(-1)!.until = time + 1000;
    for (const o of this.all) if (o.task === 'ride' || o.task === 'leap') this.throwOff(o);
    this.leaves = time + FALLS + LIES_FOR;
  }

  /** Too late: it has reached the monument. */
  private getsThrough() {
    this.lost = true;
    this.setPart('lost');
    const b = this.interrupt();
    const here = { x: 0, z: b.z, yaw: NORTH };
    this.push('roar', ROARS, here);
    this.push('idle', 0.6, here);
    this.push('walk', 2.2, { ...here, yaw: 2 * Math.PI });
    const back = WALKS_OFF_FOR - 2.8 - 0.5;
    this.push('walk', back, { x: 0, z: START_Z + 2, yaw: 2 * Math.PI });
    this.leaves = this.acts.at(-1)!.until - 0.9;
  }

  // --- Blows that it deals --------------------------------------------------

  private strike() {
    const { host } = this;
    const { random, time } = host;
    const act = actAt(this.acts, time), b = this.beast;
    const blow = blowOf(act);
    // Whoever is on its back comes off when it rears up.
    if (act.clip === 'stomp' && this.bucked !== act && time > act.at + 0.35) {
      this.bucked = act;
      for (const d of this.all) if (d.task === 'ride') this.throwOff(d);
    }
    if (blow && this.struck !== act && time >= blow.time) {
      this.struck = act;
      for (const d of this.all) {
        if (!this.canBeHit(d)) continue;
        const at = toBeast(b, d.p.c.x, d.p.c.z), dx = at.x - blow.x, dz = at.z - blow.z, off = Math.hypot(dx, dz);
        if (act.clip === 'stomp') {
          // Up and away in all directions, and a shock through the ground for those further off.
          if (off < blow.radius) this.fling(d, Math.atan2(dx, dz) + between(random, -0.3, 0.3) + b.yaw, between(random, 7, 13) + (blow.radius - off) * 1.3, between(random, 3, 8));
          else if (off < blow.radius + 6 && random() < 0.6) this.set(d, 'stumble', time + 0.7);
        } else if (off < blow.radius || (Math.abs(at.x) < 9 && at.z > 3 && at.z < 13)) {
          // From its right to its left, a long way.
          // Most go twenty metres. Now and then somebody goes for good.
          const reach = 11 - 8.5 * Math.log(1 - random() * 0.998);
          this.fling(d, between(random, 0.75, 1.75) + b.yaw, reach, Math.min(13, 2.5 + reach * between(random, 0.12, 0.34)));
        }
      }
    }
    if (act.clip === 'roar' && this.part !== 'rise') {
      const u = (time - act.at) / (act.until - act.at);
      if (u > 0.3 && u < 0.7) for (const d of this.all) {
        if (!this.canBeHit(d) || d.task === 'blown') continue;
        const at = toBeast(b, d.p.c.x, d.p.c.z), off = Math.hypot(at.x, at.z);
        if (at.z < 6 || off > 30 || Math.abs(Math.atan2(at.x, at.z - 3)) > 0.62) continue;
        const a = Math.atan2(at.x, at.z) + b.yaw, speed = 9.5 - off * 0.2;
        d.push = { x: Math.sin(a) * speed, z: Math.cos(a) * speed };
        this.set(d, 'blown', time + between(random, 0.9, 1.5));
      }
    }
    // Nobody stands in front of a fist that is on its way.
    if (act.clip === 'walk') {
      const fast = act === this.charging || this.lost;
      for (const d of this.all) {
        if (!this.canBeHit(d)) continue;
        const at = toBeast(b, d.p.c.x, d.p.c.z);
        const under = Math.abs(Math.abs(at.x) - 5) < 2 && at.z > 2 && at.z < 7;
        if (fast ? Math.abs(at.x) < 7.5 && at.z > 1 && at.z < 8 : under && random() < 0.05)
          this.fling(d, Math.atan2(at.x, fast ? 5 : 8) + between(random, -0.3, 0.3) + b.yaw, fast ? between(random, 8, 20) : between(random, 4, 8), fast ? between(random, 3, 6) : between(random, 1.5, 3));
      }
    }
  }

  private mindTheTrain() {
    const { time, random } = this.host;
    const b = this.beast;
    for (let i = 0; i < TRAINS; i++) {
      const { s, speed } = trainAt(time, i);
      // The line is straight past the beach, so this is where its nose is, east of the middle of town.
      const nose = s - MIDDLE_OF_LINE;
      if (speed < 2 || nose < -40 || nose > 40 + TRAIN_LENGTH) continue;
      if (this.train === null && this.part !== 'rise' && this.part !== 'lost' && this.part !== 'fall' && isOnTheRails(b.z) && nose > -7 && nose - TRAIN_LENGTH < 7) {
        this.train = time;
        this.host.tell(PRIORITY.big, [this.closest(b)], 'saw the train run straight into the beast');
        this.stagger(1.5);
        this.hurt(null, this.most * TRAIN_HURTS);
      }
      for (const d of this.all) {
        const { c } = d.p;
        if (this.canBeHit(d) && Math.abs(c.z - RAIL_Z) < 1.7 && c.x < nose + 1 && c.x > nose - TRAIN_LENGTH) this.fling(d, (c.z > RAIL_Z ? 0.6 : Math.PI - 0.6) + between(random, -0.3, 0.3), between(random, 6, 14), between(random, 3, 5));
      }
    }
  }

  private closest(b: { x: number; z: number }) { return this.all.reduce((a, d) => (far(d.p.c, b) - (d.p.c.userId ? 20 : 0) < far(a.p.c, b) - (a.p.c.userId ? 20 : 0) ? d : a)).p.c; }

  private canBeHit(d: Defender) { return d.p.task === 'playing' && d.task !== 'fly' && d.task !== 'lie' && d.task !== 'ride' && d.task !== 'leap' && d !== this.champion; }

  /** Through the air towards `angle`, and down again somewhere with room to land. */
  private fling(d: Defender, angle: number, reach: number, height: number, spin = 1) {
    const { host } = this, { random, time } = host, { c } = d.p;
    let to = { x: c.x, z: c.z };
    for (let i = 0; i < 9; i++) {
      const a = angle + (i ? between(random, -0.25, 0.25) * i : 0), r = reach * (1 - i * 0.08);
      to = { x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r };
      if (this.mayLand(to.x, to.z)) break;
      if (i === 8) to = { x: c.x, z: c.z };
    }
    const metres = far(c, to);
    d.flight = { from: { x: c.x, y: c.y, z: c.z }, to: { ...to, y: floorAt(to.x, to.z) }, at: time, takes: 0.55 + Math.sqrt(height) * 0.46, height, spin: spin * between(random, 6, 11) * (random() < 0.5 ? -1 : 1) };
    this.set(d, 'fly', time + d.flight.takes);
    d.seat = -1;
    d.thrown++;
    d.furthest = Math.max(d.furthest, metres);
    this.flights.push({ d, metres });
    // The furthest flight of each of them, for the scoreboard.
    this.flights.sort((a, b) => b.metres - a.metres);
    this.flights = this.flights.filter((f, i) => this.flights.findIndex((o) => o.d === f.d) === i).slice(0, 3);
    if (metres > 20 && c.userId) host.tell(lineFor(c), [c], `was sent flying ${Math.round(metres)} metres by the beast`, { group: 'flung', plural: 'were sent flying by the beast' });
  }

  /** If too few medics have come, the residents who know most about it take a bag along. */
  private callMedics() {
    const wanted = Math.ceil(this.all.length / ONE_IN) - this.medics;
    if (wanted <= 0) return;
    const skill = (d: Defender) => this.host.skill(d.p.c, 'Healing');
    for (const d of this.all.filter((o) => !o.medic && !o.p.c.userId).sort((a, b) => skill(b) - skill(a)).slice(0, wanted)) {
      d.medic = true;
      this.medics++;
    }
  }

  /** Is a medic with them already, or on the way? */
  private isHelped(d: Defender) { return this.helpers.get(d)?.patient === d; }

  /** The nearest one who is out cold and has nobody with them yet. */
  private toHelp({ p: { c } }: Defender): Defender | null {
    let best: Defender | null = null, least = NOTICED;
    for (const o of this.all) {
      if (o.task !== 'lie' || !o.cold || o.p.task !== 'playing' || o.p.c.z > SHORE_Z + 6) continue;
      const off = far(o.p.c, c);
      if (off < least && !this.isHelped(o)) [best, least] = [o, off];
    }
    return best;
  }

  private mayLand(x: number, z: number) {
    if (Math.abs(x) > 71 || z < FOUNTAIN.z - 6 || z > 71) return false;
    // Not behind the arcades, from where it is a long way back.
    if (!inSquare(x, z, 1.5) && Math.abs(x) > WAYS.sea.half && (z < FOUNTAIN.z + RADIUS + 4 || isWithin(x, z))) return false;
    return !(z > 43 && Math.abs(x - PIER.x) < 3.5) && !this.host.ground.isTaken({ x, z });
  }

  private throwOff(d: Defender) {
    const { random } = this.host;
    this.fling(d, between(random, -0.7, 0.7) + this.beast.yaw + Math.PI, between(random, 15, 30), between(random, 3, 6));
  }

  // --- The defenders ----------------------------------------------------------

  private set(d: Defender, task: Task, until: number) {
    d.task = task;
    d.since = this.host.time;
    d.until = until;
    d.landsAt = d.leavesAt = 0;
    // Whatever takes a medic away, somebody else may go now.
    if (d.patient && task !== 'seek' && task !== 'tend') d.patient = null;
  }

  private goal(d: Defender, b: Placed): { x: number; z: number } {
    const { post } = d;
    if (post.near) {
      const l = LIMBS[post.limb];
      return toWorld(b, l.x + Math.sin(post.angle) * post.out, l.z + Math.cos(post.angle) * post.out);
    }
    const at = toWorld(b, Math.sin(post.angle) * post.out * 1.05, Math.cos(post.angle) * post.out);
    // Nobody shoots with their head under water. They crowd together on the sand instead.
    if (at.z > SHORE_Z + 1) at.z = SHORE_Z + 1 - (at.z - SHORE_Z) * 0.35;
    at.x = Math.max(-44, Math.min(44, at.x));
    at.z = Math.max(FOUNTAIN.z + 10, at.z);
    // Where the arcades stand, they stay in front of them, or go on behind them towards the sea.
    const dx = at.x - FOUNTAIN.x, dz = at.z - FOUNTAIN.z, out = Math.hypot(dx, dz);
    if (Math.abs(dx) > WAYS.sea.half && out > RADIUS - 2 && out < RADIUS + 9) {
      const to = (isWithin(at.x, at.z) ? RADIUS - 2 - (d.p.c.id % 5) : RADIUS + 9 + (d.p.c.id % 4)) / out;
      return { x: FOUNTAIN.x + dx * to, z: FOUNTAIN.z + dz * to };
    }
    return at;
  }

  /** A few steps towards somewhere, round whatever stands there. True once they are there. */
  private go(d: Defender, x: number, z: number, speed: number, dt: number, near = 0.25): boolean {
    const { p } = d, { c } = p, inside = isWithin(c.x, c.z);
    // Between the square and the sea there is one way, between the arcades.
    const round = inside !== isWithin(x, z) && Math.abs(c.x - FOUNTAIN.x) > WAYS.sea.half - 1.4;
    if (round) [x, z] = [FOUNTAIN.x + Math.sign(c.x - FOUNTAIN.x) * (1.5 + (c.id % 5)), FOUNTAIN.z + RADIUS + (inside ? -5 : 8)];
    const dx = x - c.x, dz = z - c.z, off = Math.hypot(dx, dz);
    if (off < near) { p.speed = 0; return !round; }
    const wading = c.z > SHORE_Z + 1.5 ? 0.62 : 1;
    const step = Math.min(off, speed * wading * dt), a = Math.atan2(dx, dz);
    const { ground } = this.host;
    const stuck = ground.isTaken(c);
    for (const turn of [0, 0.5, -0.5, 1.1, -1.1, 1.8, -1.8]) {
      const side = turn * (c.id % 2 ? 1 : -1);
      const nx = c.x + Math.sin(a + side) * step, nz = c.z + Math.cos(a + side) * step;
      if (!stuck && ground.isTaken({ x: c.x + Math.sin(a + side) * (step + 0.3), z: c.z + Math.cos(a + side) * (step + 0.3) })) continue;
      this.move(d, nx, nz);
      c.heading = turnTo(c.heading, a + side, dt * 9);
      break;
    }
    p.speed = speed * wading;
    return !round && off - step < near;
  }

  private move(d: Defender, x: number, z: number) {
    const { c } = d.p;
    c.x = x;
    c.z = z;
    const y = floorAt(x, z);
    c.y = Math.abs(y - c.y) > 0.8 ? y : c.y + (y - c.y) * 0.5;
  }

  private face(d: Defender, x: number, z: number, dt: number) { d.p.c.heading = turnTo(d.p.c.heading, Math.atan2(x - d.p.c.x, z - d.p.c.z), dt * 8); }

  private skill(d: Defender) {
    return 1 + SKILLED * knack(this.host, d.p.c, 'beast');
  }

  private act(d: Defender, b: Placed, dt: number) {
    const { host } = this, { p } = d, { c } = p, { time, random } = host;
    p.speed = 0;
    const charge = landsCharge(c, time);
    if (charge) this.land(d, charge.harm * CHARGE);
    switch (d.task) {
      case 'watch': {
        const age = time - this.partAt;
        this.face(d, 0, START_Z, dt);
        // Back a step or two as it comes up, and flat against the wind when it roars.
        const roaring = age > RISES + 0.9 && age < OPENING - 0.6;
        const backing = age > 1.6 + (c.id % 7) * 0.3 && age < 3.4 + (c.id % 5) * 0.4;
        if (backing || roaring) {
          const a = Math.atan2(c.x, c.z - START_Z), speed = roaring ? 1.8 : 0.9;
          const x = c.x + Math.sin(a) * speed * dt, z = c.z + Math.cos(a) * speed * dt;
          if (z > 40 && !host.ground.isTaken({ x, z })) this.move(d, x, z);
          p.speed = roaring ? 3 : 1.2;
        }
        p.pose = roaring ? 'panic' : backing ? 'walk' : age > RISES ? 'guard' : 'stand';
        if (time >= d.until) { this.set(d, 'ready', time); p.doing = 'fighting the beast'; }
        break;
      }
      case 'ready': {
        const at = this.goal(d, b);
        const off = far(c, at);
        if (d.medic && time >= d.until && this.part !== 'rise' && this.help(d)) break;
        const there = this.go(d, at.x, at.z, off > 6 ? d.legs : Math.min(d.legs, 2.4 + off * 0.5), dt, p.pose === 'run' ? 0.4 : 1.1);
        if (!there) { p.pose = p.speed > 2.6 ? 'run' : 'walk'; break; }
        p.speed = 0;
        this.face(d, b.x, b.z, dt);
        // A shout of courage now and then.
        p.pose = d.aim ? 'stand' : Math.sin(time * 0.9 + c.id * 2.4) > 0.8 ? 'cheer' : 'guard';
        if (time < d.until || this.part === 'rise') break;
        if (d.medic && this.help(d)) break;
        if (!d.charged && random() < 0.3) {
          d.charged = true;
          // At whichever leg is nearest.
          const l = LIMBS.map((m) => toWorld(b, m.x, m.z)).reduce((m, n) => (far(n, c) < far(m, c) ? n : m)), k = 1 - (LIMB_R + 0.4) / Math.max(LIMB_R + 0.4, far(l, c));
          const x = c.x + (l.x - c.x) * k, z = c.z + (l.z - c.z) * k;
          summonToCharge(c, time, { x, y: floorAt(x, z), z });
          this.set(d, 'summon', time + THROW_TAKES);
          p.pose = 'throw';
        } else if (d.aim) {
          const { takes, leaves } = SHOTS[d.aim.pose];
          this.set(d, 'shoot', time + takes);
          d.leavesAt = time + leaves;
          p.pose = d.aim.pose;
        } else this.set(d, 'dash', time + 2.5);
        break;
      }
      case 'summon':
        if (time >= d.until) this.set(d, 'ready', time + between(random, 0.5, 1.5));
        break;
      case 'dash': {
        const l = LIMBS[(d.post as { limb: number }).limb], limb = toWorld(b, l.x, l.z);
        p.pose = 'run';
        const off = far(c, limb);
        if (off > LIMB_R + 0.75) this.go(d, limb.x, limb.z, d.legs, dt, LIMB_R + 0.6);
        if (far(c, limb) <= LIMB_R + 0.95) {
          p.speed = 0;
          const how = !p.held ? nextMove(fistsOf(c), random) : 'swing';
          this.set(d, 'strike', time + (how === 'swing' ? SWING : MOVES[how]).takes);
          d.landsAt = time + (how === 'swing' ? SWING.lands : MOVES[how].lands.at(-1)!);
          p.pose = how;
        } else if (time >= d.until) this.set(d, 'ready', time + random());
        break;
      }
      case 'strike':
        if (d.landsAt && time >= d.landsAt) {
          d.landsAt = 0;
          this.land(d, BLOW);
        }
        if (time >= d.until) this.set(d, 'ready', time + between(random, 0.3, 1.8));
        break;
      case 'shoot':
        this.face(d, b.x, b.z, dt);
        if (d.leavesAt && time >= d.leavesAt) {
          d.leavesAt = 0;
          // Anywhere on its chest and its shoulders.
          const at = toWorld(b, between(random, -3.6, 3.6), between(random, -4, 5)), y = b.y + between(random, 6.5, 12);
          const { missile, speed } = d.aim!;
          d.landsAt = time + Math.hypot(at.x - c.x, at.z - c.z) / speed;
          p.shot = { missile, at: time, lands: d.landsAt, x: at.x, y, z: at.z, hits: -1 };
          d.until = Math.max(d.until, d.landsAt + 0.05);
        }
        if (d.landsAt && time >= d.landsAt) {
          d.landsAt = 0;
          this.land(d, BLOW * 0.9);
        }
        if (time - d.since > SHOTS[d.aim!.pose].takes) p.pose = 'stand';
        if (time >= d.until) this.set(d, 'ready', time + between(random, 0.8, 3));
        break;
      case 'fly': {
        const f = d.flight!, u = Math.min(1, (time - f.at) / f.takes);
        c.x = f.from.x + (f.to.x - f.from.x) * u;
        c.z = f.from.z + (f.to.z - f.from.z) * u;
        c.y = f.from.y + (f.to.y - f.from.y) * u + 4 * f.height * u * (1 - u);
        c.heading += f.spin * dt;
        // Arms and legs going all the while.
        p.pose = 'panic';
        p.speed = 7;
        p.doing = 'flying through the air';
        if (u < 1) break;
        d.flight = null;
        c.y = f.to.y;
        p.speed = 0;
        p.pose = 'floored';
        p.doing = 'lying flat on their back';
        d.cold = random() < OUT_COLD;
        if (d.cold) p.doing = 'out cold';
        const [least, most] = d.cold ? COLD : LIE;
        this.set(d, 'lie', time + between(random, least, most));
        break;
      }
      case 'lie':
        p.pose = 'floored';
        if (time >= d.until) this.set(d, 'rise', time + GET_UP);
        break;
      case 'rise':
        p.pose = 'get-up';
        if (time < d.until) break;
        // Back in, at another corner of it. Those at its feet get away with more.
        p.doing = 'fighting the beast';
        if (d.post.near) d.post = { ...d.post, limb: Math.floor(random() * LIMBS.length) };
        this.set(d, 'ready', time);
        break;
      case 'seek': {
        const o = d.patient!, { c: { x, z, heading } } = o.p;
        if (o.task !== 'lie' || time > d.until) { this.backIn(d); break; }
        // Beside their middle, on whichever side is nearer.
        const middle = { x: x - Math.sin(heading) * 0.85, z: z - Math.cos(heading) * 0.85 };
        const side = (c.x - middle.x) * Math.cos(heading) - (c.z - middle.z) * Math.sin(heading) < 0 ? -0.7 : 0.7;
        const there = this.go(d, middle.x + Math.cos(heading) * side, middle.z - Math.sin(heading) * side, d.legs + 0.4, dt, 0.35);
        p.pose = 'medic-run';
        if (!there) break;
        p.speed = 0;
        const know = Math.sqrt(host.skill(c, 'Healing') / MAX_SKILL);
        this.set(d, 'tend', time + TEND[0] + (TEND[1] - TEND[0]) * know);
        o.until = Math.max(o.until, d.until + 0.1);
        p.doing = `patching up ${o.p.c.name}`;
        break;
      }
      case 'tend': {
        const o = d.patient!, { c: { x, z, heading } } = o.p;
        p.pose = 'tend';
        this.face(d, x - Math.sin(heading) * 0.85, z - Math.cos(heading) * 0.85, dt);
        if (o.task !== 'lie') { this.backIn(d); break; }
        if (time < d.until) break;
        this.set(o, 'rise', time + GET_UP);
        d.revived++;
        host.gain(c, 'Healing', 0.25);
        if (c.userId || o.p.c.userId) host.tell(PRIORITY.progress, [c], `got ${o.p.c.name} back into the fight against the beast`, { group: 'revived', plural: 'got people back into the fight against the beast' });
        this.backIn(d);
        break;
      }
      case 'stumble':
        p.pose = 'hit';
        if (time >= d.until) this.set(d, 'ready', time + random() * 0.6);
        break;
      case 'blown': {
        const k = Math.exp(-dt * 1.1);
        d.push.x *= k;
        d.push.z *= k;
        const x = c.x + d.push.x * dt, z = c.z + d.push.z * dt;
        if (!host.ground.isTaken({ x, z }) && z > FOUNTAIN.z + 2) this.move(d, x, z);
        this.face(d, b.x, b.z, dt);
        p.pose = 'panic';
        p.speed = 5;
        if (time >= d.until) this.set(d, 'ready', time);
        break;
      }
      case 'leap': {
        const f = d.flight!, u = Math.min(1, (time - f.at) / f.takes), seat = BACK[d.seat], to = toWorld(b, seat.x, seat.z);
        c.x = f.from.x + (to.x - f.from.x) * u;
        c.z = f.from.z + (to.z - f.from.z) * u;
        c.y = f.from.y + (b.y + seat.y - f.from.y) * u + 4 * f.height * u * (1 - u);
        c.heading = Math.atan2(to.x - f.from.x, to.z - f.from.z);
        p.pose = 'cheer';
        if (u < 1) break;
        d.flight = null;
        this.set(d, 'ride', time + between(random, 0.4, 0.9));
        p.doing = 'riding the beast';
        if (c.userId) host.tell(PRIORITY.milestone, [c], "climbed onto the beast's back", { group: 'rider', plural: "climbed onto the beast's back" });
        break;
      }
      case 'ride': {
        const seat = BACK[d.seat], at = toWorld(b, seat.x, seat.z);
        [c.x, c.y, c.z] = [at.x, b.y + seat.y - 0.12, at.z];
        c.heading = turnTo(c.heading, b.yaw, dt * 6);
        if (d.landsAt && time >= d.landsAt) {
          d.landsAt = 0;
          this.land(d, BLOW * RIDER);
        }
        if (time < d.until) break;
        p.pose = p.pose === 'cheer' || random() < 0.7 ? (p.held ? 'swing' : 'punch') : 'cheer';
        const { takes, lands } = p.pose === 'cheer' ? { takes: 1.2, lands: 0 } : p.pose === 'swing' ? SWING : { takes: MOVES.punch.takes, lands: MOVES.punch.lands[1] };
        // A new swing starts only when the pose changes, so they catch their breath in between.
        d.until = time + takes;
        d.landsAt = lands ? time + lands : 0;
        break;
      }
      case 'clear': {
        // Out from under it before it comes down.
        const at = toBeast(b, c.x, c.z);
        const a = Math.atan2(at.x || c.id % 2 - 0.5, at.z * 0.45) + b.yaw;
        this.go(d, c.x + Math.sin(a) * 5, c.z + Math.cos(a) * 5, d.legs + 0.6, dt);
        p.pose = 'panic';
        if (!this.isUnder(d, b) || time > d.until) this.set(d, 'party', Infinity);
        break;
      }
      case 'party': {
        this.face(d, b.x, b.z, dt);
        const mood = Math.sin(time * 0.6 + c.id * 2.4);
        p.pose = this.lost ? (mood > 0.3 ? 'sob' : 'stand') : this.part === 'fall' && time - this.partAt < FALLS * 0.6 ? 'guard' : mood > -0.55 ? 'cheer' : 'stand';
        if (time >= d.until) this.set(d, 'ready', time);
      }
    }
  }

  private help(d: Defender): boolean {
    // Looking round now and then is enough.
    if ((this.steps + d.p.c.id) % 4) return false;
    const o = this.toHelp(d);
    if (!o) return false;
    this.set(d, 'seek', this.host.time + 14);
    d.patient = o;
    this.helpers.set(o, d);
    d.p.doing = `running to help ${o.p.c.name}`;
    return true;
  }

  private backIn(d: Defender) {
    this.set(d, 'ready', this.host.time);
    d.p.doing = 'fighting the beast';
  }

  private isUnder(d: Defender, b: Placed) {
    const at = toBeast(b, d.p.c.x, d.p.c.z);
    return Math.abs(at.x) < 11 && at.z > -20 && at.z < 15;
  }

  /** A blow or a shot has reached it. */
  private land(d: Defender, base: number) {
    const { host } = this;
    host.gain(d.p.c, 'Weapons', 0.05);
    this.hurt(d, base * this.skill(d) * between(host.random, 0.6, 1.4));
  }

  /** Now and then somebody gets up on its back. Whoever chat has sent goes first, and whoever is behind the others. */
  private climb(b: Placed) {
    const { random, time } = this.host;
    if (time < this.nextLeap || this.part === 'fall' || this.part === 'lost') return;
    this.nextLeap = time + between(random, 5, 10) / Math.min(3, 1 + this.all.length / 150);
    const act = actAt(this.acts, time);
    if (act.clip === 'stomp') return;
    const taken = new Set(this.all.filter((d) => d.seat >= 0).map((d) => d.seat));
    const seat = BACK.findIndex((_, i) => !taken.has(i));
    if (seat < 0 || taken.size > 1 + this.all.length / 12) return;
    const brave = this.all.filter((d) => d.task === 'ready' && d.p.task === 'playing' && d.post.near && far(d.p.c, b) < 13);
    if (!brave.length) return;
    const d = pickWeighted(random, brave.map((o) => [o, (o.p.c.userId ? 4 : 1) / (1 + o.damage / 60)] as const));
    const { c } = d.p;
    d.seat = seat;
    d.flight = { from: { x: c.x, y: c.y, z: c.z }, to: { x: 0, y: 0, z: 0 }, at: time, takes: 1.5, height: 4.5, spin: 0 };
    this.firstRider ??= d;
    this.set(d, 'leap', time + 1.5);
    d.p.doing = "jumping onto the beast's back";
  }

  /** People keep a little room between them. */
  private spread() {
    const cells = new Map<number, Defender[]>();
    const key = (x: number, z: number) => Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
    const on = this.all.filter((d) => d.p.task === 'playing' && (d.task === 'ready' || d.task === 'dash' || d.task === 'strike' || d.task === 'shoot' || d.task === 'party' || d.task === 'clear') && d !== this.champion);
    for (const d of on) {
      const k = key(d.p.c.x, d.p.c.z), cell = cells.get(k);
      if (cell) cell.push(d); else cells.set(k, [d]);
    }
    const b = this.beast;
    const limbs = this.part === 'fall' ? [] : LIMBS.map((l) => toWorld(b, l.x, l.z));
    const { ground } = this.host;
    for (const d of on) {
      const { c } = d.p;
      let x = 0, z = 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cells.get(key(c.x + i * CELL, c.z + j * CELL)) ?? []) {
        if (o === d) continue;
        const dx = c.x - o.p.c.x, dz = c.z - o.p.c.z, off = Math.hypot(dx, dz);
        if (off >= BODY) continue;
        const a = off > 0.01 ? Math.atan2(dx, dz) : c.id;
        x += Math.sin(a) * (BODY - off) * 0.4;
        z += Math.cos(a) * (BODY - off) * 0.4;
      }
      for (const l of limbs) {
        const dx = c.x - l.x, dz = c.z - l.z, off = Math.hypot(dx, dz), room = LIMB_R + 0.45;
        if (off < room && off > 0.01) { x += (dx / off) * (room - off); z += (dz / off) * (room - off); }
      }
      if (!x && !z) continue;
      const most = 0.3, k = Math.min(1, most / Math.hypot(x, z));
      if (!ground.isTaken({ x: c.x + x * k, z: c.z + z * k })) this.move(d, c.x + x * k, c.z + z * k);
    }
  }

  // --- Time -------------------------------------------------------------------

  step(dt: number) {
    const { host } = this, { time } = host;
    if (this.part === 'rise' && time - this.partAt >= OPENING) this.setPart('fight');
    if (this.part === 'fight' || this.part === 'stand') {
      this.decide();
      const { z } = this.beast;
      if (this.part === 'fight' && wayLeft(z) < LAST_STAND) this.setPart('stand');
      if (wayLeft(z) < 0.3) this.getsThrough();
    }
    if (this.part === 'rise') this.decide();
    this.strike();
    this.mindTheTrain();
    const b = this.beast;
    this.climb(b);
    if (this.part === 'fall') this.comeDown(b);
    for (const d of this.all) {
      const { p } = d, { c } = p;
      if (p.task !== 'playing') continue;
      if (d !== this.champion) this.act(d, b, dt);
      p.footing = d.task === 'ride' ? { on: 'beast', n: 0 } : null;
      p.place = d.task === 'ride' || d.task === 'leap' || d === this.champion ? 'On the beast' : placeName(c.x, c.z);
    }
    // The bigger the crowd, the less often.
    if (this.steps++ % (this.all.length > 300 ? 3 : 1) === 0) this.spread();
    if (!this.result) this.finish();
    if (time >= this.spotsAt) {
      this.spotsAt = time + SPOTS_EVERY;
      this.spots = this.look(b);
    }
  }

  /** Everybody gets out of the way, and the best of them climbs onto its head. */
  private comeDown(b: Placed) {
    const { time, random } = this.host;
    const age = time - this.partAt;
    for (const d of this.all) {
      if (d === this.champion || d.p.task !== 'playing') continue;
      const free = d.task === 'ready' || d.task === 'dash' || d.task === 'strike' || d.task === 'shoot' || d.task === 'stumble' || d.task === 'blown' || d.task === 'seek' || d.task === 'tend' || d.task === 'watch' || (d.task === 'party' && age < FALLS);
      if (free && this.isUnder(d, b)) this.set(d, 'clear', time + 6);
      else if (free && d.task !== 'party') this.set(d, 'party', Infinity);
      // Those who were too slow.
      if (age > 2.9 && age < 3.3 && this.canBeHit(d)) {
        const at = toBeast(b, d.p.c.x, d.p.c.z);
        if (Math.abs(at.x) < 8.5 && at.z > -17 && at.z < 12.5) this.fling(d, Math.atan2(at.x, at.z * 0.5) + b.yaw, between(random, 11, 17), between(random, 2, 4));
      }
    }
    if (!this.champion && age > 3.6 && time < this.leaves! - 1.4) {
      // Whoever gets the gold medal.
      const [[best]] = this.places();
      const d = this.all.find((o) => o.p.c === best)!;
      if (d.p.task === 'playing') {
        this.champion = d;
        this.setChampion(d);
      }
    }
    const d = this.champion;
    if (!d) return;
    const { c } = d.p;
    const u = Math.min(1, (time - d.since) / 1.3), f = d.flight!;
    const head = toWorld(b, FALLEN_HEAD.x, FALLEN_HEAD.z), y = b.y + FALLEN_HEAD.y;
    const off = this.leaves! - 1.4;
    if (time < off) {
      c.x = f.from.x + (head.x - f.from.x) * u;
      c.z = f.from.z + (head.z - f.from.z) * u;
      c.y = f.from.y + (y - f.from.y) * u + 4 * f.height * u * (1 - u);
      c.heading = u < 1 ? Math.atan2(head.x - f.from.x, head.z - f.from.z) : turnTo(c.heading, b.yaw, 0.2);
      d.p.pose = u < 1 || Math.sin(time * 1.1) > -0.7 ? 'cheer' : 'show-off';
      return;
    }
    // Down again before it goes up.
    this.champion = null;
    this.fling(d, b.yaw, 9, 1.5, 0);
  }

  private setChampion(d: Defender) {
    const { c } = d.p;
    d.flight = { from: { x: c.x, y: c.y, z: c.z }, to: { x: 0, y: 0, z: 0 }, at: this.host.time, takes: 1.3, height: 5, spin: 0 };
    this.set(d, 'leap', Infinity);
    d.p.speed = 0;
    d.p.doing = "standing on the beast's head";
  }

  private places() {
    return [...this.all].sort((a, b) => worthOf(b) - worthOf(a) || b.furthest - a.furthest || a.p.c.id - b.p.c.id).map((d) => [d.p.c]);
  }

  private finish() {
    const { host } = this;
    const age = host.time - this.partAt;
    const done = this.part === 'fall' ? age >= FALLS : this.part === 'lost' && age >= ROARS;
    if (!done) return;
    const places = this.places(), [[star]] = places;
    this.result = this.lost
      ? { places, won: "couldn't stop the beast", note: '', together: 'The beast got through', lost: true }
      : { places, won: 'beat the beast', note: this.creditTo(star), together: 'The town wins' };
    for (const d of this.all) for (const s of SKILLS) host.gain(d.p.c, s, 1.5);
    if (this.lastBlow) host.tell(PRIORITY.big, [this.lastBlow.p.c], 'struck the last blow against the beast');
    const [best] = this.flights;
    if (best) host.tell(lineFor(best.d.p.c), [best.d.p.c], `flew further than anyone, ${metres(best.metres)}`);
    if (this.lost) for (const d of this.all) if (d.task !== 'fly' && d.task !== 'lie' && d.task !== 'rise') this.set(d, 'party', Infinity);
  }

  private creditTo(star: Character) {
    const { damage, revived } = this.all.find((d) => d.p.c === star)!;
    return this.all.some((d) => d.damage > damage) ? `${star.name} got ${revived} ${revived === 1 ? 'person' : 'people'} back into the fight` : `${star.name} hit it the hardest`;
  }

  // --- Telling the cameras and the screen ---------------------------------------

  private look(b: Placed): GameSpot[] {
    if (this.part === 'rise') return [];
    const { time } = this.host;
    const spots: GameSpot[] = [];
    const act = actAt(this.acts, time), blow = blowOf(act);
    const coming = blow && time < blow.time;
    const best = this.all.reduce((a, d) => (d.damage > a.damage ? d : a));
    let shown = 0;
    for (const d of this.all) {
      const { c } = d.p, { id, name } = c;
      if (d.p.task !== 'playing') continue;
      const add = (kind: string, score: number, caption: string, title?: GameSpot['title']) => spots.push({ kind, subjects: [id], score: score + (c.userId ? 8 : 0) + (id % 5), caption, title });
      if (d.task === 'fly' && d.flight) add('flying', 62 + d.flight.height + (d.until - time > 0.8 ? 6 : -20), `${name} is flying through the air`);
      else if (d.task === 'ride' || d.task === 'leap') add('rider', 58, `${name} is riding the beast`, d === this.firstRider && d.task === 'ride' && !this.acts.some((a) => a.clip === 'stomp' && a.at > time - 1 && a.at < time + 3) ? { text: "On the beast's back", note: `${name} is riding it` } : undefined);
      else if (coming && this.canBeHit(d)) {
        const at = toBeast(b, c.x, c.z);
        if (Math.hypot(at.x - blow.x, at.z - blow.z) < blow.radius - 1.5) add('danger', 72, `${name} is standing right under it`);
      } else if (d.task === 'lie' && c.z > SHORE_Z + 2) add('splash', 40, `${name} landed in the sea`);
      else if (d === best && d.damage > 0) add('best', 46, `${name} has hit it the hardest so far`);
      else if (d.task === 'strike' || d.task === 'dash') { if (c.userId || shown++ < 8) add('fight', 36, `${name} is going for its ${(d.post as { limb: number }).limb < 2 ? 'fist' : 'foot'}`); }
      else if (d.task === 'tend') add('medic', 47, `${name} is patching up ${d.patient!.p.c.name}`);
      else if (d.task === 'shoot' && (c.userId || shown++ < 8)) add('shoot', 34, `${name} is aiming for its head`);
    }
    if (this.charging && time < this.charging.until && time > this.charging.at - 1.2) spots.push({ kind: 'charge', subjects: [this.closest(toWorld(b, 0, 12)).id], score: 95, caption: 'The beast is charging', title: { text: "It's charging", note: 'Out of the way!' } });
    if (this.train !== null && time - this.train < 3) spots.push({ kind: 'train', subjects: [this.closest(b).id], score: 96, caption: 'The train ran into the beast', title: { text: 'Hit by the train', note: 'Right on time' } });
    return spots.sort((x, y) => y.score - x.score).slice(0, 14);
  }

  board(): GameBoard {
    const left = Math.ceil(wayLeft(this.beast.z));
    const up = this.all.reduce((n, d) => n + Number(d.task !== 'fly' && d.task !== 'lie' && d.task !== 'rise' && d.task !== 'blown'), 0);
    const over = this.part === 'fall' ? 'The town wins' : this.part === 'lost' ? 'It got through' : '', rises = this.part === 'rise';
    return {
      name: 'Beast attack', value: '', note: over || (rises ? 'Here it comes' : 'Stop it in time'), until: '',
      chart: { kind: 'ring', left: up, of: this.all.length, label: 'on their feet', names: [] },
      bar: rises || this.result ? undefined : {
        name: 'The beast', value: this.share, text: `${Math.ceil(this.health).toLocaleString('en')} health`,
        way: { value: 1 - wayLeft(this.beast.z) / (START_Z - END_Z), text: over || `${left} m to the monument` },
      },
    };
  }

  facts(): BeastFacts {
    return { acts: this.acts, health: this.health, most: this.most, leaves: this.leaves, champion: this.champion?.p.c.id ?? null, lost: this.lost, train: this.train, finisher: this.lastBlow?.p.c.name ?? null };
  }
}

/** What somebody has done for the town. */
export const worthOf = (d: Defender) => d.damage + d.revived * REVIVAL;

// --- The beach, where everybody waits -----------------------------------------

let beach: { x: number; z: number }[] | null = null;

/** Rows on the sand with their faces to the sea, the first ones in the middle at the front. */
function onTheBeach(i: number, host: GameHost): Meeting {
  beach ??= Array.from({ length: 11 * 130 }, (_, k) => ({ x: ((k % 130) - 64.5) * 0.95 + (Math.floor(k / 130) % 2) * 0.45, z: 51.2 - Math.floor(k / 130) * 0.92 }))
    .filter((p) => !host.ground.isTaken(p) && Math.abs(p.x - PIER.x) > 3.4 && Math.hypot(p.x + 13, p.z - 49.4) > 5)
    .sort((a, b) => Math.hypot(a.x * 0.55, a.z - 52) - Math.hypot(b.x * 0.55, b.z - 52));
  const at = beach[i % beach.length], x = at.x + between(host.random, -0.2, 0.2), z = at.z + between(host.random, -0.2, 0.2);
  // The path along the beach.
  let node = 0, best = Infinity;
  for (const n of host.world.nodes) if (Math.abs(n.z - 47) < 0.5 && Math.abs(n.x - x) < best) [node, best] = [n.id, Math.abs(n.x - x)];
  return { x, y: floorAt(x, z), z, node, heading: 0 };
}

export const BEAST_ATTACK: GameRules = {
  id: 'beast', fewest: 14, home: 'walk',
  meet: onTheBeach,
  start: (host, players) => new BeastAttack(host, players),
};
