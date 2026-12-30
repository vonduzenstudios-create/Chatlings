import * as THREE from 'three';
import type { BiomeId } from '../../shared';
import { noise, smooth } from '../sim/land';
import { biomeAt, CAMP, CELL, cornerX, cornerZ, CORNERS, GLADES, heights, HORNS, odd, rocks, SIDE, VOLCANO, WILDS, wildsShoreAt } from '../wilds/land';

/** The ground of the Wilds: the same squares that people walk on, each landscape in its own colours, which nobody would find at home. */

const C = (hex: string) => new THREE.Color(hex);
const set = (...hex: string[]) => hex.map(C);

interface Dress {
  /** The ground in three shades, the cliffs in layers, and the trodden floor of a glade. */
  ground: THREE.Color[]; layers: THREE.Color[]; glade: THREE.Color[];
  /** How much of it is grass, and how well snow stays on it. */
  lie: readonly [number, number];
}
const DRESS: Record<BiomeId, Dress> = {
  mumblewood: { ground: set('#3f8f6a', '#56a878', '#2f7560'), layers: set('#6b5f86', '#7c7097', '#5a5075', '#8d82a6'), glade: set('#7fc48a', '#96d79a', '#6bb27c'), lie: [0.7, 1.2] },
  brrrlands: { ground: set('#e4eff6', '#f6fafd', '#c9deee'), layers: set('#7f93a6', '#94a8ba', '#6c8195', '#a9bfd2'), glade: set('#bfe3f2', '#d6f0f9', '#a8d4e8'), lie: [0, 1] },
  grumble: { ground: set('#5b4a4c', '#6c5655', '#463a40'), layers: set('#3a3036', '#4b3d40', '#2c262c', '#5c4642'), glade: set('#8a6257', '#9c7163', '#75524b'), lie: [0, 0.22] },
  gloop: { ground: set('#6f8a3c', '#86a349', '#586f36'), layers: set('#6b6a58', '#7a7763', '#5b5b4d'), glade: set('#a3ad58', '#b5bd68', '#8f9a4c'), lie: [0.5, 1.1] },
  sizzle: { ground: set('#f0b873', '#f8cc8a', '#e2a35f'), layers: set('#c96a45', '#db8557', '#b2563a', '#e8a06e'), glade: set('#f9dca2', '#fde8b6', '#efca8b'), lie: [0, 0.7] },
  hollow: { ground: set('#7a6bb0', '#8f80c4', '#64589a'), layers: set('#4d4480', '#5d5494', '#3f386c', '#7467ab'), glade: set('#a99ad8', '#bcaee6', '#9586c6'), lie: [0.15, 0.9] },
};
/** The trails are a little lighter than the ground around them, so that they are easy to follow from the air. */
const TRAIL: Record<BiomeId, string> = { mumblewood: '#d2b277', brrrlands: '#a9c9dc', grumble: '#a98a74', gloop: '#c9b26c', sizzle: '#fbe3b0', hollow: '#cdbff2' };
export const trailColor = (x: number, z: number): string => (Math.hypot(x - CAMP.x, z - CAMP.z) < CAMP.r ? '#d2b277' : TRAIL[biomeAt(x, z)]);

const SAND = C('#ecd9a6'), WET_SAND = C('#cdb684'), BLACK_SAND = C('#5d555a'), PINK_SAND = C('#d9c3e0'), MUD = C('#4f4a30');
const LAVA = set('#ff8a2b', '#ffb43c', '#e2521c'), SNOW = C('#f3f7fa'), CAMP_FLOOR = set('#a9c878', '#bcd888', '#94b466'), GLINT = C('#9ff0ff'), SPORES = C('#9fe8c4');
const FIRE = { x: WILDS.x + VOLCANO.x, z: WILDS.z + VOLCANO.z };
/** Squares in one piece of ground, along each side. The renderer leaves out the pieces that nobody sees. */
const PIECE = 26;

export function wildsGround(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], color = new THREE.Color(), other = new THREE.Color();
  const shade = (to: THREE.Color, [a, b, c]: THREE.Color[], n: number) => to.copy(a).lerp(n > 0 ? b : c, Math.min(1, Math.abs(n) * 1.3));
  let grass = 0, holds = 1;
  const paint = (x: number, y: number, z: number, steep: number, rock: number) => {
    const n = noise(x * 0.83 + z * 0.31, z * 1.07 - x * 0.23), slow = noise(x * 0.14 + 9, z * 0.13), dx = x - WILDS.x, dz = z - WILDS.z, k = Math.hypot(dx, dz) / wildsShoreAt(Math.atan2(dx, dz));
    const biome = biomeAt(x + n * 5, z + slow * 5), dress = DRESS[biome], cliff = steep > 0.8 + n * 0.08;
    [grass, holds] = dress.lie;
    if (cliff) {
      const { layers } = dress, at = y / 2.1 + slow * 0.7 + 40;
      color.copy(layers[Math.floor(at) % layers.length]).lerp(layers[(Math.floor(at) + 1) % layers.length], 0.25 + n * 0.25);
      grass = 0;
      holds *= 0.3;
    } else shade(color, dress.ground, n * 0.7 + slow * 0.5);
    // Glimmers in the stone, and patches of spores under the mushrooms.
    if (biome === 'hollow' && n > 0.78) color.lerp(GLINT, 0.5);
    if (biome === 'mumblewood' && !cliff && n > 0.8) color.lerp(SPORES, 0.6);
    if (biome === 'grumble' && !cliff && n > 0.84) color.lerp(LAVA[2], 0.55);
    if (biome === 'brrrlands' && y > 26 && !(steep > 1.7)) color.lerp(SNOW, 0.8);
    const crater = Math.hypot(x - FIRE.x, z - FIRE.z);
    if (crater < VOLCANO.crater + 3) { shade(color, LAVA, n); grass = holds = 0; }
    if (HORNS.some((h) => Math.hypot(dx - h.x, dz - h.z) < h.r * 0.55) && steep < 1.9) color.lerp(SNOW, 0.7);
    // Trodden by hooves, claws and paws.
    for (const g of GLADES) {
      const d = Math.hypot(x - g.x, z - g.z);
      if (d > 22) continue;
      color.lerp(shade(other, DRESS[g.biome].glade, n + 0.3 * Math.sin(d * 1.1)), 1 - smooth(14.5, 19, d + n * 1.5));
      grass *= smooth(8, 18, d);
    }
    const camp = 1 - smooth(CAMP.r - 4, CAMP.r + 5, Math.hypot(x - CAMP.x, z - CAMP.z) + n * 3);
    if (camp) { color.lerp(shade(other, CAMP_FLOOR, n), camp); grass = Math.max(grass, camp * 0.9); }
    if (k < 0.84) { if (y < 0.4 && biome !== 'brrrlands') color.lerp(biome === 'sizzle' ? WET_SAND : MUD, smooth(0.4, -0.3, y) * 0.8); }
    else if (!cliff && rock < 6) {
      const beach = smooth(0.86, 0.9, k + n * 0.012), sand = biome === 'grumble' ? BLACK_SAND : biome === 'hollow' ? PINK_SAND : SAND;
      if (biome !== 'brrrlands') { color.lerp(sand, beach); grass *= 1 - beach; }
      color.lerp(biome === 'grumble' ? DRESS.grumble.layers[2] : WET_SAND, smooth(0.95, 0.985, k));
      holds *= 1 - smooth(0.95, 1, k);
    }
  };
  for (let pj = 0; pj < SIDE; pj += PIECE) for (let pi = 0; pi < SIDE; pi += PIECE) {
    const positions: number[] = [], colors: number[] = [], lies: number[] = [];
    const triangle = (...corners: [number, number][]) => {
      const p = corners.map(([i, j]) => [cornerX(i), heights[j * CORNERS + i], cornerZ(j)]), mid = (a: number) => (p[0][a] + p[1][a] + p[2][a]) / 3;
      if (Math.max(p[0][1], p[1][1], p[2][1]) < -5.5) return;
      const [a, b, c] = p, nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      paint(mid(0), mid(1), mid(2), Math.hypot(nx, nz) / (CELL * CELL), Math.min(...corners.map(([i, j]) => rocks[j * CORNERS + i])));
      for (const q of p) { positions.push(...q); colors.push(color.r, color.g, color.b); lies.push(grass, holds); }
    };
    for (let j = pj; j < Math.min(SIDE, pj + PIECE); j++) for (let i = pi; i < Math.min(SIDE, pi + PIECE); i++) {
      // The same diagonals as in wildsHeight.
      if (odd(i, j)) { triangle([i, j], [i, j + 1], [i + 1, j]); triangle([i + 1, j], [i, j + 1], [i + 1, j + 1]); }
      else { triangle([i, j], [i, j + 1], [i + 1, j + 1]); triangle([i, j], [i + 1, j + 1], [i + 1, j]); }
    }
    if (!positions.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('lie', new THREE.Float32BufferAttribute(lies, 2));
    g.computeVertexNormals();
    out.push(g);
  }
  return out;
}
