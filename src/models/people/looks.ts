import type { Appearance } from '../../shared';
import { hash, rng } from '../kit/rng';

/**
 * Everything a character's look can be made of. No three.js in here.
 * Every option goes with every other one, and all of them are open to everybody.
 * The shapes are in fine/ and the shader in kit/material.ts. Add new options at the end of a list.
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

/** How shoulders, waist and hips compare: -1 is narrow shoulders and wide hips, 1 is the other way round. */
export const BODIES = { curvy: -1, straight: 0, broad: 1 } as const;
/** How wide the body is. */
export const BUILDS = { slim: 0.92, medium: 1, sturdy: 1.12, round: 1.27 } as const;
/** Times the usual 1.7 metres. */
export const HEIGHTS = { small: 0.92, short: 0.96, average: 1, tall: 1.04, towering: 1.08 } as const;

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
    build: r.chance(0.3) ? r.pick(['sturdy', 'round']) : r.pick(['slim', 'medium']),
    height: r.pick(LOOKS.height), body: r.pick(LOOKS.body),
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
