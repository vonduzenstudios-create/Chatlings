import { SLUNG, type ItemId } from '../shared';
import { inTown } from './arena/fighter';
import { seatOf } from './fair/fair';
import type { Pose } from './feed';
import type { Character } from './sim/character';
import { dayTimeAt, weatherAt } from './sim/climate';
import type { Sim } from './sim/sim';

/**
 * What people have in their hands. Weapons stay out of sight in everyday life and come out when there is something to
 * fight. Now and then somebody wears theirs on the hip or the back.
 */

/** One in this many, of those with a weapon that can be worn, lets everybody see it. */
const SHOWS_IT = 4;
/** Hours when it is dark enough for a lantern, as in dayTimeAt. */
const DARK = { from: 20 / 24, to: 6 / 24 };

export interface Outside { rain: number; dark: boolean }

export function outside(age: number): Outside {
  const hour = dayTimeAt(age);
  return { rain: weatherAt(age).rain, dark: hour >= DARK.from || hour < DARK.to };
}

/** Is there a use for it right now, other than hitting somebody? */
function isUseful(item: ItemId, c: Character, pose: Pose, { rain, dark }: Outside): boolean {
  switch (item) {
    case 'golden-rod': return pose === 'fish';
    // Not everybody opens theirs at the first drop.
    case 'umbrella': return rain > 0.1 + (c.id % 7) * 0.03 && pose !== 'train' && pose !== 'sleep';
    case 'lantern': return dark && pose !== 'train' && pose !== 'sleep';
    default: return false;
  }
}

export function holding(c: Character, pose: Pose, { sea }: Pick<Sim, 'sea'>, out: Outside): { held: ItemId | null; slung: ItemId | null } {
  const own = c.gear.held, { arena: f, game: m, voyage: v } = c;
  // Fighters hold what they found on the island. Their own things wait at home.
  if (f && !inTown(f)) return { held: f.weapon, slung: null };
  if (m?.held) return { held: m.held, slung: null };
  // On the way to a game or back they are still themselves. In it, in a street fight and with a skateboard, there is no weapon to be seen.
  if (!own || c.brawl || c.skating || (m && m.task !== 'coming' && m.task !== 'returning')) return { held: null, slung: null };
  if (!f && !m && v?.aboard && sea.fight?.ship === v.ship && !sea.fight.done) return { held: own, slung: null };
  if (isUseful(own, c, pose, out)) return { held: own, slung: null };
  const place = SLUNG[own];
  const free = place === 'hip' || (place === 'back' && !c.gear.back && !c.pack);
  // It would go right through a bed, or the seat of a ride.
  return { held: null, slung: free && c.id % SHOWS_IT === 0 && pose !== 'sleep' && !seatOf(c) ? own : null };
}
