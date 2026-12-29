import type { Grade } from './items';
import type { Skill } from './people';

/**
 * Mobs: animals that people win over in the meadow. They live in orbs, out of everybody's way. Now and then their owner
 * lets one out, to help for half a minute with something it is good at, or to charge at somebody in a battle.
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

/** What a charge takes from somebody's health, out of 100. A mob gets one charge in every battle. */
export const MOB_BLOWS: Record<Grade, number> = { Common: 7, Uncommon: 9, Rare: 11, Epic: 14, Legendary: 18 };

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
