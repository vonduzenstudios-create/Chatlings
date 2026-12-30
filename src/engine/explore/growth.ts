import { MODELS, type ModelId } from '../../models/catalogue';
import type { Placement } from '../../shared';
import type { BiomeId } from '../../shared/mobs';
import type { Bulk } from '../arena/island';
import { between, makeRng, pick, type Rng } from '../sim/rng';
import { continentOf, SITE, type Continent, type Site } from './continents';

/** What grows and stands on a new continent. It follows from the number of the continent, like everything else about it. */

type Sow = [model: ModelId, count: number, room: number, small: number, large: number];
/** For each region. */
const GROWS: Record<BiomeId, readonly Sow[]> = {
  mumblewood: [['giant_mushroom', 22, 3, 0.55, 1.8], ['tree_moonwood', 37, 2.4, 0.9, 1.6], ['tree_forest_oak', 24, 2.8, 0.9, 1.5], ['log_long', 7, 2, 0.9, 1.4], ['fern', 44, 0.8, 0.8, 1.6], ['flowers', 31, 0.3, 0.9, 1.5]],
  brrrlands: [['snow_fir', 68, 2.6, 0.7, 1.7], ['ice_spire', 16, 2.6, 0.4, 1.6], ['boulder', 9, 2.6, 0.5, 1]],
  grumble: [['ember_rock', 25, 2.8, 0.5, 1.9], ['burnt_tree', 41, 2.2, 0.8, 1.6], ['lava_pool', 8, 4.4, 0.6, 1.1]],
  gloop: [['mangrove', 26, 4, 0.7, 1.35], ['tree_dead', 19, 1.6, 0.9, 1.7], ['giant_mushroom', 15, 1.8, 0.25, 0.6], ['reeds', 44, 0.7, 0.9, 1.7], ['fern', 27, 0.8, 0.8, 1.3]],
  sizzle: [['cactus', 41, 2, 0.7, 1.7], ['red_rock', 18, 2.8, 0.4, 1.4], ['tree_palm', 15, 1.8, 0.9, 1.4], ['grass_tuft', 37, 0.4, 0.8, 1.5]],
  hollow: [['crystal_spire', 40, 2.2, 0.35, 2], ['boulder', 9, 2.6, 0.5, 1.1], ['tree_moonwood', 15, 2.4, 0.8, 1.2]],
};
/** Along the beach. */
const WASHED: Record<BiomeId, readonly ModelId[]> = {
  mumblewood: ['tree_palm', 'tree_moonwood'], brrrlands: ['ice_spire', 'boulder'], grumble: ['ember_rock', 'burnt_tree'], gloop: ['mangrove', 'reeds', 'tree_dead'], sizzle: ['tree_palm'], hollow: ['crystal_spire', 'tree_palm'],
};
/** Metres from a site within which its things grow. */
const REACH = 88;
/** Lower than this, nothing gets in the way of a camera. */
const HIGH = 1.6;

export interface Growth { placements: Placement[]; /** What a camera must not end up in. */ bulky: Bulk[] }

function* sow(land: Continent): Generator<void, Growth> {
  const r = makeRng(431 + land.id * 77), placements: Placement[] = [], bulky: Bulk[] = [], cells = new Map<string, { x: number; z: number; room: number }[]>();
  const BLOCK = 12, at = (x: number, z: number) => `${Math.floor(x / BLOCK)}/${Math.floor(z / BLOCK)}`;
  const free = (x: number, z: number, room: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (cells.get(at(x + i * BLOCK, z + j * BLOCK))?.some((t) => Math.hypot(t.x - x, t.z - z) < t.room + room)) return false;
    return true;
  };
  const steep = (x: number, z: number) => Math.hypot(land.heightAt(x + 2, z) - land.heightAt(x - 2, z), land.heightAt(x, z + 2) - land.heightAt(x, z - 2)) / 4;
  const stand = (model: ModelId, x: number, z: number, room: number, scale: number, yaw = r() * 7, sinks = 0.05) => {
    const key = at(x, z), y = land.heightAt(x, z) - sinks * scale, { w, d, h } = MODELS[model];
    cells.set(key, [...(cells.get(key) ?? []), { x, z, room }]);
    placements.push({ model, x, y, z, yaw, scale, seed: Math.floor(r() * 1e6) });
    if (h * scale > HIGH) bulky.push({ x, z, r: Math.min(w, d) * 0.32 * scale, top: y + h * scale, low: h * scale < 3 });
  };
  for (const { landmark: l } of land.sites) stand(l.model as ModelId, l.x, l.z, l.room, l.scale, l.yaw, 0.1);
  for (const site of land.sites) yield* region(land, site, r, free, steep, stand);
  for (let i = 0; i < 100; i++) {
    const a = (i / 100) * Math.PI * 2 + r() * 0.05, far = land.shoreAt(a) - between(r, 7, 16), x = land.x + Math.sin(a) * far, z = land.z + Math.cos(a) * far, y = land.heightAt(x, z);
    if (y > 0.1 && y < 3 && steep(x, z) < 0.5 && land.roomAt(x, z) > 3 && free(x, z, 2)) stand(pick(r, WASHED[land.siteOf(x, z)!.biome]), x, z, 2, between(r, 0.7, 1.35));
  }
  return { placements, bulky };
}

function* region(land: Continent, site: Site, r: Rng, free: (x: number, z: number, room: number) => boolean, steep: (x: number, z: number) => number, stand: (model: ModelId, x: number, z: number, room: number, scale: number) => void): Generator<void> {
  for (const [model, count, room, small, large] of GROWS[site.biome]) {
    for (let tries = 0, n = 0; tries < count * 16 && n < count; tries++) {
      const a = r() * Math.PI * 2, d = SITE.clear + r() ** 0.62 * (REACH - SITE.clear), x = site.x + Math.sin(a) * d, z = site.z + Math.cos(a) * d, scale = small + (large - small) * r() ** 1.6;
      if (land.off(x, z) > -10 || land.siteOf(x, z) !== site) continue;
      const y = land.heightAt(x, z), k = room * Math.max(0.6, scale), near = land.roomAt(x, z);
      // Thickest where people come by, so that they walk through a wood and not past one.
      if (y < (model === 'mangrove' || model === 'reeds' ? 0 : 0.6) || r() > Math.max(0.3, 1 - near / 40) || near < k + MODELS[model].w * scale * 0.18 || !free(x, z, k)) continue;
      if (steep(x, z) > (model === 'crystal_spire' || model === 'ice_spire' ? 1.1 : 0.7)) continue;
      stand(model, x, z, k, scale);
      n++;
    }
    yield;
  }
}

const grown = new Map<number, Growth>();
/** Everything on a continent, worked out a little at a time. */
export function* growthInSteps(id: number): Generator<void, Growth> {
  const done = grown.get(id);
  if (done) return done;
  const all = yield* sow(continentOf(id));
  grown.set(id, all);
  return all;
}
/** The same, if it is ready. */
export const growthOf = (id: number): Growth | null => grown.get(id) ?? null;
