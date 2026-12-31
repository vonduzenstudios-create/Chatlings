import { sheet } from '../sim/atlas';
import type { PlaceId } from '../../shared/layout';
import type { BiomeId, Landscape } from '../../shared/mobs';
import { alongBridge, banked, BRIDGES } from '../bridges/plan';
import { royaleHeight } from '../arena/royale/land';
import { makeRng, between } from '../sim/rng';
import { offCoast } from '../sim/coast';
import { shoreOf } from '../sim/shores';

/**
 * The lie of the land in the Wilds, an island at the far end of the Wobbly Bridge. The rangers' base camp is in the middle. Six
 * landscapes lie round it, and each has three round glades where nothing stands. Magic creatures live in a few of them, as they do
 * in wild country everywhere: see sim/places/mobHomes.ts. No three.js in here: feet, cameras and pictures all go by one grid.
 */

export const WILDS = { x: -60, z: -4150, r: 258 };
/** One square of ground, in metres. The picture is drawn from the same squares, so nobody's feet sink in. */
export const CELL = 4;
export const SIDE = 224;
const HALF = (SIDE * CELL) / 2;
const TAU = Math.PI * 2;

/** Level ground in the middle. Its height is what people walk on. */
export const CAMP = { x: WILDS.x, z: WILDS.z, y: 7, r: 36, /** The path round it. */ ring: 28 };

/** The landscapes, by the angle of their middle seen from the camp. 0 is south, and a quarter turn is east. */
const MIDDLES: readonly [BiomeId, number][] = [['sizzle', 0.52], ['grumble', 1.57], ['hollow', 2.62], ['brrrlands', 3.66], ['gloop', 4.71], ['mumblewood', 5.76]];
const HALF_SECTOR = TAU / 12;
export const middleOf = (biome: BiomeId) => MIDDLES.find(([b]) => b === biome)![1];

/** An open place where people and magic creatures meet. Those that creatures live in are in `World.glades`, wherever they are. */
export interface Glade {
  /** Its number in `World.glades`. In the lists below, only the number in the Wilds. */
  id: number; biome: BiomeId; x: number; z: number; y: number;
  /** How large it is, next to one in the Wilds. */
  size: number;
  /** Where it is, in the middle of a sentence and by itself, and the place that it is next to. */
  where: string; title: string; place?: PlaceId;
  /** On Last Laugh Island. */
  isle?: boolean;
  /** Where the path there leaves the others, if somebody chose that. */
  from?: { x: number; z: number };
  /** What grows round it. */
  land?: Landscape;
  /** The path node where people arrive. */
  node?: number;
}
/** Creatures roam this far from the middle of a glade, and nothing grows within `edge` metres of it. */
export const GLADE = { roam: 11, edge: 19 };
/** The near glade of each landscape, and the two behind it: how high they lie. */
const LEVELS: Record<BiomeId, readonly [number, number, number]> = {
  sizzle: [6.2, 5, 6.6], grumble: [10.5, 16, 14.5], hollow: [10, 14, 12.5], brrrlands: [13.5, 20, 21.5], gloop: [3.4, 1.7, 1.7], mumblewood: [8.2, 10, 8.6],
};
/** What the landscapes of this island are called. */
const NAMES: Record<BiomeId, string> = { mumblewood: 'Mumblewood', brrrlands: 'the Brrrlands', grumble: 'Grumble Gulch', gloop: 'Gloop Fen', sizzle: 'the Sizzle Sands', hollow: 'Humming Hollow' };
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
export const GLADES: readonly Glade[] = MIDDLES.flatMap(([biome, a], i) => ([[96, 0], [156, -0.27], [153, 0.27]] as const).map(([d, off], k) => {
  const at = a + off + (k ? 0 : 0.06 * (i % 2 ? 1 : -1)), far = d + (k ? 5 * Math.sin(i * 2.3 + k) : 0);
  return { id: i * 3 + k, biome, x: WILDS.x + Math.sin(at) * far, z: WILDS.z + Math.cos(at) * far, y: LEVELS[biome][k], size: 1, where: NAMES[biome], title: capital(NAMES[biome]) };
}));
/** Glades, near ones first, of a landscape. */
export const gladesOf = (biome: BiomeId) => GLADES.filter((g) => g.biome === biome);
const MINE = sheet('mine'), LAUGH = sheet('laugh');
/** Two homes of magic creatures on the mainland that were chosen by hand, close to where people work. All the others find themselves: see sim/places/mobHomes.ts. */
export const WILD_CORNERS: readonly Glade[] = [
  { id: GLADES.length, biome: 'mumblewood', x: -34, z: -107.5, y: 0, size: 0.5, where: 'the forest', title: 'The forest', place: 'forest', from: { x: -26, z: -102 }, land: 'forest' },
  { id: GLADES.length + 1, biome: 'hollow', x: MINE.x(113), z: MINE.z(-185), y: 22, size: 0.88, where: 'the mountains', title: 'Up in the mountains', place: 'mine', from: { x: MINE.x(85), z: MINE.z(-170) }, land: 'mountains' },
];
/** Open places on Last Laugh Island, for when nobody fights there. Nothing was built there. */
export const ISLE_GLADES: readonly Glade[] = ([
  ['sizzle', -692, 444, 'the Red Ravines', 'The Red Ravines'], ['brrrlands', -600, 396, 'Coldshoulder', 'Coldshoulder'], ['mumblewood', -500, 500, 'Tanglewood', 'Tanglewood'],
  ['grumble', -932, 344, 'the Embers', 'The Embers'], ['gloop', -920, 388, 'the Glum Marsh', 'The Glum Marsh'],
] as const).map(([biome, x, z, where, title], i) => ({ id: GLADES.length + WILD_CORNERS.length + i, biome, x: LAUGH.x(x), z: LAUGH.z(z), y: royaleHeight(LAUGH.x(x), LAUGH.z(z)), size: 0.5, where, title: `${title}, Last Laugh Island`, isle: true }));
/** Is this on Last Laugh Island, or in the sea around it? */
export const onLaughIsland = (x: number, z: number) => x < LAUGH.x(-380) && x > LAUGH.x(-1180) && z > LAUGH.z(190) && z < LAUGH.z(990);

/** Three mountains that nobody climbs. They can be seen from the camp. */
const at = (angle: number, d: number) => ({ x: Math.sin(angle) * d, z: Math.cos(angle) * d });
export const VOLCANO = { ...at(1.57, 214), r: 60, h: 74, crater: 12 };
export const HORNS = [{ ...at(3.72, 226), r: 58, h: 68 }, { ...at(3.36, 222), r: 42, h: 42 }];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Slow waves without a pattern that anybody would notice, -1 to 1. */
const swell = (x: number, z: number) => (Math.sin(x * 0.027 + 0.4) * Math.cos(z * 0.023 + 1.1) + Math.sin(x * 0.041 - z * 0.033 + 4) * 0.7 + Math.sin(x * 0.083 + z * 0.069) * 0.35) / 2.05;

/** How far the water's edge is from the middle, in a direction: a long horn in the north-east, a hook in the north-west with a deep bay between them, and a foot in the south-west. */
export const WILDS_SHORE = shoreOf(WILDS.r, 1.3, [[2.62, 0.62, 0.22], [2.25, 0.12, 0.35], [3.25, -0.08, 0.22], [4.15, -0.06, 0.3], [5.15, 0.42, 0.34], [5.75, 0.08, 0.3], [0.5, -0.07, 0.34], [1.5, 0.08, 0.2]]);
export const wildsShoreAt = WILDS_SHORE.at;

/** Which landscape a place is in, seen from the middle, and how far it is from the nearest border, in metres. */
function sectorAt(dx: number, dz: number): { biome: BiomeId; next: BiomeId; border: number; d: number } {
  const d = Math.hypot(dx, dz), way = Math.atan2(dx, dz);
  // The further out, the more the borders wander, so that nobody could cut this island like a cake.
  const a = (way + smooth(50, 120, d) * (0.1 * Math.sin(d * 0.035 + way * 2) + 0.05 * Math.sin(d * 0.08 - way * 3)) + TAU * 2) % TAU;
  const i = Math.floor(a / (HALF_SECTOR * 2)), off = a - (i * 2 + 1) * HALF_SECTOR;
  return { biome: MIDDLES[i % 6][0], next: MIDDLES[(i + (off > 0 ? 1 : 5)) % 6][0], border: (HALF_SECTOR - Math.abs(off)) * d, d };
}
export const biomeAt = (x: number, z: number): BiomeId => sectorAt(x - WILDS.x, z - WILDS.z).biome;

// --- Paths ------------------------------------------------------------------

type Point = { x: number; y: number; z: number };
/** From the camp to a near glade, and from there to the two behind it. Each starts and ends on the ring of its place. */
export interface Trail { from: number | null; to: number; points: Point[] }
/** Eight points round a glade where people walk, by angle: 0 is south. */
export const ROUND = 17.2;
export const roundGlade = (g: Glade, k: number) => ({ x: g.x + Math.sin((k * TAU) / 8) * ROUND * g.size, z: g.z + Math.cos((k * TAU) / 8) * ROUND * g.size });
/** The point round a glade that is nearest to somewhere. */
export const facing = (g: Glade, p: { x: number; z: number }) => (Math.round(Math.atan2(p.x - g.x, p.z - g.z) / (TAU / 8)) + 8) % 8;

export const TRAILS: readonly Trail[] = MIDDLES.flatMap(([biome, a], i) => {
  const [near, ...far] = gladesOf(biome);
  const way = (from: Point, to: Point, bend: number): Point[] => {
    const d = Math.hypot(to.x - from.x, to.z - from.z), n = Math.max(3, Math.round(d / 7));
    return Array.from({ length: n + 1 }, (_, k) => {
      const t = k / n, off = Math.sin(t * Math.PI) * bend;
      return { x: mix(from.x, to.x, t) + ((to.z - from.z) / d) * off, y: mix(from.y, to.y, smooth(0.05, 0.95, t)), z: mix(from.z, to.z, t) - ((to.x - from.x) / d) * off };
    });
  };
  const out = { x: CAMP.x + Math.sin(a) * CAMP.ring, y: CAMP.y, z: CAMP.z + Math.cos(a) * CAMP.ring };
  const on = (g: Glade, p: { x: number; z: number }): Point => ({ ...roundGlade(g, facing(g, p)), y: g.y });
  return [{ from: null, to: near.id, points: way(out, on(near, out), i % 2 ? 4.5 : -4.5) }, ...far.map((g, k) => ({ from: near.id, to: g.id, points: way(on(near, g), on(g, near), k ? 4 : -4) }))];
});
/** From the end of the bridge to the nearest glade of the two landscapes on either side of it. */
export const BRIDGE_TRAILS: readonly Trail[] = (['mumblewood', 'sizzle'] as const).map((biome) => {
  const { to, yaw } = BRIDGES.wobbly, far = (g: Glade) => Math.hypot(g.x - to.x, g.z - to.z), g = gladesOf(biome).reduce((a, b) => (far(a) < far(b) ? a : b));
  const start = { x: to.x + Math.sin(yaw) * 10, y: to.y, z: to.z + Math.cos(yaw) * 10 }, end = { ...roundGlade(g, facing(g, start)), y: g.y }, n = Math.max(3, Math.round(Math.hypot(end.x - start.x, end.z - start.z) / 7));
  return { from: null, to: g.id, points: Array.from({ length: n + 1 }, (_, k) => ({ x: mix(start.x, end.x, k / n) + 2.5 * Math.sin((k / n) * Math.PI), y: mix(start.y, end.y, smooth(0.05, 0.95, k / n)), z: mix(start.z, end.z, k / n) })) };
});
const EVERY_TRAIL = [...TRAILS, ...BRIDGE_TRAILS];
/** How far a place is from the nearest trail, and how high the trail is there. */
function nearTrail(x: number, z: number, trails: readonly Trail[] = EVERY_TRAIL): { d: number; y: number } {
  let best = { d: Infinity, y: 0 };
  for (const { points } of trails) for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i], dx = q.x - p.x, dz = q.z - p.z;
    if (Math.abs(x - p.x) > 30 || Math.abs(z - p.z) > 30) continue;
    const t = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz)), d = Math.hypot(p.x + dx * t - x, p.z + dz * t - z);
    if (d < best.d) best = { d, y: mix(p.y, q.y, t) };
  }
  return best;
}
/** Metres from the camp, the glades and the trails between them. */
const roomInside = (x: number, z: number, trails: readonly Trail[] = TRAILS) => Math.min(Math.hypot(x - CAMP.x, z - CAMP.z) - CAMP.r, nearTrail(x, z, trails).d - 1.6, ...GLADES.map((g) => Math.hypot(x - g.x, z - g.z) - GLADE.edge));
/** Metres from anything that has to stay level and empty: those, and the bridge with its trails. */
export function roomAt(x: number, z: number): number {
  const { s, side } = alongBridge(BRIDGES.wobbly, x, z), past = s - BRIDGES.wobbly.length;
  return Math.min(roomInside(x, z, EVERY_TRAIL), past > 14 ? Infinity : Math.max(Math.abs(side) - 5, past - 12));
}

// --- Rocks and pools ----------------------------------------------------------

/** Rocks that stand by themselves: a middle, seen from the middle of the island, how far they reach, and how high they are. */
interface Crag { x: number; z: number; long: number; wide: number; yaw: number; h: number }
const CRAGS: Crag[] = [];
/** Pools in the fen and an oasis in the desert. Their bottom is below the sea, so the sea's own water stands in them. */
export const POOLS: { x: number; z: number; r: number }[] = [];
{
  const r = makeRng(61);
  const many: Partial<Record<BiomeId, [n: number, wide: number, stretch: number, h: number]>> = { sizzle: [9, 7, 1.7, 15], grumble: [9, 6, 2.2, 13], hollow: [10, 6, 1.8, 14], brrrlands: [7, 6, 2.6, 13], mumblewood: [5, 6, 1.8, 8], gloop: [2, 5, 1.5, 6] };
  const free = (x: number, z: number, room: number) => roomInside(x + WILDS.x, z + WILDS.z) > room && CRAGS.every((c) => Math.hypot(c.x - x, c.z - z) > c.long + room + 6) && POOLS.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + room + 4)
    && [VOLCANO, ...HORNS].every((m) => Math.hypot(m.x - x, m.z - z) > m.r * 0.75 + room);
  const place = () => { const a = r() * TAU, d = 62 + r() * 158; return { x: Math.sin(a) * d, z: Math.cos(a) * d }; };
  for (let tries = 0, n = 0; tries < 4000 && n < 12; tries++) {
    const p = place(), size = between(r, 7, 14), s = sectorAt(p.x, p.z);
    if (s.biome === 'gloop' && s.border > size + 8 && free(p.x, p.z, size + 3)) { POOLS.push({ ...p, r: size }); n++; }
  }
  for (let tries = 0; tries < 2000; tries++) {
    const p = place(), s = sectorAt(p.x, p.z);
    if (s.biome === 'sizzle' && s.border > 20 && s.d > 150 && free(p.x, p.z, 17)) { POOLS.push({ ...p, r: 13 }); break; }
  }
  for (const [biome, [n, w, stretch, h]] of Object.entries(many) as [BiomeId, [number, number, number, number]][]) for (let tries = 0, k = 0; tries < 2500 && k < n; tries++) {
    const p = place(), s = sectorAt(p.x, p.z), wide = w * between(r, 0.7, 1.25), long = wide * stretch * between(r, 0.7, 1.2);
    if (s.biome !== biome || s.border < wide || !free(p.x, p.z, (long + wide) / 2 + 5)) continue;
    CRAGS.push({ ...p, long, wide, yaw: r() * Math.PI, h: h * between(r, 0.7, 1.3) });
    k++;
  }
}
export const OASIS = POOLS.find((p) => sectorAt(p.x, p.z).biome === 'sizzle');

// --- Heights --------------------------------------------------------------------

/** The open country, by how far out it is. */
function country(biome: BiomeId, x: number, z: number, d: number, n: number): number {
  const out = smooth(70, 160, d);
  switch (biome) {
    case 'mumblewood': return 8.4 + 2.6 * n + 1.1 * Math.sin(x * 0.11) * Math.sin(z * 0.1);
    case 'sizzle': return 5 + 3.4 * Math.abs(Math.sin(x * 0.045 + z * 0.028 + 1.4 * Math.sin(z * 0.02))) + n;
    case 'grumble': return mix(9, 15, out) + 2.6 * n;
    // Steps, as if somebody had cut it with a knife.
    case 'hollow': { const h = mix(8, 17, out) + 6 * n, step = 4.5, k = h / step; return (Math.floor(k) + smooth(0.62, 0.98, k - Math.floor(k))) * step; }
    case 'brrrlands': return mix(10, 22, out) + 3.4 * n;
    case 'gloop': return mix(3.6, 1.1, out) + 0.35 * n;
  }
}

function shape(dx: number, dz: number): { y: number; rock: number } {
  const s = sectorAt(dx, dz), { d } = s, n = swell(dx, dz), x = dx + WILDS.x, z = dz + WILDS.z;
  const own = country(s.biome, dx, dz, d, n);
  let y = mix((own + country(s.next, dx, dz, d, n)) / 2, own, smooth(0, 24, s.border)), rock = 0;
  const raise = (h: number) => { if (h > rock) rock = h; };
  // Broken ridges between the landscapes.
  const rough = 1 + 0.3 * Math.sin(dx * 0.13 + dz * 0.06) + 0.2 * Math.sin(dz * 0.21 - dx * 0.05);
  raise(9 * rough * (1 - smooth(3, 8.5, s.border)) * smooth(58, 74, d) * (1 - smooth(200, 222, d)) * smooth(-0.35, 0.15, Math.sin(d * 0.075 + s.border * 0.05 + MIDDLES.findIndex(([b]) => b === s.biome))));
  for (const c of CRAGS) {
    const ox = dx - c.x, oz = dz - c.z, reach = c.long + 6;
    if (Math.abs(ox) > reach || Math.abs(oz) > reach) continue;
    const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), u = (ox * sin + oz * cos) / c.long, v = (ox * cos - oz * sin) / c.wide;
    const away = (Math.abs(u) ** 2.6 + Math.abs(v) ** 2.6) ** (1 / 2.6);
    raise(c.h * (1 + 0.1 * Math.sin(dx * 0.3 + dz * 0.21)) * (1 - smooth(0.9, 0.9 + 4.2 / c.wide, away)));
  }
  y += rock;
  const cone = (m: { x: number; z: number; r: number; h: number }, ribs: number) => {
    const e = Math.hypot(dx - m.x, dz - m.z) / m.r;
    return e >= 1 ? 0 : m.h * (1 - e) ** 1.3 * (1 + ribs * Math.sin(7 * Math.atan2(dx - m.x, dz - m.z) + 1) * Math.min(1, e * 3));
  };
  const v = cone(VOLCANO, 0.1);
  if (v) { y += v; y = mix(y, 62, 1 - smooth(VOLCANO.crater - 5, VOLCANO.crater + 1, Math.hypot(dx - VOLCANO.x, dz - VOLCANO.z))); rock = Math.max(rock, v); }
  const horn = Math.max(...HORNS.map((m) => cone(m, 0.2)));
  if (horn) { y += horn; rock = Math.max(rock, horn); }
  for (const p of POOLS) y = mix(-1.8, y, smooth(p.r * 0.5, p.r * 1.35, Math.hypot(dx - p.x, dz - p.z)));

  // The beach, and down into the water. The mountains go on right into it.
  const k = d / wildsShoreAt(Math.atan2(dx, dz)), high = Math.max(v, horn);
  y = mix(y, 0.9 + high * 0.8, smooth(0.8, 0.92, k) * (rock > 3 ? 0.7 : 1));
  y = -0.35 + (y + 0.35) * (1 - smooth(0.88, 0.99, k)) - 6 * smooth(0.97, 1.2, k);

  // Level ground for people, with soft edges.
  const level = (at: number, from: number, to: number, away: number) => { const t = smooth(from, to, away); y = mix(at - 0.05, y, t); rock *= t; };
  const trail = nearTrail(x, z);
  if (trail.d < 16) level(trail.y, 3.6, 13, trail.d);
  for (const g of GLADES) { const e = Math.hypot(x - g.x, z - g.z); if (e < 34) level(g.y, GLADE.edge + 1.5, 32, e); }
  level(CAMP.y, CAMP.r + 1, CAMP.r + 20, Math.hypot(x - CAMP.x, z - CAMP.z));
  const near = banked(x, z, y);
  if (near !== y) { rock *= Math.max(0, 1 - Math.abs(near - y)); y = near; }
  return { y, rock };
}

/** Heights at the corners of all squares, row by row, and how much of what is there is bare rock, in metres. */
export const CORNERS = SIDE + 1;
export const heights = new Float32Array(CORNERS * CORNERS);
export const rocks = new Float32Array(CORNERS * CORNERS);
for (let j = 0; j < CORNERS; j++) for (let i = 0; i < CORNERS; i++) {
  const dx = i * CELL - HALF, dz = j * CELL - HALF, { y, rock } = Math.hypot(dx, dz) > wildsShoreAt(Math.atan2(dx, dz)) * 1.25 ? { y: -9, rock: 0 } : shape(dx, dz);
  heights[j * CORNERS + i] = y;
  rocks[j * CORNERS + i] = rock;
}

export const cornerX = (i: number) => WILDS.x + i * CELL - HALF;
export const cornerZ = (j: number) => WILDS.z + j * CELL - HALF;
/** Which way the diagonal of a square runs. The picture and the feet have to agree on it. */
export const odd = (i: number, j: number) => (i + j) % 2 === 1;

/** Height of the ground, or -Infinity away from the island. */
export function wildsHeight(x: number, z: number): number {
  const u = (x - WILDS.x + HALF) / CELL, v = (z - WILDS.z + HALF) / CELL;
  if (u < 0 || v < 0 || u >= SIDE || v >= SIDE) return -Infinity;
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * CORNERS + i;
  const h00 = heights[k], h10 = heights[k + 1], h01 = heights[k + CORNERS], h11 = heights[k + CORNERS + 1];
  if (odd(i, j)) return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  return a < b ? h00 + (h01 - h00) * b + (h11 - h01) * a : h00 + (h10 - h00) * a + (h11 - h10) * b;
}

/** Is somebody out here, rather than at home? The mainland reaches as far north on either side. */
export const inWilds = (x: number, z: number) => Math.abs(x - WILDS.x) < HALF && Math.abs(z - WILDS.z) < HALF && offCoast(x, z) > 12;
