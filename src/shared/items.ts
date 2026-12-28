/**
 * Every item in the game. No three.js in here, so the simulation, the website and the models all use this one list.
 * An item's id is also the id of its 3D model and of its picture on the website.
 */

export const GRADES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] as const;
export type Grade = (typeof GRADES)[number];

export const SLOTS = ['hat', 'top', 'legs', 'feet', 'back', 'held'] as const;
export type Slot = (typeof SLOTS)[number];

interface ItemInfo {
  slot: Slot;
  /** Lower case, reads after "found a Rare": "straw hat". */
  name: string;
  grade: Grade;
  /** One short line for the website. Empty when the item only looks good. */
  effect: string;
}

export const ITEMS = {
  'straw-hat': { slot: 'hat', name: 'straw hat', grade: 'Common', effect: '' },
  'wool-cap': { slot: 'hat', name: 'wool cap', grade: 'Common', effect: '' },
  'rain-hat': { slot: 'hat', name: 'rain hat', grade: 'Uncommon', effect: '' },
  'party-hat': { slot: 'hat', name: 'party hat', grade: 'Uncommon', effect: '' },
  'captains-cap': { slot: 'hat', name: "captain's cap", grade: 'Rare', effect: '' },
  'top-hat': { slot: 'hat', name: 'feathered top hat', grade: 'Epic', effect: '' },
  'sailor-shirt': { slot: 'top', name: 'sailor shirt', grade: 'Uncommon', effect: '' },
  'puffy-vest': { slot: 'top', name: 'puffy vest', grade: 'Rare', effect: '' },
  'long-coat': { slot: 'top', name: 'brass-buttoned coat', grade: 'Epic', effect: '' },
} as const satisfies Record<string, ItemInfo>;

export type ItemId = keyof typeof ITEMS;
export interface Item extends ItemInfo { id: ItemId }

export const item = (id: ItemId): Item => ({ id, ...ITEMS[id] });

/** What someone is wearing. An empty slot shows their own plain clothes. */
export type Gear = Record<Slot, ItemId | null>;
export const noGear = (): Gear => ({ hat: null, top: null, legs: null, feet: null, back: null, held: null });
