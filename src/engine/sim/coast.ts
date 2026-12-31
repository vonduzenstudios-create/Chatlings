import { sheet } from './atlas';
import { Curve } from './curve';
import { nearby } from './nearby';
import { makeRng } from './rng';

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
/** The coast as drawn on the map, from Whirligig Pier to the east, round by the north, and back along the south past the town. The land is on its left. */
const DRAWN: At[] = [
  [1920, 320], [1946, 334], [1968, 342], [1992, 352], [2015, 358], [2058, 361], [2090, 367], [2114, 366], [2140, 358], [2170, 340], [2196, 326], [2252, 361], [2306, 298], [2380, 260], [2449, 320], [2538, 344], [2611, 399],
  [2700, 420], [2738, 552], [2826, 657], [2892, 776], [3000, 860], [3094, 921], [3205, 937], [3310, 974], [3420, 980], [3462, 895], [3522, 823], [3517, 727], [3560, 640], [3498, 557], [3461, 461], [3417, 365], [3420, 260],
  [3461, 158], [3548, 89], [3629, 20], [3700, -60], [3826, -113], [3962, -129], [4090, -179], [4200, -260], [4303, -360], [4406, -459], [4495, -572], [4560, -700], [4523, -840], [4526, -986], [4610, -1106], [4640, -1250],
  [4550, -1346], [4492, -1464], [4390, -1545], [4300, -1640], [4177, -1679], [4049, -1665], [3921, -1657], [3800, -1700], [3686, -1691], [3572, -1683], [3493, -1596], [3380, -1560], [3335, -1653], [3254, -1718], [3171, -1775],
  [3080, -1820], [3128, -1946], [3116, -2080], [3159, -2209], [3260, -2300], [3388, -2355], [3481, -2458], [3577, -2558], [3700, -2620], [3866, -2615], [4016, -2689], [4141, -2790], [4260, -2900], [4347, -3016], [4409, -3146],
  [4437, -3289], [4500, -3420], [4412, -3526], [4359, -3654], [4253, -3743], [4180, -3860], [4041, -3881], [3901, -3893], [3760, -3863], [3620, -3900], [3495, -3855], [3388, -3777], [3302, -3677], [3240, -3560], [3147, -3578],
  [3053, -3574], [2966, -3537], [2880, -3500], [2788, -3578], [2745, -3691], [2670, -3784], [2640, -3900], [2639, -4056], [2570, -4196], [2535, -4347], [2560, -4500], [2465, -4626], [2346, -4731], [2217, -4826], [2060, -4860],
  [1901, -4814], [1738, -4848], [1584, -4907], [1420, -4900], [1275, -4836], [1165, -4722], [1004, -4731], [860, -4660], [783, -4544], [769, -4405], [678, -4303], [620, -4180], [548, -4078], [468, -3983], [397, -3880],
  [300, -3800], [198, -3764], [109, -3705], [44, -3700], [14, -3745], [-26, -3768], [-80, -3766], [-114, -3735], [-128, -3690], [-168, -3743], [-226, -3832], [-329, -3862], [-420, -3920], [-542, -4003], [-654, -4098], [-760, -4205], [-900, -4260], [-1063, -4298], [-1227, -4325],
  [-1393, -4299], [-1560, -4300], [-1728, -4275], [-1892, -4228], [-2039, -4141], [-2160, -4020], [-2179, -3875], [-2224, -3736], [-2335, -3640], [-2420, -3520], [-2354, -3409], [-2297, -3292], [-2248, -3171], [-2240, -3040],
  [-2267, -2917], [-2319, -2803], [-2381, -2689], [-2380, -2560], [-2472, -2499], [-2521, -2401], [-2596, -2325], [-2660, -2240], [-2648, -2150], [-2602, -2072], [-2600, -1981], [-2560, -1900], [-2603, -1836], [-2663, -1788],
  [-2734, -1759], [-2800, -1720], [-2886, -1798], [-2936, -1902], [-3038, -1951], [-3140, -2000], [-3244, -2125], [-3355, -2243], [-3364, -2406], [-3420, -2560], [-3467, -2724], [-3584, -2849], [-3644, -3004], [-3700, -3160],
  [-3864, -3222], [-3999, -3334], [-4133, -3443], [-4260, -3560], [-4452, -3524], [-4644, -3557], [-4835, -3535], [-5020, -3480], [-5201, -3422], [-5381, -3359], [-5515, -3224], [-5640, -3080], [-5727, -2921], [-5813, -2762],
  [-5919, -2612], [-5980, -2440], [-5915, -2283], [-5874, -2118], [-5910, -1951], [-5900, -1780], [-5774, -1674], [-5715, -1520], [-5622, -1388], [-5560, -1240], [-5515, -1108], [-5465, -978], [-5430, -841], [-5440, -700],
  [-5485, -570], [-5499, -433], [-5535, -301], [-5600, -180], [-5533, -69], [-5499, 56], [-5470, 181], [-5420, 300], [-5308, 340], [-5199, 389], [-5084, 432], [-5000, 520], [-4951, 626], [-4874, 712], [-4823, 818], [-4740, 900],
  [-4796, 1017], [-4797, 1147], [-4837, 1271], [-4820, 1400], [-4723, 1486], [-4611, 1551], [-4561, 1674], [-4460, 1760], [-4366, 1610], [-4352, 1568], [-4332, 1530], [-4313, 1510], [-4288, 1504], [-4270, 1502.5],
  [-4250, 1502.5], [-4230, 1502.5], [-4204, 1502.5], [-4182, 1510], [-4162, 1548], [-4140, 1600], [-4045, 1767], [-3920, 1700], [-3837, 1602], [-3765, 1496], [-3671, 1408], [-3600, 1300], [-3543, 1199], [-3532, 1084],
  [-3574, 976], [-3560, 860], [-3474, 799], [-3372, 775], [-3299, 698], [-3200, 660], [-3108, 690], [-3036, 754], [-2941, 767], [-2860, 820], [-2780, 720], [-2768, 660], [-2756, 620], [-2738, 572], [-2708, 554], [-2680, 552.5],
  [-2650, 552.5], [-2620, 552.5], [-2590, 552.5], [-2560, 552.5], [-2534, 558], [-2510, 586], [-2492, 634], [-2470, 660], [-2390, 530], [-2324, 463], [-2240, 420], [-2152, 428], [-2073, 469], [-1986, 461], [-1900, 480],
  [-1818, 469], [-1740, 442], [-1688, 378], [-1620, 330], [-1543, 349], [-1467, 371], [-1397, 489], [-1377, 496], [-1361, 488], [-1347, 462], [-1337, 440], [-1321, 422], [-1301, 408], [-1281, 403], [-1272, 402.5], [-1259, 410],
  [-1243, 417], [-1223, 415], [-1207, 407], [-1195, 402.5], [-1177, 400], [-1161, 410], [-1149, 446], [-1133, 480], [-1020, 480], [-954, 434], [-903, 371], [-834, 331], [-760, 300], [-652, 248], [-540, 206], [-449, 123],
  [-300, 96], [-262, 112], [-222, 132], [-192, 150], [-166, 138], [-150, 100], [-138, 68], [-128, 54.5], [-119, 52.5], [-112, 52.5], [-104, 52.5], [-97, 52.5], [-60, 53], [-20, 52.5], [-8, 52.5], [14, 52.5], [30, 52.5], [37, 54],
  [43, 60], [48, 74], [54, 90], [66, 95], [78, 90], [85, 76], [90, 62], [98, 54], [113, 52.5], [126, 53], [138, 58], [150, 68], [164, 68.5], [200, 68.5], [232, 68.5], [262, 68.5], [284, 74], [300, 92], [314, 110], [330, 108],
  [346, 92], [368, 74], [400, 62], [440, 58], [482, 70], [530, 102], [620, 190], [692, 262], [784, 306], [861, 375], [900, 470], [962, 500], [1010, 560], [1062, 606], [1112, 632], [1158, 626], [1196, 586], [1214, 520],
  [1218, 440], [1222, 376], [1227, 342], [1291, 310], [1330, 250], [1426, 246], [1519, 271], [1607, 307], [1700, 330], [1804, 349],
];
/** Lakes. */
const LAKES: At[][] = [
  // Long Water, Reed Mere and Birch Tarn.
  [[-250, -2500], [-171, -2529], [-87, -2540], [-6, -2566], [60, -2620], [141, -2570], [234, -2547], [326, -2526], [420, -2520], [465, -2476], [494, -2421], [503, -2359], [520, -2300], [484, -2240], [431, -2195], [362, -2183], [300, -2150], [237, -2179], [170, -2196], [105, -2219], [40, -2240], [-29, -2240], [-96, -2256], [-159, -2231], [-220, -2200], [-267, -2235], [-321, -2258], [-376, -2280], [-420, -2320], [-375, -2366], [-315, -2391], [-295, -2453]],
  [[-3500, -250], [-3431, -266], [-3362, -251], [-3311, -298], [-3250, -330], [-3208, -277], [-3145, -255], [-3083, -234], [-3020, -220], [-3041, -173], [-3043, -121], [-3057, -71], [-3060, -20], [-3129, -13], [-3195, 10], [-3261, 30], [-3330, 40], [-3391, 22], [-3454, 11], [-3499, -37], [-3560, -60], [-3524, -98], [-3509, -148], [-3503, -199]],
  [[2500, -2650], [2554, -2670], [2601, -2704], [2654, -2725], [2700, -2760], [2759, -2744], [2802, -2702], [2817, -2643], [2860, -2600], [2833, -2556], [2793, -2525], [2780, -2477], [2760, -2430], [2703, -2433], [2646, -2428], [2591, -2444], [2540, -2470], [2518, -2512], [2498, -2555], [2492, -2603]],
];
/** Rivers, from their source to a lake or the sea: half their width at both ends, and where they go. So Long Canyon has its own river bed, between two of these. */
export const RIVERS: readonly (readonly [from: number, to: number, line: readonly At[]])[] = [
  // From the snow to Long Water, and on past the middle of the country to the bay in the south.
  [3, 9, [[1500, -3640], [1420, -3440], [1260, -3270], [1000, -3080], [880, -2900], [700, -2660], [470, -2440]]],
  [9, 15, [[60, -2260], [-70, -2100], [-250, -1800], [-220, -1580], [-150, -1350], [-250, -1120], [-420, -900], [-660, -720], [-900, -560], [-1000, -340], [-1050, -100], [-1030, 160], [-1040, 540]]],
  // Through the red land to Reed Mere, and through the marsh to the sea.
  [3, 6, [[-4500, -3200], [-4690, -3010], [-4900, -2760], [-5050, -2620], [-5096, -2540], [-5100, -2470]]],
  [6, 12, [[-5081, -2030], [-5082, -1960], [-5150, -1800], [-5170, -1560], [-5050, -1300], [-4760, -1060], [-4300, -900], [-3900, -620], [-3480, -160]]],
  [10, 14, [[-3080, -40], [-2990, 160], [-2950, 350], [-2900, 580], [-2860, 860]]],
  // From Birch Tarn along the moors.
  [8, 14, [[2620, -2480], [2430, -2160], [2300, -1900], [2450, -1620], [2650, -1350], [2860, -1040], [2950, -700], [2800, -420], [2600, -150], [2470, 60], [2370, 330]]],
  // Down from the high pastures, west into the great bay.
  [3, 10, [[-1570, -2950], [-1720, -2800], [-1900, -2700], [-2140, -2650], [-2420, -2550]]],
];
/**
 * Beaches in front of places that stand in the water, where the coast has no bumps at all: from x0 to x1 and z0 to z1, and with a bit more
 * sand past each end.
 */
const BEACHES: [x0: number, x1: number, z0: number, z1: number][] = [
  ...([['whalebay', -108, -2, 0, 90], ['wallop', -270, -116, -10, 110], ['deepend', -358, -258, -20, 90], ['pier', 200, 336, 10, 100]] as const).map(([name, x0, x1, z0, z1]): [number, number, number, number] => {
    const on = sheet(name);
    return [on.x(x0), on.x(x1), on.z(z0), on.z(z1)];
  }),
  [-136, 134, 0, 130], [146, 268, 10, 110],
];
const FADES = 24;
/** Where the coast is just as it was drawn, without large bumps: in front of the town, and on the headland with the bridge to the Wilds. */
const AS_DRAWN: [x0: number, x1: number, z0: number, z1: number][] = [[-330, 560, 0, 200], [-160, 60, -3800, -3640]];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const beachesNear = nearby(BEACHES, ([x0, x1, z0, z1]) => [x0 - FADES, x1 + FADES, z0 - FADES, z1 + FADES]);
/** How far a place lies inside one of the straight beaches, 0 to 1. */
function beachAt(x: number, z: number): number {
  let sand = 0;
  for (const [x0, x1, z0, z1] of beachesNear(x, z)) {
    sand = Math.max(sand, smooth(x0 - FADES, x0, x) * smooth(x1 + FADES, x1, x) * smooth(z0 - FADES, z0, z) * smooth(z1 + FADES, z1, z));
  }
  return sand;
}

const awayFrom = (list: readonly (readonly [number, number, number, number])[], x: number, z: number) => list.reduce((d, [x0, x1, z0, z1]) => Math.min(d, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))), Infinity);

/** The finished line, with capes, coves, and all its small bumps and nicks. */
export const OUTLINE: readonly At[] = (() => {
  const line = new Curve(DRAWN.map(([x, z]) => ({ x, y: 0, z })), true), last = line.length, n = Math.round(last / 3);
  return Array.from({ length: n }, (_, i): At => {
    // The line meets itself at the pier.
    const { x, z, heading, s } = line.at((last * i) / n), ends = smooth(0, 60, Math.min(s, last - s));
    const large = ends * smooth(0, 160, awayFrom(BEACHES, x, z)) * smooth(0, 60, awayFrom(AS_DRAWN, x, z));
    let off = large * (30 * Math.sin(s * 0.0113 + 1.6 * Math.sin(s * 0.0031)) + 17 * Math.sin(s * 0.0247 + 2 * Math.sin(s * 0.0052)));
    // Smaller and smaller waves on larger ones. None on the straight beaches, and few on sand.
    const rough = (1 - beachAt(x, z)) * ends * (0.35 + 0.65 * (1 - sandAt(x, z)));
    off += rough * (6 * Math.sin(s * 0.052 + 1) + 4.4 * Math.sin(s * 0.117 + 2 * Math.sin(s * 0.021)) + 2.6 * Math.sin(s * 0.27 + 1.7 * Math.sin(s * 0.043)) + 1.3 * Math.sin(s * 0.61));
    return off ? [x + Math.cos(heading) * off, z - Math.sin(heading) * off] : [x, z];
  });
})();

/** The water's edge of every lake, with a few bumps of its own. */
export const SHORES: readonly (readonly At[])[] = LAKES.map((lake, k) => {
  const line = new Curve(lake.map(([x, z]) => ({ x, y: 0, z })), true), n = Math.round(line.length / 4), turn = (Math.PI * 2) / line.length;
  return Array.from({ length: n }, (_, i): At => {
    const { x, z, heading, s } = line.at((line.length * i) / n), off = 7 * Math.sin(s * turn * 11 + k) + 4 * Math.sin(s * turn * 29 + 2 * k) + 1.6 * Math.sin(s * turn * 71);
    return [x + Math.cos(heading) * off, z - Math.sin(heading) * off];
  });
});

/** Every river as a line of points some 6 m apart, with half its width there. */
export const STREAMS: readonly (readonly (readonly [x: number, z: number, half: number])[])[] = RIVERS.map(([from, to, points]) => {
  const line = new Curve(points.map(([x, z]) => ({ x, y: 0, z }))), n = Math.round(line.length / 6);
  return Array.from({ length: n + 1 }, (_, i) => {
    const { x, z, heading, s } = line.at((line.length * i) / n), t = i / n, bend = 12 * Math.sin(Math.PI * t) ** 0.5 * Math.sin(s * 0.027 + 1.4 * Math.sin(s * 0.006));
    return [x + Math.cos(heading) * bend, z - Math.sin(heading) * bend, from + (to - from) * t + Math.sin(s * 0.05) * 0.9] as const;
  });
});

/** How much of the coast here is sand, from 0 for a cliff to 1. There are long beaches, and long stretches with none. */
export function sandAt(x: number, z: number): number {
  const beach = beachAt(x, z);
  if (beach === 1) return 1;
  const u = x + 60 * Math.sin(z * 0.011), v = z + 60 * Math.sin(x * 0.009 + 2);
  return Math.max(beach, smooth(-0.12, 0.12, Math.sin(u * 0.0089 + 0.7) * Math.cos(v * 0.0103 + 0.4) + 0.5 * Math.sin(u * 0.019 - v * 0.016 + 3) + 0.04 * Math.sin(x * 0.11 + z * 0.13) + 0.1));
}

/** Rocks that stand in the sea in front of the cliffs, and how large they are. */
const STACKS: readonly (readonly [x: number, z: number, r: number])[] = (() => {
  const r = makeRng(29), found: [number, number, number][] = [];
  for (let i = 0; i < OUTLINE.length; i += 1 + Math.floor(r() * 130)) {
    const [x, z] = OUTLINE[i], [nx, nz] = OUTLINE[(i + 1) % OUTLINE.length], l = Math.hypot(nx - x, nz - z) || 1, dx = (nx - x) / l, dz = (nz - z) / l;
    if (sandAt(x, z) > 0.25 || awayFrom(BEACHES, x, z) < 70 || awayFrom([[60, 570, 40, 200]], x, z) === 0) continue;
    for (let k = 0, all = 1 + Math.floor(r() * 3); k < all; k++) {
      const out = 12 + r() * 26, along = (r() - 0.5) * 34;
      found.push([x + dz * out + dx * along, z - dx * out + dz * along, 3.5 + r() * r() * 9]);
    }
  }
  return found;
})();

/** Everything further from the water's edge than this counts as just this far. */
export const REACH = 84;
/** The map of distances: squares of `CELL` metres, whose corners lie on the straight beach. */
export const CELL = 4;
export const CHART = (() => {
  const xs = OUTLINE.map(([x]) => x), zs = OUTLINE.map(([, z]) => z), down = (v: number) => Math.floor(v / CELL) * CELL;
  const x0 = down(Math.min(...xs) - REACH - 40), z0 = down(Math.min(...zs) - REACH - 8) + (SHORE_Z % CELL);
  return { x0, z0, w: Math.ceil((Math.max(...xs) + REACH + 40 - x0) / CELL) + 1, d: Math.ceil((Math.max(...zs) + REACH + 40 - z0) / CELL) + 1 };
})();

/** Metres out to sea at every corner, row by row, and below 0 on land. Lakes and rivers count as sea: the ground, the surf and the anglers go by it there as well. */
export const DISTANCES = (() => {
  const { x0, z0, w, d } = CHART, near = new Float32Array(w * d).fill(REACH), rings = [OUTLINE, ...SHORES];
  /** Goes past every corner within `reach` of a piece of line, with how far that is and how far along the piece. */
  const along = ([ax, az]: At, [bx, bz]: At, reach: number, see: (k: number, far: number, t: number) => void) => {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - reach - x0) / CELL)), i1 = Math.min(w - 1, Math.floor((Math.max(ax, bx) + reach - x0) / CELL));
    const j0 = Math.max(0, Math.ceil((Math.min(az, bz) - reach - z0) / CELL)), j1 = Math.min(d - 1, Math.floor((Math.max(az, bz) + reach - z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
      const x = x0 + k * CELL, z = z0 + j * CELL, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), ox = ax + dx * t - x, oz = az + dz * t - z;
      see(j * w + k, ox * ox + oz * oz, t);
    }
  };
  near.fill(REACH * REACH);
  for (const ring of rings) ring.forEach((p, i) => along(p, ring[(i + 1) % ring.length], REACH, (k, far) => { if (far < near[k]) near[k] = far; }));
  for (let k = 0; k < near.length; k++) near[k] = Math.sqrt(near[k]);
  // Inside or outside: every time a row crosses a line, it changes. So the lakes are holes in the land.
  const cuts: number[][] = Array.from({ length: d }, () => []);
  for (const ring of rings) ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length], up = (z: number) => Math.ceil((z - z0 - 1e-4) / CELL);
    for (let j = Math.max(0, Math.min(up(az), up(bz))); j < Math.min(d, Math.max(up(az), up(bz))); j++) cuts[j].push(ax + ((z0 + j * CELL + 1e-4 - az) / (bz - az)) * (bx - ax));
  });
  cuts.forEach((row, j) => {
    row.sort((a, b) => a - b);
    for (let c = 0; c + 1 < row.length; c += 2) for (let k = Math.max(0, Math.ceil((row[c] - x0) / CELL)); k < w && x0 + k * CELL <= row[c + 1]; k++) near[j * w + k] *= -1;
  });
  for (const stream of STREAMS) for (let i = 1; i < stream.length; i++) {
    const [ax, az, from] = stream[i - 1], [bx, bz, to] = stream[i];
    along([ax, az], [bx, bz], REACH + 16, (k, far, t) => { const out = from + (to - from) * t - Math.sqrt(far); if (out > near[k]) near[k] = out; });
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
