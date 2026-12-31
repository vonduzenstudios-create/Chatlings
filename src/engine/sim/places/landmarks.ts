import type { Placement, Vec3 } from '../../../shared';
import { MODELS, type ModelId } from '../../../models/catalogue';
import { LINES_TO } from '../../coach/express';
import { bridgeAt } from '../../bridges/plan';
import type { Glade } from '../../wilds/land';
import { CELL, CHART } from '../coast';
import { openAt, regionOf, toFresh, toSea, type RegionId } from '../country';
import { roadAt, ROADS, ROADSIDE } from '../countryRoads';
import { groundHeight } from '../land';
import { inTown, settlementAt } from '../landscapes';
import { onPlot } from '../plots';
import { RAIL } from '../rail';
import { between, makeRng, pick, type Rng } from '../rng';

/**
 * What one comes across out in the country, between the towns: ruins, stone circles, camps, bones and stranger things. Nobody goes
 * there for anything. They stand beside the roads, near enough to be seen from them, and each kind only in landscapes where it belongs.
 * Where they stand finds itself, so they make room for whatever is built later.
 */

export interface Landmark extends Vec3 { id: LandmarkId; name: string; /** Metres from the middle to the edge, and up to the highest point. */ reach: number; top: number }

/** Builds one of them: everything is measured from its middle, and its front is towards +z, where the road is. */
interface Kit {
  r: Rng;
  put(model: ModelId, x: number, z: number, o?: { yaw?: number; scale?: number; sunk?: number }): void;
  /** The same thing several times, evenly round the middle, looking inwards. */
  ring(model: ModelId, many: number, radius: number, o?: { scale?: number; sunk?: number; gap?: number; out?: boolean }): void;
}
interface Kind { name: string; lands: readonly RegionId[]; reach: number; top: number; /** On the edge of a river or a lake. */ water?: true; build(kit: Kit): void }

const PASTURES: readonly RegionId[] = ['meadow', 'fields', 'moor', 'pastures'], WOODS: readonly RegionId[] = ['forest', 'pines', 'birches'], DRY: readonly RegionId[] = ['redrock', 'steppe', 'dunes'];

const KINDS = {
  stones: {
    name: 'The Grumpy Stones', lands: [...PASTURES, 'storm'], reach: 11, top: 5,
    build({ r, put, ring }) { ring('standing_stone', 7 + Math.floor(r() * 3), 8.5, { gap: 1 }); put('cairn', 0, 0); put('standing_stone', 0, 14, { yaw: 1.2, scale: 1.25 }); },
  },
  watchtower: {
    name: 'The Old Watchtower', lands: ['fields', 'birches', 'moor', 'steppe', 'meadow', 'storm'], reach: 12, top: 11,
    build({ put }) {
      put('wall_tower', -3, -3); put('ruin', 6, -4, { yaw: 0.5 }); put('town_wall', -8.4, -3, { yaw: 0.08, sunk: 1.6 }); put('town_wall', -3, 3.4, { yaw: Math.PI / 2 - 0.1, sunk: 2.3 });
      put('cathedral_rubble', 2, 4, { scale: 0.8 }); put('bush', -6, 2); put('tree_dead', 9, 4, { scale: 1.3 });
    },
  },
  chapel: {
    name: 'The Roofless Chapel', lands: ['birches', 'storm', 'forest', 'moor', 'meadow'], reach: 13, top: 10,
    build({ put }) {
      for (const z of [-7, 0]) { put('cathedral_arch_broken', -4.6, z, { yaw: Math.PI / 2 }); put('cathedral_pier', 4.6, z, { sunk: z ? 1 : 3 }); }
      put('cathedral_rubble', 4.5, -3.5); put('cathedral_pews', 0, -2, { scale: 0.7 }); put('tree_yew', 9, -8); put('jack_lantern', -1.5, 5); put('bench', 6, 6, { yaw: 0.3 });
    },
  },
  bones: {
    name: 'Big Dennis', lands: DRY, reach: 10, top: 9,
    build({ r, put }) { put('beast_bones', 0, 0, { yaw: 0.4, scale: 1.25 }); put('sign', 7, 6, { yaw: 0.2 }); for (const [x, z] of [[-8, 3], [-6, -7], [8, -5]]) put(r() < 0.6 ? 'cactus' : 'red_rock', x, z, { scale: between(r, 0.7, 1.1) }); },
  },
  arch: {
    name: 'The Needle’s Eye', lands: DRY, reach: 14, top: 14,
    build({ r, put }) { put('rock_arch', 0, 0, { yaw: between(r, -0.4, 0.4), scale: 1.05 }); put('red_rock', 11, 5, { scale: 0.9 }); put('red_rock', -12, 4, { scale: 1.2 }); put('cairn', 3, 9, { scale: 0.7 }); },
  },
  mushrooms: {
    name: 'The Mushroom Ring', lands: ['forest', 'pines', 'marsh'], reach: 11, top: 8,
    build({ r, put }) { for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5; put('giant_mushroom', Math.sin(a) * 8, Math.cos(a) * 8, { scale: between(r, 0.45, 0.95), yaw: r() * 6 }); } put('stump_big', 0, 0, { scale: 0.7 }); put('orb_lamp', 2.6, 2.4); },
  },
  hollow: {
    name: 'The Hollow Tree', lands: ['forest', 'birches', 'pines'], reach: 10, top: 9,
    build({ put }) { put('hollow_house', 0, -2); put('well', 6, 3); put('bench', -4.5, 4, { yaw: 0.4 }); put('log_pile', -7, -1, { yaw: 1.3 }); put('beehives', 7, -4); put('fern', -5, 7); put('fern', 3.5, 7); },
  },
  camp: {
    name: 'A trappers’ camp', lands: ['pines', 'mountains', 'pastures', 'meadow', 'birches', 'steppe'], reach: 8, top: 5,
    build({ r, put }) { put('campfire', 0, 0); for (const a of [0.7, 2.6, 4.7]) put('log', Math.sin(a) * 2.6, Math.cos(a) * 2.6, { yaw: a + Math.PI / 2 }); put('ranger_hut', -4, -4.6, { yaw: 0.5, scale: between(r, 0.75, 0.9) }); put('barrel', 4.2, 2.5); put('crate', 5.2, 1.2, { yaw: 0.4 }); put('log_pile', -6, 2.6, { yaw: 1.5 }); },
  },
  igloos: {
    name: 'The Cold Shoulder Inn', lands: ['snow'], reach: 11, top: 5,
    build({ put }) { put('igloo', -4, -3, { yaw: 0.6 }); put('igloo', 4.6, -4.4, { yaw: -0.5, scale: 0.8 }); put('ice_lamp', 0, 1); put('snowman', 3.4, 3, { yaw: 0.3 }); put('sign', 7, 5, { yaw: 0.2 }); put('snow_fir', -9, -7); put('ice_shards', 9, -8); },
  },
  snowmen: {
    name: 'The Snowmen’s Meeting', lands: ['snow'], reach: 9, top: 4,
    build({ r, put, ring }) { ring('snowman', 7, 5.5, { gap: 1 }); put('snowman', 0, -0.4, { yaw: 0, scale: 1.45 }); put('snow_fir', -8, -6, { scale: between(r, 0.7, 1) }); },
  },
  crystals: {
    name: 'The Humming Crystals', lands: ['mountains', 'storm', 'pines'], reach: 9, top: 9,
    build({ r, put }) { put('crystal_spire', 0, 0, { scale: 1.4 }); for (const [x, z] of [[4, 2], [-4.4, 1], [2, -5], [-3, -5.4]]) put('crystal_spire', x, z, { scale: between(r, 0.4, 0.85), yaw: r() * 6 }); put('ore_rock', 6, -2); put('rock', -6, 4, { scale: 1.3 }); },
  },
  struck: {
    name: 'Where the lightning struck', lands: ['storm', 'moor', 'steppe', 'forest'], reach: 10, top: 7,
    build({ r, put }) { for (let i = 0; i < 6; i++) { const a = i * 1.05, d = between(r, 4.5, 9); put('burnt_tree', Math.sin(a) * d, Math.cos(a) * d, { yaw: r() * 6, scale: between(r, 0.7, 1.15) }); } put('ember_rock', 0, 0, { scale: 0.9 }); put('log_long', 3, 3.4, { yaw: 0.8 }); },
  },
  shrine: {
    name: 'The Wayside Shrine', lands: ['meadow', 'mountains', 'pastures', 'birches', 'fields', 'marsh'], reach: 7, top: 7,
    build({ put }) { put('shrine', 0, -1.5); for (const s of [-1, 1]) { put('orb_lamp', s * 3.4, 2.4); put('tree_maple', s * 6.6, -4.4, { scale: 0.85 }); } put('bench', 4.8, 4.2, { yaw: -0.5 }); put('flowers', -2, 3); put('flowers', 2.2, 3.4); },
  },
  wreck: {
    name: 'The Lost Galleon', lands: ['dunes', 'marsh', 'steppe'], reach: 12, top: 12,
    build({ put }) { put('shipwreck', 0, 0, { yaw: 0.5, sunk: 0.7 }); put('chest', 7, 6, { yaw: 0.6 }); put('barrel', 8.6, 4.4); put('barrel', 6, 8); put('crate', -7, 7, { yaw: 0.3 }); },
  },
  head: {
    name: 'The Laughing Head', lands: ['steppe', 'moor', 'storm', 'redrock', 'meadow'], reach: 13, top: 14,
    build({ put }) { put('laughing_head', 0, 0, { scale: 0.7, sunk: 0.8 }); put('rock', 8, 5, { scale: 1.6 }); put('rock', -8, 3, { scale: 1.2 }); put('bush', 6, -6); put('sign', -7, 8, { yaw: -0.2 }); },
  },
  helmet: {
    name: 'The Giant’s Helmet', lands: ['moor', 'fields', 'pastures', 'steppe', 'redrock'], reach: 9, top: 6,
    build({ put }) { put('giant_helmet', 0, 0, { yaw: 0.6, sunk: 0.7 }); put('weapon_pile', 5.6, 3.2); put('banner', -5.5, 2, { yaw: 0.2 }); put('barricade', -4, 6, { yaw: 0.3 }); put('arena_urn', 6, -3); },
  },
  scarecrows: {
    name: 'The Scarecrows’ Tea Party', lands: ['fields', 'meadow'], reach: 8, top: 3,
    build({ put, ring }) { put('table', 0, 0, { scale: 1.3 }); ring('scarecrow', 6, 3.6, {}); for (const [x, z] of [[5.6, 3], [-6, 2], [-5, -4.6], [5, -5]]) put('pumpkin', x, z); for (const [x, z] of [[-7, 5], [7, 5.6]]) put('hay', x, z); },
  },
  elder: {
    name: 'The Great-Great-Grandfather', lands: ['meadow', 'fields', 'forest', 'birches', 'pastures'], reach: 12, top: 19,
    build({ put }) { put('tree_elder', 0, 0); for (const a of [0.5, 2.1, 3.7, 5.3]) put('bench', Math.sin(a) * 5.4, Math.cos(a) * 5.4, { yaw: a }); put('string_lights', 9, 5, { scale: 0.6 }); put('flowers', 6, 7); put('flowers', -7, 6); },
  },
  loggers: {
    name: 'The Woodcutters’ Clearing', lands: ['pines', 'forest', 'birches'], reach: 11, top: 5,
    build({ r, put }) { for (const [x, z] of [[-6, -4], [3, -7], [7, 1], [-2, 5]]) put('stump_big', x, z, { scale: between(r, 0.6, 1), yaw: r() * 6 }); put('log_long', 1, -1, { yaw: 0.5 }); put('log_long', 1.8, 0.8, { yaw: 0.62 }); put('timber_stack', -4, 0.6, { yaw: 1.2 }); put('handcart', 5, 5, { yaw: 2 }); put('stump', -6, 5); put('stump', 0, -9); },
  },
  viewpoint: {
    name: 'The Windy Seat', lands: ['mountains', 'pastures', 'storm', 'moor', 'snow', 'redrock'], reach: 5, top: 4,
    build({ put }) { put('cairn', 0, -1.6, { scale: 1.25 }); put('bench', 0, 1.6); put('sign', 3, 0.6, { yaw: 0.3 }); put('cairn', -4, 1, { scale: 0.6 }); },
  },
  champion: {
    name: 'The Unknown Champion', lands: ['meadow', 'fields', 'birches', 'steppe'], reach: 7, top: 7,
    build({ put }) { put('champion_statue', 0, 0, { scale: 1.2 }); for (const s of [-1, 1]) { put('planter', s * 2.6, 1.4); put('bench', s * 4.6, 2.6, { yaw: -s * 0.5 }); put('hedge', s * 4.4, -2.6, { yaw: s * 0.4 }); } },
  },
  pump: {
    name: 'The Squeaky Pump', lands: ['steppe', 'fields', 'dunes', 'redrock', 'pastures'], reach: 7, top: 11,
    build({ r, put }) { put('wind_pump', 0, 0); put('barrel', 3, 1.6); put('barrel', 3.9, 0.8); for (let i = 0; i < 4; i++) put('fence', -5 + i * 2.05, 4.8, { yaw: between(r, -0.05, 0.05) }); put('hay', -4, 2.6); },
  },
  anglers: {
    name: 'The Quiet Landing', lands: [...PASTURES, ...WOODS, 'mountains', 'marsh', 'steppe', 'storm'], reach: 8, top: 6, water: true,
    build({ put }) { put('boathouse', 0, 0, { scale: 0.9 }); put('barrel', 5, 2.4); put('bench', -5, 3.4, { yaw: 0.2 }); put('rowboat', 5.6, -1.6, { yaw: 1.1 }); put('log_pile', -5.6, -1, { yaw: 1.5 }); },
  },
} satisfies Record<string, Kind>;
export type LandmarkId = keyof typeof KINDS;

/** Metres between two of them, and between two of a kind. */
const APART = 300, ALIKE = 1500;
/** How often it looks beside every road, in metres, and how far from it. */
const EVERY = 45, OFF = [6, 34] as const;
/** In the mountains the ground is never level. */
const STEEP: readonly RegionId[] = ['snow', 'mountains', 'storm'];
/** How many places it tries beside rivers and lakes, how far from the water, and from the next road. */
const SHORES = 60_000, BY_WATER = [14, 31] as const, FROM_ROAD = 110;
/** From whatever else is out there: a village, an event, the home of magic creatures. */
const FROM_VILLAGE = 40, FROM_PLOT = 60, FROM_GLADE = 45;

type Flat = { x: number; z: number };
/** Is there room for something of this size, on ground that is nearly level? */
function fits(x: number, z: number, reach: number, water: boolean, slope: number, glades: readonly Glade[]): boolean {
  if (openAt(x, z) < 0.4 || inTown(x, z) || Math.hypot(x, z) < 420 || settlementAt(x, z, FROM_VILLAGE + reach) || onPlot(x, z, FROM_PLOT + reach)) return false;
  const fresh = toFresh(x, z);
  if (toSea(x, z) < reach + 34 || (water ? fresh < reach + 7 || fresh > reach + 22 : fresh < reach + 16)) return false;
  if (roadAt(x, z, ROADSIDE + reach + 2) || RAIL.nearest(x, z, reach + 9) || bridgeAt(x, z, reach + 8) || Object.values(LINES_TO).some((l) => l.nearest(x, z, reach + 8))) return false;
  if (glades.some((g) => Math.hypot(g.x - x, g.z - z) < FROM_GLADE + reach)) return false;
  const y = groundHeight(x, z);
  for (let i = 0; i < 8; i++) for (const d of [reach * 0.55, reach]) if (Math.abs(groundHeight(x + Math.sin(i * 0.785) * d, z + Math.cos(i * 0.785) * d) - y) > 0.5 + d * slope) return false;
  return true;
}

let known: { about: string; found: { mark: Landmark; things: Placement[]; way: Vec3[] | null }[] } | null = null;

/** Puts them all where there is room. */
export function buildLandmarks({ placements, tracks, glades }: { placements: Placement[]; glades: readonly Glade[]; tracks: { points: Vec3[]; width: number }[] }): Landmark[] {
  const about = `${glades.map((g) => `${Math.round(g.x)} ${Math.round(g.z)}`)}`;
  if (known?.about !== about) known = { about, found: search(glades) };
  for (const { things, way } of known.found) {
    placements.push(...things.map((t) => ({ ...t })));
    if (way) tracks.push({ points: way, width: 1.5 });
  }
  return known.found.map((f) => f.mark);
}

function search(glades: readonly Glade[]) {
  const r = makeRng(4711), found: { mark: Landmark; things: Placement[]; way: Vec3[] | null }[] = [], times = new Map<LandmarkId, number>();
  // Every road from its beginning to its end, but not one road after the other, or the first would get everything.
  const places: (Flat & { road: Vec3; luck: number; /** Beside the railway nobody has trodden a path. */ rails?: true })[] = [...ROADS.map(({ line }) => ({ line, rails: false })), ...[RAIL, ...Object.values(LINES_TO)].map((line) => ({ line, rails: true }))].flatMap(({ line, rails }) => Array.from({ length: Math.floor(line.length / EVERY) }, (_, i) => {
    const p = line.at((i + r()) * EVERY), side = r() < 0.5 ? 1 : -1, off = ROADSIDE + between(r, ...OFF) * (rails ? 1.6 : 1) + 7, luck = r();
    return { x: p.x + Math.cos(p.heading) * off * side, z: p.z - Math.sin(p.heading) * off * side, road: { x: p.x, y: p.y, z: p.z }, luck, ...(rails && { rails }) };
  }));
  for (let i = 0; i < SHORES; i++) {
    const x = between(r, CHART.x0, CHART.x0 + CHART.w * CELL), z = between(r, CHART.z0, CHART.z0 + CHART.d * CELL), luck = r(), fresh = toFresh(x, z);
    // Few roads lead through the snow, so there it looks further away from them.
    const snow = i < SHORES / 10 && regionOf(x, z) === 'snow';
    if (!snow && (fresh < BY_WATER[0] || fresh > BY_WATER[1])) continue;
    const road = roadAt(x, z, snow ? FROM_ROAD * 3 : FROM_ROAD);
    if (road) places.push({ x, z, road, luck });
  }
  places.sort((a, b) => a.luck - b.luck);
  for (const { x, z, road, rails } of places) {
    if (found.some(({ mark: m }) => Math.hypot(m.x - x, m.z - z) < APART)) continue;
    const region = regionOf(x, z), near = toFresh(x, z) < 34;
    const kinds = (Object.keys(KINDS) as LandmarkId[]).filter((id) => {
      const k: Kind = KINDS[id];
      return k.lands.includes(region) && !!k.water === near && !found.some(({ mark: m }) => m.id === id && Math.hypot(m.x - x, m.z - z) < ALIKE) && fits(x, z, k.reach, near, STEEP.includes(region) ? 0.24 : 0.13, glades);
    });
    if (!kinds.length) continue;
    // Whatever has been seen least often so far.
    const least = Math.min(...kinds.map((id) => times.get(id) ?? 0)), id = pick(r, kinds.filter((k) => (times.get(k) ?? 0) === least)), kind: Kind = KINDS[id];
    times.set(id, least + 1);
    const y = groundHeight(x, z), front = Math.atan2(road.x - x, road.z - z), s = Math.sin(front), c = Math.cos(front), things: Placement[] = [];
    const at = (u: number, v: number) => ({ x: x + u * c + v * s, z: z - u * s + v * c });
    const put: Kit['put'] = (model, u, v, { yaw = 0, scale = 1, sunk = 0 } = {}) => {
      const p = at(u, v), wide = (MODELS[model].w * scale) / 2.5, seed = Math.floor(r() * 1e6);
      // A few things stand further out than its edge, where the road may bend towards it.
      if (roadAt(p.x, p.z, ROADSIDE + 0.6)) return;
      // On the lowest ground under it, so that nothing hangs in the air on a slope.
      const low = Math.min(...[[0, 0], [wide, 0], [-wide, 0], [0, wide], [0, -wide]].map(([a, b]) => groundHeight(p.x + a, p.z + b)));
      things.push({ model, x: p.x, y: low + 0.03 - sunk, z: p.z, yaw: front + yaw, scale, seed });
    };
    const ring: Kit['ring'] = (model, many, radius, { scale = 1, sunk = 0, gap = 0, out = false } = {}) => {
      for (let i = 0; i < many; i++) { const a = ((i + 0.5 + gap / 2) / (many + gap)) * Math.PI * 2; put(model, Math.sin(a) * radius, Math.cos(a) * radius, { yaw: a + (out ? 0 : Math.PI), scale, sunk }); }
    };
    kind.build({ r, put, ring });
    // People have trodden a path to some of them.
    const edge = at(0, kind.reach * 0.75), long = Math.hypot(edge.x - road.x, edge.z - road.z), bend = between(r, -2.5, 2.5), steps = Math.ceil(long / 2.5);
    const way = !rails && long < 60 && r() < 0.65 ? Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, aside = Math.sin(t * Math.PI) * bend, px = road.x + (edge.x - road.x) * t + ((edge.z - road.z) / long) * aside, pz = road.z + (edge.z - road.z) * t - ((edge.x - road.x) / long) * aside;
      return { x: px, y: i ? groundHeight(px, pz) : road.y, z: pz };
    }) : null;
    found.push({ mark: { id, name: kind.name, x, y, z, reach: kind.reach, top: kind.top }, things, way });
  }
  return found;
}
