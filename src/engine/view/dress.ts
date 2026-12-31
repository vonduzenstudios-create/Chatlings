import * as THREE from 'three';
import type { BiomeId } from '../../shared';

/** The colours of the ground in each landscape of a new continent, which nobody would find at home. */

const set = (...hex: string[]) => hex.map((h) => new THREE.Color(h));

export interface Dress {
  /** The ground in three shades, the cliffs in layers, and the trodden floor of a glade. */
  ground: THREE.Color[]; layers: THREE.Color[]; glade: THREE.Color[];
  /** How much of it is grass, and how well snow stays on it. */
  lie: readonly [number, number];
}
export const DRESS: Record<BiomeId, Dress> = {
  mumblewood: { ground: set('#3f8f6a', '#56a878', '#2f7560'), layers: set('#6b5f86', '#7c7097', '#5a5075', '#8d82a6'), glade: set('#7fc48a', '#96d79a', '#6bb27c'), lie: [0.7, 1.2] },
  brrrlands: { ground: set('#e4eff6', '#f6fafd', '#c9deee'), layers: set('#7f93a6', '#94a8ba', '#6c8195', '#a9bfd2'), glade: set('#bfe3f2', '#d6f0f9', '#a8d4e8'), lie: [0, 1] },
  grumble: { ground: set('#5b4a4c', '#6c5655', '#463a40'), layers: set('#3a3036', '#4b3d40', '#2c262c', '#5c4642'), glade: set('#8a6257', '#9c7163', '#75524b'), lie: [0, 0.22] },
  gloop: { ground: set('#6f8a3c', '#86a349', '#586f36'), layers: set('#6b6a58', '#7a7763', '#5b5b4d'), glade: set('#a3ad58', '#b5bd68', '#8f9a4c'), lie: [0.5, 1.1] },
  sizzle: { ground: set('#f0b873', '#f8cc8a', '#e2a35f'), layers: set('#c96a45', '#db8557', '#b2563a', '#e8a06e'), glade: set('#f9dca2', '#fde8b6', '#efca8b'), lie: [0, 0.7] },
  hollow: { ground: set('#7a6bb0', '#8f80c4', '#64589a'), layers: set('#4d4480', '#5d5494', '#3f386c', '#7467ab'), glade: set('#a99ad8', '#bcaee6', '#9586c6'), lie: [0.15, 0.9] },
};
