import type { Appearance } from '../../shared';
import { hash, rng } from '../kit/rng';

/**
 * Everything a character's look can be made of. No three.js in here.
 * Every option goes with every other one, and all of them are open to everybody.
 * The shapes are in hair.ts, body.ts and the shader in kit/material.ts. Add new options at the end of a list.
 */
export const HAIR_STYLES = [
  'short', 'crop', 'side-part', 'swept', 'spiky', 'curly', 'afro', 'bob', 'long', 'fringe', 'wavy',
  'ponytail', 'pigtails', 'bun', 'topknot', 'braids', 'mohawk', 'bald',
] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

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
export const FACES = ['oval', 'slim', 'wide'] as const;
export const EYE_SHAPES = ['bright', 'wide', 'sleepy', 'lashes', 'keen', 'wide-lashes', 'sleepy-lashes'] as const;
export const BEARD_STYLES = ['none', 'full', 'moustache', 'goatee', 'chops'] as const;
export const GLASSES_STYLES = ['none', 'round', 'red'] as const;

/** What each part of a look can be set to. */
export const LOOKS: Record<keyof Appearance, readonly string[]> = {
  body: Object.keys(BODIES), build: Object.keys(BUILDS), height: Object.keys(HEIGHTS),
  skin: SKIN_COLORS, face: FACES, eyes: EYE_SHAPES, beard: BEARD_STYLES, glasses: GLASSES_STYLES,
  hair: HAIR_STYLES, hairColor: [...HAIR_COLORS, ...DYED_HAIR_COLORS],
  topColor: SHIRT_COLORS, legsColor: TROUSER_COLORS,
};

export type Coloring = Pick<Appearance, 'skin' | 'hair' | 'hairColor' | 'topColor' | 'legsColor'>;

/** Gives someone a body and a face to go with their colours. The same colours always give the same ones. */
export function withFeatures(c: Coloring): Appearance {
  const r = rng(hash(`${c.skin}${c.hair}${c.hairColor}${c.topColor}${c.legsColor}`));
  return {
    ...c,
    face: r.pick(FACES), eyes: r.pick(EYE_SHAPES),
    beard: r.chance(0.24) ? r.pick(BEARD_STYLES.slice(1)) : 'none',
    glasses: r.chance(0.13) ? r.pick(GLASSES_STYLES.slice(1)) : 'none',
    build: r.chance(0.3) ? r.pick(['sturdy', 'round']) : r.pick(['slim', 'medium']),
    height: r.pick(LOOKS.height), body: r.pick(LOOKS.body),
  };
}
