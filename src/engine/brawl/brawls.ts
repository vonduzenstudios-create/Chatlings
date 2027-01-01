import { MOBS, PRIORITY, type GameEvent, type Skill } from '../../shared';
import { type Fists, fistsOf, type FistPose, greetingOf, guardOf, hurtBy, type Move, type MoveId, MOVES, nextMove, saveOf, SAVE_TAKES, SEES_IT, stubborn, weightOf } from '../fight/moves';
import { isTester, type Character } from '../sim/character';
import { between, type Rng } from '../sim/rng';
import { knack } from '../sim/skills';
import { callBack } from '../taming/summons';
import { turnTo } from '../sim/turn';
import type { Blocker, World } from '../sim/world';
import { Ground, type Point } from './ground';
import { MobBattle, PLACES } from './mobBattle';
import { reactionOf, type Reaction } from './reactions';
import { across, findSite, FISTS, MOBS_BETWEEN, type Place, type Site } from './site';

/**
 * Street fights. A row gets out of hand, the two square up, and whoever is near makes a ring round them:
 * some film it, some cheer, some cry, some run. It ends when one is knocked out. The loser lies there
 * for a few minutes, and now and then some of the coins they carried go to the winner.
 *
 * Two people who both own mobs may let those settle it instead: see mobBattle.ts. Then nobody gets hurt, and the score is settled.
 */

/** Seconds. A fight that is still going after `long` turns nasty, and by `most` somebody is out. */
export const BRAWL_TIMING = { faceOff: 5, long: 40, most: 60, over: 8, out: [120, 240], getUp: 2.4 } as const;

/** Losing coins is rare, and never costs much. Only coins in the pocket count. */
export const PURSE = { chance: 0.2, least: 0.05, most: 0.12 };

/** How long someone who has been in a fight stays out of the next one. */
const COOL_OFF = 6 * 60;
/** One fight at a time, and one more for every so many people who are up and about. */
const PEOPLE_PER_FIGHT = 400;
const MOST_AT_ONCE = 6;
/** Quiet time after a fight begins or ends. In a big town, where several run at once, it is shared out between them. */
const LULL = 60;

/** Bystanders notice a fight from this far away. The scared ones only run from close by. */
const NOTICED = 26;
const TOO_CLOSE = 12;
/** Nobody walks further than this to see it. */
const LONGEST_WALK = 40;
/** Once this many people in one look round have found no way to the ring, the others don't try. In a crowd of thousands they would hold up the town. */
const MOST_MISSES = 60;
/** Around here, people look for a place in the ring. */
const AT_THE_RING = 6.6;
const LOOK_EVERY = 0.7;
/** Some people just walk on. */
const NOT_THEIR_BUSINESS = 0.12;
/** Closer than this they are in the way, and nobody can mind their own business there. */
const IN_THE_WAY = 3;
/** Around two mobs and their owners it takes a little more room. */
const inTheWay = (b: Brawl) => IN_THE_WAY + (b.mobs ? MOBS_BETWEEN.ring : 0);
/** Room to leave around somebody who is lying on the ground, and how far back from their feet their middle is. */
const LYING_ROOM = 1.15;
const LYING_BACK = 0.75;

const HEALTH = 100;
/** What 1000 in the skills of a street fight is worth against a beginner, see `knack`: so much more chance to hit, and so many times as hard a blow. The same the other way round. */
const EDGE = 0.1, HARDER = 1.3;
/** Distance between the two on guard. A blow says itself how near they have to be. */
const APART = 1.55;
/** Seconds that an ordinary blow takes with the pause after it, and that pause. */
const BEAT = 2.04, PAUSE = 0.575;
/** Before they start, they do whatever goes with their style for this long. */
const GREETS = 2.4;
const DRIFT = 1;

type Task =
  /** Trading blows, or about to. */
  | 'fighter'
  | Reaction
  /** Lying on the ground. */
  | 'out' | 'getting-up'
  /** Going back to where they were. */
  | 'leaving';

export type BrawlPose = FistPose | 'stand' | 'walk' | 'run' | 'argue' | 'throw' | 'down' | 'out-cold' | 'get-up' | 'cheer' | 'hide' | 'film' | 'egg-on' | 'sob';

/** Someone who has been caught up in a fight. While this exists it owns where they are; what they were doing waits for them. */
export interface Role {
  c: Character;
  brawl: Brawl;
  task: Task;
  pose: BrawlPose;
  /** Metres per second right now. */
  speed: number;
  /** Where they are walking to, corner by corner. */
  way: Point[];
  /** The corners behind them, starting with where they came from. They go back the same way. */
  behind: Point[];
  /** When this task began, and when it ends. */
  since: number;
  until: number;
  /** When they would have come round by themselves, once a medic is with them. */
  wakes?: number;
  /** Which way they faced before all this. */
  faced: number;
}

interface Fighter {
  role: Role;
  /** -1 on the left of the picture, 1 on the right. */
  side: -1 | 1;
  health: number;
  form: number;
  strikeAt: number;
  /** How they fight, and the blow under way. */
  fists: Fists;
  move: Move | null;
  /** Which part of the blow is next, for one that lands more than once. */
  part: number;
  startedAt: number;
  /** Whether it gets through. Null until the other one sees it coming. */
  hits: boolean | null;
  /** When the blow under way connects, or 0. */
  landsAt: number;
  busyUntil: number;
}

export interface Brawl {
  id: number;
  phase: 'face-off' | 'fight' | 'over' | 'done';
  phaseAt: number;
  /** What the two fight with. With mobs, this has the battle, and a fighter's `health` is that of the mob they have out. */
  mobs: MobBattle | null;
  site: Site;
  /** Reads on from "over". */
  about: string;
  fighters: [Fighter, Fighter];
  /** How far the two have moved along their line. */
  drift: number;
  driftTo: number;
  apart: number;
  crowd: Role[];
  /** Places in the ring that are still free. */
  free: Place[];
  /** Everyone who has noticed. They make up their minds once. */
  noticed: Set<number>;
  wayFrom: (from: Point) => Point[] | null;
  lookAt: number;
  winner: 0 | 1 | null;
  /** Coins that changed hands. */
  taken: number;
}

/** What fights need from the town. */
export interface Host {
  readonly time: number;
  readonly characters: readonly Character[];
  random: Rng;
  skill(c: Character, s: Skill): number;
  gain(c: Character, s: Skill, minutes: number): void;
  bond(a: Character, b: Character): number;
  /** Free to come and look: out of doors, awake and not in the middle of something else. */
  isIdle(c: Character): boolean;
  /** The loser and the winner feel worse about each other. */
  sour(a: Character, b: Character): void;
  /** Their mobs have settled it, and there are no hard feelings. */
  settleScore(winner: Character, loser: Character): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  note(c: Character, text: string): void;
  /** Put someone back where they belong in the town. */
  settle(c: Character): void;
}

const FRIENDS = 3;
/** Reads on after what it was about. */
const coins = ({ taken }: Brawl, verb: string) => (taken ? ` and ${verb} ${taken === 1 ? 'a coin' : `${taken} coins`}` : '');
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const towards = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);

export class Brawls {
  /** Fights that people can watch. */
  active: Brawl[] = [];
  /** Everyone caught up in a fight, during and after. */
  private roles: Role[] = [];
  readonly ground: Ground;
  private blockers: Blocker[];
  private count = 0;
  private quietUntil = 0;
  private cooling = new Map<number, number>();

  constructor(private host: Host, world: World) {
    this.ground = new Ground(world);
    this.blockers = world.blockers;
  }

  // --- Starting -----------------------------------------------------------

  private get mostAtOnce() { return Math.min(MOST_AT_ONCE, 1 + Math.floor(this.host.characters.length / PEOPLE_PER_FIGHT)); }

  private hush() { this.quietUntil = this.host.time + LULL / this.mostAtOnce; }

  /** Is this a time for these two to fight? */
  mayStart(a: Character, b: Character): boolean {
    const { time } = this.host;
    return time >= this.quietUntil && this.active.length < this.mostAtOnce && [a, b].every((c) => !c.brawl && time >= (this.cooling.get(c.id) ?? 0));
  }

  /** Two people come to blows, or their mobs do. Null when there is no room for it here. */
  start(a: Character, b: Character, about: string, mobs = false): Brawl | null {
    const { time, random } = this.host;
    const site = findSite(this.ground, this.blockers, a, b, mobs ? MOBS_BETWEEN : FISTS);
    if (!site || this.active.some((o) => gap(o.site, site) < NOTICED)) return null;
    const brawl: Brawl = {
      id: ++this.count, phase: 'face-off', phaseAt: time, mobs: null, site, about, fighters: [] as unknown as Brawl['fighters'],
      drift: 0, driftTo: 0, apart: APART + 0.5, crowd: [], free: [...site.ring], noticed: new Set(), wayFrom: this.ground.waysTo(site, NOTICED + 2), lookAt: time + 0.4, winner: null, taken: 0,
    };
    // Whoever is further to the left of the picture takes that side.
    const right = (c: Character) => c.x * Math.sin(across(site.front)) + c.z * Math.cos(across(site.front));
    const [left, other] = right(a) <= right(b) ? [a, b] : [b, a];
    const fighter = (c: Character, side: -1 | 1): Fighter => ({
      role: this.involve(c, brawl, 'fighter'), side, health: HEALTH, form: between(random, 0.88, 1.14) * (1 + c.temperament.bold / 900),
      strikeAt: 0, fists: fistsOf(c), move: null, part: 0, startedAt: 0, hits: null, landsAt: 0, busyUntil: 0,
    });
    brawl.fighters = [fighter(left, -1), fighter(other, 1)];
    if (mobs) {
      // Whatever was helping them at work goes home first.
      for (const c of [a, b]) callBack(c, time);
      brawl.mobs = new MobBattle(this.host, site, left, other);
    }
    for (const f of brawl.fighters) f.role.way = this.wayToFight(brawl, f);
    this.active.push(brawl);
    this.hush();
    return brawl;
  }

  private wayToFight(b: Brawl, f: Fighter): Point[] {
    const { c } = f.role, goal = this.standing(b, f);
    if (this.ground.clear(c, goal)) return [goal];
    const all = b.wayFrom(c) ?? [];
    return [...this.ground.straighten(c, all.slice(0, Math.max(1, all.findIndex((p) => gap(p, b.site) < 1.5)))), goal];
  }

  private involve(c: Character, brawl: Brawl, task: Task): Role {
    const role: Role = { c, brawl, task, pose: 'stand', speed: 0, way: [], behind: [{ x: c.x, z: c.z }], since: this.host.time, until: Infinity, faced: c.heading };
    c.moving = false;
    c.brawl = role;
    this.roles.push(role);
    return role;
  }

  /** Takes someone out of a fight at once, because something bigger has come for them. */
  drop(c: Character) {
    const role = c.brawl!;
    c.brawl = null;
    this.roles = this.roles.filter((r) => r !== role);
    const { brawl } = role;
    if (role.task === 'fighter' && brawl.phase !== 'over' && brawl.phase !== 'done') this.disperse(brawl);
  }

  // --- For the medics -----------------------------------------------------

  /** Everyone who lies knocked out after a fight that is over, and until when. */
  get lying() { return this.roles.filter((r) => r.task === 'out' && r.brawl.phase === 'done' && r.c.brawl === r); }

  /** Somebody is with them now, so they won't get up by themselves. */
  hold(c: Character) { if (c.brawl?.task === 'out') [c.brawl.wakes, c.brawl.until] = [c.brawl.until, Infinity]; }

  /** Nobody is with them any more. */
  letGo(c: Character) { if (c.brawl?.task === 'out' && c.brawl.wakes) c.brawl.until = c.brawl.wakes; }

  /** Brings them round. They get up, and go back to where they were. */
  wake(c: Character) { if (c.brawl?.task === 'out') c.brawl.until = this.host.time; }

  // --- Time ---------------------------------------------------------------

  step(dt: number) {
    if (!this.roles.length) return;
    const { time } = this.host;
    for (const b of this.active) this.run(b, time, dt);
    for (const r of this.roles) if (r.c.brawl === r) this.live(r, time, dt);
    if (this.roles.some((r) => r.c.brawl !== r)) this.roles = this.roles.filter((r) => r.c.brawl === r);
  }

  private setPhase(b: Brawl, phase: Brawl['phase']) {
    b.phase = phase;
    b.phaseAt = this.host.time;
  }

  private run(b: Brawl, time: number, dt: number) {
    const age = time - b.phaseAt;
    if (b.phase !== 'over' && time >= b.lookAt) {
      b.lookAt = time + LOOK_EVERY;
      this.lookRound(b);
    }
    if (b.phase === 'face-off' && age > BRAWL_TIMING.faceOff && b.fighters.every((f) => !f.role.way.length)) {
      this.setPhase(b, 'fight');
      const { random } = this.host;
      for (const f of b.fighters) f.strikeAt = time + between(random, 0.2, 1);
      b.mobs?.begin();
    }
    if (b.phase === 'fight' && b.mobs) this.mobFight(b, b.mobs);
    else if (b.phase === 'fight') this.fight(b, time, dt);
    else if (b.phase === 'over' && age > BRAWL_TIMING.over) this.disperse(b);
  }

  // --- Bystanders ---------------------------------------------------------

  /** Everyone nearby who hasn't noticed yet does so now, and does what they are like. */
  private lookRound(b: Brawl) {
    const { host } = this;
    const { random } = host, close = inTheWay(b);
    const [p, q] = b.fighters.map((f) => f.role.c);
    const near: { c: Character; d: number }[] = [];
    for (const c of host.characters) {
      if (Math.abs(c.x - b.site.x) > NOTICED || Math.abs(c.z - b.site.z) > NOTICED || !host.isIdle(c)) continue;
      const d = gap(c, b.site);
      if (d < close || (d < NOTICED && !b.noticed.has(c.id))) near.push({ c, d });
    }
    near.sort((m, n) => m.d - n.d);
    let misses = 0;
    for (const { c, d } of near) {
      b.noticed.add(c.id);
      const knows = host.bond(c, p) >= FRIENDS || host.bond(c, q) >= FRIENDS;
      const first = reactionOf(c.temperament, knows, random);
      // Nobody runs away or bursts into tears over a goat and a duck.
      const reaction = b.mobs && (first === 'flee' || first === 'sob') ? 'watch' : first;
      if (reaction === 'flee') {
        const away = d < TOO_CLOSE && this.wayOut(b, c);
        if (away) this.send(this.involve(c, b, 'flee'), [away]);
        if (away || d >= close) continue;
      }
      if (d >= close && !knows && random() < NOT_THEIR_BUSINESS) continue;
      const way = misses < MOST_MISSES ? this.wayToRing(b, c) : null;
      if (!way) misses++;
      if (way && reaction === 'flee') this.send(this.involve(c, b, 'watch'), way);
      else if (way) this.send(this.involve(c, b, reaction), way);
    }
    b.crowd = b.crowd.filter((r) => r.c.brawl === r);
  }

  private send(role: Role, way: Point[]) {
    role.way = way;
    role.brawl.crowd.push(role);
  }

  /** The way to the nearest free place in the ring, without crossing the fight. */
  private wayToRing(b: Brawl, c: Character): Point[] | null {
    // In a big crowd most people are too late for a place.
    if (!b.free.length) return null;
    const { site } = b;
    const all = b.wayFrom(c);
    if (!all) return null;
    const near = all.findIndex((p) => gap(p, site) < AT_THE_RING);
    const way = gap(c, site) < AT_THE_RING ? [] : this.ground.straighten(c, all.slice(0, near + 1));
    const at = way.at(-1) ?? c;
    let length = 0, last: Point = c;
    for (const p of way) { length += gap(last, p); last = p; }
    if (length > LONGEST_WALK) return null;
    const bearing = towards(site, at);
    const ranked = b.free.map((p) => ({ p, d: gap(p, at) })).sort((m, n) => m.d - n.d);
    for (const { p } of ranked.slice(0, 10)) {
      if (Math.cos(towards(site, p) - bearing) < 0 && gap(site, at) > 2.5) continue;
      if (!this.ground.clear(at, p)) continue;
      b.free.splice(b.free.indexOf(p), 1);
      return [...way, p];
    }
    return null;
  }

  private wayOut(b: Brawl, c: Character): Point | null {
    const { random } = this.host;
    const away = towards(b.site, c);
    for (const distance of [15, 11, 8]) for (let k = 0; k < 4; k++) {
      const a = away + between(random, -0.8, 0.8);
      const p = { x: c.x + Math.sin(a) * distance, z: c.z + Math.cos(a) * distance };
      if (this.ground.clear(c, p)) return p;
    }
    return null;
  }

  // --- Fighting -----------------------------------------------------------

  private fight(b: Brawl, time: number, dt: number) {
    const { random } = this.host;
    const lasted = time - b.phaseAt;
    for (const f of b.fighters) {
      if (f.landsAt && f.hits === null && time >= f.landsAt - SEES_IT) this.foresee(b, f, time);
      if (f.landsAt && time >= f.landsAt) this.connect(b, f, time);
      if (b.phase !== 'fight') return;
      const { role } = f;
      if (time < f.busyUntil) continue;
      f.move = null;
      role.pose = guardOf(f.fists.style);
      const other = this.against(b, f);
      if (time < f.strikeAt) continue;
      // They mostly take turns. Now and then both swing at once.
      if (other.landsAt && random() < 0.85) { f.strikeAt = time + between(random, 0.25, 0.6); continue; }
      this.throwBlow(f, nextMove(f.fists, random), time);
      f.strikeAt = f.busyUntil + between(random, 0.15, 1);
    }
    this.keepDistance(b, time, dt);
    b.drift += (b.driftTo - b.drift) * Math.min(1, dt * 5);
    if (lasted > BRAWL_TIMING.most) {
      const [l, r] = b.fighters;
      this.knockOut(b, l.health < r.health ? l : r);
    }
  }

  private against(b: Brawl, f: Fighter) { return b.fighters[f.side === -1 ? 1 : 0]; }

  private throwBlow(f: Fighter, id: MoveId, time: number) {
    const move = MOVES[id];
    Object.assign(f, { move, part: 0, startedAt: time, hits: null, landsAt: time + move.lands[0], busyUntil: time + move.takes });
    f.role.pose = id;
  }

  /** They step in, to be just near enough when the blow lands, and back again. */
  private keepDistance(b: Brawl, time: number, dt: number) {
    const busy = b.fighters.filter((f) => f.landsAt);
    if (!busy.length) { b.apart += (APART - b.apart) * Math.min(1, dt * 5); return; }
    const next = busy.reduce((m, n) => (n.landsAt < m.landsAt ? n : m));
    b.apart += (next.move!.near - b.apart) * Math.min(1, dt / Math.max(dt, next.landsAt - 0.05 - time));
  }

  /** How much better one of them is than the other, from -1 to 1. */
  private better(b: Brawl, f: Fighter) { return knack(this.host, f.role.c, 'brawl') - knack(this.host, this.against(b, f).role.c, 'brawl'); }

  /** A moment before a blow lands the other one sees it, and may still keep it off. */
  private foresee(b: Brawl, f: Fighter, time: number) {
    const { random } = this.host, o = this.against(b, f);
    // At ordinary levels skill only tilts the odds.
    f.hits = random() <= 0.58 + EDGE * this.better(b, f);
    // Whoever is in the middle of a blow of their own is just missed.
    if (f.hits || o.landsAt || time < o.busyUntil) return;
    o.role.pose = saveOf(o.fists.style, random);
    o.busyUntil = time + SAVE_TAKES;
    o.strikeAt = Math.max(o.strikeAt, o.busyUntil);
  }

  private connect(b: Brawl, f: Fighter, time: number) {
    const { random } = this.host, move = f.move!, { hits } = f;
    f.part++;
    f.hits = null;
    f.landsAt = f.part < move.lands.length ? f.startedAt + move.lands[f.part] : 0;
    if (!hits) return;
    const nasty = time - b.phaseAt > BRAWL_TIMING.long ? 1.8 : 1;
    this.hurt(b, f, between(random, 5, 19) * nasty * HARDER ** this.better(b, f) * weightOf(move, f.fists, BEAT, PAUSE), time, move);
  }

  /** The other one takes a blow. */
  private hurt(b: Brawl, f: Fighter, harm: number, time: number, move?: Move) {
    const { random } = this.host, o = this.against(b, f);
    o.health -= (harm * f.form) / o.form;
    b.driftTo = Math.max(-DRIFT, Math.min(DRIFT, b.driftTo + o.side * (0.24 / (move?.lands.length ?? 1))));
    if (o.health <= 0) { this.knockOut(b, o); return; }
    // Knocked off balance, unless their own blow is already on its way.
    if (o.landsAt && random() < stubborn(move)) return;
    o.landsAt = 0;
    o.role.pose = hurtBy(move?.at ?? 'gut', o.role.pose);
    o.busyUntil = time + 0.5;
    o.strikeAt = Math.max(o.strikeAt, o.busyUntil + between(random, 0.05, 0.4));
  }

  private knockOut(b: Brawl, loser: Fighter) {
    const { host } = this;
    const { random, time } = host;
    const winner = this.against(b, loser);
    const w = winner.role.c, l = loser.role.c;
    loser.health = 0;
    loser.landsAt = winner.landsAt = 0;
    this.setPhase(b, 'over');
    b.winner = winner.side === -1 ? 0 : 1;
    this.begin(loser.role, 'out', between(random, ...BRAWL_TIMING.out));
    loser.role.pose = 'down';
    w.fightsWon++;
    l.fightsLost++;
    this.payUp(b, w, l);
    for (const c of [w, l]) {
      host.gain(c, 'Self-defense', 1.5);
      host.gain(c, 'Toughness', 1.5);
      this.cooling.set(c.id, time + COOL_OFF);
    }
    host.sour(w, l);
    host.emit(PRIORITY.milestone, 'scuffle', [w], `knocked out ${l.name} over ${b.about}${coins(b, 'took')}`);
    host.note(l, `was knocked out by ${w.name} over ${b.about}${coins(b, 'lost')}`);
    for (const r of b.crowd) if (r.c.brawl === r) this.reactToKnockout(r, w, l);
  }

  /** Now and then the winner goes home with some of the loser's coins. */
  private payUp(b: Brawl, w: Character, l: Character) {
    const { random } = this.host;
    if (random() >= PURSE.chance || isTester(w) || isTester(l)) return;
    b.taken = Math.floor(l.coins * between(random, PURSE.least, PURSE.most));
    l.coins -= b.taken;
    w.coins += b.taken;
  }

  // --- Mob battles --------------------------------------------------------

  /** The mobs do the fighting, and their owners shout. */
  private mobFight(b: Brawl, mobs: MobBattle) {
    const loser = mobs.step(b.phaseAt);
    b.fighters.forEach((f, i) => {
      f.health = mobs.out(i as 0 | 1).health * HEALTH;
      f.role.pose = mobs.isThrowing(f.role.c) ? 'throw' : 'egg-on';
    });
    if (loser !== null) this.settle(b, mobs, loser);
  }

  private settle(b: Brawl, mobs: MobBattle, loser: 0 | 1) {
    const { host } = this;
    const winner = mobs.other(loser), hero = mobs.out(winner).mob;
    const w = b.fighters[winner].role.c, l = b.fighters[loser].role.c;
    mobs.end(loser);
    this.setPhase(b, 'over');
    b.winner = winner;
    w.mobWins++;
    l.mobLosses++;
    this.payUp(b, w, l);
    for (const c of [w, l]) {
      host.gain(c, 'Taming', 1.5);
      this.cooling.set(c.id, host.time + COOL_OFF);
    }
    host.settleScore(w, l);
    host.emit(PRIORITY.milestone, 'scuffle', [w], `won a mob battle against ${l.name} over ${b.about}${coins(b, 'took')}, thanks to ${hero.name} the ${MOBS[hero.kind].name}`);
    host.note(l, `lost a mob battle against ${w.name} over ${b.about}${coins(b, 'lost')}`);
    for (const r of b.crowd) if (r.c.brawl === r && r.task !== 'flee') r.task = 'egg-on';
  }

  private reactToKnockout(r: Role, w: Character, l: Character) {
    const { host } = this;
    if (r.task === 'flee') return;
    const forWinner = host.bond(r.c, w), forLoser = host.bond(r.c, l);
    if (forLoser >= FRIENDS && forLoser > forWinner) r.task = 'sob';
    else if (forWinner >= FRIENDS || forLoser <= -2) r.task = 'egg-on';
  }

  // --- Afterwards ---------------------------------------------------------

  /** The show is over. People wander off a few at a time. */
  private disperse(b: Brawl) {
    const { random, time } = this.host;
    this.setPhase(b, 'done');
    this.active = this.active.filter((o) => o !== b);
    this.hush();
    b.mobs?.callBack();
    for (const r of b.crowd) if (r.c.brawl === r && r.task !== 'leaving') r.until = time + between(random, 0, 3.5);
    for (const { role } of b.fighters) if (role.c.brawl === role && role.task === 'fighter') role.until = time + 0.5;
  }

  private begin(r: Role, task: Task, lasts = Infinity) {
    const { time } = this.host;
    r.task = task;
    r.way = [];
    r.since = time;
    r.until = time + lasts;
  }

  private live(r: Role, time: number, dt: number) {
    const { c, brawl } = r;
    const age = time - r.since;
    if (time >= r.until) {
      if (r.task === 'out') this.begin(r, 'getting-up', BRAWL_TIMING.getUp);
      else this.leave(r);
      if (c.brawl !== r) return;
    }
    r.speed = 0;
    switch (r.task) {
      case 'fighter': return this.position(r, dt);
      case 'out':
        // The fall has its own animation, and then they lie still.
        r.pose = age < 1.6 ? 'down' : 'out-cold';
        return;
      case 'getting-up':
        r.pose = 'get-up';
        return;
      case 'leaving':
        r.pose = 'walk';
        if (this.walk(r, 1.9 + (c.id % 5) * 0.12, dt)) this.finish(r);
        return;
      case 'flee':
        r.pose = 'run';
        if (this.walk(r, 3.4, dt)) {
          r.pose = 'hide';
          this.face(c, brawl.site, dt);
        }
        return;
      default:
        r.pose = 'walk';
        if (!this.walk(r, 2.5 + (c.id % 7) * 0.1, dt)) return;
        this.face(c, brawl.site, dt);
        r.pose = this.poseInRing(r);
    }
  }

  private poseInRing({ task, brawl }: Role): BrawlPose {
    if (task === 'film' || task === 'sob') return task;
    if (task === 'watch') return 'stand';
    // They shout until it's decided, and then they jump.
    return brawl.phase === 'over' ? 'cheer' : 'egg-on';
  }

  /** Along their way. True once there. */
  private walk(r: Role, speed: number, dt: number): boolean {
    const { c, way } = r;
    if (!way.length) return true;
    const [next] = way;
    const go = speed * dt;
    r.speed = speed;
    if (gap(c, next) <= go) {
      [c.x, c.z] = [next.x, next.z];
      r.behind.push(way.shift()!);
      return !way.length;
    }
    const heading = towards(c, next);
    c.x += Math.sin(heading) * go;
    c.z += Math.cos(heading) * go;
    c.y = this.ground.at(c.x, c.z) ?? c.y;
    c.heading = turnTo(c.heading, heading, dt * 9);
    return false;
  }

  private face(c: Character, at: Point, dt: number) { c.heading = turnTo(c.heading, towards(c, at), dt * 7); }

  /** Where a fighter belongs: on the line between the two sides of the picture. */
  private standing({ site, drift, apart, mobs }: Brawl, { side }: Fighter): Point {
    const along = mobs ? side * PLACES.owner : drift + (side * apart) / 2, line = across(site.front);
    return { x: site.x + Math.sin(line) * along, z: site.z + Math.cos(line) * along };
  }

  /** Moves a fighter, and turns them to face whoever matters now. */
  private position(r: Role, dt: number) {
    const { brawl: b, c } = r;
    const f = b.fighters[b.fighters[0].role === r ? 0 : 1];
    if (b.phase === 'face-off') {
      r.pose = 'walk';
      if (this.walk(r, 2.4, dt)) {
        this.face(c, b.site, dt);
        r.pose = this.host.time - b.phaseAt > BRAWL_TIMING.faceOff - GREETS ? (b.mobs ? 'stand' : greetingOf(f.fists.style)) : 'argue';
      }
      return;
    }
    if (b.phase === 'over') {
        const won = b.fighters.indexOf(f) === b.winner;
        // Good manners first.
        r.pose = !won ? 'sob' : !b.mobs && f.fists.style === 'dojo' && this.host.time - b.phaseAt < GREETS ? 'bow' : 'cheer';
        if (r.pose === 'bow') return;
      // Turn round to the crowd.
      c.heading = turnTo(c.heading, b.site.front, dt * 3);
      return;
    }
    ({ x: c.x, z: c.z } = this.standing(b, f));
    c.y = this.ground.at(c.x, c.z) ?? b.site.y;
    this.face(c, this.against(b, f).role.c, dt);
  }

  /** Back to what they were doing: straight on if they were on their way somewhere, or else to where they stood. */
  private leave(r: Role) {
    if (r.task === 'leaving') return;
    const { c } = r;
    this.begin(r, 'leaving');
    const next = c.phase === 'going' ? c.route[0] : null;
    if (next && gap(c, next) < 40 && this.ground.clear(c, next)) {
      [c.baseX, c.baseY, c.baseZ, c.offX, c.offZ] = [c.x, c.y, c.z, 0, 0];
      this.finish(r);
      return;
    }
    r.way = r.behind.reverse();
    r.behind = [];
    if (c.phase === 'doing') r.way.push(this.beside(r.way.pop()!));
  }

  private finish(r: Role) {
    const { c } = r;
    c.brawl = null;
    if (c.phase === 'doing') [c.offX, c.offZ] = [c.x - c.baseX, c.z - c.baseZ];
    // Told to go somewhere during the fight: their way starts from here.
    else [c.baseX, c.baseY, c.baseZ, c.offX, c.offZ] = [c.x, c.y, c.z, 0, 0];
    this.host.settle(c);
    if (c.phase === 'doing') c.heading = c.spot?.heading ?? r.faced;
    c.socialReadyAt = this.host.time + between(this.host.random, 25, 60);
  }

  /** Where to stand instead, if somebody lies knocked out on this very spot. */
  beside(p: Point): Point {
    for (const { c, task } of this.roles) {
      if (task !== 'out' && task !== 'getting-up') continue;
      const middle = { x: c.x - Math.sin(c.heading) * LYING_BACK, z: c.z - Math.cos(c.heading) * LYING_BACK };
      if (gap(p, middle) >= LYING_ROOM) continue;
      const y = this.ground.at(p.x, p.z);
      const free = Array.from({ length: 12 }, (_, k) => ({ x: middle.x + Math.sin(k * 0.5236) * LYING_ROOM * 1.1, z: middle.z + Math.cos(k * 0.5236) * LYING_ROOM * 1.1 }))
        .filter((q) => { const at = this.ground.at(q.x, q.z); return at !== null && Math.abs(at - (y ?? c.y)) < 0.3; });
      if (free.length) return free.reduce((m, n) => (gap(m, p) <= gap(n, p) ? m : n));
    }
    return p;
  }

  // --- Telling others -----------------------------------------------------

  /** How many have come to look. */
  watching(b: Brawl) { return b.crowd.filter((r) => r.task !== 'flee' && r.c.brawl === r).length; }

  /** Reads on from "Rook is…". */
  describe({ c, task, brawl }: Role): string {
    const [p, q] = brawl.fighters.map((f) => f.role.c);
    const both = `${p.name} and ${q.name}`;
    switch (task) {
      case 'fighter': {
        const other = c === p ? q : p;
        if (brawl.mobs) return brawl.phase === 'over' ? `done arguing with ${other.name}` : `settling ${brawl.about} with ${other.name} in a mob battle`;
        return brawl.phase === 'over' ? `standing over ${other.name}` : `fighting ${other.name} over ${brawl.about}`;
      }
      case 'film': return `filming ${both}`;
      case 'egg-on': return `cheering on ${(this.host.bond(c, q) > this.host.bond(c, p) ? q : p).name}`;
      case 'sob': return `in tears over ${both}`;
      case 'watch': return brawl.mobs ? `watching the mobs of ${both} battle` : `watching ${both} fight`;
      case 'flee': return `hiding from ${both}`;
      case 'out': return 'out cold';
      case 'getting-up': return 'getting back up';
      case 'leaving': return 'back from the fight';
    }
  }
}
