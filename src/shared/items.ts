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
  'baseball-cap': { slot: 'hat', name: 'baseball cap', grade: 'Common', effect: '' },
  'bucket-hat': { slot: 'hat', name: 'bucket hat', grade: 'Common', effect: '' },
  headband: { slot: 'hat', name: 'headband', grade: 'Common', effect: '' },
  'flat-cap': { slot: 'hat', name: 'flat cap', grade: 'Common', effect: '' },
  'newspaper-hat': { slot: 'hat', name: 'newspaper hat', grade: 'Common', effect: '' },
  'rain-hat': { slot: 'hat', name: 'rain hat', grade: 'Uncommon', effect: '' },
  'party-hat': { slot: 'hat', name: 'party hat', grade: 'Uncommon', effect: '' },
  'flower-crown': { slot: 'hat', name: 'flower crown', grade: 'Uncommon', effect: '' },
  'chef-hat': { slot: 'hat', name: "chef's hat", grade: 'Uncommon', effect: '' },
  'miners-helmet': { slot: 'hat', name: "miner's helmet", grade: 'Uncommon', effect: '' },
  beret: { slot: 'hat', name: 'beret', grade: 'Uncommon', effect: '' },
  bandana: { slot: 'hat', name: 'bandana', grade: 'Uncommon', effect: '' },
  'captains-cap': { slot: 'hat', name: "captain's cap", grade: 'Rare', effect: '' },
  'cowboy-hat': { slot: 'hat', name: 'cowboy hat', grade: 'Rare', effect: '' },
  'viking-helmet': { slot: 'hat', name: 'viking helmet', grade: 'Rare', effect: '' },
  'propeller-cap': { slot: 'hat', name: 'propeller cap', grade: 'Rare', effect: '' },
  'frog-hood': { slot: 'hat', name: 'frog hood', grade: 'Rare', effect: '' },
  'fish-hat': { slot: 'hat', name: 'fish hat', grade: 'Rare', effect: '' },
  'pirate-hat': { slot: 'hat', name: 'pirate hat', grade: 'Rare', effect: '' },
  'top-hat': { slot: 'hat', name: 'feathered top hat', grade: 'Epic', effect: '' },
  crown: { slot: 'hat', name: 'crown', grade: 'Epic', effect: '' },
  'knight-helm': { slot: 'hat', name: "knight's helm", grade: 'Epic', effect: '' },
  'wizard-hat': { slot: 'hat', name: "wizard's hat", grade: 'Epic', effect: '' },
  'jester-hat': { slot: 'hat', name: "jester's hat", grade: 'Epic', effect: '' },
  'golden-halo': { slot: 'hat', name: 'golden halo', grade: 'Legendary', effect: '' },
  'crown-of-the-deep': { slot: 'hat', name: 'crown of the deep', grade: 'Legendary', effect: '' },
  'beast-skull': { slot: 'hat', name: 'beast skull', grade: 'Legendary', effect: '' },
  'striped-tee': { slot: 'top', name: 'striped tee', grade: 'Common', effect: '' },
  hoodie: { slot: 'top', name: 'hoodie', grade: 'Common', effect: '' },
  'flannel-shirt': { slot: 'top', name: 'flannel shirt', grade: 'Common', effect: '' },
  dungarees: { slot: 'top', name: 'dungarees', grade: 'Common', effect: '' },
  'sailor-shirt': { slot: 'top', name: 'sailor shirt', grade: 'Uncommon', effect: '' },
  'work-apron': { slot: 'top', name: 'work apron', grade: 'Uncommon', effect: '' },
  'knit-sweater': { slot: 'top', name: 'knit sweater', grade: 'Uncommon', effect: '' },
  'holiday-shirt': { slot: 'top', name: 'holiday shirt', grade: 'Uncommon', effect: '' },
  'dojo-jacket': { slot: 'top', name: 'dojo jacket', grade: 'Uncommon', effect: '' },
  'puffy-vest': { slot: 'top', name: 'puffy vest', grade: 'Rare', effect: '' },
  'leather-jacket': { slot: 'top', name: 'leather jacket', grade: 'Rare', effect: '' },
  raincoat: { slot: 'top', name: 'raincoat', grade: 'Rare', effect: '' },
  'chainmail-shirt': { slot: 'top', name: 'chainmail shirt', grade: 'Rare', effect: '' },
  'pirate-coat': { slot: 'top', name: 'pirate coat', grade: 'Rare', effect: '' },
  'long-coat': { slot: 'top', name: 'brass-buttoned coat', grade: 'Epic', effect: '' },
  'knights-plate': { slot: 'top', name: "knight's plate", grade: 'Epic', effect: '' },
  'royal-robe': { slot: 'top', name: 'royal robe', grade: 'Epic', effect: '' },
  'storm-coat': { slot: 'top', name: 'storm coat', grade: 'Legendary', effect: '' },
  'dragon-scale-mail': { slot: 'top', name: 'dragon scale mail', grade: 'Legendary', effect: '' },
} as const satisfies Record<string, ItemInfo>;

export type ItemId = keyof typeof ITEMS;
export interface Item extends ItemInfo { id: ItemId }

export const item = (id: ItemId): Item => ({ id, ...ITEMS[id] });

/** What someone is wearing. An empty slot shows their own plain clothes. */
export type Gear = Record<Slot, ItemId | null>;
export const noGear = (): Gear => ({ hat: null, top: null, legs: null, feet: null, back: null, held: null });
