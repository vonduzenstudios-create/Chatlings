import { sheet } from '../../sim/atlas';
import { between, makeRng } from '../../sim/rng';
import { shoreOf } from '../../sim/shores';

/**
 * The lie of the land on Last Laugh Island, the large island in the south-western sea where the battle royale is fought. A
 * mountain stands in the middle, with steps cut into it. Around it lie six landscapes, with walls of rock between them, so
 * that nobody sees far. Gaps in the walls lead from each one to the next, and valleys lead through the red rocks at the foot
 * of the mountain. No three.js in here: the battle, the cameras and the pictures all go by the same grid of heights.
 */

const ON = sheet('laugh');

export const ROYALE = { x: ON.x(-760), z: ON.z(560), r: 336 };
/** One square of ground, in metres. The picture is drawn from the same squares, so nobody's feet sink in. */
export const CELL = 4;
export const SIDE = 280;
const HALF = (SIDE * CELL) / 2;

export type Biome = 'peak' | 'canyon' | 'dunes' | 'tangle' | 'frost' | 'ember' | 'mire' | 'hamlet';
export const BIOMES: readonly Biome[] = ['peak', 'canyon', 'dunes', 'tangle', 'frost', 'ember', 'mire', 'hamlet'];
/** Reads after "in" or "on". */
export const BIOME_NAMES: Record<Biome, string> = {
  peak: 'Mount Punchline', canyon: 'the Red Ravines', dunes: 'the Laughing Dunes', tangle: 'Tanglewood', frost: 'Coldshoulder', ember: 'the Embers', mire: 'the Glum Marsh', hamlet: 'Nobody’s Home',
};

/** The landscapes round the mountain: the angle at which each one begins. 0 is south and a quarter turn is east. */
const SECTORS: readonly [Biome, number][] = [['dunes', -0.45], ['tangle', 0.62], ['frost', 1.95], ['ember', 3.02], ['mire', 4.0], ['hamlet', 4.95]];
const TAU = Math.PI * 2;
/** The middle of the mountain, from the middle of the island. */
export const PEAK = { x: 14, z: -10 };
/** The steps of the mountain: how far out each one ends, and how high it is. */
const STEPS: readonly [r: number, h: number][] = [[18, 53], [42, 37.5], [67, 20.5]];
/** Three ways up, and how they climb: nearly level where they cross a step, so that people can walk out onto it. */
const CLIMB: readonly [r: number, h: number][] = [[14, 53], [33, 37.8], [41, 36.4], [58, 20.9], [66, 19.6], [85, 5]];
const RAMPS = [0.35, 2.5, 4.55];
/** The red rocks reach this far from the mountain's middle, and the walls round them are as thick as this. */
const CANYON = 131;
const OUT = 288;

/** Two mountains that nobody climbs. They are landmarks, seen from everywhere. */
export const VOLCANO = { x: -58, z: -204, r: 58, h: 46, crater: 11 };
export const HORN = { x: 76, z: -232, r: 48, h: 33 };

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** Slow waves without a pattern that anybody would notice, -1 to 1. */
const swell = (x: number, z: number) => (Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.024 - 0.4) + Math.sin(x * 0.037 - z * 0.029 + 2) * 0.7 + Math.sin(x * 0.071 + z * 0.063) * 0.35) / 2.05;

/** How far the water's edge is from the middle, in a direction: a long tail in the south-west, a fat one in the south-east, and a shoulder in the north-west. */
export const ROYALE_SHORE = shoreOf(ROYALE.r, 4.2, [[-0.3, 0.58, 0.24], [-0.62, 0.2, 0.36], [-1.15, -0.07, 0.24], [4.55, 0.2, 0.3], [3.75, -0.07, 0.35], [2.75, 0.09, 0.3], [2.1, -0.07, 0.3], [0.75, -0.08, 0.34], [1.35, 0.05, 0.2]]);
export const royaleShoreAt = ROYALE_SHORE.at;

interface Spot { d: number; a: number; biome: Biome; /** How far into the landscape, from 0 at its first wall to 1 at its last. */ share: number }

/** Where a place is, seen from the mountain, after bending the map a little so that no wall is straight. */
function spotAt(dx: number, dz: number): Spot {
  const x = dx - PEAK.x + 13 * Math.sin(dz * 0.031 + 0.6) + 6 * Math.sin(dz * 0.083 + dx * 0.02), z = dz - PEAK.z + 13 * Math.sin(dx * 0.028 + 2.1) + 6 * Math.sin(dx * 0.079 - dz * 0.03);
  const straight = Math.hypot(dx - PEAK.x, dz - PEAK.z), d = mix(straight, Math.hypot(x, z), smooth(50, 100, straight));
  // The further out, the more the borders wander, each in its own way, so that nobody could cut this island like a cake.
  const way = Math.atan2(x, z), bend = smooth(CANYON - 8, CANYON + 60, d) * (0.3 * Math.sin(d * 0.026 + way * 2 + 0.4) + 0.12 * Math.sin(d * 0.061 - way * 3));
  const a = ((way + bend + 0.45 + TAU * 2) % TAU) - 0.45;
  let i = SECTORS.length - 1;
  while (i > 0 && a < SECTORS[i][1]) i--;
  const end = i + 1 < SECTORS.length ? SECTORS[i + 1][1] : SECTORS[0][1] + TAU;
  // The two mountains belong to one landscape each, whole.
  const on = (m: { x: number; z: number; r: number }) => Math.hypot(dx - m.x, dz - m.z) < m.r + 4, whose = on(VOLCANO) ? 'ember' : on(HORN) ? 'frost' : SECTORS[i][0];
  return { d, a, biome: straight < STEPS[2][0] + 8 ? 'peak' : d < CANYON ? 'canyon' : whose, share: (a - SECTORS[i][1]) / (end - SECTORS[i][1]) };
}

export function biomeAt(x: number, z: number): Biome { return spotAt(x - ROYALE.x, z - ROYALE.z).biome; }

/** Gaps in the wall round the red rocks, two into each landscape, and in the walls between the landscapes, this far out. */
export const GATES = SECTORS.flatMap(([, from], i) => { const to = i + 1 < SECTORS.length ? SECTORS[i + 1][1] : SECTORS[0][1] + TAU; return [0.27, 0.74].map((k) => mix(from, to, k)); });
const PASSES = [[168, 236], [160, 222], [174, 240], [158, 228], [170, 232], [164, 238]];

const LAKES = [
  // The lake in the snow is ice, and people walk on it.
  { x: 92, z: -158, r: 25 },
];
export const ICE_LAKE = { ...LAKES[0], y: 7.2 };
/** Rocks that stand by themselves: a middle, how far they reach, and how high they are. Two in a row make a valley. */
interface Crag { x: number; z: number; long: number; wide: number; yaw: number; h: number }

function standing(): Crag[] {
  const r = makeRng(29), out: Crag[] = [];
  const far = (x: number, z: number, room: number) => out.every((c) => Math.hypot(c.x - x, c.z - z) > room + (c.long + c.wide) / 2);
  // The red rocks: tables of stone with ways between them, broad enough for a chase.
  for (let i = 0; i < 900; i++) {
    const a = r() * TAU, d = 90 + r() * 30, wide = between(r, 5.5, 9), long = wide * between(r, 1, 1.9);
    const x = PEAK.x + Math.sin(a) * d, z = PEAK.z + Math.cos(a) * d;
    if (RAMPS.some((b) => apart(a, b) * d < wide + 9) || !far(x, z, (long + wide) / 2 + 9)) continue;
    out.push({ x, z, long, wide, yaw: a + Math.PI / 2 + (r() - 0.5) * 0.9, h: between(r, 9, 17) });
  }
  // Out in the landscapes: long ones in the snow, that make valleys towards the sea, and shorter ones elsewhere.
  const many: Partial<Record<Biome, [n: number, wide: number, stretch: number, h: number]>> = { frost: [11, 7, 3.6, 15], ember: [9, 7, 2.2, 12], tangle: [9, 6, 2.4, 9], hamlet: [6, 6, 2, 8], dunes: [6, 7, 1.7, 11], mire: [4, 5, 1.8, 7] };
  for (const [biome, [n, w, stretch, h]] of Object.entries(many) as [Biome, [number, number, number, number]][]) {
    let left = n;
    for (let i = 0; i < 1400 && left; i++) {
      const a = r() * TAU, d = 158 + r() * 108, x = PEAK.x + Math.sin(a) * d, z = PEAK.z + Math.cos(a) * d, spot = spotAt(x, z);
      const wide = w * between(r, 0.75, 1.25), long = wide * stretch * between(r, 0.7, 1.2);
      if (spot.biome !== biome || spot.share < 0.14 || spot.share > 0.86 || spot.d < CANYON + 16 + long || !far(x, z, (long + wide) / 2 + 12) || [VOLCANO, HORN, ICE_LAKE].some((m) => Math.hypot(m.x - x, m.z - z) < m.r * 0.8 + long + 9)) continue;
      out.push({ x, z, long, wide, yaw: biome === 'frost' ? a : r() * Math.PI, h: h * between(r, 0.75, 1.2) });
      left--;
    }
  }
  return out;
}
const CRAGS = standing();

/** Pools in the marsh, and the oasis in the dunes. Their bottom is below the sea, so the sea's own water stands in them. */
const POOLS: { x: number; z: number; r: number }[] = [{ x: 52, z: 214, r: 17 }];
for (const r = makeRng(83); POOLS.length < 17;) {
  const a = r() * TAU, d = 150 + r() * 110, x = PEAK.x + Math.sin(a) * d, z = PEAK.z + Math.cos(a) * d, size = between(r, 9, 17), s = spotAt(x, z);
  if (s.biome === 'mire' && s.share > 0.12 && s.share < 0.88 && s.d > CANYON + 18 + size && POOLS.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + size + 7) && CRAGS.every((c) => Math.hypot(c.x - x, c.z - z) > c.long + size + 4)) POOLS.push({ x, z, r: size });
}
export { POOLS };

/** How far a place is past the end of the wall that belongs to this gap: 0 in the gap, 1 where the wall is whole. */
const gap = (metres: number, half: number) => smooth(half, half + 5, metres);

/** Height of the ground, by metres from the middle of the island. */
function shape(dx: number, dz: number): { y: number; rock: number } {
  const s = spotAt(dx, dz), { d, a, biome, share } = s, straight = Math.hypot(dx - PEAK.x, dz - PEAK.z), n = swell(dx, dz);
  // The open country, blending where one landscape meets the next.
  const base: Record<Biome, number> = {
    peak: 5, canyon: 5, dunes: 3 + 2.2 * Math.abs(Math.sin(dx * 0.052 + dz * 0.031 + 1.4 * Math.sin(dz * 0.02))) + n, tangle: 4 + 2.4 * n + 0.8 * Math.sin(dx * 0.12) * Math.sin(dz * 0.11),
    frost: 7.5 + 2.5 * n, ember: 5.5 + 1.8 * n, mire: 0.75 + 0.3 * n, hamlet: 4.5 + 2.6 * n,
  };
  const i = SECTORS.findIndex(([b]) => b === biome);
  let y = base[biome];
  if (i >= 0) {
    const before = SECTORS[(i + SECTORS.length - 1) % SECTORS.length][0], after = SECTORS[(i + 1) % SECTORS.length][0];
    y = share < 0.5 ? mix((base[before] + y) / 2, y, smooth(0, 0.2, share)) : mix((base[after] + y) / 2, y, smooth(1, 0.8, share));
    y = mix(base.canyon, y, smooth(CANYON, CANYON + 40, d));
  }
  const floor = y;
  let rock = 0;
  const raise = (h: number, much: number) => { if (h * much > rock) rock = h * much; };

  // Walls round the red rocks and between the landscapes. They end before the beach, so there is always a way round.
  const rough = 1 + 0.22 * Math.sin(dx * 0.17 + dz * 0.07) + 0.15 * Math.sin(dz * 0.23 - dx * 0.05);
  if (d > CANYON - 20) {
    const half = 6.5 + 2 * n;
    raise(13 * rough, (1 - smooth(half, half + 4, Math.abs(d - CANYON))) * Math.min(...GATES.map((g) => gap(apart(a, g) * d, 8))));
    SECTORS.forEach(([, at], k) => {
      const off = Math.sin(a - at) * d, along = Math.cos(a - at) * d;
      if (along < CANYON - 4 || Math.abs(off) > 20) return;
      raise(13 * rough, (1 - smooth(half, half + 4, Math.abs(off))) * (1 - smooth(OUT - 26, OUT - 12, along)) * Math.min(...PASSES[k].map((p) => gap(Math.abs(along - p), 9))));
    });
  }
  for (const c of CRAGS) {
    const ox = dx - c.x, oz = dz - c.z, reach = c.long + 6;
    if (Math.abs(ox) > reach || Math.abs(oz) > reach) continue;
    const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), u = (ox * sin + oz * cos) / c.long, v = (ox * cos - oz * sin) / c.wide;
    // Squarish, with a flat top and steep sides.
    const away = (Math.abs(u) ** 2.6 + Math.abs(v) ** 2.6) ** (1 / 2.6);
    raise(c.h * (1 + 0.1 * Math.sin(dx * 0.3 + dz * 0.21)), 1 - smooth(0.92, 0.92 + 4.2 / c.wide, away));
  }
  y += rock;

  // The mountain, step by step, with three ways up that cut through the edges.
  if (straight < 112) {
    const wavy = straight + 2.4 * Math.sin(a * 5 + 1) + 1.3 * Math.sin(a * 11);
    let h = 5;
    for (const [r, top] of STEPS) h = Math.max(h, mix(5, top, 1 - smooth(r - 1, r + 3.4, wavy)));
    const beside = Math.min(...RAMPS.map((b) => (apart(Math.atan2(dx - PEAK.x, dz - PEAK.z), b) < 1.2 ? Math.sin(apart(Math.atan2(dx - PEAK.x, dz - PEAK.z), b)) * straight : 99)));
    let ramp = CLIMB[0][1];
    for (let k = 1; k < CLIMB.length; k++) if (straight > CLIMB[k - 1][0]) ramp = mix(CLIMB[k - 1][1], CLIMB[k][1], clamp((straight - CLIMB[k - 1][0]) / (CLIMB[k][0] - CLIMB[k - 1][0])));
    const on = 1 - smooth(6, 9.5, beside);
    h = mix(h, ramp, on * smooth(8, 16, straight));
    if (straight > 75) h = mix(h, y, (1 - on) * smooth(75, 83, straight));
    if (straight > 95) h = mix(h, y, smooth(95, 107, straight));
    rock = straight < 75 && on < 0.5 ? Math.max(0, h - 5) * 0.2 : rock * smooth(75, 83, straight);
    y = h;
  }

  // The volcano and the horn.
  const cone = (m: { x: number; z: number; r: number; h: number }, ribs: number) => {
    const e = Math.hypot(dx - m.x, dz - m.z) / m.r;
    if (e >= 1) return 0;
    return m.h * (1 - e) ** 1.25 * (1 + ribs * Math.sin(7 * Math.atan2(dx - m.x, dz - m.z) + 1) * Math.min(1, e * 3));
  };
  const v = cone(VOLCANO, 0.1), away = Math.hypot(dx - VOLCANO.x, dz - VOLCANO.z);
  if (v > 0) { y = Math.max(y, floor + v); y = mix(y, floor + 28, 1 - smooth(VOLCANO.crater - 5, VOLCANO.crater + 1, away)); rock = Math.max(rock, v * smooth(2, 7, v)); }
  const horn = cone(HORN, 0.2);
  if (horn > 0) { y = Math.max(y, floor + horn); rock = Math.max(rock, horn * smooth(2, 7, horn)); }

  for (const l of LAKES) { const e = Math.hypot(dx - l.x, dz - l.z); y = mix(ICE_LAKE.y, y, smooth(l.r, l.r + 12, e)); if (e < l.r + 6) rock = 0; }
  for (const p of POOLS) y = mix(-1.7, y, smooth(p.r * 0.55, p.r * 1.5, Math.hypot(dx - p.x, dz - p.z)));

  // The beach, and down into the water.
  const k = Math.hypot(dx, dz) / royaleShoreAt(Math.atan2(dx, dz));
  y = mix(y, 0.9, smooth(0.84, 0.92, k) * (rock > 3 ? 0.6 : 1));
  y = -0.35 + (y + 0.35) * (1 - smooth(0.88, 0.99, k)) - 6 * smooth(0.97, 1.3, k);
  return { y, rock };
}

/** Heights at the corners of all squares, row by row, and how much of what is there is bare rock, in metres. */
export const CORNERS = SIDE + 1;
export const heights = new Float32Array(CORNERS * CORNERS);
export const rocks = new Float32Array(CORNERS * CORNERS);
for (let j = 0; j < CORNERS; j++) for (let i = 0; i < CORNERS; i++) {
  const dx = i * CELL - HALF, dz = j * CELL - HALF, { y, rock } = Math.hypot(dx, dz) > royaleShoreAt(Math.atan2(dx, dz)) * 1.25 ? { y: -9, rock: 0 } : shape(dx, dz);
  heights[j * CORNERS + i] = y;
  rocks[j * CORNERS + i] = rock;
}

export const cornerX = (i: number) => ROYALE.x + i * CELL - HALF;
export const cornerZ = (j: number) => ROYALE.z + j * CELL - HALF;
/** Which way the diagonal of a square runs. The picture and the feet have to agree on it. */
export const odd = (i: number, j: number) => (i + j) % 2 === 1;

/** Height of the ground, or -Infinity away from the island. */
export function royaleHeight(x: number, z: number): number {
  const u = (x - ROYALE.x + HALF) / CELL, v = (z - ROYALE.z + HALF) / CELL;
  if (u < 0 || v < 0 || u >= SIDE || v >= SIDE) return -Infinity;
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = j * CORNERS + i;
  const h00 = heights[at], h10 = heights[at + 1], h01 = heights[at + CORNERS], h11 = heights[at + CORNERS + 1];
  if (odd(i, j)) return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  return a < b ? h00 + (h01 - h00) * b + (h11 - h01) * a : h00 + (h10 - h00) * a + (h11 - h10) * b;
}

/** For something that lies on a steep slope: turned downhill, and leaning over that way until it lies flat on the ground. */
export function downhill(height: (x: number, z: number) => number, x: number, z: number): { yaw: number; tilt: number } {
  const east = (height(x + 2, z) - height(x - 2, z)) / 4, south = (height(x, z + 2) - height(x, z - 2)) / 4;
  return { yaw: Math.atan2(-east, -south), tilt: Math.atan(Math.hypot(east, south)) };
}
