import { ITEMS, type Grade, type ItemId } from '../../shared';
import { pick, pickWeighted, type Rng } from '../sim/rng';

/** How hard each thing hits, compared with a bare fist at 0.8. Anything that can be held will do. */
const BY_GRADE: Record<Grade, number> = { Common: 1.15, Uncommon: 1.35, Rare: 1.55, Epic: 1.8, Legendary: 2.2 };
export const FISTS = 0.8;

export function powerOf(weapon: ItemId | null): number {
  if (!weapon) return FISTS;
  // Better than nothing. Only just.
  if (weapon === 'rubber-chicken') return 0.9;
  return BY_GRADE[ITEMS[weapon].grade];
}

const HELD = (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].slot === 'held');

export type SupplyKind = 'pile' | 'rack' | 'crate';

/** What lies in a heap on the grass, on the racks by the statue, or in a crate from the sky. */
export function stock(r: Rng, kind: SupplyKind): ItemId[] {
  const odds: Record<SupplyKind, [Grade, number][]> = {
    pile: [['Common', 50], ['Uncommon', 34], ['Rare', 16]],
    rack: [['Uncommon', 60], ['Rare', 40]],
    crate: [['Rare', 40], ['Epic', 60]],
  };
  const count = { pile: 3, rack: 5, crate: 3 }[kind];
  return Array.from({ length: count }, () => {
    const grade = pickWeighted(r, odds[kind]);
    return pick(r, HELD.filter((id) => ITEMS[id].grade === grade));
  });
}
