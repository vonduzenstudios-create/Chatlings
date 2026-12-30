import { whole } from './save';
import { material, MATERIALS, PRIORITY, type GameEvent, type MaterialId, type PlaceId } from '../../shared';
import { isTester, type Character } from './character';
import { between, type Rng } from './rng';

/**
 * What the town builds together. There is always one project under way, and everybody who types !build works on it:
 * they lay a piece every few seconds, out of the logs and stone they have. A finished project stays for good, and changes something.
 * After the last one on the list comes the sky tower, which gets one more floor each time and is never finished.
 */

export type ProjectId = 'guesthouse' | 'footbridge' | 'watchtower' | 'library' | 'skytower';

export interface Plan {
  id: ProjectId;
  /** Reads on from "the". */
  name: string;
  /** Where people work on it. */
  place: PlaceId;
  /** How much work it is for a small town: the value of all the logs and stone in it. */
  size: number;
  /** The share of that which has to be wood. The rest is stone. */
  wood: number;
  /** What the town gets out of it, as a sentence for the ticker. */
  gives: string;
}

export const PLANS: readonly Plan[] = [
  { id: 'guesthouse', name: 'guest house', place: 'guesthouse', size: 520, wood: 0.6, gives: 'has beds for people without a home' },
  { id: 'footbridge', name: 'footbridge', place: 'bridge', size: 700, wood: 0.75, gives: 'leads to Gull Island, where the big fish are' },
  { id: 'watchtower', name: 'watchtower', place: 'watchtower', size: 900, wood: 0.35, gives: 'will wear down every beast before it comes ashore' },
  { id: 'library', name: 'library', place: 'library', size: 1100, wood: 0.5, gives: 'helps everybody learn 5% faster from now on' },
];
const TOWER: Plan = { id: 'skytower', name: 'sky tower', place: 'skytower', size: 800, wood: 0.4, gives: 'can be seen from further away than ever' };

/** What finished projects are good for. */
export const LIBRARY_HELPS = 0.05;
/** The beast has this much less health once the watchtower stands. */
export const WATCHTOWER_HURTS = 0.12;
/** Everybody learns faster for a while after each project. */
export const FEAST_FOR = 20 * 60, FEAST_HELPS = 0.1;

/** Seconds that one piece takes a beginner. */
const PIECE = [7, 13] as const;
/** Without logs or stone of their own people use what lies around, which is slow. */
const SCRAPS = 0.25;
/** A project is sized for this many helpers, and grows with the town above that. */
const SMALL_TOWN = 25;
/** Not every resident counts as a helper, because most are busy with something else. */
const RESIDENT_HELPS = 0.3;
const PLAQUE_HOLDS = 12;
/** Time to enjoy it before the next one is announced. */
const REST = 25;
const TOLD_AT = [0.25, 0.5, 0.75];
const ENOUGH = 1 - 1e-6;

export interface Plaque {
  /** The first few builders, players before residents and whoever did most before the others. */
  names: string[];
  /** How many there were in all. */
  builders: number;
}

/** What is saved of the projects. */
export interface SavedProjects {
  /** How many have been finished, floors of the tower included. */
  built: number;
  wood: number;
  stone: number;
  /** Seconds of the town's feast that are left. */
  feast: number;
  plaques: Partial<Record<ProjectId, Plaque>>;
}

/** For the cameras, the screen and whoever draws it. */
export interface ProjectStatus {
  id: ProjectId;
  /** "Footbridge", "Sky tower, floor 3" */
  title: string;
  built: number;
  /** 0 to 1: how much of the wood, of the stone and of the whole is there. */
  wood: number;
  stone: number;
  share: number;
  /** How many are at work on it now. */
  builders: number;
  plaques: Partial<Record<ProjectId, Plaque>>;
}

export interface ProjectsHost {
  readonly time: number;
  readonly characters: readonly Character[];
  random: Rng;
  building(c: Character): number;
  spend(c: Character, id: MaterialId): boolean;
  earn(c: Character, xp: number): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  announce(name: string, text: string): void;
  note(c: Character, text: string): void;
  /** Something good for whoever did the most. */
  reward(c: Character, what: string): void;
  /** Is there an event on, which needs the cameras? */
  isBusy(): boolean;
  /** It is finished: something for the main camera. */
  show(plan: Plan, builders: Character[], title: { text: string; note: string }): void;
}

const byValue = (kind: 'wood' | 'stone') => (Object.keys(MATERIALS) as MaterialId[]).filter((id) => material(id).kind === kind).sort((a, b) => material(a).value - material(b).value);
/** Cheapest first, so that nobody loses their best logs while they have others. */
const STOCK = { wood: byValue('wood'), stone: byValue('stone') };

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

export class Projects {
  built = 0;
  /** How much of the wood and of the stone for the present project is there, from 0 to 1. */
  wood = 0;
  stone = 0;
  feastUntil = -Infinity;
  plaques: Partial<Record<ProjectId, Plaque>> = {};
  private nextAt = -Infinity;
  private told = 0;

  constructor(private host: ProjectsHost) {}

  get plan(): Plan { return PLANS[this.built] ?? TOWER; }
  /** The floor of the sky tower that they are on, or 0 before that. */
  get floor() { return Math.max(0, this.built - PLANS.length + 1); }
  /** "the footbridge", "floor 3 of the sky tower" */
  get called() { return this.floor ? `floor ${this.floor} of the ${this.plan.name}` : `the ${this.plan.name}`; }
  get share() { return this.wood * this.plan.wood + this.stone * (1 - this.plan.wood); }
  get isComplete() { return this.wood >= ENOUGH && this.stone >= ENOUGH; }
  /** Does this one stand already? The tower never does. */
  has(id: ProjectId) { const i = PLANS.findIndex((p) => p.id === id); return i >= 0 && i < this.built; }

  /** The value of everything that goes into the present project. Every floor of the tower takes more than the one below. */
  private get size() {
    let helpers = 0;
    for (const c of this.host.characters) if (!isTester(c)) helpers += c.userId ? (c.asleep ? 0 : 1) : RESIDENT_HELPS;
    return this.plan.size * (1 + Math.max(0, this.floor - 1) / 8) * Math.max(1, helpers / SMALL_TOWN);
  }

  /** Puts somebody to work on their next piece. */
  start(c: Character) {
    c.nextResult = this.host.time + between(this.host.random, ...PIECE) / (1 + this.host.building(c) / 600);
  }

  /** A piece is in place. They give whichever is needed most of what they have, and get paid for it. */
  lay(c: Character) {
    this.start(c);
    // The next project is still being drawn up, or this one is only waiting for its party. And test players only go through the motions.
    if (isTester(c) || this.isComplete || this.host.time < this.nextAt) return;
    const lacking = (['wood', 'stone'] as const).filter((k) => this[k] < ENOUGH).sort((a, b) => this[a] - this[b]);
    let kind = lacking[0], worth = SCRAPS, pay = 1;
    for (const k of lacking) {
      const id = STOCK[k].find((m) => c.materials[m]);
      if (!id || !this.host.spend(c, id)) continue;
      kind = k;
      worth = material(id).value;
      pay = 1 + worth;
      break;
    }
    c.coins += pay;
    if (c.laidFor !== this.built) [c.laidFor, c.laid] = [this.built, 0];
    c.laid += worth;
    const of = this.size * (kind === 'wood' ? this.plan.wood : 1 - this.plan.wood);
    this[kind] = Math.min(1, this[kind] + worth / of);
    const { share } = this;
    if (this.told < TOLD_AT.length && share >= TOLD_AT[this.told] && !this.isComplete) {
      const done = TOLD_AT[this.told++];
      const need = this.wood - this.stone > 0.2 ? ' and needs stone' : this.stone - this.wood > 0.2 ? ' and needs logs' : '';
      this.host.announce(capital(this.called), `is ${done === 0.5 ? 'half' : `${done * 100}%`} built${need}. Type !build to help`);
    }
  }

  step() {
    const { host } = this;
    if (this.nextAt > 0 && host.time >= this.nextAt) {
      this.nextAt = -Infinity;
      host.announce(capital(this.called), `is the next thing the town builds. Type !build to help`);
    }
    if (this.isComplete && !host.isBusy()) this.finish();
  }

  private finish() {
    const { host, plan, called } = this;
    const mine = (c: Character) => c.laidFor === this.built && c.laid > 0;
    const builders = host.characters.filter(mine).sort((a, b) => Number(!!b.userId) - Number(!!a.userId) || b.laid - a.laid || a.id - b.id);
    this.plaques[plan.id] = { names: builders.slice(0, PLAQUE_HOLDS).map((c) => whole(c.name)), builders: builders.length };
    this.built++;
    this.wood = this.stone = this.told = 0;
    this.feastUntil = host.time + FEAST_FOR;
    this.nextAt = host.time + REST;
    host.announce(`The ${plan.name}`, plan.gives);
    if (!builders.length) return host.show(plan, [], { text: `${capital(called)} is finished`, note: 'It is there for good' });
    const best = builders.reduce((a, b) => (b.laid > a.laid ? b : a)), others = builders.length - 1;
    host.emit(PRIORITY.big, 'built', [best], `${others ? `and ${others.toLocaleString('en')} ${others > 1 ? 'others' : 'other'} ` : ''}finished building ${called}`);
    for (const c of builders) {
      c.coins += 10 + Math.min(40, Math.round(c.laid / 4));
      host.earn(c, 20 + Math.min(80, c.laid / 2));
      if (c !== best) host.note(c, `helped to build ${called}`);
    }
    host.reward(best, `for doing the most work on ${called}`);
    host.show(plan, builders, { text: `${capital(called)} is finished`, note: `Built by ${others ? `${builders.length.toLocaleString('en')} people` : best.name}` });
  }

  status(): ProjectStatus {
    let builders = 0;
    for (const c of this.host.characters) if (c.activity === 'build' && c.phase === 'doing' && c.spot?.place === this.plan.place) builders++;
    const { plan, floor, built, wood, stone, share, plaques } = this;
    return { id: plan.id, title: floor ? `${capital(plan.name)}, floor ${floor}` : capital(plan.name), built, wood, stone, share, builders, plaques };
  }

  save(): SavedProjects {
    const round = (n: number) => Math.round(n * 1e6) / 1e6;
    return { built: this.built, wood: round(this.wood), stone: round(this.stone), feast: Math.max(0, Math.round(this.feastUntil - this.host.time)), plaques: this.plaques };
  }

  restore(saved: Partial<SavedProjects>) {
    const number = (n: unknown, max: number) => (typeof n === 'number' && n > 0 ? Math.min(max, n) : 0);
    this.built = Math.floor(number(saved.built, 1e6));
    [this.wood, this.stone] = [number(saved.wood, 1), number(saved.stone, 1)];
    this.plaques = { ...saved.plaques };
    if (saved.feast) this.feastUntil = this.host.time + number(saved.feast, FEAST_FOR);
    this.told = TOLD_AT.filter((at) => this.share >= at).length;
  }
}
