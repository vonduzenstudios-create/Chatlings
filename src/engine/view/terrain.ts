import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AVENUE, FLOOR } from '../arena/colosseum';
import { ISLAND, type Island } from '../arena/island';
import { ROYALE } from '../arena/royale/land';
import { tileTexture } from '../../models/fine/material';
import { TILE, TILE_SIZE } from '../../models/fine/tiles';
import type { Vec3 } from '../../shared';
import type { Climate } from '../scene';
import { royaleGround } from './royaleGround';
import { trailColor, wildsGround } from './wildsGround';
import { inWilds, WILDS } from '../wilds/land';
import { EAST_COAST, FARHAVEN, farHeight, farShoreAt, SEA_LEVEL } from '../sea/charts';
import { PARK } from '../games/paintball/field';
import { cheesiness, HILL, hillAt } from '../sim/cheeseHill';
import { STATION_LANE } from '../coach/roads';
import { halfAt, onTrack, RAILWAY, STADIUM_HALF, TRACK } from '../run/track';
import { EAST, FLAME } from '../run/stadium';
import { GATEHOUSE, inRing, RING } from '../games/bulls/ring';
import { AISLE, CROW_FIELD, FRONT, ROSE } from '../sim/crowField';
import { FLAGS, isBare } from '../sim/places/crowField';
import { CROWN, crownAt } from '../sim/crown';
import { LEVEL_CROSSING } from '../sim/cheesePath';
import { ISLE, isleHeight } from '../sim/isle';
import { Curve } from '../sim/curve';
import { groundHeight, lerp, noise, smooth } from '../sim/land';
import { PLOTS } from '../sim/plots';
import { nearPit, outOfPit, worldToPit } from '../sim/titansPit';
import { RAIL } from '../sim/rail';
import { CORNERS, CROSSINGS, onCrossing, PAVEMENT_WIDTH, ROAD_WIDTH, STREETS } from '../sim/streets';
import { FOUNTAIN, PIER, RAIL_Z, SHORE_Z, SQUARE, type Track } from '../sim/world';

export { groundHeight };

/** Ground, roads, square, beach, railway track, hills and sea. Heights here are what people walk on: y = 0. */

export { SEA_LEVEL };
export const KERB = 0.012;
export const ROAD = 0.02;

const C = (hex: string) => new THREE.Color(hex);
const GRASSES = [C('#7fb25f'), C('#93c06c'), C('#6fa557')];
/** How well snow stays on each kind of ground. Anything else in this file holds it like a pavement. */
const HOLDS: Record<string, number> = { grass: 1.35, sand: 1, '#73777d': 0.52, '#efe8d2': 0.45, '#978d7c': 1, '#63493a': 0.5, '#c5cace': 0.1, '#8f9499': 0, '#8b6f52': 0.6, '#b08d5f': 0.62, '#c4684a': 0.5, '#f1e6d2': 0.45 };
/** What the ground is made of, for how it looks from close by. `ground` is grass, or sand where `lie` says that there is no grass. */
/** `crag`, `strata` and `ash` are ground with rock in its own colours: in broken blocks, in level layers, and in blocks out of cinders. */
export const MADE = { ground: 0, rock: 1, plain: 2, asphalt: 3, chalk: 4, stone: 5, slabs: 6, flags: 7, setts: 8, soil: 9, wood: 10, sand: 11, lawn: 12, crag: 13, strata: 14, ash: 15 } as const;
const MADE_OF: Record<string, number> = {
  '#73777d': MADE.asphalt, '#c4684a': MADE.asphalt, '#efe8d2': MADE.chalk, '#f1e6d2': MADE.chalk, '#fffaf0': MADE.chalk, '#2b3138': MADE.chalk,
  '#c9c1ae': MADE.slabs, '#e6d8b8': MADE.slabs, '#d9ccb0': MADE.slabs, '#cbb68a': MADE.slabs, '#d9c69c': MADE.slabs,
  '#cdb98f': MADE.flags, '#d6c59d': MADE.flags, '#3d8a8c': MADE.setts, '#f6efdb': MADE.setts, '#eadcb6': MADE.setts, '#e08a6a': MADE.setts,
  '#b08d5f': MADE.soil, '#978d7c': MADE.soil, '#cfa851': MADE.soil, '#c79d4a': MADE.soil, '#8b6f52': MADE.wood, '#63493a': MADE.wood, '#b98f5f': MADE.wood,
  '#e2bd7c': MADE.sand, '#d0a563': MADE.sand, '#cfa765': MADE.sand, '#d9c08e': MADE.sand, '#c4a873': MADE.sand, '#86bf62': MADE.lawn, '#75ad54': MADE.lawn,
  // The trails in the Wilds: see wildsGround.ts.
  '#d2b277': MADE.soil, '#a9c9dc': MADE.sand, '#a98a74': MADE.soil, '#c9b26c': MADE.soil, '#fbe3b0': MADE.sand, '#cdbff2': MADE.soil,
  '#c5cace': MADE.plain, '#8f9499': MADE.plain, '#b8463c': MADE.plain, '#fbf7ea': MADE.plain, '#f2bb3f': MADE.plain,
};
/** The mown run of the cheese roll, with some room for its edges. */
const VERGE = HILL.half + 4;
const HILLSIDE = C('#5f9358');
/** Cheese Mountain, in bands. */
const MOWN = [C('#93cc67'), C('#74b04f'), C('#84be5b')];
const FOREST_FLOOR = C('#57834a');
const ROCKS = [C('#8f8d88'), C('#a39c90'), C('#7b7d80')];
const GRAVEL = [C('#a59b89'), C('#8d8577')];
/** Rock, ice and snow on the mountain of the Frozen Crown. */
const SLATES = [C('#66758a'), C('#526175'), C('#7d8ea3')];
const BLUE_ICE = C('#8fc6e2');
const TRODDEN = [C('#c9b27f'), C('#b79f6d')];
const SNOW_CAP = C('#f1f5f8');
const SAND = C('#ecd9a6');
const WET_SAND = C('#cdb684');

/** How much of the ground is grass, and how well snow stays on it. */
const lie = (sand: number, wet: number) => [1 - sand, lerp(HOLDS.grass, HOLDS.sand, sand) * (1 - wet)] as const;

function ground(): THREE.BufferGeometry {
  // Fine squares where people get to see it up close, coarse ones out in the hills.
  const steps = (...stretches: [to: number, step: number][]) => {
    const out = [stretches[0][0]];
    for (const [to, step] of stretches.slice(1)) while (out[out.length - 1] < to) out.push(Math.min(to, out[out.length - 1] + step));
    return out;
  };
  const xs = steps([ENDS.x, 0], [-480, 20], [-420, 12], [-366, 7.5], [-234, 5.5], [-188, 9], [-160, 7], [168, 4], [341, 7], [365, 4], [404, 16]);
  const zs = steps([ENDS.z, 0], [-316, 16], [-204, 7], [40, 4], [78, 1.5]);
  const positions: number[] = [];
  const colors: number[] = [];
  const lies: number[] = [];
  const cheeses: number[] = [], slopes: number[] = [], softs: number[] = [], made: number[] = [], stony: number[] = [];
  const color = new THREE.Color();
  /** Grass, dry sand or wet sand here. */
  const lieAt = (x: number, z: number) => lie(smooth(43, 46, z + noise(x * 5, 0) * 1.2), smooth(SHORE_Z - 2.2, SHORE_Z, z));
  let rock = 0, cheese = 0, /** How much of the ground is the mountain of the Frozen Crown. */ slate = 0;
  /**
   * Where on the run of the cheese roll a point is: metres down it, how far inside a strip of twice `VERGE` metres, and how the ground
   * slopes there. The shader needs it for a smooth lawn with straight stripes.
   */
  const onRun = (x: number, z: number): [number, number, number, number] => {
    const hill = z > -150 ? null : hillAt(x, z), inside = hill && hill.s > -HILL.back - 12 && hill.s < HILL.end + 12 ? VERGE - Math.abs(hill.u) : 0;
    if (!hill || inside <= 0) return [hill?.s ?? 0, 0, 0, 0];
    return [hill.s, inside, (groundHeight(x + 0.7, z) - groundHeight(x - 0.7, z)) / 1.4, (groundHeight(x, z + 0.7) - groundHeight(x, z - 0.7)) / 1.4];
  };
  const { forest, mine } = PLOTS;
  /** Colours the ground at one point, `steep` being how much it rises over a metre. */
  const paint = (x: number, z: number, steep: number) => {
    const n = noise(x * 2.1, z * 2.1);
    color.copy(GRASSES[0]).lerp(n > 0 ? GRASSES[1] : GRASSES[2], Math.abs(n));
    const h = groundHeight(x, z);
    color.lerp(HILLSIDE, smooth(2, 14, h));
    const wood = Math.hypot(Math.max(0, Math.abs(x - forest.x) - forest.w / 2), Math.max(0, Math.abs(z - forest.z) - forest.d / 2));
    color.lerp(FOREST_FLOOR, (1 - smooth(0, 26, wood + n * 6)) * 0.75);
    // Many feet keep the paintball field bare, most of all in the middle.
    const field = Math.hypot(x - PARK.x, z - PARK.z);
    if (field < PARK.fence + 6) color.lerp(this_.copy(TRODDEN[0]).lerp(TRODDEN[1], Math.abs(noise(x * 6, z * 6))), 0.85 * (1 - smooth(PARK.r - 8, PARK.fence + 3, field + n * 7)) * (n > 0.1 ? 1 : 0.55 + 0.45 * (1 - field / PARK.fence)));
    // Hundreds of heels have worn the floor of the Titans' Pit down to sand.
    if (nearPit(x, z)) {
      const { along, across } = worldToPit(x, z), worn = Math.max(1 - smooth(13, 21, outOfPit(along, across) + n * 5), 1 - smooth(4, 7, Math.hypot(across, Math.max(0, Math.abs(along) - 68)) + n * 2));
      color.lerp(this_.copy(TRODDEN[0]).lerp(TRODDEN[1], Math.abs(noise(x * 6, z * 6))), 0.9 * worn);
    }
    // Soot and gravel in the yard of the paint works, all round the field and between the halls.
    const yard = Math.max(1 - smooth(74, 84, field + n * 5), Math.abs(x - PARK.x) < 80 && z < PARK.z ? smooth(PARK.z - 126, PARK.z - 104, z + n * 8) : 0) * smooth(PARK.fence - 3, PARK.fence + 1, field) * (1 - smooth(-4, 6, z));
    color.lerp(this_.copy(GRAVEL[0]).lerp(GRAVEL[1], Math.abs(noise(x * 5, z * 5))), yard * 0.85);
    // Miners and carts keep the ledge by the mine bare.
    const ledge = smooth(9, 0, Math.hypot(Math.max(0, Math.abs(x - (mine.x - 12)) - 30), Math.max(0, Math.abs(z + 181) - 16)) + n * 3);
    color.lerp(this_.copy(GRAVEL[0]).lerp(GRAVEL[1], Math.abs(noise(x * 5, z * 5))), ledge);
    rock = z > 30 ? 0 : Math.max(smooth(0.62, 0.95, steep + n * 0.1), smooth(38, 56, h + n * 9));
    // The shader paints the rock itself, with its cracks and ragged edges.
    // Cheese instead of rock. The shader paints it, with its layers and holes.
    const made = z > -140 ? 0 : cheesiness(x, z);
    cheese = made * Math.max(rock, smooth(0.5, 0.75, steep));
    const cap = smooth(56, 64, h + n * 9 - steep * 5) * (1 - made);
    color.lerp(SNOW_CAP, cap);
    rock *= 1 - cap;
    slate = 0;
    color.lerp(SAND, smooth(43, 46, z + noise(x * 5, 0) * 1.2));
    color.lerp(WET_SAND, smooth(SHORE_Z - 2.2, SHORE_Z, z));
    // The coast in the east.
    color.lerp(SAND, smooth(EAST_COAST - 16, EAST_COAST - 9, x + n * 3));
    color.lerp(WET_SAND, smooth(EAST_COAST - 6, EAST_COAST - 2, x));
    // The Frozen Crown is white all year, with bare rock where it is steep and blue ice in the cracks.
    const crown = crownAt(x, z);
    if (crown) {
      const ice = smooth(0.12, 0.42, crown.share + n * 0.12), bare = crown.r < 100 && steep < 3 ? 0 : smooth(0.85, 1.35, steep + n * 0.35);
      this_.copy(SNOW_CAP).lerp(SLATES[0], bare);
      if (bare > 0.3) this_.lerp(noise(x * 9, z * 9) > 0.2 ? BLUE_ICE : n > 0 ? SLATES[1] : SLATES[2], 0.7 * bare);
      if (crown.r < 63.5) this_.copy(SLATES[1]).lerp(BLUE_ICE, 0.25);
      color.lerp(this_, ice);
      rock = lerp(rock, 0.55 + bare * 0.45, ice);
      slate = ice;
    }
    const hill = hillAt(x, z);
    if (!hill || hill.s < -HILL.back - 4 || hill.s > HILL.end + 4) return;
    // Cheese Mountain is mown in bands, light and dark.
    const mown = 1 - smooth(HILL.half - 0.5, HILL.half + 3, hill.d + n * 1.5);
    color.lerp(MOWN[2], mown);
    rock *= 1 - mown;
    cheese *= 1 - mown;
  };
  const this_ = new THREE.Color();
  const heights = xs.map((x) => zs.map((z) => groundHeight(x, z)));
  const triangle = (steep: number, ...corners: number[][]) => {
    // The Frozen Crown and the cheese have one colour for each triangle, which makes them look chiselled. Everything else is soft.
    paint((corners[0][0] + corners[1][0] + corners[2][0]) / 3, (corners[0][2] + corners[1][2] + corners[2][2]) / 3, steep);
    const [r, g, b] = [color.r, color.g, color.b], own = rock, hard = Math.max(slate > 0.2 ? 1 : 0, cheese), white = slate > 0.2;
    for (const [x, y, z] of corners) {
      positions.push(x, y, z);
      const here = hard < 0.3 ? cornerAt(x, z) : null, soft = 1 - smooth(0.05, 0.3, hard);
      rock = here ? here[6] : own;
      if (here) colors.push(here[0], here[1], here[2]); else colors.push(r, g, b);
      if (here) softs.push(here[3] * soft, here[4] * soft, here[5] * soft); else softs.push(0, 0, 0);
      made.push(white ? MADE.rock : MADE.ground);
      stony.push(white || cheese > 0.05 ? 0 : rock);
      const [down, inside, east, south] = onRun(x, z);
      cheeses.push(cheese, down, inside);
      slopes.push(east, south);
      const [grass, holds] = lieAt(x, z);
      lies.push(grass * (1 - rock), holds * (1 - rock * 0.37));
    }
  };
  /** The colour of the ground in one corner, and which way it faces there. */
  const corner_ = new Map<number, number[]>();
  const cornerAt = (x: number, z: number) => {
    const key = Math.round(x * 50) * 1e6 + Math.round(z * 50);
    let c = corner_.get(key);
    if (!c) {
      const kept = [rock, cheese, slate], east = (groundHeight(x + 1.2, z) - groundHeight(x - 1.2, z)) / 2.4, south = (groundHeight(x, z + 1.2) - groundHeight(x, z - 1.2)) / 2.4, l = Math.hypot(east, 1, south);
      paint(x, z, Math.hypot(east, south));
      corner_.set(key, (c = [color.r, color.g, color.b, -east / l, 1 / l, -south / l, rock]));
      [rock, cheese, slate] = kept;
    }
    return c;
  };
  /** Corners in the order (x0, z0), (x1, z0), (x0, z1), (x1, z1). */
  const square = (odd: boolean, a: number[], b: number[], c: number[], d: number[]) => {
    const steep = Math.hypot((b[1] + d[1] - a[1] - c[1]) / 2 / (d[0] - a[0]), (c[1] + d[1] - a[1] - b[1]) / 2 / (d[2] - a[2]));
    if (odd) { triangle(steep, a, c, b); triangle(steep, b, c, d); }
    else { triangle(steep, a, c, d); triangle(steep, a, d, b); }
  };
  // People run down Cheese Mountain, the cliffs round it are steep, and the Titans' Pit is cut steeply into the hills, so their squares are cut up into smaller ones.
  const PARTS = 4;
  const fine = xs.map((x, i) => zs.map((z, j) => i > 0 && j > 0 && ((z < -150 && cheesiness((x + xs[i - 1]) / 2, (z + zs[j - 1]) / 2) > 0) || nearPit((x + xs[i - 1]) / 2, (z + zs[j - 1]) / 2))));
  /** Squares that lie on the Frozen Crown as a whole, which has a shape of its own below. */
  const onCrown = (i: number, j: number) => [xs[i - 1], xs[i]].every((x) => [zs[j - 1], zs[j]].every((z) => Math.hypot(x - CROWN.x, z - CROWN.z) < 126));
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
    if (onCrown(i, j)) continue;
    const [x0, x1, z0, z1] = [xs[i - 1], xs[i], zs[j - 1], zs[j]], corner = (di: number, dj: number) => heights[i - 1 + di][j - 1 + dj];
    if (!fine[i][j]) {
      square((i + j) % 2 === 1, [x0, corner(0, 0), z0], [x1, corner(1, 0), z0], [x0, corner(0, 1), z1], [x1, corner(1, 1), z1]);
      continue;
    }
    const at = (a: number, b: number): number[] => {
      const k = a / PARTS, l = b / PARTS, x = lerp(x0, x1, k), z = lerp(z0, z1, l);
      // Along a large neighbour the edge has to be straight, or there would be gaps.
      const straight = (a === 0 && !fine[i - 1]?.[j]) || (a === PARTS && !fine[i + 1]?.[j]) || (b === 0 && !fine[i][j - 1]) || (b === PARTS && !fine[i][j + 1]);
      return [x, straight ? lerp(lerp(corner(0, 0), corner(1, 0), k), lerp(corner(0, 1), corner(1, 1), k), l) : groundHeight(x, z), z];
    };
    for (let a = 1; a <= PARTS; a++) for (let b = 1; b <= PARTS; b++) square((a + b) % 2 === 1, at(a - 1, b - 1), at(a, b - 1), at(a - 1, b), at(a, b));
  }
  // The top of the Frozen Crown and its cliffs go round the lake in rings, down to where the squares begin.
  const RINGS = [52, 58, 61, 63, 64.6, 65.8, 67, 69.5, 71.5, 73.4, 74.2, 77, 80, 83, 86, 89, 91, 93, 95, 97, 99, 101, 103, 105, 107.5, 110, 113, 116, 119, 122, 125, 128, 131, 134], AROUND = 264;
  const point = (i: number, k: number): number[] => {
    const a = ((k + (i % 2) / 2) / AROUND) * Math.PI * 2, x = CROWN.x + Math.sin(a) * RINGS[i], z = CROWN.z + Math.cos(a) * RINGS[i];
    return [x, groundHeight(x, z) - (i === RINGS.length - 1 ? 1.5 : 0), z];
  };
  const slope = (a: number[], b: number[], c: number[]) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    return Math.hypot(u[1] * v[2] - u[2] * v[1], u[0] * v[1] - u[1] * v[0]) / Math.abs(u[2] * v[0] - u[0] * v[2]);
  };
  const facet = (a: number[], b: number[], c: number[]) => triangle(slope(a, b, c), a, b, c);
  for (let i = 1; i < RINGS.length; i++) {
    const inner = Array.from({ length: AROUND + 2 }, (_, k) => point(i - 1, k)), outer = Array.from({ length: AROUND + 2 }, (_, k) => point(i, k));
    for (let k = 0; k < AROUND; k++) {
      if (i % 2) { facet(inner[k], outer[k], inner[k + 1]); facet(outer[k], outer[k + 1], inner[k + 1]); }
      else { facet(inner[k], outer[k], outer[k + 1]); facet(inner[k], outer[k + 1], inner[k + 1]); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('lie', new THREE.Float32BufferAttribute(lies, 2));
  g.setAttribute('cheese', new THREE.Float32BufferAttribute(cheeses, 3));
  g.setAttribute('slope', new THREE.Float32BufferAttribute(slopes, 2));
  g.setAttribute('soft', new THREE.Float32BufferAttribute(softs, 3));
  g.setAttribute('made', new THREE.Float32BufferAttribute(made, 1));
  g.setAttribute('stony', new THREE.Float32BufferAttribute(stony, 1));
  g.computeVertexNormals();
  return g;
}

/** An island: rings of triangles from the middle out to below the water. The sand begins at `beach`, as a share of the way to the shore. */
function islandGround(island: { x: number; z: number; r: number } & Pick<Island, 'shoreAt' | 'heightAt'>, detail = 1, beach = 0.82, /** Metres from the middle that something else covers. */ covered = 0): THREE.BufferGeometry {
  // Triangles are about as large on every island, so that nobody's feet sink into the hills.
  const inland = Math.round((island.r * detail) / 5.2);
  const RINGS = [...Array.from({ length: inland }, (_, i) => (i / inland) * 0.8), 0.8, 0.84, 0.88, 0.91, 0.95, 0.99, 1.04, 1.12, 1.25];
  const AROUND = Math.round(island.r * detail * 0.85);
  const positions: number[] = [];
  const colors: number[] = [];
  const lies: number[] = [];
  const softs: number[] = [], stony: number[] = [];
  const color = new THREE.Color();
  const point = (i: number, j: number) => {
    // Every other ring is turned by half a step, which makes neater triangles.
    const a = ((j + (i % 2) / 2) / AROUND) * Math.PI * 2, d = RINGS[i] * island.shoreAt(a);
    return [island.x + Math.sin(a) * d, island.z + Math.cos(a) * d] as const;
  };
  const triangle = (...corners: (readonly [number, number])[]) => {
    if (corners.every(([x, z]) => Math.hypot(x - island.x, z - island.z) < covered)) return;
    for (const corner of corners) {
      const [x, z] = corner, c = cornerAt(corner);
      positions.push(x, c[0], z);
      colors.push(c[1], c[2], c[3]);
      lies.push(c[4], c[5]);
      softs.push(c[6], c[7], c[8]);
      stony.push(c[9]);
    }
  };
  /** Everything belongs to the corners, so that grass, sand and rock run into each other softly. */
  const known = new Map<number, number[]>();
  const cornerAt = ([x, z]: readonly [number, number]) => {
    const key = Math.round((x - island.x) * 50) * 1e6 + Math.round((z - island.z) * 50);
    let c = known.get(key);
    if (!c) {
      const n = noise(x * 3.1, z * 3.1), k = Math.hypot(x - island.x, z - island.z) / island.shoreAt(Math.atan2(x - island.x, z - island.z));
      const east = (island.heightAt(x + 1.2, z) - island.heightAt(x - 1.2, z)) / 2.4, south = (island.heightAt(x, z + 1.2) - island.heightAt(x, z - 1.2)) / 2.4, l = Math.hypot(east, 1, south);
      const sand = smooth(beach, beach + 0.06, k + n * 0.02), rock = smooth(0.62, 0.95, Math.hypot(east, south) + n * 0.1) * (1 - sand), [grass, holds] = lie(sand, smooth(0.95, 1, k));
      color.copy(GRASSES[0]).lerp(n > 0 ? GRASSES[1] : GRASSES[2], Math.abs(n)).lerp(SAND, sand).lerp(WET_SAND, smooth(0.95, 1, k));
      known.set(key, (c = [island.heightAt(x, z), color.r, color.g, color.b, grass * (1 - rock), holds * (1 - rock * 0.37), -east / l, 1 / l, -south / l, rock]));
    }
    return c;
  };
  for (let i = 1; i < RINGS.length; i++) for (let j = 0; j < AROUND; j++) {
    const shift = i % 2 ? 0 : 1;
    const inner = point(i - 1, j), innerNext = point(i - 1, j + 1);
    const outer = point(i, j), outerNext = point(i, j + 1);
    if (shift) { triangle(inner, outer, outerNext); if (i > 1) triangle(inner, outerNext, innerNext); }
    else { triangle(outer, outerNext, innerNext); if (i > 1) triangle(inner, outer, innerNext); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('lie', new THREE.Float32BufferAttribute(lies, 2));
  g.setAttribute('soft', new THREE.Float32BufferAttribute(softs, 3));
  g.setAttribute('stony', new THREE.Float32BufferAttribute(stony, 1));
  g.computeVertexNormals();
  return g;
}

/** The floor of the colosseum: a circle of dirt, trodden darker where people fight most. A little above the island, whose triangles are larger. */
const ARENA_DIRT = [C('#b88f64'), C('#c8a176'), C('#a27c55')], ARENA_TRODDEN = C('#8f6c47'), ARENA_EDGE = C('#cdab7f');
function arenaFloor(): THREE.BufferGeometry {
  const { x: X, z: Z } = ISLAND, positions: number[] = [], colors: number[] = [], lies: number[] = [];
  const color = new THREE.Color(), reach = FLOOR.r + 3.6, rings = 42, step = reach / rings;
  const corner = (ring: number, part: number, parts: number) => { const a = (part / parts) * Math.PI * 2, d = ring * step; return [Math.sin(a) * d, Math.cos(a) * d] as const; };
  const triangle = (...corners: (readonly [number, number])[]) => {
    const dx = (corners[0][0] + corners[1][0] + corners[2][0]) / 3, dz = (corners[0][1] + corners[1][1] + corners[2][1]) / 3, d = Math.hypot(dx, dz);
    const n = noise(dx * 0.83 + dz * 0.31, dz * 1.07 - dx * 0.23), patch = noise(dx * 0.09 + 7, dz * 0.08 - dx * 0.03);
    color.copy(ARENA_DIRT[0]).lerp(n > 0 ? ARENA_DIRT[1] : ARENA_DIRT[2], Math.min(1, Math.abs(n) * 0.9));
    color.lerp(ARENA_TRODDEN, 0.55 * Math.max(0, 1 - d / 46) + 0.6 * Math.max(0, patch));
    // Lighter along the wall, where nobody stays for long.
    color.lerp(ARENA_EDGE, smooth(86, 97, d + n * 3) * 0.75);
    for (const [cx, cz] of corners) {
      positions.push(X + cx, ISLAND.heightAt(X + cx, Z + cz) + 0.03, Z + cz);
      colors.push(color.r, color.g, color.b);
      // Dirt soaks the rain up, so no puddles.
      lies.push(0, 0.24);
    }
  };
  // Rings of triangles, with twice as many in a ring wherever they would get too long.
  let parts = 8;
  for (let i = 0; i < parts; i++) triangle([0, 0], corner(1, i, parts), corner(1, i + 1, parts));
  for (let ring = 1; ring < rings; ring++) {
    const split = (Math.PI * 2 * ring * step) / parts > step * 1.5;
    for (let i = 0; i < parts; i++) {
      const [a, b] = [corner(ring, i, parts), corner(ring, i + 1, parts)], [c, e] = [corner(ring + 1, i, parts), corner(ring + 1, i + 1, parts)];
      if (split) { const m = corner(ring + 1, i * 2 + 1, parts * 2); triangle(a, c, m); triangle(a, m, b); triangle(b, m, e); }
      else if ((i + ring) % 2) { triangle(a, c, e); triangle(a, e, b); }
      else { triangle(a, c, b); triangle(b, c, e); }
    }
    if (split) parts *= 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('lie', new THREE.Float32BufferAttribute(lies, 2));
  g.computeVertexNormals();
  return g;
}

/** The paving round the outside of the colosseum, and the avenue that leads to its north gate. */
function arenaPaving(): THREE.BufferGeometry {
  const p = new Paint(), { x, z } = ISLAND, y = FLOOR.y, end = z - 143;
  const round = Array.from({ length: 145 }, (_, i) => { const a = (i / 144) * Math.PI * 2; return { x: x + Math.sin(a) * 146.5, y, z: z + Math.cos(a) * 146.5 }; });
  p.ribbon(round, 10, 0.05, '#cbb68a');
  p.ribbon(round.map((q) => ({ ...q, x: x + (q.x - x) * 1.036, z: z + (q.z - z) * 1.036 })), 0.7, 0.07, '#a8926a');
  const avenue = Array.from({ length: 13 }, (_, i) => ({ x, y, z: AVENUE.from - 6 + ((end - AVENUE.from + 6) * i) / 12 }));
  p.ribbon(avenue, AVENUE.half * 2 + 1.2, 0.06, '#a8926a');
  p.ribbon(avenue, AVENUE.half * 2, 0.08, '#d9c69c');
  p.ribbon(avenue, 1.6, 0.1, '#b8463c');
  return p.join()!;
}

/** Collects flat-coloured boxes and joins them into one mesh. */
class Paint {
  private parts: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, hex: string) {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.deleteAttribute('uv');
    const c = C(hex);
    const n = flat.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const lie = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) lie[i * 2 + 1] = HOLDS[hex] ?? 0.85;
    flat.setAttribute('lie', new THREE.BufferAttribute(lie, 2));
    flat.setAttribute('made', new THREE.BufferAttribute(new Float32Array(n).fill(MADE_OF[hex] ?? MADE.stone), 1));
    this.parts.push(flat);
  }

  /** A box by its middle on the ground, its size, and the height of its top. */
  slab(x: number, z: number, w: number, d: number, top: number, hex: string, thickness = 0.3) {
    this.add(new THREE.BoxGeometry(w, thickness, d).translate(x, top - thickness / 2, z), hex);
  }

  /** A strip along a line, `width` wide. A ragged one looks trodden rather than built. */
  ribbon(points: readonly Vec3[], width: number | ((i: number) => number), top: number, hex: string, ragged = 0) {
    const corners: number[] = [];
    const edge = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, half = (typeof width === 'number' ? width : width(i)) / 2;
      const [l1, l2] = [half + ragged * noise(p.x * 9, p.z * 9), half + ragged * noise(p.z * 9 + 40, p.x * 9)];
      const nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l;
      return [p.x + nx * l1, p.y + top, p.z + nz * l1, p.x - nx * l2, p.y + top, p.z - nz * l2];
    });
    for (let i = 1; i < edge.length; i++) {
      const [a, b] = [edge[i - 1], edge[i]];
      const [al, ar, bl, br] = [a.slice(0, 3), a.slice(3), b.slice(0, 3), b.slice(3)];
      corners.push(...al, ...ar, ...bl, ...ar, ...br, ...bl);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    g.computeVertexNormals();
    this.add(g, hex);
  }

  /** An upright strip along a line, seen from both sides. `aside` moves it to the left. */
  fence(points: readonly Vec3[], aside: number, from: number, to: number, hex: string) {
    const corners: number[] = [];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = ((b.z - a.z) / l) * aside, nz = (-(b.x - a.x) / l) * aside;
      const [a0, a1, b0, b1] = [[a.x + nx, a.y + from, a.z + nz], [a.x + nx, a.y + to, a.z + nz], [b.x + nx, b.y + from, b.z + nz], [b.x + nx, b.y + to, b.z + nz]];
      if (aside > 0) corners.push(...a0, ...b0, ...a1, ...a1, ...b0, ...b1);
      else corners.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    g.computeVertexNormals();
    this.add(g, hex);
  }

  join() { return mergeGeometries(this.parts); }
}

const DIRT = '#b08d5f';

function trails(tracks: readonly Track[]): THREE.BufferGeometry {
  const p = new Paint();
  for (const { points, width } of tracks) {
    const { x, z } = points[points.length >> 1], line = new Curve(points).points;
    // In the Wilds they lie on every bump, and have the colours of their landscape.
    if (inWilds(z)) p.ribbon(line.map((q) => ({ ...q, y: groundHeight(q.x, q.z) + 0.06 })), width, 0.005, trailColor(x, z), width * 0.2);
    else p.ribbon(line, width, 0.005, DIRT, width * 0.2);
  }
  return p.join();
}

/**
 * The streets in layers, each drawn over the one before. So they can cross and join at any angle, and every
 * junction comes out clean.
 */
function streets(): THREE.BufferGeometry[] {
  const [pavement, kerb, asphalt, line] = Array.from({ length: 4 }, () => new Paint());
  const layers = [[pavement, ROAD_WIDTH + PAVEMENT_WIDTH * 2, '#c9c1ae', KERB], [kerb, ROAD_WIDTH + 0.3, '#aea692', KERB + 0.004], [asphalt, ROAD_WIDTH, '#73777d', ROAD]] as const;
  const white = '#efe8d2';
  /** A stripe across or along the street, at some metres along it and to its right. */
  const stripe = (at: { x: number; z: number; heading: number }, right: number, w: number, d: number) =>
    line.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(at.heading).translate(at.x - Math.cos(at.heading) * right, ROAD + 0.008, at.z + Math.sin(at.heading) * right), white);
  const piece = (way: Curve, a: number, b: number) => [way.at(a), ...way.points.filter((p) => p.s > a && p.s < b), way.at(b)];
  for (const { to, line: way } of STREETS) {
    const toSea = to === 'sand' || to === 'pier';
    // Boards lead over the railway.
    const rail = RAIL_Z - way.points[0].z, parts = toSea ? [piece(way, 0, rail - 1.6), piece(way, rail + 1.6, way.length)] : [way.points];
    for (const [paint, width, hex, top] of layers) for (const part of parts) paint.ribbon(part, width, top, hex);
    // Zebra stripes where a street meets others, and dashes in between.
    const start = 6, end = way.length - (toSea ? 0 : 6);
    for (const s of toSea ? [start] : [start, end]) for (let k = -2; k <= 2; k++) stripe(way.at(s), k * 0.95, 0.5, 1.5);
    const room = end - start - 4, dashes = Math.floor(room / 3.2);
    for (let i = 0; i < dashes; i++) {
      const at = way.at(start + 2 + (i + 0.5) * (room / dashes));
      if (!onCrossing(at.x, at.z, 1)) stripe(at, 0, 0.14, 1.5);
    }
  }
  // The lane where the buses out of town stand.
  for (const lane of STATION_LANE) {
    kerb.ribbon(lane.points, 3.9, KERB + 0.004, '#aea692');
    asphalt.ribbon(lane.points, 3.6, ROAD, '#73777d');
  }
  for (const [corner, [x, z]] of Object.entries(CORNERS)) {
    if (corner === 'sand' || corner === 'pier') continue;
    for (const [paint, width, hex, top] of layers) paint.add(new THREE.CircleGeometry(width / 2, 28).rotateX(-Math.PI / 2).translate(x, top, z), hex);
  }
  return [pavement, kerb, asphalt, line].map((p) => p.join());
}

/** The running track, with its lanes and the line where a lap begins. Boards lead it over the railway. */
function runningTrack(): THREE.BufferGeometry[] {
  const [red, line] = [new Paint(), new Paint()], chalk = '#f1e6d2';
  red.ribbon(TRACK.points, (i) => halfAt(TRACK.points[i].s) * 2, ROAD + 0.004, '#c4684a');
  // The lanes grow wider in the stadium, and there each is parted in two.
  for (const [k, width] of [[-1, 0.1], [-0.31, 0.06], [0.31, 0.06], [1, 0.1]])
    line.ribbon(TRACK.points.map(({ s }) => ({ ...onTrack(s, k * (halfAt(s) - 0.12)), y: 0 })), width, ROAD + 0.01, chalk);
  const straight = [...TRACK.points.filter(({ s }) => s > TRACK.length - 48), ...TRACK.points.filter(({ s }) => s > 0 && s < 7)];
  for (const k of [-0.65, 0, 0.65]) line.ribbon(straight.map(({ s }) => ({ ...onTrack(s, k * (halfAt(s) - 0.12)), y: 0 })), 0.06, ROAD + 0.01, chalk);
  const n = 22, w = (STADIUM_HALF * 2 - 0.3) / n;
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) {
    const { x, z, heading } = onTrack((j - 0.5) * w, (i - (n - 1) / 2) * w);
    line.add(new THREE.PlaneGeometry(w, w).rotateX(-Math.PI / 2).rotateY(heading).translate(x, ROAD + 0.014, z), (i + j) % 2 ? chalk : '#2b3138');
  }
  for (const { rail } of [...RAILWAY, LEVEL_CROSSING]) for (const [aside, width] of [[-1.25, 0.85], [0, 1.2], [1.25, 0.85]])
    red.ribbon(Array.from({ length: 13 }, (_, i) => {
      const { x, y, z, heading } = RAIL.at(rail - 6 + i);
      return { x: x + Math.cos(heading) * aside, y, z: z - Math.sin(heading) * aside };
    }), width, 0.17, '#8b6f52');
  return [red, line].map((p) => p.join());
}

/** Paving in big slabs, with a speech bubble laid out round the monument that only shows from the sky. */
function townSquare(p: Paint) {
  const { x0, x1, z0, z1, y } = SQUARE;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  p.slab(cx, cz, w, d, y - 0.03, '#a8946c');
  const across = 20, along = 13, border = 0.7, tw = (w - border * 2) / across, td = (d - border * 2) / along;
  for (let i = 0; i < across; i++) for (let j = 0; j < along; j++)
    p.slab(x0 + border + (i + 0.5) * tw, z0 + border + (j + 0.5) * td, tw, td, y - 0.022, (i + j) % 2 ? '#cdb98f' : '#d6c59d', 0.02);
  const flat = (g: THREE.BufferGeometry, top: number, hex: string) => p.add(g.rotateX(-Math.PI / 2).translate(FOUNTAIN.x, top, FOUNTAIN.z), hex);
  // The tail points at the corner nearest to the sea and the pier. Corners are x and minus z, from the middle.
  const tail = (grow: number) => {
    const s = new THREE.Shape([[4.4 - grow, -8 + grow], [10.4 + grow, -3.4 + grow], [15 + grow * 1.7, -11.3 - grow * 1.5]].map(([a, b]) => new THREE.Vector2(a, b)));
    return new THREE.ShapeGeometry(s);
  };
  const teal = '#3d8a8c';
  flat(new THREE.CircleGeometry(11.8, 64), y - 0.012, teal);
  flat(tail(0.7), y - 0.012, teal);
  flat(new THREE.CircleGeometry(11.1, 64), y - 0.003, '#f6efdb');
  flat(tail(0), y - 0.003, '#f6efdb');
  for (let i = 0; i < 24; i += 2) flat(new THREE.RingGeometry(8.6, 10.6, 4, 1, (i / 24) * Math.PI * 2, Math.PI / 12), y + 0.005, '#eadcb6');
  flat(new THREE.RingGeometry(7.9, 8.3, 64), y + 0.005, '#e08a6a');
}

/** The floor of the Harvest Cathedral: flagstones, and the field coming through wherever they are gone. */
function cathedralFloor(p: Paint) {
  const { x, z, length } = CROW_FIELD, soil = ['#cfa851', '#c79d4a'], from = FRONT.s - 1.4, to = ROSE.s;
  p.slab(x, z - (from + to) / 2, (AISLE.wall + 0.3) * 2, to - from, 0.004, soil[0]);
  const { size, from: first, rows, across } = FLAGS, STONES = ['#e3d6b8', '#d8c9a7', '#cfbf9d'], WARM = ['#e0bd86', '#d6b079'];
  for (let k = 0; k < rows; k++) for (let i = -across; i <= across; i++) {
    if (isBare(k, i)) continue;
    const luck = noise(i * 7.31 + 3, k * 5.17), w = size - 0.14;
    p.slab(x + i * size, z - first - (k + 0.5) * size, w, w, 0.018 + (luck + 1) * 0.004, i ? STONES[(i + k + 60) % 2 ? 0 : luck > 0.2 ? 2 : 1] : WARM[k % 2], 0.06);
  }
  // The line that everybody starts from.
  for (let i = 0; i < 23; i++) p.slab(x - CROW_FIELD.half + 1.3 + i * 2.04, z, 1.4, 0.32, 0.045, '#fffaf0', 0.05);
  // Where the scarecrow stands nothing but earth is left.
  p.add(new THREE.CircleGeometry(4.4, 28).rotateX(-Math.PI / 2).translate(x, 0.04, z - length), soil[1]);
  // Up to it from the road.
  for (let k = 0; k < 7; k++) for (let i = -2; i <= 2; i++) if (noise(i * 3.3, k * 4.1) < 0.45) p.slab(x + i * 1.95, 21.6 + k * 1.95, 1.8, 1.8, 0.03, STONES[(i + k + 8) % 2], 0.06);
}

function places(): THREE.BufferGeometry {
  const p = new Paint();
  townSquare(p);
  cathedralFloor(p);
  // The stadium: grass in stripes in the middle of it, and paving round the foot of the flame and out to the gate.
  const flat = (g: THREE.BufferGeometry, x: number, top: number, z: number, hex: string) => p.add(g.rotateX(-Math.PI / 2).translate(x, top, z), hex);
  /** A piece of a disc, from the angle `from` on, by the angles that everything else goes by. */
  const slice = (r0: number, r1: number, from: number, wide: number, n: number) => new THREE.RingGeometry(r0, r1, n, 1, from - Math.PI / 2, wide);
  flat(slice(EAST.wall - 1.5, EAST.wall + 0.2, EAST.from, EAST.to - EAST.from, 30), EAST.x, 0.012, EAST.z, '#e6d8b8');
  for (let i = 0; i < 12; i++) {
    const z = EAST.z - 12 + (i + 0.5) * 2, x1 = EAST.x + Math.sqrt((EAST.wall - 1.5) ** 2 - (Math.abs(z - EAST.z) + 1) ** 2), x0 = 114.5;
    if (x1 > x0) p.slab((x0 + x1) / 2, z, x1 - x0, 2, 0.008, i % 2 ? '#86bf62' : '#75ad54');
  }
  flat(new THREE.CircleGeometry(FLAME.half + 3, 28), FLAME.x, 0.012, FLAME.z, '#d9ccb0');
  flat(new THREE.RingGeometry(FLAME.half + 2.3, FLAME.half + 2.6, 28), FLAME.x, 0.018, FLAME.z, '#c4684a');
  p.slab(98.3, 3.6, 10, 9.6, 0.012, '#d9ccb0');
  p.slab(114, 5.5, 5.4, 2.4, 0.012, '#d9ccb0');
  // The sand of the Bullring, raked in circles, with chalk lines and a daisy in the middle.
  flat(new THREE.CircleGeometry(RING.front + 0.2, 48), RING.x, 0.03, RING.z, '#e2bd7c');
  flat(new THREE.RingGeometry(RING.fence + 0.1, RING.front + 0.2, 48), RING.x, 0.036, RING.z, '#d0a563');
  // It is strewn through the gate as well, and a little way out into the lane.
  p.ribbon([-GATEHOUSE.to - 5, -GATEHOUSE.to, -GATEHOUSE.from, -RING.fence].map((ahead) => ({ ...inRing(ahead, 0), y: 0 })), (i) => (i === 3 ? 10 : i ? 7.1 : 5.6), 0.032, '#e2bd7c', 0.1);
  for (const r of [4.6, 10.6]) flat(new THREE.RingGeometry(r - 0.09, r + 0.09, 48), RING.x, 0.038, RING.z, '#f6efdb');
  for (const r of [6.3, 7.6, 9, 12, 13.2]) flat(new THREE.RingGeometry(r - 0.05, r + 0.05, 40), RING.x, 0.035, RING.z, '#cfa765');
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; flat(new THREE.CircleGeometry(0.62, 10).scale(0.75, 1.5, 1).translate(0, 1.6, 0).rotateZ(a), RING.x, 0.04, RING.z, '#fbf7ea'); }
  flat(new THREE.CircleGeometry(0.95, 18), RING.x, 0.044, RING.z, '#f2bb3f');
  // Dojo yard: raked earth with a stone path.
  p.slab(36, 15.5, 19, 13, 0.05, '#d9c08e');
  for (let i = 0; i < 9; i++) p.slab(28 + i * 2, 15.5, 0.05, 12.6, 0.055, '#c4a873', 0.02);
  p.slab(36, 22.6, 2.6, 2.6, 0.06, '#b9b4a6');
  // Path to the platform, and boards over the rails at each crossing.
  p.slab(-12, 30, 2.6, 3.4, 0.02, '#c9c1ae');
  for (const x of CROSSINGS) for (const z of [-1.25, 0, 1.25]) p.slab(x, RAIL_Z + z, 8.4, z ? 0.85 : 1.2, 0.17, '#8b6f52', 0.15);
  // A worn trail over the sand from the end of the street to the pier.
  for (let i = 0; i < 9; i++) p.slab(24 + i * 0.68, 43 + i * 0.36, 1.5, 0.3, -0.16 - Math.min(0.12, i * 0.03), '#b98f5f', 0.05);
  p.slab(PIER.x, 45.4, 4, 1.4, 0.12, '#8b6f52', 0.4);
  return p.join();
}

/** Where the ground ends in the north and in the west. */
const ENDS = { x: -580, z: -380 };

const SEA_VERTEX = /* glsl */ `
  uniform float time, swell;
  varying vec3 spot;
  varying float lift;
  #include <common>
  #include <fog_pars_vertex>
  float wave(vec2 p) {
    return sin(p.x * .22 + time * .9) * .09 + sin(p.y * .35 - time * 1.1 + p.x * .08) * .08 + sin((p.x + p.y) * .61 + time * 1.7) * .035;
  }
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    float calm = smoothstep(${SHORE_Z.toFixed(1)} - 1., ${SHORE_Z.toFixed(1)} + 9., max(world.z, world.x - ${(EAST_COAST - SHORE_Z).toFixed(1)}));
    lift = wave(world.xz) * mix(.35, 1. + swell * .8, calm);
    world.y += lift;
    spot = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const SEA_FRAGMENT = /* glsl */ `
  uniform float time, swell, grey;
  /** The middle of the arena island, and how large it is. */
  uniform vec3 isle;
  uniform vec3 light, shallow, deep, sky, sunColor, sunDirection;
  varying vec3 spot;
  varying float lift;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec3 normal = normalize(cross(dFdx(spot), dFdy(spot)));
    if (normal.y < 0.) normal = -normal;
    normal = normalize(normal + vec3(sin(spot.x * 1.7 + time * 1.3) * .05, 0., sin(spot.z * 2.1 - time * 1.1) * .05));
    vec3 toEye = normalize(cameraPosition - spot);
    float out_ = spot.z - ${SHORE_Z.toFixed(1)};
    vec2 off = spot.xz - isle.xy;
    float way = atan(off.x, off.y);
    // The same outline as shoreAt in src/engine/arena/island.ts.
    // The coast east of the mountains, and open sea beyond it.
    out_ = max(out_, spot.x - ${EAST_COAST.toFixed(1)});
    // Behind the mountains and in the far west, where the ground ends.
    out_ = max(out_, max(${ENDS.z.toFixed(1)} - spot.z, ${ENDS.x.toFixed(1)} - spot.x));
    out_ = min(out_, length(off) - isle.z * (1. + .05 * sin(3. * way + 1.) + .035 * sin(5. * way)) * .97);
    off = spot.xz - vec2(${ROYALE.x.toFixed(1)}, ${ROYALE.z.toFixed(1)});
    way = atan(off.x, off.y);
    // royaleShoreAt in src/engine/arena/royale/land.ts. The pools further inland are still water without any surf.
    float inland = length(off) - ${ROYALE.r.toFixed(1)} * (1. + .05 * sin(3. * way + 1.) + .035 * sin(5. * way)) * .97;
    out_ = min(out_, inland < -25. ? 5. : inland);
    // wildsShoreAt in src/engine/wilds/land.ts, with pools of its own.
    off = spot.xz - vec2(${WILDS.x.toFixed(1)}, ${WILDS.z.toFixed(1)});
    way = atan(off.x, off.y);
    inland = length(off) - ${WILDS.r.toFixed(1)} * (1. + .05 * sin(3. * way + 1.) + .035 * sin(5. * way)) * .97;
    out_ = min(out_, inland < -25. ? 5. : inland);
    off = spot.xz - vec2(${FARHAVEN.x.toFixed(1)}, ${FARHAVEN.z.toFixed(1)});
    way = atan(off.x, off.y);
    // And farShoreAt in src/engine/sea/charts.ts.
    out_ = min(out_, length(off) - ${FARHAVEN.r.toFixed(1)} * (1. + .05 * sin(3. * way + 1.) + .035 * sin(5. * way)) * .97);
    out_ = min(out_, distance(spot.xz, vec2(${ISLE.x.toFixed(1)}, ${ISLE.z.toFixed(1)})) - ${ISLE.r.toFixed(1)});
    vec3 color = mix(shallow, deep, smoothstep(0., 26., out_ + lift * 6.));
    color = mix(color, vec3(dot(color, vec3(.3, .5, .2))) * vec3(.82, .95, 1.), grey * .6) * light;
    float mirror = pow(1. - max(dot(normal, toEye), 0.), 4.);
    color = mix(color, sky, mirror * .65);
    // White horses in a strong wind.
    color = mix(color, vec3(.9, .94, .95) * light, smoothstep(.17, .3, lift) * swell * .6);
    float glint = pow(max(dot(reflect(-sunDirection, normal), toEye), 0.), 90.);
    color += sunColor * glint * .9 * (1. - grey * .8);
    // Foam runs up the sand in slow, uneven sweeps.
    float edge = out_ + sin(spot.x * .35 + time * .5) * .55 + sin(spot.x * .9 - time * .33) * .3 + sin(time * .7) * .5;
    float foam = smoothstep(1.1, .5, edge) + smoothstep(.35, .0, abs(edge - 2.6 - sin(spot.x * .2) * .6)) * .5;
    color = mix(color, vec3(.97, .98, .95) * light, clamp(foam, 0., 1.) * .75);
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export interface GroundUniforms {
  snow: { value: number };
  wet: { value: number };
  /** Fallen leaves. */
  litter: { value: number };
  /** Multiplies the colour of grass. */
  grass: { value: THREE.Color };
  /** What puddles mirror. */
  mirror: { value: THREE.Color };
  /** 1 in the dark. The mice of Cheese Mountain have their lights on then. */
  night: { value: number };
}

export interface Terrain {
  object: THREE.Object3D;
  sea: THREE.ShaderMaterial;
  /** Puts another arena island in the sea. */
  ground: GroundUniforms;
}

/** The colour of grass through the year, as a multiple of its summer colour. */
const GRASS_YEAR: [year: number, color: THREE.Color][] = ([
  [0, [1.3, 1.02, 0.8]], [0.3, [1.02, 1.08, 0.85]], [1, [1, 1, 1]], [2.1, [1, 1, 1]], [2.6, [1.42, 1.02, 0.6]], [3, [1.4, 1, 0.72]], [4, [1.3, 1.02, 0.8]],
] as [number, [number, number, number]][]).map(([year, rgb]) => [year, new THREE.Color(...rgb)]);

export function dressGround({ ground, sea }: Terrain, { year, snowCover, wetness }: Climate, night: number) {
  ground.night.value = night;
  const next = Math.max(1, GRASS_YEAR.findIndex(([at]) => at >= year));
  const [from, a] = GRASS_YEAR[next - 1], [to, b] = GRASS_YEAR[next];
  ground.grass.value.copy(a).lerp(b, (year - from) / (to - from));
  ground.snow.value = snowCover;
  ground.wet.value = wetness;
  ground.litter.value = Math.max(0, Math.min(1, (year - 2.15) / 0.5, (3.08 - year) / 0.08));
  ground.mirror.value.copy(sea.uniforms.sky.value);
}

/** The holes in the cheese are balls cut out of it, one in every cube of `size` metres. Gives where in its hole a point is, and how deep it is there from 0 to 1. `lit` is whether a mouse lives in it. */
const CHEESE_HOLES = /* glsl */ `
      vec4 holeAt(vec3 p, float size, float most, out float lit) {
        lit = 0.;
        p /= size;
        vec3 cell = floor(p - .5);
        vec4 found = vec4(0.);
        for (int i = 0; i < 8; i++) {
          vec3 c = cell + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1);
          vec3 h = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
          float r = most * (.45 + .55 * fract(h.x * 7.3 + h.y * 3.1));
          vec3 off = (p - c - .3 - h * .4) / r;
          float deep = 1. - dot(off, off);
          if (deep > found.w) { found = vec4(off, deep); lit = step(.62, fract(h.z * 5.7 + h.x * 2.3)); }
        }
        return found;
      }`;

/** The look of every kind of ground from close by. `tilt` is how its small bumps lean to the east and south. */
const tileAt = (name: keyof typeof TILE, at: string, grow = 1) => `texture(tTiles, vec3(${at} / ${(TILE_SIZE[TILE[name]] * grow).toFixed(3)}, ${TILE[name]}.))`;
const SURFACES = /* glsl */ `
      /** Slabs in rows, every other one moved by half. Gives the shade, with x and y the lean of their worn edges. */
      vec3 slabsAt(vec2 p, vec2 size, float gap, float vary) {
        float row = floor(p.y / size.y), x = p.x / size.x + mod(row, 2.) * .5;
        vec2 cell = vec2(floor(x), row), in_ = vec2(fract(x), fract(p.y / size.y)), to = (.5 - abs(in_ - .5)) * size;
        float wide = max(fwidth(p.x), fwidth(p.y)), near = clamp(gap * 5. / wide - .4, 0., 1.);
        vec2 edge = 1. - smoothstep(vec2(gap), vec2(gap * 3. + wide), to);
        float joint = 1. - smoothstep(gap, gap + .01 + wide, min(to.x, to.y));
        return vec3(sign(in_ - .5) * edge * .5 * near * (1. - joint), (1. + (dice(cell + 3.) - .5) * vary) * (1. - joint * .34 * near));
      }
      /** Broken rock: how the face of a block leans, its shade, and how far it is to the nearest crack. */
      vec4 blocksAt(vec2 p) {
        vec2 i = floor(p), f = fract(p), own = vec2(0.);
        float first = 9., second = 9.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(x, y), c = i + g, d = g + .15 + .7 * vec2(dice(c), dice(c + 17.3)) - f;
          float l = dot(d, d);
          if (l < first) { second = first; first = l; own = c; } else second = min(second, l);
        }
        return vec4(dice(own + 5.1) - .5, dice(own + 9.7) - .5, dice(own + 2.3), sqrt(second) - sqrt(first));
      }
      vec3 surface(vec3 color, vec2 place, inout vec2 tilt) {
        int kind = int(vMade + .5);
        // Half is no change, which is all that plain ground needs.
        vec4 t = vec4(.5);
        float bumps = 1.6;
        if (kind == ${MADE.ground} || kind >= ${MADE.lawn}) {
          float green = kind == ${MADE.lawn} ? 1. : vLie.x;
          t = vec4(.5);
          if (green > .02) {
            // Two sizes of it, turned, so that no pattern shows.
            vec4 one = ${tileAt('grass', 'place')}, two = ${tileAt('grass', 'mat2(.8, .6, -.6, .8) * place', 2.7)};
            float far = cloudy(place * .06), patch_ = cloudy(place * .31 + 40.);
            t = mix(one, two, .25 + .35 * patch_);
            color *= mix(vec3(1.), mix(vec3(.9, .95, .86), vec3(1.1, 1.06, .98), far) * mix(.93, 1.06, patch_), green);
          }
          if (green < .98 && vStony < .7) t = mix(kind == ${MADE.ash} ? ${tileAt('soil', 'place', 1.6)} : ${tileAt('sand', 'place')}, t, clamp(green + vStony * 2., 0., 1.));
          // Rock comes through where it is steep, in large broken blocks.
          float edge = vStony + (cloudy(place * .55) - .5) * .5 + (cloudy(place * 2.6) - .5) * .22, stone = smoothstep(.36, .46, edge);
          if (stone > 0.) {
            // Seen from above, but pulled along by the height, so that steep walls have blocks as well.
            vec2 wall = place * 1.2 + vSpot.y * vec2(.55, -.75);
            wall += vec2(cloudy(wall * .5), cloudy(wall * .45 + 30.)) * 1.8;
            vec4 big = blocksAt(wall / vec2(4.4, 3.)), small = blocksAt(wall / vec2(1.5, 1.05) + 40.);
            float wide = max(fwidth(wall.x), fwidth(wall.y));
            vec4 grain = ${tileAt('stone', 'wall', 2.2)};
            vec3 bare = mix(vec3(${ROCKS[2].toArray().map((v) => v.toFixed(4)).join()}), vec3(${ROCKS[1].toArray().map((v) => v.toFixed(4)).join()}), cloudy(place * .13 + 80.));
            if (kind >= ${MADE.crag}) bare = color * 1.12;
            if (kind == ${MADE.strata}) {
              // Layers that lie almost level, thick and thin, with a step where the softer ones have worn away.
              float layer = vSpot.y * .62 + sin(place.x * .07 + place.y * .05) * .7 + cloudy(place * .16) * 1.1, step_ = fract(layer), fine_ = fract(layer * 3.3), thin = fwidth(layer);
              bare *= (.74 + .44 * dice(vec2(floor(layer), 9.))) * (1. - .34 * smoothstep(.1 + thin, .0, step_)) * (1. - .12 * smoothstep(.2, .0, fine_) * clamp(1.3 - thin * 6., 0., 1.));
              big.xyz = vec3(big.xy * .3, .476); big.w = 1.;
              small.xyz = vec3(small.xy * .5, .5);
            }
            bare *= (.8 + .42 * big.z) * (.9 + .2 * small.z) * (1. - .45 * smoothstep(.07 + wide * .1, .0, big.w)) * (1. - .25 * smoothstep(.09, .0, small.w) * clamp(1.4 - wide * 5., 0., 1.));
            // Moss in the cracks and dirt where it meets the grass.
            if (kind < ${MADE.strata}) bare = mix(bare, vec3(.12, .2, .06), .5 * max(vLie.x, kind == ${MADE.crag} ? 0. : 1.) * smoothstep(.6, .8, cloudy(place * .4 + 11.)) * smoothstep(.9, .5, edge));
            color = mix(color, bare, stone);
            t = mix(t, vec4(.5, .5, grain.zw), stone);
            tilt += (big.xy * .75 + small.xy * .4 + (grain.xy - .5) * 1.6) * stone;
          }
        } else if (kind == ${MADE.rock}) {
          // Chiselled, in layers that lie almost level.
          vec3 n = abs(normalize(cross(dFdx(vSpot), dFdy(vSpot))));
          vec4 top = ${tileAt('stone', 'place', 3.5)}, side = ${tileAt('stone', '(n.x > n.z ? vSpot.zy : vSpot.xy)', 3.5)};
          t = mix(side, top, smoothstep(.5, .8, n.y));
          float layer = vSpot.y * .55 + sin(place.x * .11 + place.y * .07) * .8 + cloudy(place * .3) * .7;
          color *= mix(1., .9 + .2 * dice(vec2(floor(layer), 9.)) - .16 * smoothstep(.12, .0, fract(layer)), smoothstep(.9, .6, n.y));
          t.xy = vec2(.5) + (t.xy - .5) * smoothstep(.5, .8, n.y);
          t.z *= 1.12;
        } else if (kind == ${MADE.asphalt}) {
          t = ${tileAt('asphalt', 'place')};
          // Darker where it was mended.
          color *= .94 + .12 * cloudy(place * .17) - .07 * smoothstep(.62, .66, cloudy(place * .24 + 60.));
        } else if (kind == ${MADE.chalk}) {
          t = ${tileAt('asphalt', 'place')};
          color *= 1. - .3 * smoothstep(.55, .75, cloudy(place * 5.) * .6 + t.z * .6);
        } else if (kind == ${MADE.soil}) t = ${tileAt('soil', 'place')};
        else if (kind == ${MADE.sand}) t = ${tileAt('sand', 'place')};
        else if (kind == ${MADE.wood}) t = ${tileAt('wood', 'place.yx')}.yxzw;
        else if (kind != ${MADE.plain}) {
          t = ${tileAt('stone', 'place', 1.4)};
          t.z *= 1.1;
          vec3 slabs = kind == ${MADE.slabs} ? slabsAt(place, vec2(.92, .62), .012, .16) : kind == ${MADE.flags} ? slabsAt(place, vec2(1.32, .84), .014, .2) : kind == ${MADE.setts} ? slabsAt(place, vec2(.34, .24), .01, .2) : vec3(0., 0., 1.);
          color *= slabs.z;
          tilt = slabs.xy;
          bumps = 1.;
        }
        tilt += (t.xy - .5) * 2. * bumps;
        return color * t.z * 2.;
      }`;

/** Ordinary matt ground that takes snow, puddles and leaves. `lie` says how much of it is grass, and how well snow stays. */
/** `layer` 1 and up are drawn over flat ground of a lower layer at the same height. */
function groundMaterial(uniforms: GroundUniforms, layer = 0) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, polygonOffset: layer > 0, polygonOffsetFactor: 0, polygonOffsetUnits: -layer * 3 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { tTiles: tileTexture() });
    sh.vertexShader = `attribute vec2 lie;\nattribute float made;\nattribute float stony;\nvarying float vStony;\nattribute vec3 soft;\nflat varying float vMade;\nvarying vec3 vSoft;\nattribute vec3 cheese;\nattribute vec2 slope;\nvarying vec3 vCheese;\nvarying vec2 vSlope;\nvarying vec2 vLie;\nvarying vec3 vSpot;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLie = lie;\nvMade = made;\nvStony = stony;\nvSoft = soft;\nvCheese = cheese;\nvSlope = slope;\nvSpot = position;');
    sh.fragmentShader = /* glsl */ `
      uniform float snow, wet, litter, night;
      uniform vec3 grass, mirror;
      varying vec2 vLie;
      varying vec3 vCheese;
      varying vec2 vSlope;
      varying vec3 vSpot;
      flat varying float vMade;
      varying float vStony;
      varying vec3 vSoft;
      uniform highp sampler2DArray tTiles;
      float dice(vec2 p) { p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float cloudy(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y);
      }
      ${CHEESE_HOLES}
      ${SURFACES}
      ${sh.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 place = vSpot.xz + 500.;
        float rough = cloudy(place * .55) * .65 + cloudy(place * 2.1) * .35;
        diffuseColor.rgb *= mix(vec3(1.), grass, vLie.x);
        vec2 tilt = vec2(0.);
        vec3 unworn = max(diffuseColor.rgb, vec3(.001));
        diffuseColor.rgb = surface(diffuseColor.rgb, place, tilt);
        // Stripes across the run, eight metres each, with their edges just a little uneven.
        if (vCheese.z > 1.) {
          float along = vCheese.y / 16. + (rough - .5) * .012, soft = fwidth(vCheese.y) / 16. + .002;
          float stripe = smoothstep(.25 - soft, .25 + soft, abs(fract(along) - .5));
          float mown = smoothstep(${(HILL.half + 0.35).toFixed(2)}, ${(HILL.half - 0.05).toFixed(2)}, ${VERGE.toFixed(1)} - vCheese.z + (rough - .5) * .5) * smoothstep(${(-HILL.back - 4).toFixed(1)}, ${(-HILL.back).toFixed(1)}, vCheese.y) * smoothstep(${(HILL.end + 4).toFixed(1)}, ${HILL.end.toFixed(1)}, vCheese.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(${MOWN[0].toArray().map((v) => v.toFixed(4)).join()}), vec3(${MOWN[1].toArray().map((v) => v.toFixed(4)).join()}), stripe) * grass * (diffuseColor.rgb / unworn) * (.94 + rough * .12), mown);
        }
        // Cheese Mountain, where the grass has slipped off. Its layers lie almost level.
        vec4 hole = vec4(0.);
        float lamp = 0.;
        float bare = vCheese.x > 0. ? smoothstep(.36, .5, vCheese.x + (rough - .5) * .5) : 0.;
        if (bare > 0.) {
          float layer = vSpot.y * .3 + sin(vSpot.x * .09 + vSpot.z * .06) * .7 + (cloudy(place * .12) - .5) * 1.4;
          float band = dice(vec2(floor(layer), 3.)), seam = smoothstep(.0, .07, fract(layer)) * smoothstep(1., .93, fract(layer));
          vec3 paste = mix(vec3(.84, .52, .12), vec3(.98, .77, .34), band) * mix(.86, 1., seam) * (.94 + rough * .12);
          float lit, litToo;
          hole = holeAt(vSpot, 10.5, .33, lit);
          vec4 small = holeAt(vSpot + 31., 4.6, .3, litToo);
          if (small.w > hole.w) { hole = small; lit = litToo; }
          lamp = lit * smoothstep(.05, .75, hole.w) * bare * night;
          paste *= 1. - smoothstep(0., .5, hole.w) * .34;
          diffuseColor.rgb = mix(diffuseColor.rgb, paste, bare);
          hole *= bare;
        }
        if (litter > 0.) {
          // One leaf at most in every square of 40 cm. From afar they would only flicker, so they blend into the ground.
          vec2 cell = floor(place * 2.5), in_ = fract(place * 2.5) - .5;
          float one = dice(cell), sharp = clamp(1. - fwidth(place.x) * 9., 0., 1.);
          float leaf = step(one, .3 * litter * (.35 + vLie.x)) * smoothstep(.2, .15, length(in_ - (vec2(dice(cell + 7.), dice(cell + 13.)) - .5) * .6));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.62, .2, .05), vec3(.75, .42, .08), fract(one * 41.)), leaf * sharp * step(.1, vLie.y) * step(-.4, vSpot.y));
        }
        // Where people and cars go, it is trodden into thin grey slush without clear edges.
        float trodden = smoothstep(.8, .5, vLie.y);
        float white = smoothstep(.3 - trodden * .5, .58 + trodden * .35, snow * vLie.y + (rough - .5) * (.5 - trodden * .3)) * step(.01, snow) * (1. - trodden * .25);
        float puddle = smoothstep(.8, .84, cloudy(place * .8 + 90.) * .8 + cloudy(place * 2.3) * .2 + wet * .13 - vLie.x) * smoothstep(.2, .7, wet) * (1. - white) * step(.3, vLie.y);
        diffuseColor.rgb *= 1. - wet * .3 * step(.05, vLie.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .84, .93) * (.95 + rough * .08), white);`)
      // Holes are hollow, so they catch the light on their lower half.
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat round_ = dot(vSoft, vSoft);\nif (round_ > .01) normal = normalize(mix(normal, (viewMatrix * vec4(normalize(vSoft), 0.)).xyz, min(1., sqrt(round_))));\nnormal = normalize(normal - (viewMatrix * vec4(tilt.x, 0., tilt.y, 0.)).xyz * (1. - white * .7) * (1. - puddle));\nif (vCheese.z > 0.) normal = normalize(mix(normal, normalize((viewMatrix * vec4(-vSlope.x, 1., -vSlope.y, 0.)).xyz), smoothstep(0., 2.5, vCheese.z)));\nif (hole.w > 0.) normal = normalize(normal * (.25 + hole.w) - (viewMatrix * vec4(hole.xyz, 0.)).xyz * 1.5);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1., .44, .09) * lamp * 1.35;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .45, wet * .7 * (1. - white));')
      .replace('#include <opaque_fragment>', /* glsl */ `
        float graze = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
        outgoingLight = mix(outgoingLight, mirror, puddle * (.2 + .6 * graze));
        #include <opaque_fragment>`);
  };
  return m;
}

/** The bed of the railway, with its sleepers and rails. */
function railway(): THREE.BufferGeometry {
  const p = new Paint();
  const line = RAIL.points;
  p.ribbon(line, 3.4, 0.03, '#978d7c', 0.15);
  for (let s = 0; s < RAIL.length; s += 1.15) {
    const { x, y, z, heading } = RAIL.at(s);
    p.add(new THREE.BoxGeometry(2.3, 0.1, 0.36).rotateY(heading).translate(x, y + 0.04, z), '#63493a');
  }
  for (const side of [-0.72, 0.72]) {
    const rail = line.map((p_, i) => {
      const { heading } = RAIL.at(p_.s + (i ? 0 : 0.01));
      return { x: p_.x + Math.cos(heading) * side, y: p_.y, z: p_.z - Math.sin(heading) * side };
    });
    // The top, and both faces.
    p.ribbon(rail, 0.12, 0.2, '#c5cace');
    for (const k of [-0.06, 0.06]) p.fence(rail, k, 0.08, 0.2, '#8f9499');
  }
  return p.join();
}

export function makeTerrain(tracks: readonly Track[]): Terrain {
  const object = new THREE.Group();
  const uniforms: GroundUniforms = { snow: { value: 0 }, wet: { value: 0 }, litter: { value: 0 }, grass: { value: new THREE.Color(1, 1, 1) }, mirror: { value: new THREE.Color() }, night: { value: 0 } };
  const matte = groundMaterial(uniforms);
  const lay = (g: THREE.BufferGeometry, layer = 0) => {
    const m = new THREE.Mesh(g, layer ? groundMaterial(uniforms, layer) : matte);
    m.receiveShadow = true;
    object.add(m);
  };
  const gulls = islandGround({ ...ISLE, shoreAt: () => ISLE.r, heightAt: (x, z) => isleHeight(Math.hypot(x - ISLE.x, z - ISLE.z)) }, 3, 0.6);
  for (const g of [ground(), gulls, places(), railway(), trails(tracks)]) lay(g);
  [...streets(), ...runningTrack()].forEach((g, i) => lay(g, i + 1));
  const sea = new THREE.ShaderMaterial({
    vertexShader: SEA_VERTEX,
    fragmentShader: SEA_FRAGMENT,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, swell: { value: 0 }, grey: { value: 0 }, isle: { value: new THREE.Vector3() }, light: { value: C('#ffffff') },
      shallow: { value: C('#6cc7c4') }, deep: { value: C('#2f86a8') }, sky: { value: C('#bfe3ee') },
      sunColor: { value: C('#fff1d2') }, sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    }]),
  });
  for (const g of [islandGround(ISLAND, 1, 0.82, FLOOR.r + 3), arenaFloor(), arenaPaving(), ...royaleGround(), ...wildsGround()]) lay(g);
  const farhaven = new THREE.Mesh(islandGround({ ...FARHAVEN, shoreAt: farShoreAt, heightAt: farHeight }), matte);
  farhaven.receiveShadow = true;
  object.add(farhaven);
  sea.uniforms.isle.value.set(ISLAND.x, ISLAND.z, ISLAND.r);
  // Fine waves from the town to past the island, and plain water beyond them out to the horizon.
  const north = SHORE_Z - 4;
  const water = (x: number, z: number, w: number, d: number, step: number, y = SEA_LEVEL) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d, Math.ceil(w / step), Math.ceil(d / step)).rotateX(-Math.PI / 2).translate(x, y, z), sea);
    m.frustumCulled = false;
    object.add(m);
  };
  water(0, north + 360, 640, 720, 4);
  // The ships' lanes to the east, all the way round the island overseas, and the bay north of them.
  const lanes = { x0: 320, x1: 820, z1: 220 }, wide = lanes.x1 - lanes.x0, bay = 400;
  water((lanes.x0 + lanes.x1) / 2, (north + lanes.z1) / 2, wide, lanes.z1 - north, 4);
  water((lanes.x0 + lanes.x1) / 2 + 10, north - 60, wide - 20, 120, 4);
  water((lanes.x0 + lanes.x1) / 2 + 10, north - 120 - (bay - 120) / 2, wide - 20, bay - 120, 20, SEA_LEVEL - 0.12);
  water(lanes.x1 + 199, (north - bay + lanes.z1) / 2, 398, lanes.z1 - north + bay, 20, SEA_LEVEL - 0.12);
  // Round Last Laugh Island in the west, and north of it.
  water(-968, north + 360, 1300, 720, 20, SEA_LEVEL - 0.12);
  water(-998, north - 300, 1240, 600, 20, SEA_LEVEL - 0.12);
  water(768, (lanes.z1 + north + 720) / 2, 900, north + 720 - lanes.z1, 20, SEA_LEVEL - 0.12);
  water(-200, north + 1118, 2836, 800, 20, SEA_LEVEL - 0.12);
  // Behind the mountains, west of the land and far out in the east, for whoever looks down on all of it from high above.
  water(0, north - bay - 400, 3600, 802, 40, SEA_LEVEL - 0.12);
  water(-1180, north - bay / 2, 1240, bay, 40, SEA_LEVEL - 0.12);
  water(1508, north + 160, 582, 1120, 40, SEA_LEVEL - 0.12);
  return { object, sea, ground: uniforms };
}
