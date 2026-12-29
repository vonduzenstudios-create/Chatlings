import type { ItemId, Slot } from '../../shared';
import type { Sculpt } from '../kit/sculpt';
import { EYES, head, MOUTHS } from './body';
import { plainShirt, plainShoes, plainTrousers } from './cloth';
import { buildHair } from './hair';
import { HAIR_STYLES, type HairStyle } from './looks';
import type { HatShape } from './hatKit';
import { HATS } from './hats';
import { fishingLine, TOOLS } from './held';
import { BACKS } from './backs';
import { LEGS } from './legs';
import { B } from './rig';
import { FEET } from './shoes';
import { SLUNG_SHAPES } from './slung';
import { TOPS } from './tops';
import { WEAPONS } from './weapons';

type Build = (s: Sculpt) => void;

/** The shape of every item, by slot. An item in src/shared/items.ts needs an entry here with the same id. */
export const SHAPES: Record<Slot, Record<string, Build>> = {
  hat: Object.fromEntries(Object.entries(HATS as Record<string, HatShape>).map(([id, h]) => [id, (s: Sculpt) => s.bone(B.head, () => h.build(s))])),
  top: { ...TOPS },
  legs: { ...LEGS },
  feet: { ...FEET },
  back: { ...BACKS },
  held: { ...WEAPONS },
};

/** What people wear when a slot is empty. */
export const PLAIN: Partial<Record<Slot, Build>> = { top: plainShirt, legs: plainTrousers, feet: plainShoes };

/** Weapons on the hip or the back of whoever isn't using them. */
export const PUT_AWAY: Partial<Record<ItemId, Build>> = SLUNG_SHAPES;

/** Things an activity puts in someone's hands. */
export const HAND_TOOLS: Record<string, Build> = { ...TOOLS, line: fishingLine };

/** Hair under this hat shows only below this height. Null means the hat sits on top of the hair. */
export const hatRim = (id: ItemId | null): number | null => (id ? ((HATS as Record<string, HatShape>)[id]?.rim ?? null) : null);

/** A head with its hair, for showing "no hat". */
export const buildHead = (a: { hair: string }): Build => (s) => {
  head(s, 0, false);
  EYES[0](s);
  MOUTHS.happy(s);
  buildHair(s, ((HAIR_STYLES as readonly string[]).includes(a.hair) ? a.hair : 'short') as HairStyle);
};
