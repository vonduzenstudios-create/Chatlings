import type { ItemId, Slot } from '../../shared';
import type { Sculpt } from '../kit/sculpt';
import { plainShirt, plainShoes, plainTrousers } from './cloth';
import { HATS, type HatShape } from './hats';
import { fishingLine, TOOLS } from './held';
import { TOPS } from './tops';

type Build = (s: Sculpt) => void;

/** The shape of every item, by slot. An item in src/shared/items.ts needs an entry here with the same id. */
export const SHAPES: Record<Slot, Record<string, Build>> = {
  hat: Object.fromEntries(Object.entries(HATS as Record<string, HatShape>).map(([id, h]) => [id, h.build])),
  top: { ...TOPS },
  legs: {},
  feet: {},
  back: {},
  held: {},
};

/** What people wear when a slot is empty. */
export const PLAIN: Partial<Record<Slot, Build>> = { top: plainShirt, legs: plainTrousers, feet: plainShoes };

/** Things an activity puts in someone's hands. */
export const HAND_TOOLS: Record<string, Build> = { ...TOOLS, line: fishingLine };

/** Hair under this hat shows only below this height. Null means the hat sits on top of the hair. */
export const hatRim = (id: ItemId | null): number | null => (id ? ((HATS as Record<string, HatShape>)[id]?.rim ?? null) : null);
