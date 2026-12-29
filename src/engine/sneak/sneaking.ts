import { MAX_SKILL, PRIORITY, type GameEvent, type Item, type Skill } from '../../shared';
import type { Character } from '../sim/character';
import { article, rollLoot } from '../sim/loot';
import { between, pick, type Rng } from '../sim/rng';
import { turnTo } from '../sim/turn';
import { isInner, type Cover, type Point, type YardPlan } from './yard';

/**
 * Training Stealth at the scrapyard. People take turns to tiptoe past a huge sleeping guard dog, from one hiding
 * place to the next, take something off the heap behind it, and bring it out. When the dog wakes they freeze, or
 * dive behind something. Whoever it spots runs for the gate and drops what they carry.
 * The dog is on a chain, so nobody gets hurt.
 */

/** Seconds. The dog sleeps, lifts an ear, looks around, and goes back to sleep. */
const DOG = { sleeps: [15, 32], stirs: 1.7, looks: [4.5, 7.5], barks: 3.2 } as const;

/** Turns: how many people may be inside at once, and one more for every so many who wait. */
const INSIDE = 12, MORE_PER = 20, MOST_INSIDE = 24;
const BETWEEN_TURNS = [1.6, 3.6] as const;
/** Players get their turn this many seconds before residents who have waited as long. */
const PLAYERS_FIRST = 60;

/** Metres per second. */
const TIPTOE = 0.95, DASH = 2.6, BOLT = 4.6, STROLL = 1.7;

/** How likely the dog is to spot someone each time it looks around, before Stealth counts. */
const SPOTTED = { inTheOpen: 0.5, byTheDog: 0.6, hidden: 0.03 };
/** A master is spotted this much less often. The first hundred points count for a third of it, so that practice shows. */
const MASTERY = 0.7;
/** Under a cardboard box, people are spotted this much less often. */
const IN_A_BOX = 0.3;
/** Chance to step on something on the way to the next hiding place. */
const CLATTER = 0.055;

/** What a trip is worth. It counts the time since the last one, so a long queue costs nobody anything. */
const HAUL = { coinsPerMinute: 7, coinsForMastery: 10, lootPerMinute: 0.13, most: 8, least: 0.8, bonus: 25 };
/** Extra practice for getting out unseen, in minutes. */
const LESSON = 0.4;

export type DogMood = 'asleep' | 'stirring' | 'awake' | 'barking';
export interface Dog { mood: DogMood; since: number; until: number; /** Who it is barking at. */ target: number | null; /** The last time that somebody trod on something, and where. For the sound of it. */ clatter: { at: number; x: number; z: number } | null }

type Task =
  /** By the gate, before and after a turn. */
  | 'waiting' | 'returning'
  /** On the way between two hiding places. */
  | 'crossing'
  | 'hiding' | 'frozen' | 'picking'
  | 'bolting';

export type SneakPose = 'stand' | 'walk' | 'sneak' | 'freeze' | 'hide' | 'box' | 'run' | 'rummage';

/** Someone training at the scrapyard. While this exists it moves them. */
export interface Sneaker {
  c: Character;
  task: Task;
  pose: SneakPose;
  /** Metres per second right now. */
  speed: number;
  /** Where they wait for their turn. */
  home: Point & { heading: number };
  /** When their last trip ended, or when they came. */
  since: number;
  way: Point[];
  lane: number;
  /** The hiding place they are at or on their way to. -1 is the start, and one past the last is the heap. */
  step: number;
  dir: 1 | -1;
  inBox: boolean;
  /** Diving for cover, because the dog is about to look. */
  dashing: boolean;
  until: number;
  /** When the dog's eye falls on them. */
  lookedAt: number;
  haul: string | null;
}

/** What the yard needs from the town. */
export interface Host {
  readonly time: number;
  random: Rng;
  skill(c: Character, s: Skill): number;
  gain(c: Character, s: Skill, minutes: number): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  moment(who: Character, caption: string, score: number): void;
  find(c: Character, item: Item): void;
}

/** Common things first. All of them read after "a" or "an", or stand by themselves. */
const SCRAP = [
  'toaster', 'bent fork', 'doorknob', 'left boot', 'garden gnome', 'kettle', 'car horn', 'alarm clock', 'bicycle bell', 'umbrella frame',
  'trombone slide', 'hubcap', 'waffle iron', 'cuckoo clock', 'lampshade', 'typewriter', 'trophy for second place', 'sink', 'rubber duck', 'box of odd screws',
];

export class Scrapyard {
  readonly dog: Dog = { mood: 'asleep', since: 0, until: 0, target: null, clatter: null };
  private people: Sneaker[] = [];
  private nextTurn = 0;

  constructor(private host: Host, readonly plan: YardPlan) {
    this.dog.until = between(host.random, ...DOG.sleeps);
  }

  // --- Coming and going ---------------------------------------------------

  /** Someone has arrived at their place by the gate. */
  join(c: Character, home: Sneaker['home']) {
    c.sneak = {
      c, home, task: 'waiting', pose: 'stand', speed: 0, since: this.host.time, way: [], lane: 0, step: -1, dir: 1,
      inBox: false, dashing: false, until: 0, lookedAt: Infinity, haul: null,
    };
    this.people.push(c.sneak);
  }

  /** Someone has other plans. `lifted` means that they didn't walk out, so they will come back to where they waited. */
  leave(c: Character, lifted = false) {
    const s = c.sneak!;
    c.sneak = null;
    this.people = this.people.filter((o) => o !== s);
    if (lifted) this.put(c, s.home);
  }

  /** From where someone is to the gate, for when they go off to do something else. */
  wayOut(c: Character): Point[] { return this.isBusy(c) ? this.plan.way(c, this.plan.start) : []; }

  /** In the middle of a turn, so nothing small should take them away from it. */
  isBusy(c: Character) { return !!c.sneak && c.sneak.task !== 'waiting'; }

  /** Everyone past the line where the chain ends. */
  private get inside() { return this.people.filter((s) => s.task !== 'waiting' && s.task !== 'returning'); }

  // --- Time ---------------------------------------------------------------

  step(dt: number) {
    if (this.host.time >= this.dog.until) this.dogMovesOn();
    if (!this.people.length) return;
    if (this.host.time >= this.nextTurn) this.takeTurns();
    for (const s of this.people) if (isHere(s)) this.live(s, dt);
  }

  private dogMovesOn() {
    const { random } = this.host;
    switch (this.dog.mood) {
      case 'asleep': return this.stir();
      case 'stirring': {
        this.setDog('awake', between(random, ...DOG.looks));
        for (const s of this.inside) {
          // Not everybody saw the ear go up.
          if (s.task === 'crossing' && !s.dashing) this.freeze(s);
          s.lookedAt = this.host.time + between(random, 0.7, this.dog.until - this.host.time - 0.6);
        }
        return;
      }
      default:
        this.setDog('asleep', between(random, ...DOG.sleeps));
        for (const s of this.inside) {
          s.lookedAt = Infinity;
          if (s.task === 'frozen' || s.task === 'hiding') s.until = this.host.time + between(random, 0.5, 2.5);
        }
    }
  }

  private setDog(mood: DogMood, seconds: number, target: number | null = null) {
    const { time } = this.host;
    Object.assign(this.dog, { mood, since: time, until: time + seconds, target });
  }

  /** An ear goes up. Whoever notices has a moment to do something about it. */
  private stir() {
    this.setDog('stirring', DOG.stirs);
    const { random } = this.host;
    let boldest: Sneaker | null = null;
    for (const s of this.inside) {
      if (s.task !== 'crossing') continue;
      if (!boldest || (s.c.userId && !boldest.c.userId)) boldest = s;
      if (random() > 0.55 + 0.45 * this.mastery(s)) continue;
      if (!s.inBox && lengthOf(s.c, s.way) < DASH * DOG.stirs * 0.9) s.dashing = true;
      else this.freeze(s);
    }
    if (boldest) this.host.moment(boldest.c, `The dog is waking up, and ${boldest.c.name} is out in the open`, 54);
  }

  private mastery(s: Sneaker) { return this.host.skill(s.c, 'Stealth') / MAX_SKILL; }

  private takeTurns() {
    const { random, time } = this.host;
    this.nextTurn = time + between(random, ...BETWEEN_TURNS);
    if (this.dog.mood !== 'asleep') return;
    const waiting = this.people.filter((s) => s.task === 'waiting' && isHere(s) && !s.c.finds.length && !s.c.asleep);
    const room = Math.min(MOST_INSIDE, INSIDE + Math.floor(waiting.length / MORE_PER));
    if (!waiting.length || this.inside.length >= room) return;
    const turn = (s: Sneaker) => s.since - (s.c.userId ? PLAYERS_FIRST : 0);
    // Everybody has just arrived or has had a turn: give them a moment to stand about.
    const s = waiting.reduce((a, b) => (turn(b) < turn(a) ? b : a));
    if (time - s.since < 3) return;
    const { lanes } = this.plan;
    // The bold like the short way, right past the dog.
    const daring = random() * 200 - 100 < s.c.temperament.bold - 20;
    const options = lanes.map((_, i) => i).filter((i) => isInner(i) === daring);
    const crowd = (i: number) => this.inside.filter((o) => o.lane === i).length + random() * 0.5;
    s.lane = options.reduce((a, b) => (crowd(b) < crowd(a) ? b : a));
    s.step = -1;
    s.dir = 1;
    s.inBox = random() < (this.host.skill(s.c, 'Stealth') >= 20 ? 0.3 : 0.12);
    s.haul = null;
    s.lookedAt = Infinity;
    this.cross(s);
  }

  // --- One person ---------------------------------------------------------

  private live(s: Sneaker, dt: number) {
    const { time, random } = this.host;
    const { dog } = this;
    if (time >= s.lookedAt) this.look(s);
    switch (s.task) {
      case 'waiting':
        // The whole queue ducks when the dog looks their way.
        this.still(s, dog.mood === 'awake' || dog.mood === 'barking' ? 'hide' : 'stand', dt);
        s.c.heading = turnTo(s.c.heading, s.home.heading, dt * 4);
        return;
      case 'hiding': case 'frozen':
        this.still(s, s.inBox ? 'box' : s.task === 'hiding' ? 'hide' : 'freeze', dt);
        // It is either asleep, or busy barking at somebody else.
        if (time >= s.until && (dog.mood === 'asleep' || (dog.mood === 'barking' && random() < dt * 0.6))) {
          if (s.task === 'hiding') s.step += s.dir;
          this.cross(s, s.task === 'frozen');
        }
        return;
      case 'picking':
        this.still(s, dog.mood === 'awake' || dog.mood === 'barking' ? 'freeze' : 'rummage', dt);
        if (time < s.until || dog.mood !== 'asleep') return;
        s.haul = pick(random, SCRAP);
        s.dir = -1;
        s.step -= 1;
        this.cross(s);
        return;
      case 'crossing': {
        const speed = s.dashing ? DASH : TIPTOE * (1 + 0.5 * this.mastery(s)) * (s.inBox ? 0.85 : 1);
        this.walk(s, speed, s.inBox ? 'box' : s.dashing ? 'run' : 'sneak', dt);
        if (!s.way.length) this.reach(s);
        return;
      }
      case 'bolting':
        this.walk(s, BOLT, 'run', dt);
        if (!s.way.length) this.goBack(s);
        return;
      case 'returning':
        this.walk(s, STROLL, 'walk', dt);
        if (s.way.length) return;
        s.task = 'waiting';
        s.since = time;
        return;
    }
  }

  /** Sets off for the hiding place, the heap or the start that `step` says. */
  private cross(s: Sneaker, resumed = false) {
    const { plan, host } = this;
    const lane = plan.lanes[s.lane];
    s.task = 'crossing';
    s.dashing = false;
    if (s.step < 0 && s.dir === 1) s.step = 0;
    const goal = s.step < 0 ? plan.start : s.step >= lane.covers.length ? this.freest(lane.picks, s) : this.freest(lane.covers[s.step].spots, s);
    s.way = plan.way(s.c, goal);
    if (resumed || this.dog.mood !== 'asleep' || host.random() > CLATTER * (1 - 0.8 * Math.sqrt(this.mastery(s)))) return;
    // Something was lying there.
    if (this.dog.since + 6 > host.time) return;
    this.dog.clatter = { at: host.time, x: s.c.x, z: s.c.z };
    if (s.c.userId) host.emit(PRIORITY.progress, 'sneak', [s.c], `trod on ${withArticle(pick(host.random, CLATTERS))} and woke the scrapyard dog`);
    this.stir();
  }

  /** The best place that nobody has taken. When all are taken they squeeze in. */
  private freest(places: Point[], s: Sneaker): Point {
    const taken = (p: Point) => this.people.some((o) => o !== s && o.task !== 'waiting' && Math.hypot((o.way.at(-1) ?? o.c).x - p.x, (o.way.at(-1) ?? o.c).z - p.z) < 0.4);
    return places.find((p) => !taken(p)) ?? places[Math.floor(this.host.random() * places.length)];
  }

  private reach(s: Sneaker) {
    const { host, plan } = this;
    const { random, time } = host;
    s.dashing = false;
    if (s.step < 0) return this.succeed(s);
    if (s.step >= plan.lanes[s.lane].covers.length) {
      s.task = 'picking';
      s.until = time + between(random, 3, 5.5);
      return;
    }
    s.task = 'hiding';
    // Patient people wait and listen first.
    s.until = time + between(random, 0.6, 2.2) * (1 + s.c.temperament.patient / 200);
  }

  private freeze(s: Sneaker) {
    s.task = 'frozen';
    s.dashing = false;
  }

  /** The dog's eye falls on somebody. */
  private look(s: Sneaker) {
    s.lookedAt = Infinity;
    const { host, dog } = this;
    if (dog.mood !== 'awake' || s.task === 'bolting' || s.task === 'waiting' || s.task === 'returning') return;
    const base = s.task === 'hiding' ? SPOTTED.hidden : isInner(s.lane) ? SPOTTED.byTheDog : SPOTTED.inTheOpen;
    if (this.plan.depthOf(s.c) < 0 || host.random() > base * (1 - MASTERY * Math.sqrt(this.mastery(s))) * (s.inBox ? IN_A_BOX : 1)) return;
    this.setDog('barking', DOG.barks, s.c.id);
    s.task = 'bolting';
    s.inBox = s.dashing = false;
    s.way = this.plan.way(s.c, this.plan.start);
    const { c, haul } = s;
    s.haul = null;
    if (c.userId || host.random() < 0.15) host.emit(PRIORITY.progress, 'sneak', [c], haul ? `dropped ${withArticle(haul)} running from the scrapyard dog` : 'was spotted by the scrapyard dog');
    host.moment(c, haul ? `${c.name} was nearly out with ${withArticle(haul)}` : `The scrapyard dog has spotted ${c.name}`, 62);
  }

  private succeed(s: Sneaker) {
    const { host } = this;
    const { c } = s;
    const minutes = Math.min(HAUL.most, Math.max(HAUL.least, (host.time - s.since) / 60)), mastery = this.mastery(s);
    c.coins += Math.max(2, Math.round(minutes * (HAUL.coinsPerMinute + HAUL.coinsForMastery * mastery) * between(host.random, 0.7, 1.3)));
    host.gain(c, 'Stealth', LESSON);
    const what = withArticle(s.haul!);
    s.haul = null;
    this.goBack(s);
    if (host.random() < HAUL.lootPerMinute * minutes) host.find(c, rollLoot(host.random, HAUL.bonus * mastery));
    else if (c.userId || host.random() < 0.2) host.emit(PRIORITY.progress, 'sneak', [c], `sneaked ${what} past the scrapyard dog`);
  }

  private goBack(s: Sneaker) {
    s.task = 'returning';
    s.inBox = false;
    s.lookedAt = Infinity;
    s.way = this.plan.way(s.c, s.home);
  }

  // --- Moving -------------------------------------------------------------

  private still(s: Sneaker, pose: SneakPose, dt: number) {
    s.pose = pose;
    s.speed = 0;
    // Keep an eye on the dog, except with both hands in the heap.
    const { dog } = this.plan;
    if (s.task === 'hiding' || s.task === 'frozen') s.c.heading = turnTo(s.c.heading, Math.atan2(dog.x - s.c.x, dog.z - s.c.z), dt * (s.task === 'frozen' ? 0.4 : 4));
    if (s.task === 'picking') s.c.heading = turnTo(s.c.heading, s.home.heading, dt * 4);
  }

  private walk(s: Sneaker, speed: number, pose: SneakPose, dt: number) {
    const { c } = s;
    s.pose = pose;
    s.speed = speed;
    let left = speed * dt, { x, z } = c;
    while (left > 0 && s.way.length) {
      const [next] = s.way, d = Math.hypot(next.x - x, next.z - z);
      if (d <= left) {
        ({ x, z } = next);
        left -= d;
        s.way.shift();
        continue;
      }
      c.heading = turnTo(c.heading, Math.atan2(next.x - x, next.z - z), dt * 8);
      x += ((next.x - x) / d) * left;
      z += ((next.z - z) / d) * left;
      left = 0;
    }
    this.put(c, { x, z });
  }

  private put(c: Character, { x, z }: Point) {
    c.x = c.baseX = x;
    c.z = c.baseZ = z;
    c.offX = c.offZ = 0;
  }

  // --- Words --------------------------------------------------------------

  /** Reads after "Rook is". */
  describe(s: Sneaker): string {
    const cover = (): Cover | undefined => this.plan.lanes[s.lane].covers[s.step];
    switch (s.task) {
      case 'waiting': return 'waiting for the scrapyard dog to settle';
      case 'returning': return 'catching their breath at the scrapyard';
      case 'bolting': return 'running from the scrapyard dog';
      case 'picking': return "picking through the heap behind the dog's back";
      case 'hiding': return s.inBox ? 'hiding under a cardboard box' : `hiding from the scrapyard dog behind ${cover()!.name}`;
      case 'frozen': return s.inBox ? 'pretending to be a cardboard box' : 'standing very still in front of the scrapyard dog';
      case 'crossing': return s.haul ? `sneaking ${withArticle(s.haul)} out of the scrapyard` : s.inBox ? 'crossing the scrapyard in a cardboard box' : 'tiptoeing past the scrapyard dog';
    }
  }
}

/** Whether nothing else has their attention: a chat, a fight, or a find to show off. */
const isHere = ({ c }: Sneaker) => !c.social && !c.brawl && !c.care && !c.arena && !c.show;

const CLATTERS = ['tin can', 'squeaky toy', 'rake', 'bag of crisps', 'loose hubcap', 'bicycle horn'];
const withArticle = (thing: string) => `${article(thing)} ${thing}`;

function lengthOf(from: Point, way: Point[]) {
  let length = 0, at = from;
  for (const p of way) { length += Math.hypot(p.x - at.x, p.z - at.z); at = p; }
  return length;
}
