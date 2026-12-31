import * as THREE from 'three';
import { regionsAt, type RegionId } from '../sim/country';
import { offCoast, sandAt, SHORE_Z } from '../sim/coast';
import { lerp, noise, smooth } from '../sim/bareLand';

/** What the ground is made of, and its colours. The page and the worker that builds the mainland both use it. */

const C = (hex: string) => new THREE.Color(hex);
const set = (...hex: string[]) => hex.map(C);

/** What the ground is made of, for how it looks from close by. `ground` is grass, or sand where `lie` says that there is no grass. */
/** `crag`, `strata` and `ash` are ground with rock in its own colours: in broken blocks, in level layers, and in blocks out of cinders. */
export const MADE = { ground: 0, rock: 1, plain: 2, asphalt: 3, chalk: 4, stone: 5, slabs: 6, flags: 7, setts: 8, soil: 9, wood: 10, sand: 11, lawn: 12, crag: 13, strata: 14, ash: 15 } as const;

export const GRASSES = set('#7fb25f', '#93c06c', '#6fa557');
export const SAND = C('#ecd9a6'), WET_SAND = C('#cdb684'), SNOW_CAP = C('#f1f5f8');
const HILLSIDE = C('#5f9358');
/** Grass holds snow best. */
const GRASS_HOLDS = 1.35;

/** The ground of each landscape in three shades, how much of it is grass, and how early its slopes turn to rock. */
export interface Dress { shades: THREE.Color[]; grass: number; crags: number; made: number }
const DRESS: Record<RegionId, Dress> = {
  meadow: { shades: GRASSES, grass: 1, crags: 0, made: MADE.ground },
  forest: { shades: set('#4f7f43', '#5e8e4c', '#406d39'), grass: 1, crags: 0, made: MADE.ground },
  fields: { shades: set('#8db45c', '#a0c069', '#7da552'), grass: 1, crags: 0, made: MADE.ground },
  redrock: { shades: set('#d8925c', '#e4a872', '#c67c4c'), grass: 0.06, crags: 0.12, made: MADE.strata },
  steppe: { shades: set('#bdb068', '#cdc07a', '#a59c58'), grass: 0.8, crags: 0.05, made: MADE.ground },
  snow: { shades: set('#eef4f9', '#f8fbfd', '#dce8f1'), grass: 0, crags: 0.02, made: MADE.ground },
  pines: { shades: set('#4a7650', '#598459', '#3d6645'), grass: 0.95, crags: 0.08, made: MADE.ground },
  pastures: { shades: set('#8cc565', '#a0d174', '#7ab657'), grass: 1, crags: 0, made: MADE.ground },
  birches: { shades: set('#7eb358', '#97c56b', '#6ba24c'), grass: 1, crags: 0, made: MADE.ground },
  moor: { shades: set('#8d7690', '#76804f', '#a08a58'), grass: 0.7, crags: 0.12, made: MADE.ground },
  dunes: { shades: set('#ecd9a6', '#f4e4b8', '#dcc48c'), grass: 0, crags: -0.6, made: MADE.ground },
  marsh: { shades: set('#61874f', '#76904f', '#6a6a42'), grass: 0.85, crags: 0, made: MADE.ground },
  storm: { shades: set('#7c9468', '#8d9f78', '#6a8260'), grass: 0.9, crags: 0.16, made: MADE.ground },
  mountains: { shades: set('#83a566', '#97b278', '#6f9257'), grass: 0.95, crags: 0.14, made: MADE.ground },
};
export interface Lay { grass: number; crags: number; made: number; /** How much of it is crops, snow, and mountain. */ crops: number; white: number; high: number; red: number }
const lay: Lay = { grass: 1, crags: 0, made: MADE.ground, crops: 0, white: 0, high: 0, red: 0 }, one = new THREE.Color();
/** What the landscape here is like. Puts its colour, without beach or rock, in `to`. The answer is only good until the next question. */
export function landscape(to: THREE.Color, x: number, z: number): Lay {
  const n = noise(x * 2.1, z * 2.1), slow = noise(x * 0.11 + 5, z * 0.13), v = Math.max(-1, Math.min(1, n * 0.6 + slow * 0.6));
  let grass = 0, crags = 0, most = 0, r = 0, g = 0, b = 0;
  lay.crops = lay.white = lay.high = lay.red = 0;
  for (const [id, share] of regionsAt(x, z)) {
    const d = DRESS[id];
    one.copy(d.shades[0]).lerp(v > 0 ? d.shades[1] : d.shades[2], Math.abs(v));
    r += one.r * share; g += one.g * share; b += one.b * share;
    grass += d.grass * share;
    crags += d.crags * share;
    if (share > most) { most = share; lay.made = d.made; }
    if (id === 'fields') lay.crops += share;
    if (id === 'snow') lay.white += share;
    if (id === 'redrock') lay.red += share;
    if (id === 'snow' || id === 'mountains' || id === 'storm') lay.high += share;
  }
  to.setRGB(r, g, b);
  lay.grass = grass;
  lay.crags = crags;
  return lay;
}

/** The colour of ordinary land: grass, darker up on the hills, and sand by the sea. */
export function meadow(to: THREE.Color, x: number, z: number, h: number): THREE.Color {
  const off = offCoast(x, z), down = SHORE_Z + off, sand = off > -14 ? sandAt(x, z) : 0, { grass, crops } = landscape(to, x, z);
  return to.lerp(HILLSIDE, 0.5 * smooth(8, 40, h) * grass * (1 - crops)).lerp(SAND, smooth(43, 46, down + noise(x * 5, 0) * 1.2) * sand).lerp(WET_SAND, smooth(SHORE_Z - 2.2, SHORE_Z, down) * sand);
}

/** How much of the ground is grass, and how well snow stays on it. */
export const lie = (sand: number, wet: number, grass = 1) => [(1 - sand) * grass, lerp(GRASS_HOLDS, 1, sand) * (1 - wet)] as const;
