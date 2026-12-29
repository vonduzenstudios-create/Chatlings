import type { Grade } from './items';
import type { Skill } from './people';

/** Animals that people win over in the meadow. Each follows its owner about and helps a little with one thing. */
export type PetKind = 'chicken' | 'rabbit' | 'duck' | 'sheep' | 'goat' | 'dog' | 'cat' | 'pig' | 'fox' | 'bear' | 'unicorn';

export type PetGift =
  /** They learn some skills faster: 0.1 is a tenth. */
  | { kind: 'teach'; skills: readonly Skill[] | 'all'; share: number }
  /** Finds loot while they work: 0.1 is about a tenth more than people find by themselves. */
  | { kind: 'sniff'; share: number }
  /** Digs up coins wherever they are busy, about this many a minute. */
  | { kind: 'dig'; coins: number }
  /** A rest does them good for longer: 0.5 is half as long again. */
  | { kind: 'rest'; share: number };

export interface PetInfo {
  /** Reads after "a" or "an". */
  name: string;
  grade: Grade;
  /** The Taming skill at which about half of them can be won over. */
  taming: number;
  gift: PetGift;
}

export const PETS: Record<PetKind, PetInfo> = {
  chicken: { name: 'chicken', grade: 'Common', taming: 0, gift: { kind: 'teach', skills: ['Cooking'], share: 0.05 } },
  rabbit: { name: 'rabbit', grade: 'Common', taming: 10, gift: { kind: 'teach', skills: ['Woodcutting'], share: 0.05 } },
  duck: { name: 'duck', grade: 'Common', taming: 15, gift: { kind: 'teach', skills: ['Fishing'], share: 0.05 } },
  sheep: { name: 'sheep', grade: 'Uncommon', taming: 30, gift: { kind: 'rest', share: 0.5 } },
  goat: { name: 'goat', grade: 'Uncommon', taming: 40, gift: { kind: 'teach', skills: ['Mining'], share: 0.08 } },
  dog: { name: 'dog', grade: 'Uncommon', taming: 60, gift: { kind: 'sniff', share: 0.15 } },
  cat: { name: 'cat', grade: 'Uncommon', taming: 80, gift: { kind: 'teach', skills: ['Stealth'], share: 0.08 } },
  pig: { name: 'pig', grade: 'Rare', taming: 150, gift: { kind: 'sniff', share: 0.3 } },
  fox: { name: 'fox', grade: 'Rare', taming: 220, gift: { kind: 'dig', coins: 2 } },
  bear: { name: 'bear cub', grade: 'Epic', taming: 400, gift: { kind: 'teach', skills: ['Self-defense', 'Weapons', 'Toughness'], share: 0.15 } },
  unicorn: { name: 'unicorn foal', grade: 'Legendary', taming: 700, gift: { kind: 'teach', skills: 'all', share: 0.12 } },
};
export const PET_KINDS = Object.keys(PETS) as PetKind[];
export const isPetKind = (kind: unknown): kind is PetKind => PET_KINDS.includes(kind as PetKind);
/** How many looks a kind can have, at most. */
export const PET_LOOKS = 12;

/** One animal that somebody owns. Nobody has two of a kind. */
export interface Pet {
  kind: PetKind;
  name: string;
  /** Picks its coat. */
  look: number;
}

const list = (words: readonly string[]) => (words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** What it does for its owner, as a sentence. */
export function giftText({ gift }: PetInfo): string {
  switch (gift.kind) {
    case 'teach': return `Learn ${gift.skills === 'all' ? 'every skill' : list(gift.skills)} ${Math.round(gift.share * 100)}% faster`;
    case 'sniff': return `Sniffs out about ${Math.round(gift.share * 100)}% more loot while you work`;
    case 'dig': return `Digs up about ${gift.coins} coins a minute while you are busy`;
    case 'rest': return `A rest lasts you ${Math.round(gift.share * 100)}% longer`;
  }
}
