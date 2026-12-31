import type { ModelId } from '../../models/catalogue';
import { MODELS } from '../../models/catalogue';
import { TRACKS } from '../coach/express';
import { noise, smooth } from '../sim/bareLand';
import { offCoast, sandAt } from '../sim/coast';
import { openAt, regionsAt, rolling, SETTLEMENTS, type RegionId } from '../sim/country';
import { roadAt, ROADSIDE } from '../sim/countryRoads';
import { groundHeight } from '../sim/land';
import { RAIL } from '../sim/rail';
import { makeRng } from '../sim/rng';
import { TILE_WIDE } from './groundTile';

/**
 * The woods and everything else that grows wild out in the country. Tens of thousands of trees, so they are no part of the town plan:
 * nobody bumps into them, and the simulation knows nothing of them. They are made with the ground they stand on.
 */

/** Plants come in groves: squares with everything in them, so that whole groves can be left out of a picture. */
export const GROVE = 128;

export interface Kind { model: ModelId; /** Its usual size, and how much that varies. */ scale: number; vary: number; /** Metres from its middle that it keeps for itself. */ room: number; tall: boolean }
const tall = (model: ModelId, scale: number, vary = 0.35, room = 2.6): Kind => ({ model, scale, vary, room, tall: true });
const low = (model: ModelId, scale = 1, vary = 0.5, room = 1): Kind => ({ model, scale, vary, room, tall: false });
export const KINDS = {
  oak: tall('tree_forest_oak', 1.25), pine: tall('tree_tall_pine', 1.5, 0.7, 2.2), birch: tall('tree_birch', 1.3, 0.5, 2), maple: tall('tree_maple', 1.3), fir: tall('snow_fir', 1.2, 0.7, 2.3), smallOak: tall('tree_oak', 2, 0.9, 2), smallPine: tall('tree_pine', 2, 1.1, 1.7),
  yew: tall('tree_yew', 0.9), dead: tall('tree_dead', 1.6, 0.8, 1.4), palm: tall('tree_palm', 1.25, 0.4, 1.8), mangrove: tall('mangrove', 0.9, 0.3, 3), cactus: tall('cactus', 1.1, 0.7, 1.2),
  bush: low('bush', 1.3, 0.9), fern: low('fern', 0.8), flowers: low('flowers', 1.2), tuft: low('grass_tuft', 1.6), rock: low('rock', 1.4, 1.2), boulder: low('boulder', 1.1, 0.9, 2.4), red: low('red_rock', 1, 0.9, 2.6), reeds: low('reeds', 1.2), stump: low('stump', 1.2),
} as const;
type KindId = keyof typeof KINDS;
export const KIND_LIST = Object.values(KINDS) as readonly Kind[];
const NUMBER = Object.fromEntries((Object.keys(KINDS) as KindId[]).map((id, i) => [id, i])) as Record<KindId, number>;

/** What grows in a landscape: how thick its woods are, how much of it they cover, and what stands in them and between them. */
interface Growth { /** Trees to a hectare in a wood. */ thick: number; /** What share is woods, from 0 to 1. */ woods: number; trees: readonly (readonly [KindId, number])[]; /** Things to a hectare out in the open. */ open: number; between: readonly (readonly [KindId, number])[] }
const GROWTH: Record<RegionId, Growth> = {
  forest: { thick: 95, woods: 0.86, trees: [['oak', 5], ['smallOak', 2], ['birch', 1], ['maple', 0.7], ['pine', 1.5], ['yew', 0.5]], open: 42, between: [['bush', 3], ['fern', 5], ['flowers', 2], ['stump', 1], ['smallOak', 0.6]] },
  fields: { thick: 0, woods: 0, trees: [['smallOak', 1]], open: 0, between: [['smallOak', 1]] },
  redrock: { thick: 0, woods: 0, trees: [['cactus', 1]], open: 9, between: [['cactus', 5], ['red', 2.5], ['tuft', 3], ['dead', 0.7], ['bush', 1]] },
  steppe: { thick: 20, woods: 0.1, trees: [['smallOak', 2], ['dead', 1]], open: 13, between: [['tuft', 7], ['bush', 2], ['rock', 1], ['dead', 0.3], ['smallOak', 0.4]] },
  snow: { thick: 55, woods: 0.3, trees: [['fir', 1]], open: 5, between: [['fir', 3], ['rock', 2], ['boulder', 1]] },
  pines: { thick: 110, woods: 0.8, trees: [['pine', 5], ['smallPine', 2.5], ['fir', 0.5]], open: 30, between: [['smallPine', 1.5], ['rock', 2], ['fern', 4], ['stump', 1]] },
  pastures: { thick: 40, woods: 0.13, trees: [['oak', 1], ['smallOak', 2]], open: 9, between: [['flowers', 6], ['tuft', 2], ['smallOak', 1], ['rock', 0.7]] },
  birches: { thick: 80, woods: 0.6, trees: [['birch', 8], ['maple', 0.5], ['smallPine', 0.6]], open: 15, between: [['birch', 1.5], ['bush', 2], ['flowers', 3], ['tuft', 1]] },
  moor: { thick: 16, woods: 0.08, trees: [['smallPine', 1], ['dead', 1]], open: 14, between: [['bush', 4], ['tuft', 4], ['rock', 2], ['boulder', 0.6], ['dead', 0.3]] },
  dunes: { thick: 22, woods: 0.07, trees: [['palm', 1]], open: 5, between: [['tuft', 5], ['cactus', 1], ['palm', 0.8], ['rock', 0.6]] },
  marsh: { thick: 34, woods: 0.42, trees: [['mangrove', 2], ['dead', 1.5], ['smallOak', 1]], open: 38, between: [['reeds', 7], ['tuft', 4], ['bush', 2], ['dead', 0.5]] },
  storm: { thick: 42, woods: 0.28, trees: [['smallPine', 3], ['pine', 1], ['dead', 0.6]], open: 13, between: [['rock', 3], ['boulder', 1.4], ['tuft', 2], ['smallPine', 1], ['dead', 0.5]] },
  mountains: { thick: 70, woods: 0.4, trees: [['pine', 2], ['smallPine', 3], ['fir', 0.6]], open: 11, between: [['smallPine', 2], ['rock', 3], ['boulder', 1.4]] },
  meadow: { thick: 60, woods: 0.24, trees: [['oak', 2], ['smallOak', 3], ['birch', 1], ['smallPine', 1]], open: 12, between: [['flowers', 4], ['bush', 2.5], ['smallOak', 1.6], ['tuft', 2], ['rock', 0.7]] },
};

/** Some of a list, each as often as its number says. */
function choose(list: readonly (readonly [KindId, number])[], luck: number): KindId {
  let left = luck * list.reduce((s, [, n]) => s + n, 0);
  for (const [id, n] of list) if ((left -= n) <= 0) return id;
  return list[0][0];
}

/** Numbers for each plant: its kind, where it stands, its heading and its size. */
export const PLANT = 6;
/** The plants of a tile, grove by grove. In each grove the tall ones come first. */
export interface Plants { data: Float32Array; /** For every grove: where its plants begin, how many there are, and how many of those are tall. */ groves: Uint32Array }

/** Circles that nothing may grow in: x, z and how wide they are, one after the other. */
export function gardener(taken: Float32Array) {
  const SQUARE = 16, near = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / SQUARE) * 65_536 + Math.floor(z / SQUARE);
  const keep = (x: number, z: number, room: number) => { const k = key(x, z), list = near.get(k); if (list) list.push(x, z, room); else near.set(k, [x, z, room]); };
  // What is wider than a square goes in all that it touches.
  const wide: [number, number, number][] = [];
  for (let k = 0; k < taken.length; k += 3) if (taken[k + 2] > 12) wide.push([taken[k], taken[k + 1], taken[k + 2]]); else keep(taken[k], taken[k + 1], taken[k + 2]);
  for (const line of TRACKS) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 4));
    for (let k = 0; k < n; k++) keep(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, 3);
  }
  const free = (x: number, z: number, room: number) => {
    if (roadAt(x, z, ROADSIDE + 1.5 + room) || RAIL.nearest(x, z, 4 + room)) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = near.get(key(x + i * SQUARE, z + j * SQUARE));
      if (list) for (let k = 0; k < list.length; k += 3) if ((list[k] - x) ** 2 + (list[k + 1] - z) ** 2 < (list[k + 2] + room) ** 2) return false;
    }
    return !wide.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < (r + room) ** 2);
  };

  return function plantsOn(i: number, j: number): Plants {
    const r = makeRng(i * 7919 + j * 104_729 + 5), side = TILE_WIDE / GROVE, all: number[] = [], groves: number[] = [];
    const steep = (x: number, z: number, y: number) => Math.hypot(groundHeight(x + 1.5, z) - y, groundHeight(x, z + 1.5) - y) / 1.5;
    for (let a = 0; a < side; a++) for (let b = 0; b < side; b++) {
      const x0 = i * TILE_WIDE + a * GROVE, z0 = j * TILE_WIDE + b * GROVE, talls: number[] = [], lows: number[] = [];
      // As many tries as the thickest wood needs. Most of them come to nothing.
      for (let k = 0; k < 230; k++) {
        const x = x0 + r() * GROVE, z = z0 + r() * GROVE, luck = r(), which = r(), size = r(), yaw = r() * Math.PI * 2, off = offCoast(x, z);
        if (off > -6) continue;
        const open = openAt(x, z);
        if (open < 0.35) continue;
        const [region] = regionsAt(x, z)[0], g = GROWTH[region];
        // Woods and clearings, in patches of all sizes, thinner towards the sea and round the places people go to.
        const patch = 0.5 + 0.55 * rolling(x, z, 170) + 0.25 * rolling(z + 90, x, 60), wood = smooth(-0.06, 0.06, patch - (1 - g.woods)) * smooth(0.35, 0.7, open) * smooth(-6, -30, off), HA = 140;
        let id: KindId | null = null;
        if (luck < (wood * g.thick) / HA) id = choose(g.trees, which);
        else if (1 - luck < g.open / HA) id = choose(g.between, which);
        // Trees stand in the hedges between the fields.
        else if (region === 'fields' && luck < 0.5 && inHedge(x, z)) id = luck < 0.2 ? 'smallOak' : 'bush';
        // Palms by the water in the hot south, reeds along quiet banks.
        if (off > -13 && sandAt(x, z) < 0.5 && luck > 0.72 && region !== 'snow' && region !== 'redrock') id = 'reeds';
        if (!id) continue;
        const kind = KINDS[id];
        if (region === 'fields' && !inHedge(x, z) && kind.tall) continue;
        if (!free(x, z, kind.room) || SETTLEMENTS.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 8 + kind.room)) continue;
        const y = groundHeight(x, z), slope = steep(x, z, y);
        if (y < 0.15 || slope > (kind.tall ? 0.75 : 1) || (kind.tall && y > 95 + 20 * noise(x, z))) continue;
        const scale = kind.scale * (1 - kind.vary / 2 + size * kind.vary);
        keep(x, z, kind.room * 0.8);
        (kind.tall ? talls : lows).push(NUMBER[id], x, y - 0.05 - slope * (MODELS[kind.model].w * scale * (kind.tall ? 0.05 : 0.2)), z, yaw, scale);
      }
      groves.push(all.length / PLANT, (talls.length + lows.length) / PLANT, talls.length / PLANT);
      all.push(...talls, ...lows);
    }
    return { data: new Float32Array(all), groves: new Uint32Array(groves) };
  };
}

/** The same fields as in the shader of the ground: see `farmland` in terrain.ts. */
function inHedge(x: number, z: number): boolean {
  const X = x + 500, Z = z + 500, u = 0.93 * X - 0.37 * Z + 9 * Math.sin(Z * 0.011), v = 0.37 * X + 0.93 * Z + 9 * Math.sin(X * 0.013);
  const strip = Math.floor(u / 118), y = v / 82 + 0.37 * strip + 0.2 * Math.sin(strip * 5), a = u / 118 - strip, b = y - Math.floor(y);
  return Math.min((0.5 - Math.abs(a - 0.5)) * 118, (0.5 - Math.abs(b - 0.5)) * 82) < 1.4;
}
