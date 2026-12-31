import { sheet } from './atlas';
import { CELL as FINE, CHART, DISTANCES, offCoast, REACH } from './coast';
import { nearby } from './nearby';
import { makeRng } from './rng';

/**
 * The open country of the mainland: which landscape lies where, how high the hills are, and where the small towns, hamlets and farms
 * stand. Everything built out there (roads, railways, houses) goes by it, so it knows nothing of them. land.ts puts it all together.
 */

export type RegionId = 'forest' | 'fields' | 'redrock' | 'steppe' | 'snow' | 'pines' | 'pastures' | 'birches' | 'moor' | 'dunes' | 'marsh' | 'storm' | 'mountains' | 'meadow';
/** Where each region lies: its middle, and how far it reaches along x and z. Between them there are meadows. */
const REGIONS: readonly (readonly [id: RegionId, x: number, z: number, rx: number, rz: number])[] = [
  ['forest', -350, -1450, 1150, 1000], ['fields', -1250, -560, 850, 520], ['redrock', -5150, -2400, 900, 1300], ['steppe', -4100, -1550, 950, 800],
  ['snow', 1650, -4150, 1200, 760], ['pines', 700, -3350, 1050, 620], ['pastures', -1500, -3500, 980, 760], ['birches', 2250, -2000, 1000, 760], ['moor', 3700, -780, 950, 720],
  ['dunes', -4250, 1080, 720, 820], ['marsh', -3260, 250, 560, 480], ['storm', 3750, -3250, 850, 760], ['mountains', 760, -1900, 620, 560], ['mountains', -2950, -1500, 560, 420],
];

/** Small towns (3), hamlets (2) and lone farms (1) in the country. */
export interface Settlement { id: number; x: number; z: number; size: 1 | 2 | 3; name: string | null; /** How high its ground is, and how far that is level. */ y: number; r: number }
const PLACES: readonly (readonly [x: number, z: number, size: 1 | 2 | 3, name?: string])[] = [
  [-1960, 300, 3, 'Saltmere'], [1900, 120, 3, 'Barleywick'], [40, -2820, 3, 'Lakeside'], [-3330, 330, 3, 'Reedham'], [2950, -1720, 3, 'Birchwick'], [-2000, -1500, 3, 'Haybury'],
  [-4720, -1250, 3, 'Dusty Spur'], [3250, 330, 3, 'Gullsend'], [700, -1330, 3, 'Pickaxe'], [-560, -1620, 2, 'Mossy Hollow'], [1330, -820, 2, 'Applewood'], [-2620, -180, 2, 'Goosegreen'],
  [-4180, 520, 2, 'Sandy Bottom'], [3700, -3080, 2, 'Stormhaven'], [1080, -3250, 2, 'Coldfoot'], [-2000, -2850, 2, 'Upper Cheddar'], [-820, -3560, 2, 'Nether Cheddar'], [-5380, -2850, 2, 'Red Gulch'],
  [3560, -1180, 2, 'Heather Edge'], [2250, -3150, 2, 'Frostpine'], [-3500, -2100, 2, 'Lonepine'], [-5080, 200, 2, 'Westward'], [950, 150, 2, 'Otterford'], [-950, -820, 2, 'Millbrook'],
  [1650, -1420, 2, 'Two Barns'], [-1500, -300, 1], [-2300, -900, 1], [-700, -420, 1], [560, -520, 1], [1500, -350, 1], [2500, -150, 1], [2850, -1150, 1], [3950, -500, 1], [3300, 850, 1],
  [2050, -2300, 1], [1200, -2150, 1], [3150, -2380, 1], [-1350, -2050, 1], [-1650, -2450, 1], [-280, -2050, 1], [-2700, 300, 1], [-3700, -700, 1], [-4000, -1150, 1], [-4650, 150, 1], [-4550, 1000, 1],
  [-3900, 900, 1], [-5550, -1900, 1], [-4600, -3200, 1], [-3900, -3000, 1], [-1900, -3900, 1], [400, -3500, 1], [2500, -4250, 1], [4150, -3350, 1], [4250, -1500, 1], [-3050, -700, 1], [200, -1000, 1],
  [-150, -600, 1],
];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Soft noise without any rows, about -1 to 1, with bumps some `size` metres apart. */
const LEAN = Array.from({ length: 64 }, (_, i) => [Math.cos((i / 64) * Math.PI * 2), Math.sin((i / 64) * Math.PI * 2)] as const);
const leanAt = (i: number, j: number, a: number, b: number) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const l = LEAN[(h ^ (h >>> 16)) & 63];
  return l[0] * a + l[1] * b;
};
export function rolling(x: number, z: number, size: number): number {
  const u = (x * 0.8 - z * 0.6) / size, v = (x * 0.6 + z * 0.8) / size, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const p = a * a * a * (a * (a * 6 - 15) + 10), q = b * b * b * (b * (b * 6 - 15) + 10);
  return 1.5 * mix(mix(leanAt(i, j, a, b), leanAt(i + 1, j, a - 1, b), p), mix(leanAt(i, j + 1, a, b - 1), leanAt(i + 1, j + 1, a - 1, b - 1), p), q);
}
const hills = (x: number, z: number, size: number) => 0.62 * rolling(x, z, size) + 0.28 * rolling(z + 51, x - 17, size * 0.47) + 0.12 * rolling(x - 23, z + 71, size * 0.21);
/** Ridges and valleys, 0 to 1. */
const ridges = (x: number, z: number, size: number) => { const a = 1 - Math.abs(rolling(x, z, size)), b = 1 - Math.abs(rolling(z + 37, x + 91, size * 0.46)), c = 1 - Math.abs(rolling(x - 13, z + 7, size * 0.2)); return clamp(a * a * 0.62 + a * b * b * 0.3 + b * c * 0.12); };
/** Table lands in steps: `v` from 0 to 1 becomes steep cliffs with ledges between them. */
const steps = (v: number) => { const t = clamp(v) * 4, i = Math.floor(t); return (i + smooth(0.62, 0.94, t - i)) / 4; };

/** How high the land is in the middle of a region, before the sea, rivers and houses pull it down. */
const HIGH: Record<RegionId, (x: number, z: number) => number> = {
  forest: (x, z) => 13 + 17 * hills(x, z, 420),
  fields: (x, z) => 6 + 6 * hills(x, z, 380),
  redrock: (x, z) => 5 + 3 * rolling(x, z, 90) + 58 * steps(0.42 + 0.85 * hills(x, z, 460)),
  steppe: (x, z) => 11 + 12 * hills(x, z, 520),
  snow: (x, z) => 26 + 78 * ridges(x, z, 430),
  pines: (x, z) => 20 + 26 * hills(x, z, 400),
  pastures: (x, z) => 26 + 26 * hills(x, z, 460),
  birches: (x, z) => 15 + 20 * hills(x, z, 340),
  moor: (x, z) => 24 + 13 * hills(x, z, 480) + 3 * rolling(x, z, 60),
  // Long dunes, side by side, with one steep side.
  dunes: (x, z) => { const s = (x * 0.8 + z * 0.6 + 34 * rolling(x, z, 190)) / 96, t = s - Math.floor(s); return 4 + 5 * hills(x, z, 420) + 11 * (0.6 + 0.4 * rolling(x, z, 240)) * smooth(0, 0.72, t) * (1 - smooth(0.72, 1, t)); },
  marsh: (x, z) => 0.7 + 0.9 * rolling(x, z, 70),
  storm: (x, z) => 26 + 34 * ridges(x, z, 390) + 8 * hills(x, z, 150),
  mountains: (x, z) => 20 + 52 * ridges(x, z, 400),
  meadow: (x, z) => 10 + 11 * hills(x, z, 400),
};

/** What share each region has in a place. The largest comes first. */
export function regionsAt(x: number, z: number): [RegionId, number][] {
  const u = x + 130 * rolling(x, z, 310) + 40 * rolling(x, z, 90), v = z + 130 * rolling(x + 400, z, 310) + 40 * rolling(x, z + 400, 90);
  const found: [RegionId, number][] = [];
  let left = 1;
  for (const [id, rx, rz, w, d] of REGIONS) {
    const e = Math.hypot((u - rx) / w, (v - rz) / d);
    if (e < 1.12) found.push([id, 1 - smooth(0.78, 1.12, e)]);
  }
  const all = found.reduce((s, [, w]) => s + w, 0);
  if (all > 1) for (const f of found) f[1] /= all;
  left -= Math.min(1, all);
  if (left > 0) found.push(['meadow', left]);
  return found.sort((a, b) => b[1] - a[1]);
}
export const regionOf = (x: number, z: number) => regionsAt(x, z)[0][0];

// --- How far it is to the water ----------------------------------------------

/** Squares of the coarse maps, and how far they look. */
const WIDE = 32, FAR = 520;
/** Coarse maps of how far it is to the sea, and to the nearest river or lake. Spread from square to square, which is near enough. */
const WATER = (() => {
  const { x0, z0, w, d } = CHART, k = WIDE / FINE, W = Math.ceil(w / k) + 1, D = Math.ceil(d / k) + 1, at = (i: number, j: number) => DISTANCES[Math.min(d - 1, j * k) * w + Math.min(w - 1, i * k)];
  const sea = new Float32Array(W * D).fill(FAR), fresh = new Float32Array(W * D).fill(FAR), wet = new Uint8Array(W * D);
  // The sea is whatever water can be reached from the corner of the map without squeezing into a river.
  const queue = [0];
  wet[0] = 1;
  while (queue.length) {
    const c = queue.pop()!, i = c % W, j = (c - i) / W;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = i + a, f = j + b, n = f * W + e; if (e >= 0 && f >= 0 && e < W && f < D && !wet[n] && at(e, f) > 17) { wet[n] = 1; queue.push(n); } }
  }
  // Close to the water, the fine map says how far it is. Which kind of water, the nearest wet square says.
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const o = at(i, j), n = j * W + i; if (wet[n]) sea[n] = 0; else if (o > -20) fresh[n] = Math.max(0, -o); }
  // A square on the shore of the sea isn't on a river, even if it is not in the water itself.
  for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i; if (fresh[n] < 20 && [1, -1, W, -W].some((s) => wet[n + s])) { sea[n] = Math.min(sea[n], fresh[n]); } }
  for (const map of [sea, fresh]) {
    const pass = (n: number, m: number, step: number) => { if (m >= 0 && m < map.length && map[m] + step < map[n]) map[n] = map[m] + step; };
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const n = j * W + i; if (i) pass(n, n - 1, WIDE); if (j) { pass(n, n - W, WIDE); if (i) pass(n, n - W - 1, WIDE * 1.41); if (i < W - 1) pass(n, n - W + 1, WIDE * 1.41); } }
    for (let j = D - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const n = j * W + i; if (i < W - 1) pass(n, n + 1, WIDE); if (j < D - 1) { pass(n, n + W, WIDE); if (i) pass(n, n + W - 1, WIDE * 1.41); if (i < W - 1) pass(n, n + W + 1, WIDE * 1.41); } }
  }
  return { x0, z0, W, D, sea, fresh };
})();
/** Smooth between the squares: every place is a mixture of the nine round it. */
function onMap(map: Float32Array, x: number, z: number): number {
  const u = (x - WATER.x0) / WIDE, v = (z - WATER.z0) / WIDE, i = Math.round(u), j = Math.round(v), W = WATER.W;
  if (i < 1 || j < 1 || i >= W - 1 || j >= WATER.D - 1) return 0;
  const p = u - i, q = v - j, k = j * W + i, a = (0.5 - p) ** 2 / 2, c = (0.5 + p) ** 2 / 2, b = 1 - a - c, row = (n: number) => map[n - 1] * a + map[n] * b + map[n + 1] * c;
  const d = (0.5 - q) ** 2 / 2, f = (0.5 + q) ** 2 / 2;
  return row(k - W) * d + row(k) * (1 - d - f) + row(k + W) * f;
}
/** Metres to the sea, and to the nearest river or lake, up to some 500. */
export const toSea = (x: number, z: number) => onMap(WATER.sea, x, z);
export const toFresh = (x: number, z: number) => onMap(WATER.fresh, x, z);

/** A coarse map of which water is fresh: 0 out at sea, 1 on rivers and lakes, and a little of both where a river runs out. For the shaders. */
export function freshWater(): { x0: number; z0: number; w: number; d: number; cell: number; share: Float32Array } {
  const { x0, z0, W: w, D: d, sea, fresh } = WATER;
  return { x0, z0, w, d, cell: WIDE, share: sea.map((s, n) => clamp((s - fresh[n]) / 90 + 0.1)) };
}

// --- Peaks -------------------------------------------------------------------

/** Places that keep the ground they were built on: a circle, and how far it takes from there to the open country. */
const [cathedral, cheese, paintworks, gorgon, canyon, mine, crown, pit, whalebay, wallop, deepend, pier, gramophone] = (['cathedral', 'cheese', 'paintworks', 'gorgon', 'canyon', 'mine', 'crown', 'pit', 'whalebay', 'wallop', 'deepend', 'pier', 'gramophone'] as const).map(sheet);
export const KEEPS: readonly (readonly [x: number, z: number, r: number, fade: number])[] = [
  [0, -30, 250, 500], [cathedral.x(-196), cathedral.z(-20), 100, 260], [cheese.x(-55), cheese.z(-225), 210, 420], [paintworks.x(-302), paintworks.z(-80), 160, 300], [gorgon.x(-434), gorgon.z(-26), 95, 260],
  [canyon.x(-790), canyon.z(-190), 270, 300], [mine.x(80), mine.z(-180), 90, 260], [crown.x(240), crown.z(-236), 170, 420], [pit.x(198), pit.z(-34), 100, 280], [whalebay.x(-65), 380, 110, 260], [wallop.x(-187), wallop.z(20), 110, 260],
  [deepend.x(-312), deepend.z(30), 110, 260], [pier.x(270), pier.z(30), 100, 260], [gramophone.x(290), gramophone.z(-35), 110, 260],
];
const keepsNear = nearby(KEEPS, ([x, z, r, f]) => [x - r - f, x + r + f, z - r - f, z + r + f]);
/** How much of a place is open country, from 0 where something was built on ground of its own to 1. */
export function openAt(x: number, z: number): number {
  let open = 1;
  for (const [kx, kz, r, fade] of keepsNear(x, z)) open = Math.min(open, smooth(r, r + fade, Math.hypot(x - kx, z - kz)));
  return open;
}

/** Mountains that stand by themselves or in chains: where, how high, how far they reach. */
type Peak = readonly [x: number, z: number, h: number, r: number];
const RANGES: readonly (readonly [region: RegionId, x: number, z: number, rx: number, rz: number, many: number, high: number])[] = [
  ['snow', 1650, -4200, 850, 560, 30, 170], ['mountains', 700, -1950, 480, 420, 13, 105], ['mountains', -2950, -1560, 420, 260, 9, 70], ['pastures', -1500, -3650, 700, 480, 13, 90], ['storm', 3950, -3250, 420, 480, 11, 80], ['pines', 700, -3300, 500, 380, 8, 80],
];
const PEAKS: readonly Peak[] = (() => {
  const r = makeRng(77), out: Peak[] = [];
  for (const [, cx, cz, rx, rz, many, high] of RANGES) for (let i = 0, tries = 0; i < many && tries < many * 30; tries++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()), x = cx + Math.cos(a) * d * rx, z = cz + Math.sin(a) * d * rz, h = high * (0.55 + 0.75 * r()), reach = 60 + h * (1.25 + 0.5 * r());
    if (toSea(x, z) < reach * 0.8 || toFresh(x, z) < reach * 0.9 || openAt(x, z) < 0.6 || PLACES.some(([px, pz, size]) => Math.hypot(px - x, pz - z) < reach * 0.55 + size * 40) || out.some(([px, pz]) => Math.hypot(px - x, pz - z) < 110)) continue;
    out.push([Math.round(x), Math.round(z), Math.round(h), Math.round(reach)]);
    i++;
  }
  return out;
})();
const peaksNear = nearby(PEAKS, ([x, z, , r]) => [x - r, x + r, z - r, z + r]);
function peaksAt(x: number, z: number): number {
  let top = 0, rest = 0;
  for (const [px, pz, h, r] of peaksNear(x, z)) {
    const d = Math.hypot(x - px, z - pz) / r;
    if (d >= 1) continue;
    // Ribs run down from each peak.
    const here = h * (1 - d) ** 1.4 * (1 + 0.16 * Math.sin(5 * Math.atan2(x - px, z - pz) + px + 1.5 * rolling(x, z, 60)) * Math.min(1, d * 3));
    if (here > top) [top, rest] = [here, rest + top]; else rest += here;
  }
  return top + rest * 0.3;
}

/** The hills themselves. */
function wildHeight(x: number, z: number): number {
  let h = peaksAt(x, z);
  for (const [id, share] of regionsAt(x, z)) h += share * HIGH[id](x, z);
  // Down to the sea, and to the rivers in their valleys.
  return h * mix(0.34, 1, smooth(10, 430, toSea(x, z))) * mix(0.1, 1, smooth(12, 400, toFresh(x, z)));
}

export const SETTLEMENTS: readonly Settlement[] = PLACES.map(([x, z, size, name], id) => ({
  id, x, z, size, name: name ?? null, r: [0, 26, 46, 74][size],
  // The two old villages lie as low as they always did.
  y: name === 'Saltmere' || name === 'Barleywick' ? 0 : Math.round(Math.max(1.2, wildHeight(x, z) * openAt(x, z)) * 10) / 10,
}));

/** The front doors out here have numbers of their own, twenty for each settlement, because homes are saved by them. */
const FIRST_DOOR = 1000;
export const DOORS = 20;
export const doorOf = (settlement: number, house: number) => FIRST_DOOR + settlement * DOORS + house;
/** Whose front door this is: the number of the settlement, or null in the city. */
export const settlementOfDoor = (door: number): number | null => { const id = Math.floor((door - FIRST_DOOR) / DOORS); return door >= FIRST_DOOR && id < PLACES.length ? id : null; };
const settledNear = nearby(SETTLEMENTS, ({ x, z, r }) => [x - r - 110, x + r + 110, z - r - 110, z + r + 110]);

/** How high the open country is here, and how much of it there is: nothing where a place has ground of its own. */
export function countryAt(x: number, z: number): { y: number; share: number } {
  const share = openAt(x, z);
  if (!share) return { y: 0, share };
  let y = wildHeight(x, z);
  for (const s of settledNear(x, z)) y = mix(s.y, y, smooth(s.r, s.r + 110, Math.hypot(x - s.x, z - s.z)));
  return { y, share };
}

/** Dry land that isn't the sandy strip along the water. */
export const isInland = (x: number, z: number, from = 30) => offCoast(x, z) < -Math.min(from, REACH - 1);
