import type { Grade } from './items';
import type { Skill } from './people';

/** What a piece of country can be. Which one is where on the map is in src/engine/sim/landscapes.ts. */
export type Landscape = 'forest' | 'mountains' | 'snow' | 'redrock' | 'sand' | 'marsh' | 'moor' | 'fields' | 'meadow';

/**
 * Mobs: magic creatures that people meet out in wild country, on the mainland and on the islands. Each landscape has
 * kinds of its own. They live in orbs, out of everybody's way. Now and then their owner lets one out, to help for half a
 * minute with something it is good at, to charge at a giant beast, or to battle the mobs of somebody they have a score to
 * settle with. Mobs never fight people.
 */
export type BiomeId = 'mumblewood' | 'brrrlands' | 'grumble' | 'gloop' | 'sizzle' | 'hollow';
/** The landscapes that the creatures of each kind of country live in, wherever those are. */
export const LIVES_IN: Record<BiomeId, readonly Landscape[]> = {
  mumblewood: ['forest'], brrrlands: ['snow'], grumble: ['redrock'], gloop: ['marsh'], sizzle: ['sand'], hollow: ['mountains', 'moor'],
};
/** The same in words. Read after "in". */
export const BIOMES: Record<BiomeId, string> = {
  mumblewood: 'the forests', brrrlands: 'the snow', grumble: 'the red rocks', gloop: 'the marshes', sizzle: 'the dunes', hollow: 'the mountains',
};
export const BIOME_IDS = Object.keys(BIOMES) as BiomeId[];

export type MobKind =
  | 'sproutle' | 'capling' | 'thornbuck'
  | 'flurrit' | 'shiveryak' | 'grizzicle' | 'auroryx'
  | 'cinderpug' | 'kindlehen' | 'smeltusk' | 'toastwyrm'
  | 'croakle' | 'mudgeon' | 'murkmaw'
  | 'pricklet' | 'scootrich' | 'sphinxlet'
  | 'shardle' | 'boltbeard' | 'prismowl';

/** What one is good at, for as long as it is out of its orb. */
export type MobGift =
  /** Its owner learns some skills faster: 0.3 is three tenths. */
  | { kind: 'teach'; skills: readonly Skill[] | 'all'; share: number }
  /** Finds loot, this often in every hundred times that it is out. Goes along to any work. */
  | { kind: 'sniff'; percent: number }
  /** Digs up about this many coins each time. Goes along to any work. */
  | { kind: 'dig'; coins: number };

export interface MobInfo {
  /** Reads after "a" or "an". */
  name: string;
  grade: Grade;
  /** The Taming skill at which about half of them can be won over. */
  taming: number;
  gift: MobGift;
  /** Where it lives. */
  biome: BiomeId;
  /** The one line about it on the character page. */
  about: string;
}

export const MOBS: Record<MobKind, MobInfo> = {
  sproutle: { name: 'Sproutle', grade: 'Common', taming: 0, biome: 'mumblewood', gift: { kind: 'teach', skills: ['Woodcutting'], share: 0.3 }, about: 'Naps in the sun and wakes up a leaf taller.' },
  flurrit: { name: 'Flurrit', grade: 'Common', taming: 10, biome: 'brrrlands', gift: { kind: 'teach', skills: ['Self-defense'], share: 0.3 }, about: 'Ninety percent fluff. The rest is kicking.' },
  croakle: { name: 'Croakle', grade: 'Common', taming: 15, biome: 'gloop', gift: { kind: 'teach', skills: ['Fishing'], share: 0.3 }, about: 'Wears its lily pad to dinner, to bed and to work.' },
  cinderpug: { name: 'Cinderpug', grade: 'Common', taming: 20, biome: 'grumble', gift: { kind: 'teach', skills: ['Cooking'], share: 0.3 }, about: 'Sneezes sparks. Never says sorry.' },
  pricklet: { name: 'Pricklet', grade: 'Common', taming: 30, biome: 'sizzle', gift: { kind: 'teach', skills: ['Toughness'], share: 0.3 }, about: 'Loves hugs. Nobody else does, afterwards.' },
  shardle: { name: 'Shardle', grade: 'Common', taming: 40, biome: 'hollow', gift: { kind: 'teach', skills: ['Mining'], share: 0.3 }, about: 'Hums while it walks. The crystals on its back hum along.' },
  capling: { name: 'Capling', grade: 'Uncommon', taming: 60, biome: 'mumblewood', gift: { kind: 'teach', skills: ['Cooking'], share: 0.5 }, about: 'Mostly hat.' },
  mudgeon: { name: 'Mudgeon', grade: 'Uncommon', taming: 80, biome: 'gloop', gift: { kind: 'teach', skills: ['Fishing'], share: 0.5 }, about: 'Was in a bad mood before you got here, too.' },
  scootrich: { name: 'Scootrich', grade: 'Uncommon', taming: 95, biome: 'sizzle', gift: { kind: 'teach', skills: ['Self-defense'], share: 0.5 }, about: 'All legs, no brakes.' },
  kindlehen: { name: 'Kindlehen', grade: 'Uncommon', taming: 110, biome: 'grumble', gift: { kind: 'teach', skills: ['Smithing'], share: 0.5 }, about: 'Her eggs come hard-boiled.' },
  boltbeard: { name: 'Boltbeard', grade: 'Uncommon', taming: 125, biome: 'hollow', gift: { kind: 'sniff', percent: 6 }, about: 'Combs its beard with lightning.' },
  shiveryak: { name: 'Shiveryak', grade: 'Uncommon', taming: 140, biome: 'brrrlands', gift: { kind: 'teach', skills: ['Building'], share: 0.5 }, about: 'Has never once been warm and is fine with it.' },
  thornbuck: { name: 'Thornbuck', grade: 'Rare', taming: 180, biome: 'mumblewood', gift: { kind: 'teach', skills: ['Woodcutting', 'Building'], share: 0.75 }, about: 'Birds nest in its antlers and pay no rent.' },
  murkmaw: { name: 'Murkmaw', grade: 'Rare', taming: 220, biome: 'gloop', gift: { kind: 'sniff', percent: 12 }, about: 'If you can see the lantern, it can see you.' },
  sphinxlet: { name: 'Sphinxlet', grade: 'Rare', taming: 260, biome: 'sizzle', gift: { kind: 'dig', coins: 6 }, about: 'Asks riddles. Has forgotten the answers.' },
  smeltusk: { name: 'Smeltusk', grade: 'Rare', taming: 300, biome: 'grumble', gift: { kind: 'teach', skills: ['Smithing', 'Mining'], share: 0.75 }, about: 'Digs for ore and melts it down for a snack.' },
  grizzicle: { name: 'Grizzicle', grade: 'Epic', taming: 400, biome: 'brrrlands', gift: { kind: 'teach', skills: ['Self-defense', 'Toughness'], share: 1 }, about: 'Slept through the last ice age and would like another.' },
  prismowl: { name: 'Prismowl', grade: 'Epic', taming: 450, biome: 'hollow', gift: { kind: 'sniff', percent: 18 }, about: 'Turns its head all the way round, then keeps going.' },
  toastwyrm: { name: 'Toastwyrm', grade: 'Legendary', taming: 650, biome: 'grumble', gift: { kind: 'dig', coins: 20 }, about: 'A dragon, technically. Please do not tell it that it is small.' },
  auroryx: { name: 'Auroryx', grade: 'Legendary', taming: 750, biome: 'brrrlands', gift: { kind: 'teach', skills: 'all', share: 1 }, about: 'The northern lights are only following it around.' },
};
export const MOB_KINDS = Object.keys(MOBS) as MobKind[];
export const isMobKind = (kind: unknown): kind is MobKind => MOB_KINDS.includes(kind as MobKind);
/** How many looks a kind can have, at most. */
export const MOB_LOOKS = 12;

/** How hard one charges at the giant beast or at an arm of the kraken. It gets one charge in every such battle. */
export const MOB_BLOWS: Record<Grade, number> = { Common: 7, Uncommon: 9, Rare: 11, Epic: 14, Legendary: 18 };

/** How a mob goes about a move: straight at the other one, through the air, from side to side, or from where it stands. */
export type MoveStyle = 'rush' | 'leap' | 'zigzag' | 'throw';
export interface MobMove {
  name: string;
  style: MoveStyle;
  /** Of whatever it throws. */
  color?: number;
}

/** What a mob is like in a battle with another mob. Its grade counts as well: see src/engine/brawl/mobBattle.ts. */
export interface MobFighter {
  /** Health, next to others of its grade. */
  tough: number;
  /** Good for getting out of the way. */
  quick: number;
  /** What it mostly does. */
  usual: MobMove;
  /** Now and then it does this instead. It hits harder and misses more often. */
  special: MobMove;
}
export const MOB_FIGHTERS: Record<MobKind, MobFighter> = {
  sproutle: { tough: 1.02, quick: 0.98, usual: { name: 'Leaf slap', style: 'rush' }, special: { name: 'Acorn barrage', style: 'throw', color: 0x8a5a2f } },
  flurrit: { tough: 0.88, quick: 1.3, usual: { name: 'Thump', style: 'rush' }, special: { name: 'Snowflake kick', style: 'leap' } },
  croakle: { tough: 1, quick: 1, usual: { name: 'Tongue flick', style: 'rush' }, special: { name: 'Belly splash', style: 'leap' } },
  cinderpug: { tough: 1, quick: 1, usual: { name: 'Hot nip', style: 'rush' }, special: { name: 'Fire sneeze', style: 'throw', color: 0xff7a2a } },
  pricklet: { tough: 1.1, quick: 0.85, usual: { name: 'Free hug', style: 'rush' }, special: { name: 'Needle storm', style: 'throw', color: 0xf3ecc8 } },
  shardle: { tough: 1.18, quick: 0.72, usual: { name: 'Shell bump', style: 'rush' }, special: { name: 'Crystal roll', style: 'zigzag' } },
  capling: { tough: 1.05, quick: 0.95, usual: { name: 'Hat bash', style: 'rush' }, special: { name: 'Spore cloud', style: 'throw', color: 0xc79bf0 } },
  mudgeon: { tough: 1.18, quick: 0.72, usual: { name: 'Grumpy shove', style: 'rush' }, special: { name: 'Mud pie', style: 'throw', color: 0x7a5236 } },
  scootrich: { tough: 0.88, quick: 1.3, usual: { name: 'Big kick', style: 'rush' }, special: { name: 'Dust devil', style: 'zigzag' } },
  kindlehen: { tough: 0.92, quick: 1.15, usual: { name: 'Peck', style: 'rush' }, special: { name: 'Boiled egg', style: 'throw', color: 0xffb04a } },
  boltbeard: { tough: 1.02, quick: 0.98, usual: { name: 'Headbutt', style: 'rush' }, special: { name: 'Lightning dash', style: 'zigzag' } },
  shiveryak: { tough: 1.16, quick: 0.75, usual: { name: 'Cold shoulder', style: 'rush' }, special: { name: 'Avalanche', style: 'leap' } },
  thornbuck: { tough: 1, quick: 1, usual: { name: 'Antler toss', style: 'rush' }, special: { name: 'Bramble charge', style: 'zigzag' } },
  murkmaw: { tough: 1.08, quick: 0.88, usual: { name: 'Snap', style: 'rush' }, special: { name: 'Swamp gas', style: 'throw', color: 0x9adf4f } },
  sphinxlet: { tough: 0.88, quick: 1.3, usual: { name: 'Swat', style: 'rush' }, special: { name: 'Riddle pounce', style: 'leap' } },
  smeltusk: { tough: 1.14, quick: 0.78, usual: { name: 'Barge', style: 'rush' }, special: { name: 'Molten charge', style: 'zigzag' } },
  grizzicle: { tough: 1.12, quick: 0.8, usual: { name: 'Swipe', style: 'rush' }, special: { name: 'Glacier flop', style: 'leap' } },
  prismowl: { tough: 0.9, quick: 1.22, usual: { name: 'Talon rake', style: 'rush' }, special: { name: 'Prism beam', style: 'throw', color: 0x8fe8ff } },
  toastwyrm: { tough: 1.05, quick: 0.95, usual: { name: 'Tail smack', style: 'rush' }, special: { name: 'Toasty breath', style: 'throw', color: 0xff5a1f } },
  auroryx: { tough: 1, quick: 1, usual: { name: 'Hoof kick', style: 'rush' }, special: { name: 'Aurora blast', style: 'throw', color: 0x7af0c0 } },
};

/** One creature that somebody owns. Nobody has two of a kind. */
export interface Mob {
  kind: MobKind;
  name: string;
  /** Picks its coat. */
  look: number;
}

const list = (words: readonly string[]) => (words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** What it does for its owner at work, as a sentence. */
export function giftText({ gift }: MobInfo): string {
  switch (gift.kind) {
    case 'teach': return `While it is out, you learn ${gift.skills === 'all' ? 'any skill' : list(gift.skills)} ${gift.share === 1 ? 'twice as fast' : `${Math.round(gift.share * 100)}% faster`}`;
    case 'sniff': return `Comes along to any work and may sniff out loot, ${gift.percent} times in 100`;
    case 'dig': return `Comes along to any work and digs up about ${gift.coins} coins`;
  }
}
