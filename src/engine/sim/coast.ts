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
  [354, 62], [380, 72], [412, 86], [446, 90], [474, 78], [486, 56], [468, 34], [434, 24], [404, 12], [382, -12], [370, -44], [367, -80], [376, -116], [390, -148],
  // The arm in the north-east, which bends round a bay of its own.
  [408, -186], [440, -214], [482, -222], [524, -210], [556, -182], [578, -146], [604, -122], [636, -126], [656, -156], [662, -200], [652, -252], [626, -304], [586, -350], [538, -386], [484, -410], [430, -418], [376, -406], [330, -386],
  [286, -388], [244, -404], [206, -398], [176, -374], [142, -366], [104, -378], [62, -374], [24, -354], [-18, -350], [-58, -366], [-100, -384], [-142, -382], [-172, -358], [-184, -324], [-196, -290], [-222, -262],
  // The great bay between the mountains and the canyon, which leaves only a narrow neck of land for the bus.
  [-258, -240], [-300, -226], [-344, -216], [-386, -204], [-412, -174], [-420, -136], [-446, -116], [-482, -106], [-514, -86], [-546, -80], [-572, -98], [-588, -134], [-594, -180], [-584, -228], [-572, -276], [-566, -326], [-578, -372], [-610, -398],
  [-650, -402], [-694, -398], [-730, -406], [-756, -424], [-784, -446],
  // The long arm in the north, which bends east, with a head at its end.
  [-818, -470], [-856, -506], [-892, -552], [-906, -606], [-890, -654], [-850, -684], [-800, -696], [-752, -712], [-722, -746], [-720, -792], [-746, -834], [-794, -860], [-850, -866], [-906, -850], [-954, -816], [-988, -768], [-1012, -712], [-1030, -652], [-1040, -590], [-1036, -528],
  [-1022, -468], [-1024, -416], [-1012, -366], [-984, -322], [-962, -284], [-956, -240], [-970, -198], [-984, -156], [-984, -112], [-994, -76],
  // The foot in the south-west.
  [-1024, -48], [-1068, -34], [-1112, -14], [-1156, 14], [-1200, 48], [-1242, 86], [-1280, 122], [-1296, 150], [-1280, 170], [-1240, 168], [-1194, 158], [-1144, 160], [-1096, 166], [-1050, 160], [-1006, 138], [-962, 108], [-920, 86], [-880, 74], [-836, 66], [-796, 60], [-766, 57], [-743, 47], [-727, 46],
  [-710, 60], [-700, 82], [-688, 106], [-664, 124], [-630, 128], [-598, 116], [-574, 96], [-548, 78], [-516, 70], [-482, 74], [-446, 80], [-412, 68],
];
/** Rocks that stand in the sea, and how large they are. */
const STACKS: [x: number, z: number, r: number][] = [
  [500, 96, 6], [512, 80, 4], [420, -150, 6], [682, -178, 8], [676, -150, 5], [610, -98, 5], [452, -434, 6], [664, -300, 6], [250, -424, 6], [262, -432, 3.5], [-104, -408, 6], [-120, -414, 4],
  // In the great bay, some with room for a tree or two.
  [-300, -300, 13], [-322, -288, 7], [-284, -322, 6], [-470, -170, 9], [-486, -160, 5], [-440, -390, 16], [-462, -404, 8], [-418, -372, 7], [-520, -300, 6], [-226, -300, 5],
  [-660, -430, 7], [-676, -424, 5], [-840, -620, 9], [-826, -610, 5], [-700, -776, 6], [-800, -890, 8], [-816, -884, 5], [-1040, -760, 9], [-1054, -746, 6], [-1064, -560, 6], [-1050, -400, 8],
  [-990, -290, 7], [-1020, -100, 6], [-1150, -14, 6], [-1322, 160, 8], [-1330, 144, 5], [-1090, 190, 6], [-860, 100, 7], [-876, 108, 4], [-640, 158, 7], [-656, 152, 4.5], [-530, 106, 5],
];
/** Where there is a sandy beach. Everywhere else the land ends in a cliff. */
const COVES: [x: number, z: number, r: number][] = [
  [364, -70, 62], [486, -222, 60], [660, -210, 40], [30, -352, 50], [-250, -244, 66], [-500, -92, 62], [-584, -200, 48], [-896, -606, 66], [-722, -770, 44], [-1036, -560, 46],
  [-958, -250, 44], [-1110, -14, 40], [-1120, 164, 60], [-734, 50, 60], [-552, 82, 56], [-446, 80, 60], [230, -400, 26],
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
