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

export type Missile = 'arrow' | 'stone' | 'bolt' | 'spear' | 'tomato';

/** A way to hurt someone from a distance. */
export interface Aim {
  missile: Missile;
  /** What the body does, see SHOTS. */
  pose: 'shoot' | 'cast' | 'throw';
  /** Metres that it reaches. */
  range: number;
  /** Metres per second in the air. */
  speed: number;
  /** Health lost at least and at most, before luck and grade. */
  hurts: readonly [number, number];
}

/** How long each of these takes, and when in it the missile leaves the hand. They match the clips in src/models/people/clips.ts. */
export const SHOTS = { shoot: { takes: 1.7, leaves: 1.05 }, cast: { takes: 1.5, leaves: 0.72 }, throw: { takes: 1.2, leaves: 0.55 } } as const;

/** Weapons that are no use up close. */
export const RANGED: Partial<Record<ItemId, Aim>> = {
  slingshot: { missile: 'stone', pose: 'shoot', range: 16, speed: 21, hurts: [8, 16] },
  bow: { missile: 'arrow', pose: 'shoot', range: 25, speed: 27, hurts: [9, 19] },
  'wizard-staff': { missile: 'bolt', pose: 'cast', range: 19, speed: 15, hurts: [9, 19] },
};

/** There is always a rock lying around. */
export const ROCK: Aim = { missile: 'stone', pose: 'throw', range: 12, speed: 15, hurts: [4, 10] };
const SPEAR: Aim = { missile: 'spear', pose: 'throw', range: 13, speed: 17, hurts: [16, 28] };
/** Good for one throw. After that its owner needs something else. */
export const THROWN: Partial<Record<ItemId, Aim>> = { spear: SPEAR, trident: SPEAR };

/** Big enough to send someone flying. */
const HEAVY = new Set<ItemId>(['war-hammer', 'battle-axe', 'tide-hook', 'swordfish', 'frying-pan']);
export const floors = (weapon: ItemId | null) => (weapon && HEAVY.has(weapon) ? 0.2 : 0.07);

const HELD = (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].slot === 'held');

export type SupplyKind = 'pile' | 'rack' | 'armoury' | 'crate';

/** What lies in a heap on the grass, on the racks by the statue, in an armoury by the wall, or in a crate from the sky. */
export function stock(r: Rng, kind: SupplyKind): ItemId[] {
  const odds: Record<SupplyKind, [Grade, number][]> = {
    pile: [['Common', 50], ['Uncommon', 34], ['Rare', 16]],
    rack: [['Uncommon', 60], ['Rare', 40]],
    armoury: [['Common', 30], ['Uncommon', 45], ['Rare', 25]],
    crate: [['Rare', 40], ['Epic', 60]],
  };
  const count = { pile: 3, rack: 5, armoury: 7, crate: 3 }[kind];
  return Array.from({ length: count }, () => {
    const grade = pickWeighted(r, odds[kind]);
    const all = HELD.filter((id) => ITEMS[id].grade === grade);
    // Enough bows for some fighting from afar, whatever else there is.
    const far = all.filter((id) => RANGED[id]);
    return pick(r, far.length && r() < 0.42 ? far : all);
  });
}
