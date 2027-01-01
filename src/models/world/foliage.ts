import { mix } from '../kit/paint';
import type { ModelId } from '../catalogue';

/** What leaves look like through the year. `year` runs from 0 to 4: spring, summer, fall, winter. `own` is a plant's own number from 0 to 1. */

const FALL = [0xe0782f, 0xd2502f, 0xe9a53a, 0xc23f35, 0xdc8f34, 0xb8652f];
const BLOSSOM = [0xf6b7cb, 0xf9cfdb, 0xf3a6bf];
const FRESH = 0x9ccc58;
const GOLD = [0xf0c23f, 0xe8b13a, 0xf5cf55];
const STRAW = 0xc4b073;

/** What dries up in fall but keeps its shape in winter. */
export const LOW: ReadonlySet<ModelId> = new Set<ModelId>(['grass_tuft', 'tall_grass', 'bush', 'gorse', 'hedgerow', 'heather']);

const ramp = (from: number, to: number, v: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/** Whether it is one of those that blossom in spring, before they turn green. */
export const blossoms = (id: ModelId, own: number) => id === 'tree_oak' && own < 0.38;

/** `color` is the plant's colour in summer. */
export function leafColor(id: ModelId, color: number, own: number, year: number): number {
  const pick = (list: number[]) => list[Math.floor(own * 97) % list.length];
  // Maples are red all year.
  if (id === 'tree_maple') return color;
  // Heather flowers all year.
  if (id === 'heather') return color;
  if (LOW.has(id)) {
    const dry = id === 'grass_tuft' || id === 'tall_grass' ? 0.85 : 0.45;
    if (year < 1) return mix(mix(color, STRAW, dry), mix(color, FRESH, 0.4 * (1 - ramp(0.7, 1, year))), ramp(0, 0.2, year));
    return mix(color, STRAW, dry * ramp(2.1 + own * 0.3, 2.7, year));
  }
  if (year < 1) {
    const young = mix(color, FRESH, 0.55 * (1 - ramp(0.6, 1, year)));
    return blossoms(id, own) ? mix(pick(BLOSSOM), young, ramp(0.5 + own * 0.5, 0.75 + own * 0.5, year)) : young;
  }
  return mix(color, pick(id === 'tree_birch' || id === 'tree_willow' || id === 'tree_poplar' ? GOLD : FALL), ramp(2 + own * 0.25, 2.18 + own * 0.3, year));
}

/** 0 in full leaf, 1 with none left. The first trees lose theirs late in fall, and all are green again early in spring. */
export function bareness(own: number, year: number): number {
  if (year < 1) return 1 - ramp(0.02 + own * 0.12, 0.14 + own * 0.14, year);
  return ramp(2.68 + own * 0.2, 2.82 + own * 0.2, year);
}
