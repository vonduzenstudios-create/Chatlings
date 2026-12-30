import { material, MATERIALS, PRIORITY, type MaterialId } from '../../shared';
import { HULLS, type ShipType } from '../../models/ships/hulls';
import { isTester, type Character } from '../sim/character';
import { between, pick } from '../sim/rng';
import { keyOf } from '../sim/save';
import type { SeaTown } from './sea';

/** The shipyard: everybody who works there lays a log on the same ship, until there is enough of it to float. */

/** How many logs go into each ship in a town of fifty. A bigger town builds with more hands, so its ships take more. */
const LOGS: Partial<Record<ShipType, number>> = { sloop: 35, brig: 80, galleon: 170 };
const TOWN = 60;
/** What a full harbour looks like. The shipyard builds whatever is missing, and then another of the largest, in place of the oldest. */
const FLEET: ShipType[] = ['sloop', 'brig', 'galleon', 'galleon'];
/** Seconds of work for one log, for a beginner. */
const PER_LOG: [number, number] = [11, 15];
/** Without wood of their own, people make do with what the sea washes up. It takes two and a half of those for a log. */
const DRIFTWOOD = 0.4;
const PAY = { log: 3, driftwood: 1 };
/** Seconds after a launch before the next keel is laid. */
const REST = 25;

export interface YardStatus {
  type: ShipType;
  /** 0 to 1. */
  progress: number;
  logs: number;
  need: number;
  /** Null until the ship is ready to go. */
  name: string | null;
  /** Nothing on the slip until this game time. */
  empty: number;
}

export interface SavedYard { type: ShipType; need: number; logs: number; helpers: Record<string, number> }

export class Yard {
  type: ShipType = 'sloop';
  need = LOGS.sloop!;
  logs = 0;
  /** How many logs everybody laid, by the key that people are saved under. */
  helpers = new Map<string, number>();
  name: string | null = null;
  emptyUntil = -Infinity;

  constructor(private town: SeaTown) {}

  get status(): YardStatus {
    return { type: this.type, progress: Math.min(1, this.logs / this.need), logs: Math.floor(this.logs), need: this.need, name: this.name, empty: this.emptyUntil };
  }

  get ready() { return this.name !== null; }
  get busy() { return !this.ready && this.town.time >= this.emptyUntil; }

  /** Picks what to build next, for this fleet. */
  begin(fleet: ShipType[], wait = REST) {
    const have = [...fleet];
    this.type = FLEET.find((t) => { const i = have.indexOf(t); if (i >= 0) have.splice(i, 1); return i < 0; }) ?? 'galleon';
    this.need = Math.round(LOGS[this.type]! * Math.max(1, this.town.awake / TOWN) ** 0.85);
    this.logs = 0;
    this.helpers.clear();
    this.name = null;
    this.emptyUntil = this.town.time + wait;
  }

  /** Somebody at work on the ship. Returns the ship's name as soon as it is finished. */
  work(c: Character): string | null {
    const { town } = this;
    if (!this.busy || town.time < c.nextResult) return null;
    c.nextResult = town.time + between(town.random, ...PER_LOG) / (1 + town.skill(c, 'Building') / 600);
    if (isTester(c)) return null;
    const wood = this.cheapest(c);
    if (wood) town.spend(c, wood, 1);
    const done = wood ? 1 : DRIFTWOOD, key = keyOf(c);
    c.coins += wood ? PAY.log : PAY.driftwood;
    this.logs += done;
    this.helpers.set(key, (this.helpers.get(key) ?? 0) + done);
    if (this.logs < this.need) return null;
    this.name = this.christen();
    return this.name;
  }

  /** Nobody nails their rare wood to a ship that belongs to everybody. */
  private cheapest(c: Character): MaterialId | null {
    let best: MaterialId | null = null;
    for (const id of Object.keys(c.materials) as MaterialId[]) if (MATERIALS[id].kind === 'wood' && c.materials[id] && material(id).value <= 4 && (!best || material(id).value < material(best).value)) best = id;
    return best;
  }

  /** Whoever did the most gets their name on it. */
  private christen(): string {
    const byKey = new Map(this.town.characters.map((c) => [keyOf(c), c]));
    const [top] = [...this.helpers].sort((a, b) => b[1] - a[1]).flatMap(([key]) => byKey.get(key) ?? []);
    if (!top) return `The ${pick(this.town.random, NOUNS)}`;
    return `${top.name}${/s$/i.test(top.name) ? "'" : "'s"} ${pick(this.town.random, NOUNS)}`;
  }

  /** It is in the water: everybody who had a hand in it gets something. Returns them, the busiest first. */
  thank(): Character[] {
    const { town } = this, byKey = new Map(town.characters.map((c) => [keyOf(c), c]));
    const all = [...this.helpers].sort((a, b) => b[1] - a[1]).flatMap(([key, logs]) => { const c = byKey.get(key); return c ? [{ c, logs }] : []; });
    for (const { c, logs } of all) {
      const share = Math.min(1, logs / 12);
      c.coins += Math.round(10 + 50 * share);
      town.earn(c, 10 + 50 * share);
      if (c.userId) town.note(c, `helped to build ${this.name}, a ${HULLS[this.type].name}`);
    }
    const players = all.filter(({ c }) => c.userId).map(({ c }) => c);
    if (players.length > 1) town.emit(PRIORITY.milestone, 'ship', players.slice(0, 1), `and ${players.length - 1} more built ${this.name} with their own hands`);
    return all.map(({ c }) => c);
  }

  save(): SavedYard { return { type: this.type, need: this.need, logs: Math.round(this.logs * 10) / 10, helpers: Object.fromEntries(this.helpers) }; }

  restore({ type, need, logs, helpers }: SavedYard) {
    if (!LOGS[type]) return;
    [this.type, this.need, this.logs, this.helpers, this.name, this.emptyUntil] = [type, Math.max(1, need), Math.min(logs, need - 0.5), new Map(Object.entries(helpers)), null, -Infinity];
  }
}

const NOUNS = ['Folly', 'Pride', 'Revenge', 'Biscuit', 'Fortune', 'Second Try', 'Whisker', 'Thunder', 'Promise', 'Big Idea', 'Darling', 'Gamble', 'Lucky Sock', 'Seagull', 'Dream', 'Regret'];
