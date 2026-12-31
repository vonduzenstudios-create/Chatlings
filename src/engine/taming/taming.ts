import { ANIMALS } from '../../models/catalogue';
import { BIOME_IDS, GRADES, MAX_SKILL, MOB_KINDS, MOB_LOOKS, MOBS, PRIORITY, type AnimalClip, type BiomeId, type GameEvent, type Item, type MobKind, type Skill } from '../../shared';
import type { Character } from '../sim/character';
import { article, rollLoot } from '../sim/loot';
import { between, makeRng, pick, pickWeighted, type Rng } from '../sim/rng';
import { turnTo } from '../sim/turn';
import { groundHeight } from '../sim/land';
import { GLADE, type Glade } from '../wilds/land';
import { newMob } from './mobs';
import { catchMob } from './summons';

/**
 * Training Taming out in the wild. Every landscape has creatures of its own, which show themselves in its glades. People stand
 * round the edge and take turns to creep up on one with a glowberry. If it likes them, it may come along in an orb. If it
 * doesn't, it lets them know. Nobody gets hurt. With a crowd in a glade, creatures also come up to people by themselves, so
 * that nobody waits for long. After a while people move on to another landscape.
 */

export type Point = { x: number; z: number };

/** How many creatures there are in a glade: a few to look at, and more when there are people for them. */
const HERD = { alone: 2, least: 3, perTamer: 0.7, most: 11 } as const;
/** How many people may be out in the middle of a glade at once, for each creature there. */
const OUT_PER_ANIMAL = 0.6, MOST_OUT = 5;
/** Seconds at the edge before anyone sets out again, and before a creature comes to them instead. */
const BREATHER = [4, 9] as const, AT_THE_EDGE = { player: 55, resident: 100 } as const;
/** Creatures that come to the edge are only the everyday ones, and shyer in a crowd. */
const EDGE_ODDS = 0.6;
/** Players get their turn this many seconds before residents who have waited as long. */
const PLAYERS_FIRST = 60;
/** How long a creature stays, in seconds. */
const STAYS = [200, 520] as const;
/** Legendary ones only visit. That is news, and people have time to go there. */
const LEGEND = { every: [25 * 60, 50 * 60], stays: 480 } as const;

/** Metres per second. */
const STROLL = 1.9, CREEP = 0.85, RUN = 3.1, THROWN = 2.6;
/** From this far off people go on tiptoe. */
const CLOSE = 5.5;
/** How often it looks up on the way there. */
const LOOKS_UP = 0.17;

/** How often a kind turns up in its landscape, by grade. */
const TURNS_UP = [5, 3.4, 1.7, 0.45, 0];
/** A trip of so many metres halves the odds that somebody goes there, and twice as many leave only a ninth. From the town almost everything is further than from the last glade. */
const FAR = 600;
/**
 * Nobody goes further than this for the first creatures after an order, nor from one place to the next, unless there is nothing nearer.
 * In metres on foot. A ride counts as the walk that people could have made in that time. 700 takes between two and seven minutes.
 */
const FURTHEST = { first: 700, next: 1500 } as const;
/** When everything is further away than that, what is up to this many times as far as the nearest will do. */
const NOT_MUCH_FURTHER = 1.4;
/** Most people would rather stay on this side of the sea. */
const OVERSEAS = 0.4;
/** Below this the odds never fall, by grade, so that anyone may be lucky. */
const LUCKY = [0.25, 0.14, 0.06, 0.035, 0.02];
const BEST_ODDS = 0.93;

/** Most creatures only want the berry and a scratch behind the ears. This is how often one comes along for good, by grade. Somebody's very first always does. */
const STAYS_WITH_THEM = [0.16, 0.09, 0.08, 0.1, 1];

/** What the rangers pay for a creature that has been befriended and counted, by grade, next to a Common one. */
const WORTH = [1, 1.2, 2, 5, 15];
/** Counts the time since their last try, so waiting costs nobody anything. */
const PAY = { perMinute: 5, forMastery: 9, most: 5, least: 0.7, lootPerMinute: 0.08 };
/** Extra practice for winning one over, in minutes. */
const LESSON = 0.4;

/** What it does when it doesn't like somebody, and how that reads after their name. */
type Temper = 'butt' | 'chase' | 'bolt' | 'steal' | 'ignore';
const SNUBS: Record<MobKind, [temper: Temper, text: string]> = {
  sproutle: ['bolt', 'sneezed and lost sight of a Sproutle'],
  capling: ['ignore', 'offered a glowberry to an ordinary mushroom while a Capling watched'],
  thornbuck: ['butt', 'was tossed into a bush by a Thornbuck'],
  flurrit: ['bolt', 'got a face full of snow from a Flurrit'],
  shiveryak: ['ignore', 'was given the cold shoulder by a Shiveryak'],
  grizzicle: ['butt', 'woke up a Grizzicle'],
  auroryx: ['bolt', 'blinked, and the Auroryx was gone'],
  cinderpug: ['chase', 'was chased off by a very small, very hot Cinderpug'],
  kindlehen: ['chase', 'came too close to the eggs of a Kindlehen'],
  smeltusk: ['butt', 'was knocked flat by a Smeltusk'],
  toastwyrm: ['chase', 'was lightly toasted by a Toastwyrm'],
  croakle: ['steal', 'had a glowberry snatched from afar by a Croakle'],
  mudgeon: ['butt', 'was sat on by a Mudgeon'],
  murkmaw: ['steal', 'nearly fed a hand to a Murkmaw'],
  pricklet: ['butt', 'was hugged by a Pricklet and regrets it'],
  scootrich: ['bolt', 'was left in the dust by a Scootrich'],
  sphinxlet: ['ignore', 'got the riddle of a Sphinxlet wrong'],
  shardle: ['ignore', 'waited while a Shardle pretended to be a rock'],
  boltbeard: ['butt', 'got an electric shock from a Boltbeard'],
  prismowl: ['bolt', 'lost a staring contest with a Prismowl'],
};
/** How far from the middle of it people stop. */
const reachOf = (kind: MobKind) => 0.55 + ANIMALS[kind].h * 0.6;

/** 0 for Common up to 4 for Legendary. */
const gradeOf = (kind: MobKind) => GRADES.indexOf(MOBS[kind].grade);

/** One creature in a glade, as the page needs it to draw it: on its way somewhere, or there already. */
export interface WildAnimal {
  id: number;
  kind: MobKind;
  look: number;
  /** It leaves the one for the other at a game time, in metres per second. */
  from: Point;
  to: Point;
  at: number;
  speed: number;
  /** What it does once it is there, and which way it looks then. Null is the way it came. */
  clip: AnimalClip;
  face: number | null;
}

/** Where an animal is at a moment. */
export function whereIs({ from, to, at, speed }: WildAnimal, time: number): Point & { heading: number; moving: boolean } {
  const dx = to.x - from.x, dz = to.z - from.z, far = Math.hypot(dx, dz), gone = Math.max(0, (time - at) * speed);
  const k = far ? Math.min(1, gone / far) : 1;
  return { x: from.x + dx * k, z: from.z + dz * k, heading: Math.atan2(dx, dz), moving: k < 1 && time >= at };
}

interface Beast extends WildAnimal {
  glade: Glade;
  tamer: Tamer | null;
  /** When it thinks of something else to do, and when it goes back to the wild. */
  until: number;
  leavesAt: number;
  leaving: boolean;
}

type Task =
  /** At the edge, before and after a turn. */
  | 'waiting' | 'returning'
  | 'walking' | 'creeping' | 'still' | 'offering'
  /** It is eating out of their hand. */
  | 'feeding' | 'cheering'
  | 'floored' | 'rising' | 'chased' | 'sulking';

export type TamePose = 'stand' | 'walk' | 'stalk' | 'hold-still' | 'offer' | 'cheer' | 'floored' | 'get-up' | 'panic' | 'sob';

/** Someone in a glade for its creatures. While this exists it moves them. */
export interface Tamer {
  c: Character;
  glade: Glade;
  task: Task;
  pose: TamePose;
  /** Metres per second right now. */
  speed: number;
  home: Point & { heading: number };
  /** When their last try ended, or when they came, and when they may set out again. */
  since: number;
  readyAt: number;
  until: number;
  beast: Beast | null;
  /** The kind they are after, or last met. For words. */
  kind: MobKind | null;
  /** Has it looked up at them yet? */
  seen: boolean;
}

/** What the wild needs from the town. */
export interface Host {
  readonly time: number;
  readonly night: boolean;
  /** Whether anybody may set out for Last Laugh Island. */
  readonly isle: boolean;
  /** Everywhere that creatures live. */
  readonly glades: readonly Glade[];
  /** How far somebody would have to go to a glade, in metres on foot. */
  trip(c: Character, glade: Glade): number;
  /** Whether there is a place left at the edge of a glade that nobody has claimed. */
  hasRoom(glade: Glade): boolean;
  /** How many have a place in a landscape, or are on their way to it. */
  crowd(biome: BiomeId): number;
  skill(c: Character, s: Skill): number;
  gain(c: Character, s: Skill, minutes: number): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  /** On the ticker, about nobody in particular. */
  say(who: string, text: string): void;
  moment(who: Character, caption: string, score: number, title?: { text: string; note: string }): void;
  find(c: Character, item: Item): void;
}

export class Wilds {
  /** Goes up whenever something happens that has to be on screen at once. */
  stir = 0;
  /** The latest creatures that were won over, for a shower of hearts. */
  won: (Point & { at: number; grade: number })[] = [];
  private beasts: Beast[] = [];
  private people: Tamer[] = [];
  private r: Rng;
  private nextId = 0;
  private nextTurn = 0;
  private nextArrival = 0;
  private legendAt: number;

  constructor(private host: Host, seed: number) {
    // Luck of its own, so that the creatures change nothing else in town.
    this.r = makeRng(seed * 31 + 5);
    this.legendAt = between(this.r, 8 * 60, 20 * 60);
    for (const g of host.glades) for (let i = 0; i < HERD.alone; i++) this.arrive(this.somebody(g), g, true);
  }

  get herd(): readonly WildAnimal[] { return this.beasts; }

  // --- Coming and going ---------------------------------------------------

  /** Where somebody goes next: mostly where they have not made friends with everybody yet, where there is room, not too far away, and never twice in a row to the same landscape. */
  gladeFor(c: Character, last?: Glade): Glade {
    const { r, host } = this, has = new Set(c.mobs.map((m) => m.kind)), open = this.withinReach(c, last);
    const legends = new Set(this.beasts.filter((b) => gradeOf(b.kind) === 4 && !has.has(b.kind)).map((b) => b.glade)), many = new Map<Glade, number>();
    for (const t of this.people) many.set(t.glade, (many.get(t.glade) ?? 0) + 1);
    /** How much somebody likes a glade, next to others in the same landscape. */
    const likes = new Map(open.map((g) => [g, ((legends.has(g) ? 8 : 1) * (g.isle ? OVERSEAS : 1)) / (1 + (host.trip(c, g) / FAR) ** 3) / (1 + (many.get(g) ?? 0) / (12 * g.size))]));
    const biome = pickWeighted(r, BIOME_IDS.map((id) => {
      const here = open.filter((g) => g.biome === id), kinds = MOB_KINDS.filter((k) => MOBS[k].biome === id && !has.has(k)).length;
      // Nothing to see for them, nor the same again. A place far away is still worth it for creatures that they don't have.
      const best = Math.max(0, ...here.map((g) => likes.get(g)!));
      return [id, ((1 + kinds) * (here.some((g) => legends.has(g)) ? 4 : 1) * (id === last?.biome ? 0.05 : 1) * Math.min(1, best) ** 0.5) / (1 + host.crowd(id) / 40)] as const;
    }));
    return pickWeighted(r, open.filter((g) => g.biome === biome).map((g) => [g, likes.get(g)!] as const));
  }

  /** The glades that somebody might go to next: those with room, and not at the other end of the land while there are nearer ones. */
  private withinReach(c: Character, last?: Glade): Glade[] {
    const { host } = this, all = host.glades.filter((g) => host.isle || !g.isle), roomy = all.filter((g) => host.hasRoom(g)), some = roomy.length ? roomy : all;
    const far = new Map(some.map((g) => [g, host.trip(c, g)]));
    // After a while with one kind of creature they want to see others.
    const nearest = Math.min(...some.filter((g) => !c.taming || g.biome !== last?.biome).map((g) => far.get(g)!));
    const most = Math.max(c.taming ? FURTHEST.next : FURTHEST.first, nearest * NOT_MUCH_FURTHER);
    return some.filter((g) => far.get(g)! <= most);
  }

  /** Someone has arrived at their place at the edge of a glade. */
  join(c: Character, home: Tamer['home'], glade: Glade) {
    const { time } = this.host;
    c.taming = { c, glade, home, task: 'waiting', pose: 'stand', speed: 0, since: time, readyAt: time + between(this.r, 1, 4), until: 0, beast: null, kind: null, seen: false };
    this.people.push(c.taming);
  }

  /** Someone has other plans. `lifted` means that they didn't walk out, so they will come back to where they waited. */
  leave(c: Character, lifted = false) {
    const t = c.taming!;
    // It has made up its mind already.
    if (t.task === 'feeding') this.befriend(t);
    this.letGo(t);
    c.taming = null;
    this.people = this.people.filter((o) => o !== t);
    if (lifted) this.put(c, t.home);
  }

  /** In the middle of a turn, so nothing small should take them away from it. */
  isBusy(c: Character) { return !!c.taming && c.taming.task !== 'waiting'; }

  // --- Time ---------------------------------------------------------------

  step(dt: number) {
    const { time } = this.host;
    if (time >= this.nextArrival) this.tendHerd();
    for (const b of this.beasts) if (!b.tamer && time >= b.until) this.graze(b);
    if (!this.people.length) return;
    if (time >= this.nextTurn) this.takeTurns();
    for (const t of this.people) if (isHere(t)) this.live(t, dt);
  }

  // --- The animals --------------------------------------------------------

  private tendHerd() {
    const { r, host: { time } } = this;
    this.nextArrival = time + between(r, 1.5, 4);
    this.won = this.won.filter((w) => time - w.at < 6);
    for (const b of this.beasts) if (!b.leaving && !b.tamer && time >= b.leavesAt) this.sendOff(b);
    this.beasts = this.beasts.filter((b) => !b.leaving || time < b.until);
    if (time >= this.legendAt) {
      // Somewhere that people can get to for long enough, and rather not on Last Laugh Island.
      const kind = pick(r, MOB_KINDS.filter((k) => MOBS[k].grade === 'Legendary')), all = this.host.glades.filter((g) => g.biome === MOBS[kind].biome), near = all.filter((g) => !g.isle);
      if (!near.length && !this.host.isle) { this.legendAt = time + 60; return; }
      this.legendAt = time + between(r, ...LEGEND.every);
      const glade = pick(r, near.length ? near : all);
      this.arrive(kind, glade);
      this.host.say(`${article(MOBS[kind].name) === 'an' ? 'An' : 'A'} ${MOBS[kind].name}`, `has been seen in ${glade.where}`);
      return;
    }
    // One at a time, where the most are missing.
    let glade: Glade | null = null, most = 0;
    for (const g of this.host.glades) {
      const people = this.people.filter((t) => t.glade === g).length, size = people ? Math.min(HERD.most * g.size, HERD.least + people * HERD.perTamer) : HERD.alone;
      const missing = size - this.beasts.filter((b) => b.glade === g && !b.leaving).length;
      if (missing >= 1 && missing + people * 0.01 > most) [glade, most] = [g, missing + people * 0.01];
    }
    if (glade) this.arrive(this.somebody(glade), glade);
  }

  /** Who turns up next. There is never more than one Epic one about in a glade. */
  private somebody(glade: Glade): MobKind {
    const count = (kind: MobKind) => this.beasts.filter((b) => b.kind === kind && b.glade === glade).length;
    return pickWeighted(this.r, MOB_KINDS.filter((k) => MOBS[k].biome === glade.biome).map((k) => [k, gradeOf(k) === 3 && count(k) ? 0 : TURNS_UP[gradeOf(k)] / (1 + count(k))] as const));
  }

  /** Out of nowhere, the way magic creatures do. */
  private arrive(kind: MobKind, glade: Glade, already = false) {
    const { r, host: { time } } = this, p = this.somewhere(glade);
    this.beasts.push({
      id: this.nextId++, kind, glade, look: Math.floor(r() * MOB_LOOKS), from: p, to: p, at: time, speed: 1, clip: already ? 'idle' : 'play', face: r() * 6,
      tamer: null, until: time + (already ? r() * 8 : 2.5), leavesAt: time + (gradeOf(kind) === 4 ? LEGEND.stays : between(r, ...STAYS)), leaving: false,
    });
  }

  /** A last hop, and it is gone. */
  private sendOff(b: Beast, seconds = 1.2) {
    b.leaving = true;
    this.stay(b, 'play');
    b.until = this.host.time + seconds;
  }

  /** Something else to do: another bite, a look round, a nap, or a few steps to better grass. */
  private graze(b: Beast) {
    if (b.leaving) return;
    const { r, host: { time, night } } = this;
    const next = pickWeighted(r, night ? [['sleep', 6], ['eat', 1], ['walk', 1]] as const : [['walk', 4], ['eat', 4], ['idle', 2], ['sit', 0.7], ['sleep', 0.5], ['play', 0.4]] as const);
    if (next === 'walk') {
      const { x, z } = whereIs(b, time), goal = this.somewhere(b.glade, b);
      const d = Math.hypot(goal.x - x, goal.z - z) || 1, by = Math.min(1, between(r, 1.5, 6) / d);
      // Said a little ahead of time, so that the page knows of it before it begins.
      this.move(b, { x: x + (goal.x - x) * by, z: z + (goal.z - z) * by }, ANIMALS[b.kind].walk * between(r, 1, 1.5), 'eat', null, 0.6);
      return;
    }
    b.clip = next;
    b.until = time + between(r, 3, 8) * (next === 'sleep' || next === 'sit' ? 3 : 1);
  }

  /** The best of a few places in a glade, away from the others. */
  private somewhere(glade: Glade, self?: Beast): Point {
    const { r } = this;
    let best: Point | null = null, most = -1;
    for (let i = 0; i < 6; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (GLADE.roam - 1) * glade.size, p = { x: glade.x + Math.sin(a) * d, z: glade.z + Math.cos(a) * d };
      const room = Math.min(7, ...this.beasts.filter((b) => b !== self && b.glade === glade).map((b) => Math.hypot(b.to.x - p.x, b.to.z - p.z)));
      if (room > most) [best, most] = [p, room];
    }
    return best!;
  }

  private move(b: Beast, to: Point, speed: number, clip: AnimalClip, face: number | null = null, wait = 0) {
    const { time } = this.host, { x, z } = whereIs(b, time);
    Object.assign(b, { from: { x, z }, to, at: time + wait, speed, clip, face });
    b.until = this.arrival(b) + between(this.r, 2, 6);
  }
  private stay(b: Beast, clip: AnimalClip, face: number | null = b.face) {
    const { time } = this.host, { x, z, heading } = whereIs(b, time), here = { x, z };
    Object.assign(b, { from: here, to: here, at: time, clip, face: face ?? heading });
  }
  private arrival = (b: Beast) => b.at + Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z) / b.speed;
  private isThere = (b: Beast) => this.host.time >= this.arrival(b);

  // --- Turns --------------------------------------------------------------

  /** How likely someone is to win one over. */
  private odds(t: Tamer, kind: MobKind) {
    return Math.min(BEST_ODDS, Math.max(LUCKY[gradeOf(kind)], 0.5 + (this.host.skill(t.c, 'Taming') - MOBS[kind].taming) / 280));
  }
  /** Everybody would rather have something new, and something rare. */
  private wants(t: Tamer, kind: MobKind) {
    return this.odds(t, kind) * (t.c.mobs.some((p) => p.kind === kind) ? 1 : 3 + gradeOf(kind) * 2.5);
  }

  private takeTurns() {
    const { r, host: { time } } = this;
    this.nextTurn = time + between(r, 0.5, 1.4);
    for (const glade of new Set(this.people.map((t) => t.glade))) {
      const here = this.people.filter((t) => t.glade === glade), herd = this.beasts.filter((b) => b.glade === glade);
      const waiting = here.filter((t) => t.task === 'waiting' && time >= t.readyAt && isHere(t) && !t.c.finds.length && !t.c.asleep);
      const free = herd.filter((b) => !b.tamer && !b.leaving), room = Math.min(Math.round(MOST_OUT * glade.size), Math.ceil(herd.length * OUT_PER_ANIMAL)) - here.filter((t) => t.task !== 'waiting' && t.task !== 'returning').length;
      const turn = (t: Tamer) => t.since - (t.c.userId ? PLAYERS_FIRST : 0);
      if (waiting.length && free.length && room > 0) {
        const t = waiting.reduce((a, b) => (turn(b) < turn(a) ? b : a));
        this.setOut(t, pickWeighted(r, free.map((b) => [b, this.wants(t, b.kind) / (1 + Math.hypot(b.to.x - t.c.x, b.to.z - t.c.z) / 15)] as const)));
      }
      // Not all at once, for in a crowd that came together that would be thousands.
      let most = Math.ceil(waiting.length / 30);
      for (const t of waiting) if (t.task === 'waiting' && time - t.since > (t.c.userId ? AT_THE_EDGE.player : AT_THE_EDGE.resident) && most-- > 0) this.atTheEdge(t);
    }
  }

  private setOut(t: Tamer, b: Beast) {
    b.tamer = t;
    b.leavesAt = Math.max(b.leavesAt, this.host.time + 60);
    [t.beast, t.kind, t.task, t.seen] = [b, b.kind, 'walking', false];
    if (gradeOf(b.kind) === 4) this.host.moment(t.c, `${t.c.name} is going after ${a(MOBS[b.kind].name)}`, 70 + (t.c.userId ? 8 : 0));
  }

  /** The crowd is too big for everybody to go out there, so something comes to have a look at them. */
  private atTheEdge(t: Tamer) {
    const { r } = this;
    const kind = pickWeighted(r, MOB_KINDS.filter((k) => MOBS[k].biome === t.glade.biome).map((k) => [k, gradeOf(k) < 2 ? TURNS_UP[gradeOf(k)] * this.wants(t, k) : 0] as const));
    t.kind = kind;
    const luck = r() < this.odds(t, kind) * EDGE_ODDS;
    if (luck) {
      this.reward(t, kind, Math.floor(r() * MOB_LOOKS), true);
      t.c.cheerUntil = this.host.time + 3;
    }
    this.rest(t);
  }

  private rest(t: Tamer) {
    const { time } = this.host;
    t.task = 'waiting';
    t.since = time;
    t.readyAt = time + between(this.r, ...BREATHER);
  }

  // --- One person ---------------------------------------------------------

  private live(t: Tamer, dt: number) {
    const { host: { time }, r } = this, { c, beast: b } = t;
    switch (t.task) {
      case 'waiting':
        this.still(t, 'stand');
        c.heading = turnTo(c.heading, t.home.heading, dt * 4);
        return;
      case 'returning':
        if (this.walk(t, t.home, STROLL, 'walk', dt)) t.task = 'waiting';
        return;
      case 'walking':
        if (this.walk(t, whereIs(b!, time), STROLL, 'walk', dt, CLOSE)) {
          if (!this.isThere(b!)) return this.still(t, 'stand');
          // It has other things on its mind.
          if (b!.clip !== 'eat' && b!.clip !== 'sleep') this.stay(b!, 'eat');
          t.task = 'creeping';
        }
        return;
      case 'creeping': {
        if (this.walk(t, b!.to, CREEP, 'stalk', dt, reachOf(b!.kind))) return this.offer(t);
        if (t.seen || r() > dt * LOOKS_UP) return;
        t.seen = true;
        this.stay(b!, 'idle', facing(b!.to, c));
        t.task = 'still';
        t.until = time + between(r, 1.4, 2.8);
        this.stir++;
        return;
      }
      case 'still':
        this.still(t, 'hold-still');
        if (time < t.until) return;
        // Some have seen enough.
        if (r() < (1 - this.odds(t, b!.kind)) * 0.25) return this.fail(t, true);
        this.stay(b!, 'eat');
        t.task = 'creeping';
        return;
      case 'offering':
        this.still(t, 'offer', facing(c, b!.to), dt);
        if (time < t.until) return;
        if (r() > this.odds(t, b!.kind)) return this.fail(t);
        t.task = 'feeding';
        t.until = time + 1.9;
        this.stay(b!, 'eat', facing(b!.to, c));
        this.stir++;
        this.won.push({ x: b!.to.x, z: b!.to.z, at: time, grade: gradeOf(b!.kind) });
        return;
      case 'feeding':
        this.still(t, 'offer', facing(c, b!.to), dt);
        if (time < t.until) return;
        this.befriend(t);
        t.task = 'cheering';
        t.until = time + 2.6;
        return;
      case 'cheering': case 'sulking':
        this.still(t, t.task === 'cheering' ? 'cheer' : 'sob');
        if (time >= t.until) this.goBack(t);
        return;
      case 'floored': {
        // Through the air first, backwards.
        this.still(t, 'floored');
        if (time < t.until - 2.3) this.put(c, { x: c.x - Math.sin(c.heading) * THROWN * dt, z: c.z - Math.cos(c.heading) * THROWN * dt });
        if (time < t.until) return;
        t.task = 'rising';
        t.until = time + 2.4;
        return;
      }
      case 'rising':
        this.still(t, 'get-up');
        if (time >= t.until) this.goBack(t);
        return;
      case 'chased':
        if (this.walk(t, t.home, RUN, 'panic', dt)) t.task = 'waiting';
        return;
    }
  }

  private offer(t: Tamer) {
    const { c } = t, b = t.beast!, info = MOBS[b.kind], grade = gradeOf(b.kind);
    t.task = 'offering';
    t.until = this.host.time + between(this.r, 2.6, 3.8);
    this.stay(b, 'idle', facing(b.to, c));
    this.stir++;
    this.host.moment(c, `${c.name} is offering a glowberry to ${a(info.name)}`, 40 + [0, 4, 12, 24, 40][grade] + (c.userId ? 8 : 0) + (c.mobs.some((p) => p.kind === b.kind) ? 0 : 4));
  }

  /** They are friends now. */
  private befriend(t: Tamer) {
    const b = t.beast!, { c } = t;
    this.letGo(t);
    const isNew = this.reward(t, b.kind, b.look);
    // Into its orb, right where it stands. The others hop off with their berry, and the rangers write them down.
    if (isNew) {
      this.beasts = this.beasts.filter((o) => o !== b);
      catchMob(c, this.host.time, c.mobs.at(-1)!, { x: b.to.x, z: b.to.z });
    }
    else this.sendOff(b, 2.6);
    this.stir++;
  }

  /** What they get for winning one over. True if it is theirs to keep. */
  private reward(t: Tamer, kind: MobKind, look: number, edge = false): boolean {
    const { r, host } = this, { c } = t, info = MOBS[kind], grade = gradeOf(kind);
    const minutes = Math.min(PAY.most, Math.max(PAY.least, (host.time - t.since) / 60)), mastery = host.skill(c, 'Taming') / MAX_SKILL;
    host.gain(c, 'Taming', LESSON);
    const isNew = !c.mobs.some((p) => p.kind === kind) && (!c.mobs.length || r() < STAYS_WITH_THEM[grade]);
    if (isNew) {
      const mob = newMob(r, kind, look, c.mobs);
      c.mobs.push(mob);
      const kindly = grade ? `${article(info.grade)} ${info.grade} ${info.name}` : a(info.name);
      host.emit(grade >= 3 ? PRIORITY.big : PRIORITY.milestone, 'tame', [c], `won over ${kindly} and named it ${mob.name}`);
      if (!edge) host.moment(c, `${c.name} has won over ${a(info.name)}. Meet ${mob.name}`, 56 + [0, 4, 14, 24, 34][grade] + (c.userId ? 8 : 0),
        grade >= 3 ? { text: mob.name, note: `${article(info.grade) === 'an' ? 'An' : 'A'} ${info.grade} ${info.name} for ${c.name}` } : undefined);
    } else {
      const coins = Math.max(1, Math.round(minutes * (PAY.perMinute + PAY.forMastery * mastery) * WORTH[grade] * between(r, 0.7, 1.3)));
      c.coins += coins;
      if (c.userId || r() < 0.1) host.emit(PRIORITY.progress, 'tame', [c], `made friends with ${a(info.name)}, and the rangers paid ${coins} ${coins === 1 ? 'coin' : 'coins'} for the sighting`);
    }
    if (r() < PAY.lootPerMinute * minutes) host.find(c, rollLoot(r, 20 * mastery));
    return isNew;
  }

  private fail(t: Tamer, early = false) {
    const { r, host } = this, { c } = t, b = t.beast!, { time } = host;
    // Some see it coming, and it is the creature that gets a fright.
    const shy = early && r() < 0.5, [temper, snub] = shy ? ['bolt', `scared off ${a(MOBS[b.kind].name)}`] as const : SNUBS[b.kind];
    this.letGo(t);
    this.stir++;
    const away = facing(c, b.to), run = ANIMALS[b.kind].run;
    const from = (d: number) => inGlade(b.glade, { x: b.to.x + Math.sin(away + between(r, -0.6, 0.6)) * d, z: b.to.z + Math.cos(away + between(r, -0.6, 0.6)) * d });
    t.task = 'sulking';
    t.until = time + between(r, 1.6, 2.6);
    switch (temper) {
      case 'butt':
        this.move(b, { x: c.x, z: c.z }, run * 1.3, 'play', facing(b.to, c));
        c.heading = facing(c, b.to);
        t.task = 'floored';
        t.until = time + 2.7;
        break;
      case 'chase': {
        t.task = 'chased';
        const k = Math.min(1, 9 / (Math.hypot(t.home.x - c.x, t.home.z - c.z) || 1));
        this.move(b, inGlade(b.glade, { x: c.x + (t.home.x - c.x) * k, z: c.z + (t.home.z - c.z) * k }), run * 1.6, 'play');
        break;
      }
      case 'steal':
        this.move(b, from(9), run, 'eat');
        break;
      case 'ignore':
        this.stay(b, 'play', away);
        b.until = time + between(r, 6, 12);
        break;
      case 'bolt':
        this.move(b, from(10), run, 'idle');
    }
    if (c.userId || r() < 0.12) host.emit(PRIORITY.progress, 'tame', [c], snub);
  }

  private letGo(t: Tamer) {
    if (t.beast) t.beast.tamer = null;
    t.beast = null;
  }

  private goBack(t: Tamer) {
    this.rest(t);
    t.task = 'returning';
  }

  // --- Moving -------------------------------------------------------------

  private still(t: Tamer, pose: TamePose, heading?: number, dt = 0) {
    t.pose = pose;
    t.speed = 0;
    if (heading !== undefined) t.c.heading = turnTo(t.c.heading, heading, dt * 5);
  }

  /** Straight there. True once they are within `short` metres of it. */
  private walk(t: Tamer, to: Point, speed: number, pose: TamePose, dt: number, short = 0): boolean {
    const { c } = t, dx = to.x - c.x, dz = to.z - c.z, d = Math.hypot(dx, dz), left = d - short;
    if (left <= 0.02) return true;
    const by = Math.min(left, speed * dt);
    t.pose = pose;
    t.speed = speed;
    c.heading = turnTo(c.heading, Math.atan2(dx, dz), dt * 7);
    this.put(c, { x: c.x + (dx / d) * by, z: c.z + (dz / d) * by });
    return by === left;
  }

  private put(c: Character, { x, z }: Point) {
    c.x = c.baseX = x;
    c.z = c.baseZ = z;
    c.offX = c.offZ = 0;
    // Most glades aren't quite level.
    c.y = c.baseY = groundHeight(x, z) + 0.05;
  }

  // --- Words --------------------------------------------------------------

  /** Reads after "Rook is". */
  describe({ task, kind, glade }: Tamer): string {
    const it = kind ? a(MOBS[kind].name) : '';
    switch (task) {
      case 'waiting': return `looking for creatures in ${glade.where}`;
      case 'returning': return `catching their breath in ${glade.where}`;
      case 'walking': case 'creeping': return `creeping up on ${it} with a glowberry`;
      case 'still': return `standing very still in front of ${it}`;
      case 'offering': return `offering a glowberry to ${it}`;
      case 'feeding': case 'cheering': return `making friends with ${it}`;
      case 'floored': case 'rising': return `getting over a run-in with ${it}`;
      case 'chased': return `running from ${it}`;
      case 'sulking': return `watching ${it} not care`;
    }
  }
}

/** Whether nothing else has their attention: a chat, a fight, a medic, or a find to show off. */
const isHere = ({ c }: Tamer) => !c.social && !c.brawl && !c.arena && !c.show && !c.care;
const a = (name: string) => `${article(name)} ${name}`;
const facing = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);
/** The nearest place in the open middle of a glade. */
function inGlade(g: Glade, { x, z }: Point): Point {
  const dx = x - g.x, dz = z - g.z, k = Math.min(1, (GLADE.roam * g.size) / (Math.hypot(dx, dz) || 1));
  return { x: g.x + dx * k, z: g.z + dz * k };
}
