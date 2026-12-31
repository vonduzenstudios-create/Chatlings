import { GROUNDS } from '../arena/venues';
import { isBeyond, landAt } from '../explore/continents';
import { farHeight } from '../sea/charts';
import { TRACK, VERGE } from '../run/track';
import { KITCHEN } from '../games/cookoff/kitchen';
import { RING } from '../games/bulls/ring';
import { cheeseMountain } from './cheeseHill';
import { sheet } from './atlas';
import { offCoast, sandAt, SHORE_Z } from './coast';
import { countryAt, toFresh } from './country';
import { crownAt } from './crown';
import { isleAt } from './isle';
import { busRoadAt, ROADSIDE } from '../coach/roads';
import { archTop, CANYON, canyonHeight, onArch } from '../canyon/land';
import { nearby } from './nearby';
import { PLOTS, type Plot } from './plots';
import { MOUNTAIN_Y, RAIL } from './rail';
import { pitGround } from './titansPit';
import { inWilds, wildsHeight } from '../wilds/land';
import { banked, ENDS } from '../bridges/plan';

/** The lie of the land. No three.js in here: people stand on it, and the pictures are drawn from it. */

export { SHORE_Z };
/** Grass lies this much below what people walk on. */
const GRASS = -0.05;
/** The bottom of the sea near the land. */
const DEEP = -4;
/** The land rises a little towards its cliffs. */
const CLIFFS = 7;

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Cheap smooth noise from a few sines, -1 to 1. */
export const noise = (x: number, z: number) =>
  (Math.sin(x * 0.061 + 1.7) * Math.cos(z * 0.053 - 0.6) + Math.sin(x * 0.023 - z * 0.031) + 0.5 * Math.sin(x * 0.19 + z * 0.13)) / 2.5;

/** The same for hills, -1 to 1, without any rows that run one way: on open land those would look like a ploughed field. */
function knolls(x: number, z: number): number {
  const u = x + 16 * Math.sin(z * 0.031 + 1) + 7 * Math.sin(z * 0.083), v = z + 16 * Math.sin(x * 0.027 + 4) + 7 * Math.sin(x * 0.071 + 2);
  return 0.55 * Math.sin(u * 0.05 + 1.7) * Math.cos(v * 0.045 - 0.6) + 0.3 * Math.sin(u * 0.1 + 0.4) * Math.sin(v * 0.093) + 0.15 * Math.cos(u * 0.21) * Math.cos(v * 0.19 + 1);
}

interface Flat { x0: number; x1: number; z0: number; z1: number; /** Height people walk on. */ y: number; /** How far it takes to meet the land around it. */ edge: number; /** Only what is within this many metres of the middle of it, round. */ r?: number }

const onItsOwn = ({ x, z, w, d, y }: Plot, edge: number): Flat => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y, edge });

const MINE = sheet('mine');
/** The way into the stadium, the track through it and the foot of its tower. */
const STADIUM: Flat = { x0: 90, x1: 122, z0: -66, z1: 14, y: 0, edge: 5 };
/** Level ground: the town, the forest, the shelf in the mountains with the station and the mine, and the lawn of the sky rays. */
const HEADLAND = ENDS.wobbly.from;
const FLATS: Flat[] = [
  { x0: -122, x1: 104, z0: -66, z1: 42, y: 0, edge: 60 },
  { x0: PLOTS.forest.x - PLOTS.forest.w / 2 - 12, x1: PLOTS.forest.x + PLOTS.forest.w / 2 + 12, z0: PLOTS.forest.z - PLOTS.forest.d / 2 - 4, z1: -60, y: 0, edge: 34 },
  // The two villages in the west and the east, as far as the road.
  ...[PLOTS.saltmere, PLOTS.barleywick].map((p) => ({ x0: p.x - p.w / 2 - 6, x1: p.x + p.w / 2 + 6, z0: p.z - p.d / 2 - 6, z1: p.z + 15, y: 0, edge: 40 })),
  { x0: PLOTS.skytower.x - 12, x1: PLOTS.skytower.x + 12, z0: PLOTS.skytower.z - 12, z1: -60, y: 0, edge: 26 },
  { x0: MINE.x(34), x1: MINE.x(124), z0: MINE.z(-201), z1: MINE.z(-153), y: MOUNTAIN_Y, edge: 20 },
  onItsOwn(PLOTS.roost, 24),
  onItsOwn(PLOTS.green, 24),
  onItsOwn(PLOTS.cablecar, 16),
  onItsOwn(PLOTS.cheeselift, 16),
  onItsOwn(PLOTS.crowfield, 22),
  // With room for the bus in front of the gate.
  { x0: PLOTS.splatter.x - PLOTS.splatter.w / 2, x1: PLOTS.splatter.x + PLOTS.splatter.w / 2, z0: PLOTS.splatter.z - PLOTS.splatter.d / 2, z1: PLOTS.splatter.gate.z + 18, y: 0, edge: 24 },
  // The Gorgon's Kitchen lies in a round bowl in the hills, with a yard in front.
  { x0: KITCHEN.x, x1: KITCHEN.x, z0: KITCHEN.z, z1: KITCHEN.z, y: 0, edge: 17, r: KITCHEN.rim + 5 },
  { x0: KITCHEN.x - 26, x1: KITCHEN.x + 26, z0: KITCHEN.z, z1: KITCHEN.z + 56, y: 0, edge: 14 },
  onItsOwn(PLOTS.bikeyard, 6),
  { x0: 90, x1: 146, z0: -66, z1: 14, y: 0, edge: 26 },
  { x0: RING.x - 23, x1: RING.x + 23, z0: RING.z - 23, z1: RING.z + 23, y: 0, edge: 30 },
  // Where the bridge to the Wilds leaves, on top of its headland.
  { x0: HEADLAND.x - 10, x1: HEADLAND.x + 10, z0: HEADLAND.z, z1: HEADLAND.z + 22, y: HEADLAND.y, edge: 24 },
];

/** Peaks: where, how high, and how far they reach. */
const PEAKS: [x: number, z: number, h: number, r: number][] = [
  // Cheese Mountain, with its castle, and the ridge that goes on to the west.
  ...sheet('cheese').line([[66, -268, 104, 96], [128, -252, 84, 82], [6, -252, 66, 76], [-52, -262, 48, 80], [-124, -236, 34, 84], [-204, -152, 26, 78]] as const),
  // Behind the mine, and round the Frozen Crown.
  ...sheet('mine').line([[66, -266, 82, 92], [132, -246, 60, 80], [14, -242, 40, 70]] as const),
  ...sheet('crown').line([[-34, -96, 42, 84], [386, -96, 40, 104], [442, -376, 62, 116], [348, 24, 30, 92], [232, 144, 34, 96]] as const),
  sheet('pit').line([[214, -78, 19, 62]] as const)[0],
];

const peaksNear = nearby(PEAKS, ([x, z, , r]) => [x - r, x + r, z - r, z + r]);
const flatsNear = nearby(FLATS, (f) => { const out = f.edge + (f.r ?? 0); return [f.x0 - out, f.x1 + out, f.z0 - out, f.z1 + out]; });

const outside = (f: Flat, x: number, z: number) => f.r ? Math.max(0, Math.hypot(x - (f.x0 + f.x1) / 2, z - (f.z0 + f.z1) / 2) - f.r) : Math.hypot(Math.max(f.x0 - x, 0, x - f.x1), Math.max(f.z0 - z, 0, z - f.z1));

/** The mountains, before anything was built on them. */
function mountains(x: number, z: number): number {
  let top = 0, rest = 0;
  for (const [px, pz, h, r] of peaksNear(x, z)) {
    const d = Math.hypot(x - px, z - pz) / r;
    if (d >= 1) continue;
    // Ribs run down from each peak.
    const rib = 1 + 0.16 * Math.sin(5 * Math.atan2(x - px, z - pz) + px) * Math.min(1, d * 3);
    const here = h * (1 - d) ** 1.35 * rib;
    if (here > top) [top, rest] = [here, rest + top];
    else rest += here;
  }
  return top + rest * 0.3;
}

export function groundHeight(x: number, z: number): number {
  // New continents, and the deep sea between them and home.
  if (isBeyond(x, z)) return landAt(x, z)?.heightAt(x, z) ?? -9;
  if (inWilds(x, z)) return Math.max(-9, wildsHeight(x, z));
  for (const g of GROUNDS) {
    const isle = g.heightAt(x, z);
    if (isle > -4) return isle;
  }
  const far = farHeight(x, z);
  if (far > -4) return far;
  return banked(x, z, mainland(x, z));
}

/** The same for something in the air, which can also be under the arch of So Long Canyon. */
export const groundBelow = (x: number, y: number, z: number) => (onArch(x, z) && y < CANYON.top - 6 ? canyonHeight(x, z, -4) : groundHeight(x, z));

/** The mainland before any road or railway, for whoever plans one. */
export function bareGround(x: number, z: number): number {
  if (onArch(x, z)) return archTop(x) + GRASS;
  const gulls = isleAt(x, z);
  if (gulls !== null && gulls > -4 && z > SHORE_Z) return Math.max(gulls, -4);
  const off = offCoast(x, z);
  if (off > 40) return DEEP;
  // How far down the beach this is, counted as in front of the town, where it runs straight along x.
  const down = SHORE_Z + off, sand = off > -84 ? (toFresh(x, z) < 90 ? 1 : sandAt(x, z)) : 1;
  let h = lerp(lerp(GRASS, -0.3, smooth(42, 46, down)), DEEP, smooth(SHORE_Z - 1.2, SHORE_Z + 22, down));
  // Out of town the land rolls, and rises towards the hills. It stays low by a beach, and breaks off at the cliffs.
  const cliff = off < -30 ? 1 : 1 - smooth(-7, 3, off + 2.5 * noise(x * 3.1, z * 3.1));
  const wild = lerp(cliff, 1 - smooth(-18, 26, down), sand);
  if (sand < 1) h = lerp(lerp(GRASS, DEEP, smooth(-1, 9, off)), h, sand);
  if (down > 41.5 && !wild) return canyonHeight(x, z, h);
  // Open country has hills of its own. Round the places that people go to, the land rolls gently.
  const country = countryAt(x, z), gentle = country.share < 1 ? 3.5 + 4.5 * knolls(x, z) + (8 + 6 * Math.sin(x * 0.0081 + 0.6) * Math.cos(z * 0.0093 + 1)) * smooth(150, 260, Math.hypot(x, z * 0.8)) + mountains(x, z) * (1 + 0.14 * knolls(x * 1.6, z * 1.6)) : 0;
  h += (lerp(gentle, country.y, country.share) + (1 - sand) * CLIFFS * (1 + 0.6 * knolls(x * 1.2 + 40, z * 1.2)) * smooth(-60, -14, off)) * wild;
  // Red rock in the far west.
  h = canyonHeight(x, z, h);
  // The Frozen Crown is a mountain by itself. Everything around it is level all the same.
  const crown = crownAt(x, z);
  if (crown) h = lerp(h, crown.y, crown.share);
  for (const f of flatsNear(x, z)) h = lerp(f.y + GRASS, h, smooth(0, f.edge, outside(f, x, z)));
  h = cheeseMountain(x, z, h - GRASS) + GRASS;
  h = pitGround(x, z, h, GRASS);
  return h;
}

function mainland(x: number, z: number): number {
  let h = bareGround(x, z);
  if (onArch(x, z) || h <= DEEP) return h;
  // The running track is level all the way round.
  const track = TRACK.nearest(x, z, 15);
  if (track) h = lerp(GRASS, h, smooth(VERGE, 15, track.d));
  // So are the roads that the buses take.
  const road = busRoadAt(x, z, 14);
  if (road) h = lerp(road.y + GRASS, h, smooth(ROADSIDE + 1.4, 14, road.d));
  // The railway keeps an even slope, so the land comes up or down to meet it.
  const rail = RAIL.nearest(x, z, 17);
  if (rail) h = lerp(rail.y + GRASS, h, smooth(3.4, 17, rail.d));
  // Where it climbs beside the running track, that stays level all the same.
  if (rail && track) h = lerp(GRASS, h, smooth(VERGE, 10, track.d));
  // It passes close to the stadium, which has to stay level right up to its corner.
  if (rail && x > 85 && x < 127) h = lerp(GRASS, h, smooth(0, 5, outside(STADIUM, x, z)));
  return h;
}
