import type { Appearance } from '../../shared';
import { hash, rng } from '../kit/rng';

/**
 * Everything a character's look can be made of. No three.js in here.
 * Every option goes with every other one, and all of them are open to everybody.
 * The shapes are in fine/ and the shader in kit/material.ts. Players see the options in this order.
 */
/** Each is a whole head: a face with its own hair, eyes, nose, beard and glasses. The shapes are in fine/heads.ts. */
export const HEADS = ['quiff', 'bun', 'beard', 'curls', 'tail', 'moustache', 'bob', 'flat'] as const;
export type HeadId = (typeof HEADS)[number];
/** Natural colours first, then a few dyed ones. Pick dyed ones rarely. */
export const HAIR_COLORS = ['#2b2024', '#4a2f22', '#6f4427', '#96602f', '#c08a45', '#e2bd72', '#a5442a', '#8f8d8c', '#d9d5cc'] as const;
export const DYED_HAIR_COLORS = ['#e5688f', '#4d8fd1', '#57a877', '#8a63c4'] as const;
export const SKIN_COLORS = ['#f6d3b3', '#efbf98', '#dca679', '#c68a5c', '#a56b43', '#80502f', '#5d3823'] as const;
export const SHIRT_COLORS = ['#d9583f', '#e8a13a', '#5a9c5c', '#3f8fa8', '#4a6fb5', '#8a63b0', '#d9779a', '#efe6d2', '#5b6470', '#a7c957'] as const;
export const TROUSER_COLORS = ['#3c4a63', '#5b4636', '#4d5459', '#7a6a4a', '#31425a', '#6b4b57', '#8a7b66', '#3f5a4c'] as const;

/**
 * The three parts of a body. Each is a list of multiples of the ordinary body, see physique.ts, and what isn't listed is 1
 * (or 0 for belly and rear). All heights, builds and shapes go together, and the ends are meant to be funny.
 */
type Size = Partial<Record<'legs' | 'upper' | 'head' | 'foot' | 'arm' | 'leg' | 'shoulder' | 'waist' | 'hip' | 'belly' | 'rear', number>>;
const sizes = <T extends Record<string, unknown>>(t: T) => t;

/** Where somebody is wide and where they are narrow. */
export const BODIES: Record<'curvy' | 'straight' | 'broad' | 'pot-belly' | 'pear' | 'gorilla' | 'all-legs' | 'no-legs', Size> = {
  curvy: { shoulder: 0.88, waist: 0.88, hip: 1.25, leg: 1.06, rear: 0.12 },
  straight: {},
  broad: { shoulder: 1.22, hip: 0.95, arm: 1.1 },
  'pot-belly': { shoulder: 0.9, waist: 1.2, hip: 0.95, belly: 0.75, arm: 0.85, leg: 0.8 },
  pear: { shoulder: 0.84, waist: 1.02, hip: 1.28, leg: 1.22, rear: 0.22, arm: 0.9, head: 0.97 },
  gorilla: { legs: 0.72, upper: 1.16, shoulder: 1.75, waist: 1.2, hip: 0.86, arm: 1.75, leg: 0.8, head: 0.9 },
  'all-legs': { legs: 1.42, upper: 0.86, shoulder: 0.9, waist: 0.88, hip: 0.92, leg: 0.96, arm: 0.94 },
  'no-legs': { legs: 0.5, upper: 1.2, shoulder: 1.1, waist: 1.12, hip: 1.1 },
};
/** How much of somebody there is. */
export const BUILDS = sizes({
  skinny: { shoulder: 0.66, waist: 0.52, hip: 0.6, arm: 0.56, leg: 0.52, belly: 0, rear: 0 },
  slim: { shoulder: 0.88, waist: 0.84, hip: 0.88, arm: 0.86, leg: 0.86, belly: 0, rear: 0 },
  medium: { shoulder: 1, waist: 1, hip: 1, arm: 1, leg: 1, belly: 0, rear: 0 },
  sturdy: { shoulder: 1.14, waist: 1.16, hip: 1.12, arm: 1.16, leg: 1.12, belly: 0.05, rear: 0 },
  round: { shoulder: 1.2, waist: 1.42, hip: 1.32, arm: 1.22, leg: 1.22, belly: 0.3, rear: 0.1 },
  enormous: { shoulder: 1.42, waist: 2.25, hip: 1.85, arm: 1.5, leg: 1.55, belly: 0.55, rear: 0.3 },
});
/** Short people have short legs and a large head; tall ones are mostly legs. An ordinary person is 1.7 metres tall. */
export const HEIGHTS = sizes({
  tiny: { legs: 0.45, upper: 0.68, head: 0.92, wide: 0.74, foot: 0.74 },
  small: { legs: 0.68, upper: 0.84, head: 0.96, wide: 0.9, foot: 0.88 },
  short: { legs: 0.86, upper: 0.93, head: 0.98, wide: 0.96, foot: 0.95 },
  average: { legs: 1, upper: 1, head: 1, wide: 1, foot: 1 },
  tall: { legs: 1.16, upper: 1.05, head: 1, wide: 1.02, foot: 1.04 },
  towering: { legs: 1.42, upper: 1.13, head: 1, wide: 1.05, foot: 1.12 },
  giant: { legs: 1.7, upper: 1.24, head: 1.03, wide: 1.15, foot: 1.26 },
});

/** What each part of a look can be set to. */
export const LOOKS: Record<keyof Appearance, readonly string[]> = {
  body: Object.keys(BODIES), build: Object.keys(BUILDS), height: Object.keys(HEIGHTS),
  head: HEADS, skin: SKIN_COLORS, hairColor: [...HAIR_COLORS, ...DYED_HAIR_COLORS],
  topColor: SHIRT_COLORS, legsColor: TROUSER_COLORS,
};

export type Coloring = Pick<Appearance, 'skin' | 'hairColor' | 'topColor' | 'legsColor'> & { head?: string };

/** Gives someone a body and a head to go with their colours. The same colours always give the same ones. */
export function withFeatures(c: Coloring): Appearance {
  const r = rng(hash(`${c.skin}${c.hairColor}${c.topColor}${c.legsColor}`));
  return {
    skin: c.skin, hairColor: c.hairColor, topColor: c.topColor, legsColor: c.legsColor,
    head: c.head && (HEADS as readonly string[]).includes(c.head) ? c.head : r.pick(HEADS),
    // Plenty of the funny ones, and enough ordinary people between them to make them stand out.
    build: r.chance(0.3) ? r.pick(['skinny', 'enormous']) : r.pick(['slim', 'medium', 'medium', 'sturdy', 'round']),
    height: r.chance(0.3) ? r.pick(['tiny', 'giant']) : r.pick(['small', 'short', 'average', 'average', 'tall', 'towering']),
    body: r.chance(0.35) ? r.pick(['pot-belly', 'pear', 'gorilla', 'all-legs', 'no-legs']) : r.pick(['curvy', 'straight', 'straight', 'broad']),
  };
}

/** The head that comes closest to a look from before there were whole heads, when hair and beards were chosen by themselves. */
export function headLike(old: { hair?: string; beard?: string; glasses?: string }): HeadId {
  const { hair = '', beard = 'none' } = old;
  if (beard === 'moustache') return 'moustache';
  if (hair === 'bald' || beard === 'full' || beard === 'chops') return 'beard';
  if (beard === 'goatee' || hair === 'crop' || hair === 'mohawk') return 'flat';
  if (hair === 'afro' || hair === 'curly') return 'curls';
  if (hair === 'bun' || hair === 'topknot') return 'bun';
  if (['ponytail', 'pigtails', 'braids', 'long', 'wavy'].includes(hair)) return 'tail';
  if (hair === 'bob' || hair === 'fringe') return 'bob';
  return 'quiff';
}
