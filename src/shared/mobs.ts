import type { Grade } from './items';
import type { Skill } from './people';

/**
 * Mobs: animals that people win over in the meadow. They live in orbs, out of everybody's way. Now and then their owner
 * lets one out, to help for half a minute with something it is good at, to charge at a giant beast, or to battle the mobs
 * of somebody they have a score to settle with. Mobs never fight people.
 */
export type MobKind = 'chicken' | 'rabbit' | 'duck' | 'sheep' | 'goat' | 'dog' | 'cat' | 'pig' | 'fox' | 'bear' | 'unicorn';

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
}

export const MOBS: Record<MobKind, MobInfo> = {
  chicken: { name: 'chicken', grade: 'Common', taming: 0, gift: { kind: 'teach', skills: ['Cooking'], share: 0.3 } },
  rabbit: { name: 'rabbit', grade: 'Common', taming: 10, gift: { kind: 'teach', skills: ['Woodcutting'], share: 0.3 } },
  duck: { name: 'duck', grade: 'Common', taming: 15, gift: { kind: 'teach', skills: ['Fishing'], share: 0.3 } },
  sheep: { name: 'sheep', grade: 'Uncommon', taming: 30, gift: { kind: 'teach', skills: ['Toughness'], share: 0.5 } },
  goat: { name: 'goat', grade: 'Uncommon', taming: 40, gift: { kind: 'teach', skills: ['Mining'], share: 0.5 } },
  dog: { name: 'dog', grade: 'Uncommon', taming: 60, gift: { kind: 'sniff', percent: 6 } },
  cat: { name: 'cat', grade: 'Uncommon', taming: 80, gift: { kind: 'teach', skills: ['Self-defense'], share: 0.5 } },
  pig: { name: 'pig', grade: 'Rare', taming: 150, gift: { kind: 'sniff', percent: 12 } },
  fox: { name: 'fox', grade: 'Rare', taming: 220, gift: { kind: 'dig', coins: 6 } },
  bear: { name: 'bear cub', grade: 'Epic', taming: 400, gift: { kind: 'teach', skills: ['Self-defense', 'Toughness'], share: 1 } },
  unicorn: { name: 'unicorn foal', grade: 'Legendary', taming: 700, gift: { kind: 'teach', skills: 'all', share: 1 } },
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
  chicken: { tough: 0.92, quick: 1.15, usual: { name: 'Peck', style: 'rush' }, special: { name: 'Egg toss', style: 'throw', color: 0xfff3d6 } },
  rabbit: { tough: 0.88, quick: 1.3, usual: { name: 'Thump', style: 'rush' }, special: { name: 'Flying kick', style: 'leap' } },
  duck: { tough: 1, quick: 1, usual: { name: 'Nip', style: 'rush' }, special: { name: 'Puddle splash', style: 'throw', color: 0x6fc3e8 } },
  sheep: { tough: 1.15, quick: 0.75, usual: { name: 'Butt', style: 'rush' }, special: { name: 'Woolly wallop', style: 'leap' } },
  goat: { tough: 1.05, quick: 0.95, usual: { name: 'Headbutt', style: 'rush' }, special: { name: 'Mountain charge', style: 'zigzag' } },
  dog: { tough: 1, quick: 1, usual: { name: 'Tail whack', style: 'rush' }, special: { name: 'Zoomies', style: 'zigzag' } },
  cat: { tough: 0.88, quick: 1.3, usual: { name: 'Swat', style: 'rush' }, special: { name: 'Pounce', style: 'leap' } },
  pig: { tough: 1.15, quick: 0.75, usual: { name: 'Barge', style: 'rush' }, special: { name: 'Mud pie', style: 'throw', color: 0x7a5236 } },
  fox: { tough: 0.9, quick: 1.25, usual: { name: 'Snap', style: 'rush' }, special: { name: 'Foxtrot', style: 'zigzag' } },
  bear: { tough: 1.12, quick: 0.8, usual: { name: 'Swipe', style: 'rush' }, special: { name: 'Belly flop', style: 'leap' } },
  unicorn: { tough: 1, quick: 1, usual: { name: 'Hoof kick', style: 'rush' }, special: { name: 'Rainbow blast', style: 'throw', color: 0xf29ac0 } },
};

/** One animal that somebody owns. Nobody has two of a kind. */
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
