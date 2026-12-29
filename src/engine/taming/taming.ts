import { ANIMALS } from '../../models/catalogue';
import { GRADES, MAX_SKILL, MOB_KINDS, MOB_LOOKS, MOBS, PRIORITY, type AnimalClip, type GameEvent, type Item, type MobKind, type Skill } from '../../shared';
import type { Character } from '../sim/character';
import { article, rollLoot } from '../sim/loot';
import { between, makeRng, pick, pickWeighted, type Rng } from '../sim/rng';
import { turnTo } from '../sim/turn';
import { FIELD, WILDS, type Point } from './meadow';
import { newMob } from './mobs';
import { catchMob } from './summons';

/**
 * Training Taming in the meadow. People take turns to creep up on an animal with a carrot. If it likes them it goes home
 * with them. If it doesn't, it lets them know. Nobody gets hurt.
 * With a crowd at the fence, animals also come up to it by themselves, so that nobody waits for long.
 */

/** How many animals there are: a few to look at, and more when there are people for them. */
const HERD = { least: 10, perTamer: 0.8, most: 34 } as const;
/** How many people may be out in the field at once, for each animal there. */
const OUT_PER_ANIMAL = 0.6, MOST_OUT = 20;
/** Seconds at the fence before anyone sets out again, and before an animal comes to them instead. */
const BREATHER = [4, 9] as const, AT_THE_FENCE = { player: 55, resident: 100 } as const;
/** Animals at the fence are only the everyday ones, and shyer in a crowd. */
const FENCE_ODDS = 0.6;
/** Players get their turn this many seconds before residents who have waited as long. */
const PLAYERS_FIRST = 60;
/** How long an animal stays, in seconds. */
const STAYS = [260, 620] as const;
const UNICORN = { every: [25 * 60, 50 * 60], stays: 300 } as const;

/** Metres per second. */
const STROLL = 1.9, CREEP = 0.85, RUN = 3.1, THROWN = 2.6;
/** From this far off people go on tiptoe. */
const CLOSE = 5.5;
/** How often it looks up on the way there. */
const LOOKS_UP = 0.17;

/** How often each kind turns up. */
const TURNS_UP: Record<MobKind, number> = { chicken: 5, rabbit: 5, duck: 3, sheep: 5, goat: 5, dog: 2.2, cat: 2, pig: 2, fox: 1.2, bear: 0.4, unicorn: 0 };
/** Below this the odds never fall, by grade, so that anyone may be lucky. */
const LUCKY = [0.25, 0.14, 0.06, 0.035, 0.02];
const BEST_ODDS = 0.93;

/** Most animals that let themselves be tamed go to live on the farms. This is how often one won't leave, by grade. Somebody's very first always stays. */
const STAYS_WITH_THEM = [0.12, 0.05, 0.05, 0.08, 1];

/** What an animal is worth to the farms, by grade, next to a Common one. */
const WORTH = [1, 1.2, 2, 5, 15];
/** Counts the time since their last try, so waiting costs nobody anything. */
const PAY = { perMinute: 5, forMastery: 9, most: 5, least: 0.7, lootPerMinute: 0.08 };
/** Extra practice for winning one over, in minutes. */
const LESSON = 0.4;

/** What it does when it doesn't like somebody. */
type Temper = 'butt' | 'chase' | 'bolt' | 'steal' | 'ignore';
const TEMPER: Record<MobKind, Temper> = { chicken: 'chase', rabbit: 'bolt', duck: 'chase', sheep: 'butt', goat: 'butt', dog: 'steal', cat: 'ignore', pig: 'butt', fox: 'steal', bear: 'butt', unicorn: 'bolt' };
/** How far from the middle of it people stop. */
const REACH: Record<MobKind, number> = { chicken: 0.85, rabbit: 0.85, duck: 0.85, sheep: 1.15, goat: 1.15, dog: 1.05, cat: 0.9, pig: 1.15, fox: 1, bear: 1.2, unicorn: 1.35 };

/** 0 for Common up to 4 for Legendary. */
const gradeOf = (kind: MobKind) => GRADES.indexOf(MOBS[kind].grade);

/** One animal in the meadow, as the page needs it to draw it: on its way somewhere, or there already. */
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
  tamer: Tamer | null;
  /** When it thinks of something else to do, and when it goes back to the wild. */
  until: number;
  leavesAt: number;
  leaving: boolean;
}

type Task =
  /** At the fence, before and after a turn. */
  | 'waiting' | 'returning'
  | 'walking' | 'creeping' | 'still' | 'offering'
  /** It is eating out of their hand. */
  | 'feeding' | 'cheering'
  | 'floored' | 'rising' | 'chased' | 'sulking';

export type TamePose = 'stand' | 'walk' | 'stalk' | 'hold-still' | 'offer' | 'cheer' | 'floored' | 'get-up' | 'panic' | 'sob';

/** Someone at the meadow for its animals. While this exists it moves them. */
export interface Tamer {
  c: Character;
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

/** What the meadow needs from the town. */
export interface Host {
  readonly time: number;
  readonly night: boolean;
  skill(c: Character, s: Skill): number;
  gain(c: Character, s: Skill, minutes: number): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  /** On the ticker, about nobody in particular. */
  say(who: string, text: string): void;
  moment(who: Character, caption: string, score: number, title?: { text: string; note: string }): void;
  find(c: Character, item: Item): void;
}

export class Meadow {
  /** Goes up whenever something happens that has to be on screen at once. */
  stir = 0;
  /** The latest animals that were won over, for a shower of hearts. */
  won: (Point & { at: number; grade: number })[] = [];
  private beasts: Beast[] = [];
  private people: Tamer[] = [];
  private r: Rng;
  private nextId = 0;
  private nextTurn = 0;
  private nextArrival = 0;
  private unicornAt: number;

  constructor(private host: Host, seed: number) {
    // Luck of its own, so that the animals change nothing else in town.
    this.r = makeRng(seed * 31 + 5);
    this.unicornAt = between(this.r, 8 * 60, 20 * 60);
    for (let i = 0; i < HERD.least; i++) this.arrive(this.somebody(), true);
  }

  get herd(): readonly WildAnimal[] { return this.beasts; }

  // --- Coming and going ---------------------------------------------------

  /** Someone has arrived at their place by the fence. */
  join(c: Character, home: Tamer['home']) {
    const { time } = this.host;
    c.taming = { c, home, task: 'waiting', pose: 'stand', speed: 0, since: time, readyAt: time + between(this.r, 1, 4), until: 0, beast: null, kind: null, seen: false };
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
    for (const b of this.beasts) if (!b.leaving && !b.tamer && time >= b.leavesAt) this.sendOff(b, pick(r, WILDS).from);
    this.beasts = this.beasts.filter((b) => !b.leaving || !this.isThere(b));
    if (time >= this.unicornAt) {
      this.unicornAt = time + between(r, ...UNICORN.every);
      this.arrive('unicorn');
      this.host.say('A unicorn foal', 'has come to the meadow');
      return;
    }
    const size = Math.min(HERD.most, HERD.least + this.people.length * HERD.perTamer);
    if (this.beasts.filter((b) => !b.leaving).length < size) this.arrive(this.somebody());
  }

  /** Who turns up next. There is never more than one bear about. */
  private somebody(): MobKind {
    const count = (kind: MobKind) => this.beasts.filter((b) => b.kind === kind).length;
    return pickWeighted(this.r, MOB_KINDS.map((k) => [k, k === 'bear' && count(k) ? 0 : TURNS_UP[k] / (1 + count(k))] as const));
  }

  private arrive(kind: MobKind, already = false) {
    const { r, host: { time } } = this;
    const { from, into } = pick(r, WILDS), p = already ? this.somewhere() : from;
    const b: Beast = {
      id: this.nextId++, kind, look: Math.floor(r() * MOB_LOOKS), from: p, to: p, at: time, speed: 1, clip: 'idle', face: r() * 6,
      tamer: null, until: time + (already ? r() * 8 : 0), leavesAt: time + (kind === 'unicorn' ? UNICORN.stays : between(r, ...STAYS)), leaving: false,
    };
    this.beasts.push(b);
    if (already) return;
    const goal = this.somewhere(b);
    // In between the trees first.
    this.move(b, { x: into.x + (goal.x - into.x) * 0.3, z: into.z + (goal.z - into.z) * 0.3 }, ANIMALS[kind].walk * 2.2, 'idle');
  }

  private sendOff(b: Beast, to: Point) {
    b.leaving = true;
    this.move(b, to, ANIMALS[b.kind].run * 0.8, 'idle');
    b.until = Infinity;
  }

  /** Something else to do: another bite, a look round, a nap, or a few steps to better grass. */
  private graze(b: Beast) {
    if (b.leaving) return;
    const { r, host: { time, night } } = this;
    const next = pickWeighted(r, night ? [['sleep', 6], ['eat', 1], ['walk', 1]] as const : [['walk', 4], ['eat', 4], ['idle', 2], ['sit', 0.7], ['sleep', 0.5], ['play', 0.4]] as const);
    if (next === 'walk') {
      const { x, z } = whereIs(b, time), goal = this.somewhere(b);
      const d = Math.hypot(goal.x - x, goal.z - z) || 1, by = Math.min(1, between(r, 1.5, 6) / d);
      // Said a little ahead of time, so that the page knows of it before it begins.
      this.move(b, { x: x + (goal.x - x) * by, z: z + (goal.z - z) * by }, ANIMALS[b.kind].walk * between(r, 1, 1.5), 'eat', null, 0.6);
      return;
    }
    b.clip = next;
    b.until = time + between(r, 3, 8) * (next === 'sleep' || next === 'sit' ? 3 : 1);
  }

  /** The best of a few places in the field, away from the others. */
  private somewhere(self?: Beast): Point {
    const { r } = this;
    let best: Point | null = null, most = -1;
    for (let i = 0; i < 6; i++) {
      const p = { x: between(r, FIELD.x0, FIELD.x1), z: between(r, FIELD.z0, FIELD.z1) };
      const room = Math.min(7, ...this.beasts.filter((b) => b !== self).map((b) => Math.hypot(b.to.x - p.x, b.to.z - p.z)));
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
    const waiting = this.people.filter((t) => t.task === 'waiting' && time >= t.readyAt && isHere(t) && !t.c.finds.length && !t.c.asleep);
    this.nextTurn = time + between(r, 0.5, 1.4);
    const free = this.beasts.filter((b) => !b.tamer && !b.leaving && b.to.z > FIELD.z0 - 1);
    let room = Math.min(MOST_OUT, Math.ceil(this.beasts.length * OUT_PER_ANIMAL)) - this.people.filter((t) => t.task !== 'waiting' && t.task !== 'returning').length;
    const turn = (t: Tamer) => t.since - (t.c.userId ? PLAYERS_FIRST : 0);
    if (waiting.length && free.length && room > 0) {
      const t = waiting.reduce((a, b) => (turn(b) < turn(a) ? b : a));
      this.setOut(t, pickWeighted(r, free.map((b) => [b, this.wants(t, b.kind) / (1 + Math.hypot(b.to.x - t.c.x, b.to.z - t.c.z) / 15)] as const)));
      room--;
    }
    // Not all at once, for in a crowd that came together that would be thousands.
    let most = Math.ceil(waiting.length / 30);
    for (const t of waiting) if (t.task === 'waiting' && time - t.since > (t.c.userId ? AT_THE_FENCE.player : AT_THE_FENCE.resident) && most-- > 0) this.atTheFence(t);
  }

  private setOut(t: Tamer, b: Beast) {
    b.tamer = t;
    b.leavesAt = Math.max(b.leavesAt, this.host.time + 60);
    [t.beast, t.kind, t.task, t.seen] = [b, b.kind, 'walking', false];
    if (b.kind === 'unicorn') this.host.moment(t.c, `${t.c.name} is going after the unicorn foal`, 70 + (t.c.userId ? 8 : 0));
  }

  /** The crowd is too big for everybody to go out there, so something comes to have a look at them. */
  private atTheFence(t: Tamer) {
    const { r } = this;
    const kind = pickWeighted(r, MOB_KINDS.map((k) => [k, gradeOf(k) < 2 ? TURNS_UP[k] * this.wants(t, k) : 0] as const));
    t.kind = kind;
    const luck = r() < this.odds(t, kind) * FENCE_ODDS;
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
        if (this.walk(t, b!.to, CREEP, 'stalk', dt, REACH[b!.kind])) return this.offer(t);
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
    this.host.moment(c, `${c.name} is offering a carrot to ${a(info.name)}`, 40 + [0, 4, 12, 24, 40][grade] + (c.userId ? 8 : 0) + (c.mobs.some((p) => p.kind === b.kind) ? 0 : 4));
  }

  /** It goes home with them. */
  private befriend(t: Tamer) {
    const b = t.beast!, { c } = t;
    this.letGo(t);
    const isNew = this.reward(t, b.kind, b.look);
    // Into its orb, right where it stands. The others trot off to the farms by themselves.
    if (isNew) {
      this.beasts = this.beasts.filter((o) => o !== b);
      catchMob(c, this.host.time, c.mobs.at(-1)!, { x: b.to.x, z: b.to.z });
    }
    else this.sendOff(b, WILDS[1].from);
    this.stir++;
  }

  /** What they get for winning one over. True if it is theirs to keep. */
  private reward(t: Tamer, kind: MobKind, look: number, fence = false): boolean {
    const { r, host } = this, { c } = t, info = MOBS[kind], grade = gradeOf(kind);
    const minutes = Math.min(PAY.most, Math.max(PAY.least, (host.time - t.since) / 60)), mastery = host.skill(c, 'Taming') / MAX_SKILL;
    host.gain(c, 'Taming', LESSON);
    const isNew = !c.mobs.some((p) => p.kind === kind) && (!c.mobs.length || r() < STAYS_WITH_THEM[grade]);
    if (isNew) {
      const mob = newMob(r, kind, look, c.mobs);
      c.mobs.push(mob);
      const kindly = grade ? `${article(info.grade)} ${info.grade} ${info.name}` : a(info.name);
      host.emit(grade >= 3 ? PRIORITY.big : PRIORITY.milestone, 'tame', [c], `won over ${kindly} and named it ${mob.name}`);
      if (!fence) host.moment(c, `${c.name} has won over ${a(info.name)}. Meet ${mob.name}`, 56 + [0, 4, 14, 24, 34][grade] + (c.userId ? 8 : 0),
        grade >= 3 ? { text: mob.name, note: `${article(info.grade) === 'an' ? 'An' : 'A'} ${info.grade} ${info.name} for ${c.name}` } : undefined);
    } else {
      const coins = Math.max(1, Math.round(minutes * (PAY.perMinute + PAY.forMastery * mastery) * WORTH[grade] * between(r, 0.7, 1.3)));
      c.coins += coins;
      if (c.userId || r() < 0.1) host.emit(PRIORITY.progress, 'tame', [c], `tamed ${a(info.name)} for the farms, for ${coins} ${coins === 1 ? 'coin' : 'coins'}`);
    }
    if (r() < PAY.lootPerMinute * minutes) host.find(c, rollLoot(r, 20 * mastery));
    return isNew;
  }

  private fail(t: Tamer, early = false) {
    const { r, host } = this, { c } = t, b = t.beast!, { time } = host;
    const name = MOBS[b.kind].name, temper = early && TEMPER[b.kind] === 'butt' && r() < 0.5 ? 'bolt' : TEMPER[b.kind];
    this.letGo(t);
    this.stir++;
    const away = facing(c, b.to), run = ANIMALS[b.kind].run;
    const from = (d: number) => inField({ x: b.to.x + Math.sin(away + between(r, -0.6, 0.6)) * d, z: b.to.z + Math.cos(away + between(r, -0.6, 0.6)) * d });
    t.task = 'sulking';
    t.until = time + between(r, 1.6, 2.6);
    let what = `scared off ${a(name)}`;
    switch (temper) {
      case 'butt':
        this.move(b, { x: c.x, z: c.z }, run * 1.3, 'play', facing(b.to, c));
        c.heading = facing(c, b.to);
        t.task = 'floored';
        t.until = time + 2.7;
        what = `was knocked over by ${a(name)}`;
        break;
      case 'chase': {
        t.task = 'chased';
        const k = Math.min(1, 9 / (Math.hypot(t.home.x - c.x, t.home.z - c.z) || 1));
        this.move(b, { x: c.x + (t.home.x - c.x) * k, z: c.z + (t.home.z - c.z) * k }, run * 1.6, 'play');
        what = `was chased across the meadow by ${a(name)}`;
        break;
      }
      case 'steal':
        this.move(b, from(11), run, 'eat');
        what = `had a carrot stolen by ${a(name)}`;
        break;
      case 'ignore':
        this.stay(b, 'play', away);
        b.until = time + between(r, 6, 12);
        what = `was ignored by ${a(name)}`;
        break;
      case 'bolt':
        this.move(b, from(12), run, 'idle');
    }
    if (c.userId || r() < 0.12) host.emit(PRIORITY.progress, 'tame', [c], what);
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
  }

  // --- Words --------------------------------------------------------------

  /** Reads after "Rook is". */
  describe({ task, kind }: Tamer): string {
    const it = kind ? a(MOBS[kind].name) : '';
    switch (task) {
      case 'waiting': return 'waiting at the meadow fence with a carrot';
      case 'returning': return 'catching their breath in the meadow';
      case 'walking': case 'creeping': return `creeping up on ${it} with a carrot`;
      case 'still': return `standing very still in front of ${it}`;
      case 'offering': return `offering a carrot to ${it}`;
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
const inField = ({ x, z }: Point): Point => ({ x: Math.min(FIELD.x1, Math.max(FIELD.x0, x)), z: Math.min(FIELD.z1, Math.max(FIELD.z0, z)) });
