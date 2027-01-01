import { amountOf, material, MATERIALS, MAX_SKILL, PACE, PRIORITY, type GameEvent, type Item, type MaterialId } from '../../shared';
import type { Character } from './character';
import { Schedule, type OpenEvent } from './events';
import { article, rollLoot } from './loot';
import { between, pick, pickWeighted, type Rng } from './rng';
import type { Moment } from './sim';

/** What a miner digs up, how often, and what the town hears of it. The skill each thing takes is in MATERIALS. */

/** What digging needs from the town. */
export interface Diggings {
  readonly time: number;
  random: Rng;
  skill(c: Character): number;
  /** How much faster than with bare hands and a borrowed pickaxe: 1 for no faster. */
  pace(c: Character): number;
  gather(c: Character, id: MaterialId, n: number): number;
  /** Hands someone their part of what they dug up, and says how much that is. */
  keep(c: Character, id: MaterialId, n: number): number;
  find(c: Character, item: Item, where: string): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string, extra?: { group?: string; plural?: string }): void;
  moment(m: Moment): void;
  place(c: Character): string;
}

/** How often each ore turns up, next to the others that the miner is good enough for. */
const ORES = [['coal', 5], ['copper', 5], ['iron', 4], ['silver', 3], ['gold', 2], ['cobalt', 1.2], ['starmetal', 0.6]] as const satisfies readonly (readonly [MaterialId, number])[];
const GEMS = [['quartz', 5], ['amethyst', 4], ['emerald', 2.5], ['ruby', 1.5], ['diamond', 0.7]] as const satisfies readonly (readonly [MaterialId, number])[];

/** Chances for one load of rock. Most loads are ordinary ore. */
const LOOT = 0.05, GRAVEL = 0.06, GEM = 0.035, RICH_VEIN = 0.02;
/** Somebody with 1000 in Mining finds so many more rich veins, on top of the usual ones. */
const KEEN_EYE = 4;
/** Seconds that a load takes a beginner, and the skill at which it takes half as long. */
const LOAD: [number, number] = [18, 36];
const TWICE_AS_FAST_AT = 700;

const GRAVEL_LINES = ['dug up a boot. It matches the one from the pier', 'dug for a while and found more mountain', 'filled a cart with gravel'];

/** One load of rock comes loose. */
export function dig(town: Diggings, c: Character, rush: OpenEvent | null) {
  const r = town.random;
  const level = town.skill(c);
  c.nextResult = town.time + between(r, ...LOAD) / (1 + level / TWICE_AS_FAST_AT) / town.pace(c);
  const within = <T extends readonly (readonly [MaterialId, number])[]>(list: T) => list.filter(([id]) => MATERIALS[id].level <= level);

  if (r() < LOOT) return town.find(c, rollLoot(r), 'under the rubble');
  if (r() < GRAVEL) {
    if (c.userId || r() < 0.2) town.emit(PRIORITY.progress, 'dig', [c], pick(r, GRAVEL_LINES));
    return;
  }

  // Someone who digs up a gem keeps it, so there are fewer of them instead.
  const gem = r() < GEM * PACE.gathering;
  const vein = !gem && r() < RICH_VEIN * (1 + (KEEN_EYE * level) / MAX_SKILL);
  const id = pickWeighted<MaterialId>(r, within(gem ? GEMS : ORES));
  const dug = gem ? 1 : vein ? 6 + Math.floor(r() * 7) : 1 + Math.floor(r() * 2);
  const isNew = c.materials[id] === undefined && MATERIALS[id].level > 0;
  const n = gem ? town.gather(c, id, 1) : town.keep(c, id, dug);
  c.coins += dug * MATERIALS[id].value;
  // Building stone comes loose along with it. It is no news, and doesn't count in the gold rush.
  const stones = town.keep(c, 'stone', 1 + Math.floor(r() * 2));
  if (rush && score(town, c, rush, dug)) return;

  const strike = (text: string, points: number) => {
    // Residents make this news only when it is a rare stone.
    if (!c.userId && points < 60) return;
    town.emit(PRIORITY.milestone, 'strike', [c], text);
    town.moment({ kind: 'strike', score: points + (c.userId ? 6 : 0), subjects: [c.id], caption: `${c.name} ${text}`, place: town.place(c) });
  };
  // Quartz is common enough to pass for ore.
  if (gem && id !== 'quartz') {
    const stone = material(id).one!;
    strike(`dug up ${article(stone)} ${stone}`, 54 + GEMS.findIndex(([g]) => g === id) * 4);
  } else if (isNew && n) strike(`struck ${id}`, 58);
  else if (vein) strike(`hit a rich vein: ${amountOf(id, n)}`, 56);
  else if (c.userId && (n || stones)) town.emit(PRIORITY.progress, 'dig', [c], `dug up ${n ? amountOf(id, n) : amountOf('stone', stones)}`);
}

/** Counts a load towards the gold rush. True if that put them in the lead, which is news enough. */
function score(town: Diggings, c: Character, rush: OpenEvent, n: number): boolean {
  const best = Schedule.ranking(rush)[0];
  const total = (rush.scores.get(c.id) ?? 0) + n;
  rush.scores.set(c.id, total);
  if (!best || best[0] === c.id || total <= best[1]) return false;
  town.emit(PRIORITY.big, 'event-lead', [c], `took the gold rush lead with ${total} ore`);
  town.moment({ kind: 'strike', score: 74, subjects: [c.id], caption: `${c.name} took the gold rush lead`, place: town.place(c) });
  return true;
}
