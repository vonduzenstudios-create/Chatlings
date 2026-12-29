import { GRADES, PET_KINDS, PETS, type Pet, type PetGift, type PetKind, type Skill } from '../../shared';
import type { Character } from '../sim/character';
import { pick, type Rng } from '../sim/rng';

/** Pets, once somebody has won them over: which one goes along, what it is called and how much it helps. */

const NAMES = [
  'Biscuit', 'Pickle', 'Waffles', 'Mochi', 'Turnip', 'Noodle', 'Peanut', 'Pudding', 'Clover', 'Button', 'Radish', 'Muffin', 'Dumpling', 'Pepper', 'Nugget', 'Sprout',
  'Mabel', 'Gus', 'Olive', 'Bean', 'Truffle', 'Moss', 'Bramble', 'Crumpet', 'Fig', 'Hazel', 'Juniper', 'Kevin', 'Marmalade', 'Nutmeg', 'Otto', 'Parsnip', 'Potato', 'Rhubarb',
  'Sir Fluffington', 'Tofu', 'Gravy', 'Barnaby', 'Duchess', 'Ziggy', 'Meatball', 'Princess', 'Professor', 'Steve', 'Sheriff', 'Wobbles', 'Captain', 'Doris', 'Banjo', 'Pumpkin',
];

export function newPet(r: Rng, kind: PetKind, look: number, others: readonly Pet[]): Pet {
  const free = NAMES.filter((n) => !others.some((p) => p.name === n));
  return { kind, look, name: pick(r, free) };
}

type Owner = Pick<Character, 'pets' | 'follower'>;

/** The one that goes along: the one their player chose, or else the latest of the best grade. */
export function petOf({ pets, follower }: Owner): Pet | null {
  if (follower === 'none') return null;
  const chosen = follower && pets.find((p) => p.kind === follower);
  if (chosen) return chosen;
  let best: Pet | null = null;
  for (const p of pets) if (!best || gradeOf(p.kind) >= gradeOf(best.kind)) best = p;
  return best;
}
/** 0 for Common up to 4 for Legendary. */
export const gradeOf = (kind: PetKind) => GRADES.indexOf(PETS[kind].grade);

export function giftOf<K extends PetGift['kind']>(c: Owner, kind: K): Extract<PetGift, { kind: K }> | null {
  if (!c.pets.length) return null;
  const pet = petOf(c), gift = pet && PETS[pet.kind].gift;
  return gift?.kind === kind ? (gift as Extract<PetGift, { kind: K }>) : null;
}

/** How many times as fast they learn something with their pet beside them. */
export function lessonsWith(c: Owner, skill: Skill): number {
  const gift = giftOf(c, 'teach');
  return gift && (gift.skills === 'all' || gift.skills.includes(skill)) ? 1 + gift.share : 1;
}

export const isPetKind = (kind: unknown): kind is PetKind => PET_KINDS.includes(kind as PetKind);
