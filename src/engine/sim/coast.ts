import { sheet } from './atlas';
import { Curve } from './curve';
import { nearby } from './nearby';

/**
 * The outline of the mainland: an island with bays, headlands, coves and rocks in the water in front of its cliffs. The height
 * of the ground, its colours, the surf and the sound of the sea all go by it. No three.js in here, and nothing of the land itself.
 *
 * Where something stands on the beach with its feet in the water, such as the harbour, the water's edge is a straight line that it was
 * built on: see `BEACHES`. Along the rest the coast may go anywhere, as long as it keeps some 30 m away from whatever stands on the land.
 */

/** Where the beach in front of the town meets the water. The places that moved take their own piece of it with them, see atlas.ts. */
export const SHORE_Z = 52.5;

type At = readonly [x: number, z: number];
const WEST = sheet('canyon');
/** The south, from the canyon in the west to the far east. Mostly capes and bays, with a short straight beach for each place that needs one. */
const SOUTH: At[] = [
  [-1950, -160], [-1936, -110], [-1930, -40], [-1926, 40], [-1910, 130], [-1880, 230], [-1840, 320], [-1780, 392], [-1700, 424], [-1620, 412], [-1560, 366], [-1520, 310], [-1488, 262], [-1446, 236], [-1396, 232], [-1350, 250], [-1310, 288], [-1270, 288], [-1250, 262], [-1232, 238],
  // The Deep End, and the cape between it and Wallop Bay.
  [-1218, 224], [-1200, 222.5], [-1180, 222.5], [-1160, 222.5], [-1134, 222.5], [-1118, 232], [-1096, 276], [-1060, 318], [-1014, 318], [-980, 280], [-960, 220], [-948, 150], [-944, 80], [-936, 20], [-918, -28], [-888, -46], [-860, -47.5], [-830, -47.5], [-800, -47.5], [-770, -47.5], [-740, -47.5],
  // The cape west of Saltmere, its cove, and Whale Bay.
  [-714, -42], [-690, -14], [-672, 34], [-660, 90], [-644, 148], [-612, 194], [-572, 208], [-540, 192], [-522, 160], [-504, 141], [-482, 139], [-462, 146], [-446, 138], [-432, 112], [-422, 90], [-406, 72], [-386, 58], [-366, 53], [-357, 52.5], [-344, 60], [-328, 67], [-308, 65], [-292, 57], [-280, 52.5], [-262, 50],
  // The long cape between Whale Bay and the town, and the small one that the bridge to Arena Island leaves from.
  [-246, 60], [-234, 96], [-218, 136], [-192, 156], [-166, 138], [-150, 100], [-138, 68], [-128, 54.5], [-119, SHORE_Z], [-112, SHORE_Z], [-104, SHORE_Z], [-97, SHORE_Z], [-60, 53], [-20, SHORE_Z], [-8, SHORE_Z], [14, SHORE_Z], [30, SHORE_Z], [37, 54], [43, 60], [48, 74], [54, 90], [66, 95], [78, 90], [85, 76], [90, 62], [98, 54],
  // The harbour, and the cape with the lighthouse.
  [113, SHORE_Z], [126, 53], [138, 58], [150, 68], [164, 68.5], [200, 68.5], [232, 68.5], [262, 68.5], [284, 74], [300, 92], [314, 110], [330, 108], [342, 86], [346, 50], [348, 6], [350, -44], [368, -84], [400, -100], [436, -92], [462, -60], [478, -14], [488, 28],
  // Whirligig Pier, the bay past it, and the cape in the south-east.
  [502, 52], [525, 58], [568, 61], [600, 67], [624, 66], [650, 50], [672, 14], [694, -28], [724, -56], [762, -54], [790, -22], [808, 26], [828, 76], [862, 108], [906, 112], [944, 84], [970, 38], [996, 4], [1036, -10], [1084, -6], [1130, -16], [1160, -44], [1168, -90],
];
/** From there round by the north and back, seen on the map. */
const AROUND: At[] = [
  // The headland with the Titans' Pit, the bay of the Frozen Crown, and its cape.
  [1152, -128], [1120, -148], [1080, -150], [1046, -180], [1040, -220], [1066, -258], [1112, -280], [1160, -286], [1210, -300], [1250, -336], [1262, -386], [1240, -430], [1196, -452], [1140, -456], [1080, -462], [1030, -486], [1004, -520], [996, -570], [1006, -620], [1040, -660], [1092, -690], [1140, -730], [1160, -790], [1136, -846], [1080, -880], [1010, -890],
  [950, -872], [900, -846], [850, -826], [790, -812], [730, -822], [680, -812], [630, -776], [606, -726], [590, -670], [566, -626], [530, -596], [480, -580], [430, -566], [380, -540], [330, -500], [290, -450], [254, -396], [214, -346], [180, -322], [140, -318], [100, -334],
  // The headland behind the forest, where the bridge to the Wilds leaves, and Cheese Mountain's coast.
  [60, -350], [28, -362], [-2, -360], [-26, -338], [-48, -312], [-80, -296], [-120, -300], [-160, -324], [-200, -352], [-236, -392], [-262, -440], [-300, -490], [-330, -540], [-346, -600], [-370, -660], [-420, -706], [-480, -728], [-540, -748], [-600, -760], [-660, -772], [-720, -764], [-790, -742], [-860, -716], [-930, -694], [-990, -650],
  // The narrow inlet behind the Paint Works, and the bay before the canyon.
  [-1022, -590], [-1030, -530], [-1040, -486], [-1066, -474], [-1110, -510], [-1170, -536], [-1240, -540], [-1310, -530], [-1356, -496], [-1384, -450], [-1400, -400], [-1424, -350], [-1460, -310], [-1510, -280], [-1570, -262], [-1630, -250], [-1700, -252], [-1760, -240], [-1810, -206], [-1860, -196], [-1920, -230], [-1980, -272],
  ...WEST.line([
    [-572, -98], [-588, -134], [-594, -180], [-584, -228], [-572, -276], [-566, -326], [-578, -372], [-610, -398], [-650, -402], [-694, -398], [-730, -406], [-756, -424], [-784, -446],
    // The long arm in the north, which bends east, with a head at its end.
    [-818, -470], [-856, -506], [-892, -552], [-906, -606], [-890, -654], [-850, -684], [-800, -696], [-752, -712], [-722, -746], [-720, -792], [-746, -834], [-794, -860], [-850, -866], [-906, -850], [-954, -816], [-988, -768], [-1012, -712], [-1030, -652], [-1040, -590], [-1036, -528],
    [-1022, -468], [-1024, -416], [-1012, -366], [-984, -322], [-962, -284], [-956, -240], [-970, -198], [-984, -156], [-984, -112], [-994, -76],
    // The foot in the south-west.
    [-1024, -48], [-1068, -34], [-1112, -14], [-1156, 14], [-1200, 48], [-1242, 86], [-1280, 122], [-1296, 150], [-1280, 170], [-1240, 168], [-1194, 158], [-1144, 160], [-1096, 166], [-1050, 160], [-1006, 138], [-962, 108], [-920, 86], [-880, 74], [-836, 66], [-796, 60], [-766, 57], [-743, 47], [-727, 46],
    [-710, 60], [-700, 82], [-688, 106], [-664, 124], [-630, 128], [-598, 116], [-574, 96], [-548, 78], [-516, 70], [-486, 74],
  ] as const),
];
/** Where the bridges to the islands leave the mainland: the first point of each on the ground, its height, and which way it goes. */
export const BRIDGE_HEADS = {
  arena: { x: 64, z: 90, y: 0, heading: 0 },
  wilds: { x: 12, z: -352, y: 11, heading: Math.PI },
} as const;
/** Rocks that stand in the sea, and how large they are. */
const STACKS: [x: number, z: number, r: number][] = [
  [354, 126, 6], [372, 118, 4], [384, -56, 6], [404, -40, 4], [508, 96, 5], [880, 138, 7], [896, 146, 4], [1186, -60, 6], [1096, -210, 9], [1112, -222, 5], [1284, -400, 8], [1278, -424, 5], [1050, -560, 9], [1070, -574, 5], [1186, -800, 7], [1000, -916, 8], [660, -826, 6], [560, -668, 6], [316, -528, 7], [330, -540, 4],
  [180, -356, 6], [100, -368, 5], [-120, -334, 9], [-138, -346, 5], [-284, -404, 7], [-380, -716, 8], [-394, -728, 4.5], [-620, -794, 7], [-1006, -690, 6], [-1062, -590, 9], [-1080, -604, 5], [-1090, -566, 6], [-1430, -430, 13], [-1452, -410, 7], [-1470, -380, 5], [-1660, -290, 9], [-1676, -298, 5], [-1880, -262, 7],
  [-1960, 60, 6], [-1900, 330, 8], [-1890, 346, 5], [-1690, 452, 7], [-1540, 400, 6], [-1420, 268, 6], [-1330, 316, 6], [-1040, 348, 8], [-1026, 356, 4.5], [-920, 120, 6], [-912, 108, 4], [-600, 226, 6], [-586, 232, 4], [-196, 186, 7], [-184, 192, 4],
  ...WEST.line([
    [-660, -430, 7], [-676, -424, 5], [-840, -620, 9], [-826, -610, 5], [-700, -776, 6], [-800, -890, 8], [-816, -884, 5], [-1040, -760, 9], [-1054, -746, 6], [-1064, -560, 6], [-1050, -400, 8],
    [-990, -290, 7], [-1020, -100, 6], [-1150, -14, 6], [-1322, 160, 8], [-1330, 144, 5], [-1090, 190, 6], [-860, 100, 7], [-876, 108, 4], [-640, 158, 7], [-656, 152, 4.5],
  ] as const),
];
/**
 * Beaches in front of places that stand in the water, where the coast has no bumps at all: from x0 to x1 and z0 to z1, and with a bit more
 * sand past each end.
 */
const BEACHES: [x0: number, x1: number, z0: number, z1: number][] = [
  [-1226, -1126, 150, 260], [-884, -730, -110, 10], [-526, -450, 90, 170], [-368, -262, 0, 90], [-136, 134, 0, 130], [146, 268, 10, 110], [500, 636, 10, 100],
];
const FADES = 24;
/** Other sandy coves. Everywhere else the land ends in a cliff. */
const COVES: [x: number, z: number, r: number][] = [
  [-1400, 236, 70], [-944, 90, 60], [350, -20, 60], [414, -96, 50], [744, -54, 66], [1010, 0, 56], [1080, -156, 60], [1002, -560, 66], [600, -700, 44], [270, -424, 50], [130, -320, 60], [-90, -298, 56], [-250, -416, 50], [-450, -718, 60], [-1050, -480, 50], [-1390, -420, 56], [-1640, -252, 80],
  ...WEST.line([
    [-584, -200, 48], [-896, -606, 66], [-722, -770, 44], [-1036, -560, 46], [-958, -250, 44], [-1110, -14, 40], [-1120, 164, 60], [-734, 50, 60], [-552, 82, 56],
  ] as const),
];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const beachesNear = nearby(BEACHES, ([x0, x1, z0, z1]) => [x0 - FADES, x1 + FADES, z0 - FADES, z1 + FADES]);
const covesNear = nearby(COVES, ([x, z, r]) => [x - r * 1.3, x + r * 1.3, z - r * 1.3, z + r * 1.3]);
/** How far a place lies inside one of the straight beaches, 0 to 1. */
function beachAt(x: number, z: number): number {
  let sand = 0;
  for (const [x0, x1, z0, z1] of beachesNear(x, z)) {
    sand = Math.max(sand, smooth(x0 - FADES, x0, x) * smooth(x1 + FADES, x1, x) * smooth(z0 - FADES, z0, z) * smooth(z1 + FADES, z1, z));
  }
  return sand;
}

/** The finished line, with all its small bumps and nicks. */
export const OUTLINE: readonly At[] = (() => {
  const line = new Curve([...SOUTH, ...AROUND].map(([x, z]) => ({ x, y: 0, z })), true), last = line.length, n = Math.round(last / 3);
  return Array.from({ length: n }, (_, i): At => {
    const { x, z, heading, s } = line.at((last * i) / n);
    // Smaller and smaller waves on larger ones. None on the straight beaches, and few on sand. The line meets itself at the canyon.
    const rough = (1 - beachAt(x, z)) * smooth(0, 50, Math.min(s, last - s)) * (0.35 + 0.65 * (1 - sandAt(x, z)));
    if (!rough) return [x, z];
    const off = rough * (6 * Math.sin(s * 0.052 + 1) + 4.4 * Math.sin(s * 0.117 + 2 * Math.sin(s * 0.021)) + 2.6 * Math.sin(s * 0.27 + 1.7 * Math.sin(s * 0.043)) + 1.3 * Math.sin(s * 0.61));
    return [x + Math.cos(heading) * off, z - Math.sin(heading) * off];
  });
})();

/** How much of the coast here is sand, from 0 for a cliff to 1. */
export function sandAt(x: number, z: number): number {
  let sand = beachAt(x, z);
  if (sand === 1) return 1;
  for (const [cx, cz, r] of covesNear(x, z)) {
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

const EDGES = new Map<string, number>();
/** Where a beach in the south meets the water, by how far east or west that is, and about where to look. The town's beach, if nothing else is said. */
export function shoreAt(x: number, about: number = SHORE_Z): number {
  const key = `${Math.round(x * 20)} ${about}`;
  let z = EDGES.get(key);
  if (z === undefined) {
    let [land, sea] = [about - 8.5, about + 25.5];
    for (let i = 0; i < 24; i++) { const middle = (land + sea) / 2; if (offCoast(x, middle) < 0) land = middle; else sea = middle; }
    EDGES.set(key, (z = Math.round(((land + sea) / 2) * 1e5) / 1e5));
  }
  return z;
}
