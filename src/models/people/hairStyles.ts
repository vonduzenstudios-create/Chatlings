/**
 * Hair style ids, for giving newborns a look. No three.js in here.
 * The shapes are in hair.ts.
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
