import { Curve } from './curve';

/**
 * The outline of the mainland: an island with bays, headlands, coves and rocks in the water in front of its cliffs. The height
 * of the ground, its colours, the surf and the sound of the sea all go by it. No three.js in here, and nothing of the land itself.
 *
 * In front of the town, the harbour and Wallop Bay the water's edge is a straight line that everything there was built on. Along
 * the rest it may go anywhere, as long as it keeps some 30 m away from whatever stands on the land.
 */

/** Where the beach in front of the town and the harbour meets the water. */
export const SHORE_Z = 52.5;

type At = readonly [x: number, z: number];
/** The two ends of the beach in the south, which is all sand. */
const EAST_END = 336, WEST_END = -384;
/** The south, from west to east. It only leaves the straight line where nothing needs water in front of it, such as under the decks. */
const SOUTH: At[] = [
  [WEST_END, 57], [-364, 65], [-340, 62], [-312, 63], [-282, 65], [-260, 59], [-246, SHORE_Z], [-228, SHORE_Z], [-190, SHORE_Z], [-150, SHORE_Z], [-138, SHORE_Z], [-128, 55.5], [-119, SHORE_Z], [-112, SHORE_Z], [-104, SHORE_Z], [-97, SHORE_Z], [-84, 60], [-68, 67], [-48, 65], [-32, 57],
  [-20, SHORE_Z], [-8, SHORE_Z], [40, SHORE_Z], [100, SHORE_Z], [160, SHORE_Z], [181, SHORE_Z], [189, 57], [197, 62], [206, 58], [218, 54], [240, 57], [268, 61], [300, 67], [320, 64], [EAST_END, 59],
];
/** From there round by the north and back, seen on the map: first the cape in the east, then the crown's cliffs, the north coast, the canyon and the cape south of its road. */
const AROUND: At[] = [
  [352, 60], [372, 71], [394, 78], [417, 68], [427, 44], [416, 16], [396, -8], [383, -34], [388, -64], [406, -92], [414, -124], [402, -158],
  [394, -196], [402, -238], [394, -284], [372, -330], [338, -368], [296, -394], [250, -398], [212, -390], [176, -404], [142, -432], [106, -428], [78, -402], [46, -388], [10, -392], [-24, -412], [-62, -426], [-98, -412],
  [-120, -380], [-136, -346], [-164, -322], [-196, -330], [-216, -362], [-232, -404], [-262, -440], [-308, -452], [-350, -436], [-378, -402], [-408, -388], [-440, -406], [-474, -440], [-520, -448],
  // Round the table lands of So Long Canyon.
  [-552, -432], [-576, -412], [-606, -396], [-646, -390], [-694, -402], [-735, -416], [-766, -418], [-802, -406], [-850, -392], [-900, -402], [-944, -424], [-974, -406], [-980, -372], [-962, -332], [-941, -296], [-942, -262], [-968, -232],
  [-1014, -212], [-1050, -180], [-1056, -140], [-1030, -104], [-990, -80], [-960, -40], [-942, -4], [-950, 28], [-968, 62], [-960, 96], [-926, 116], [-888, 108], [-866, 82], [-838, 62], [-800, 60], [-766, 58], [-743, 47], [-727, 46], [-706, 58], [-660, 63], [-612, 55],
  [-578, 54], [-560, 70], [-560, 106], [-546, 142], [-519, 162], [-486, 156], [-460, 128], [-444, 100], [-428, 78], [-408, 62],
];
/** Rocks that stand in the sea, and how large they are. */
const STACKS: [x: number, z: number, r: number][] = [
  [448, 62, 7], [462, 50, 4.5], [436, -128, 6], [430, -262, 7], [440, -246, 4], [390, -372, 6], [172, -440, 6], [160, -450, 3.5], [-60, -454, 7], [-78, -450, 4], [-196, -398, 6], [-188, -412, 3.5], [-300, -462, 4],
  [-652, -424, 7], [-668, -416, 4], [-862, -424, 6], [-1008, -398, 8], [-1018, -380, 4.5], [-980, -290, 6], [-1088, -160, 8], [-1078, -194, 4], [-1000, 60, 6], [-930, 146, 5], [-576, 170, 6], [-588, 156, 4], [-508, 188, 6], [-440, 150, 5],
];
/** Where there is a sandy beach. Everywhere else the land ends in a cliff. */
const COVES: [x: number, z: number, r: number][] = [
  [384, -36, 58], [-166, -324, 62], [28, -390, 52], [-396, -392, 46], [-734, 50, 74], [-944, -270, 40], [-590, 50, 56], [-852, 72, 44], [-446, 106, 64], [228, -396, 30],
];
/** The beach in the south goes on a little way round both corners. */
const SANDY = { x0: -430, x1: 366, from: -60, z: -20 };

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The finished line, with all its small bumps and nicks. */
export const OUTLINE: readonly At[] = (() => {
  const line = new Curve([...SOUTH, ...AROUND].map(([x, z]) => ({ x, y: 0, z })), true);
  const first = line.nearest(...SOUTH.at(-1)!, 9)!.s, last = line.length, n = Math.round(last / 3);
  return Array.from({ length: n }, (_, i): At => {
    const { x, z, heading, s } = line.at((last * i) / n);
    if (s < first) return [x, z];
    // Smaller and smaller waves on larger ones. None at both ends, where the beach goes on, and few on sand.
    const rough = smooth(0, 50, Math.min(s - first, last - s)) * (0.35 + 0.65 * (1 - sandAt(x, z)));
    const off = rough * (6 * Math.sin(s * 0.052 + 1) + 4.4 * Math.sin(s * 0.117 + 2 * Math.sin(s * 0.021)) + 2.6 * Math.sin(s * 0.27 + 1.7 * Math.sin(s * 0.043)) + 1.3 * Math.sin(s * 0.61));
    return [x + Math.cos(heading) * off, z - Math.sin(heading) * off];
  });
})();

/** How much of the coast here is sand, from 0 for a cliff to 1. */
export function sandAt(x: number, z: number): number {
  let sand = z > SANDY.from && x > SANDY.x0 && x < SANDY.x1 ? smooth(SANDY.from, SANDY.z, z) * smooth(SANDY.x0, WEST_END, x) * smooth(SANDY.x1, EAST_END, x) : 0;
  if (sand === 1) return 1;
  for (const [cx, cz, r] of COVES) {
    const far = Math.hypot(x - cx, z - cz);
    if (far < r * 1.3) sand = Math.max(sand, 1 - smooth(r * 0.6, r, far + r * 0.12 * (Math.sin(x * 0.11 + cz) + Math.sin(z * 0.13 + cx))));
  }
  return sand;
}

/** Everything further from the water's edge than this counts as just this far. */
export const REACH = 84;
/** The map of distances: squares of `CELL` metres, whose corners lie on the straight beach. */
export const CELL = 4;
export const CHART = (() => {
  const xs = OUTLINE.map(([x]) => x), zs = OUTLINE.map(([, z]) => z), down = (v: number) => Math.floor(v / CELL) * CELL;
  const x0 = down(Math.min(...xs) - REACH - 40), z0 = down(Math.min(...zs) - REACH - 8) + (SHORE_Z % CELL);
  return { x0, z0, w: Math.ceil((Math.max(...xs) + REACH + 40 - x0) / CELL) + 1, d: Math.ceil((Math.max(...zs) + REACH + 40 - z0) / CELL) + 1 };
})();

/** Metres out to sea at every corner, row by row, and below 0 on land. */
export const DISTANCES = (() => {
  const { x0, z0, w, d } = CHART, near = new Float32Array(w * d).fill(REACH), ring = [...OUTLINE, OUTLINE[0]];
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - REACH - x0) / CELL)), i1 = Math.min(w - 1, Math.floor((Math.max(ax, bx) + REACH - x0) / CELL));
    const j0 = Math.max(0, Math.ceil((Math.min(az, bz) - REACH - z0) / CELL)), j1 = Math.min(d - 1, Math.floor((Math.max(az, bz) + REACH - z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
      const x = x0 + k * CELL, z = z0 + j * CELL, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), far = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (far < near[j * w + k]) near[j * w + k] = far;
    }
  }
  // Inside or outside: every time a row crosses the line, it changes.
  for (let j = 0; j < d; j++) {
    const z = z0 + j * CELL + 1e-4, cuts: number[] = [];
    for (let i = 1; i < ring.length; i++) {
      const [ax, az] = ring[i - 1], [bx, bz] = ring[i];
      if (az > z !== bz > z) cuts.push(ax + ((z - az) / (bz - az)) * (bx - ax));
    }
    cuts.sort((a, b) => a - b);
    for (let c = 0; c + 1 < cuts.length; c += 2) for (let k = Math.max(0, Math.ceil((cuts[c] - x0) / CELL)); k < w && x0 + k * CELL <= cuts[c + 1]; k++) near[j * w + k] *= -1;
  }
  for (const [sx, sz, r] of STACKS) for (let j = Math.max(0, Math.floor((sz - z0) / CELL) - 24); j < Math.min(d, (sz - z0) / CELL + 24); j++) for (let k = Math.max(0, Math.floor((sx - x0) / CELL) - 24); k < Math.min(w, (sx - x0) / CELL + 24); k++) {
    const a = Math.atan2(x0 + k * CELL - sx, z0 + j * CELL - sz), far = Math.hypot(x0 + k * CELL - sx, z0 + j * CELL - sz) - r * (1 + 0.18 * Math.sin(a * 3 + sx));
    if (far < near[j * w + k]) near[j * w + k] = far;
  }
  return near;
})();

/** How far out to sea a place is, in metres from the water's edge, or how far inland, below 0. */
export function offCoast(x: number, z: number): number {
  const { x0, z0, w, d } = CHART, u = (x - x0) / CELL, v = (z - z0) / CELL;
  if (!(u >= 0 && v >= 0 && u < w - 1 && v < d - 1)) return REACH;
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * w + i, D = DISTANCES;
  return (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + w] * (1 - a) + D[k + w + 1] * a) * b;
}

const EDGES = new Map<number, number>();
/** Where the beach in front of the town meets the water, by how far east or west that is. */
export function shoreAt(x: number): number {
  const key = Math.round(x * 20);
  let z = EDGES.get(key);
  if (z === undefined) {
    let [land, sea] = [44, 78];
    for (let i = 0; i < 24; i++) { const middle = (land + sea) / 2; if (offCoast(x, middle) < 0) land = middle; else sea = middle; }
    EDGES.set(key, (z = Math.round(((land + sea) / 2) * 1e5) / 1e5));
  }
  return z;
}
