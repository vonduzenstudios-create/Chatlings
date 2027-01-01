import * as THREE from 'three';
import { AVENUE, FLOOR } from '../arena/colosseum';
import { ISLAND, type Island } from '../arena/island';
import { tileTexture } from '../../models/fine/material';
import { TILE, TILE_SIZE } from '../../models/fine/tiles';
import { MODELS, type ModelId } from '../../models/catalogue';
import type { Field } from '../../shared';
import type { Climate } from '../scene';
import { canyonGround } from './canyonGround';
import { royaleGround } from './royaleGround';
import { Cover } from './cover';
import { UNCUT } from './fields';
import { GRASSES, lie, MADE, meadow, SAND, WET_SAND } from './groundColors';
import { MOWN, VERGE } from './groundTile';
import { Mainland } from './mainland';
import { Paint, pieces, strips } from './paint';
import { layExpress, layRiverBridges } from './viaducts';
import { GLADE } from '../wilds/land';
import { FARHAVEN, farHeight, farShoreAt, SEA_LEVEL } from '../sea/charts';
import { KITCHEN } from '../games/cookoff/kitchen';
import { HILL } from '../sim/cheeseHill';
import { halfAt, onTrack, STADIUM_HALF, TRACK } from '../run/track';
import { EAST, FLAME } from '../run/stadium';
import { GATEHOUSE, inRing, RING } from '../games/bulls/ring';
import { AISLE, CROW_FIELD, FRONT, ROSE } from '../sim/crowField';
import { flocksOf } from '../sim/places/flocks';
import { FLAGS, isBare } from '../sim/places/crowField';
import { LEVEL_CROSSINGS } from '../sim/crossings';
import { ISLE, isleHeight } from '../sim/isle';
import { Curve } from '../sim/curve';
import { groundHeight, noise, smooth } from '../sim/land';
import { RAIL } from '../sim/rail';
import { CORNERS, CROSSINGS, onCrossing, PAVEMENT_WIDTH, ROAD_WIDTH, STREETS } from '../sim/streets';
import { FOUNTAIN, PIER, RAIL_Z, SQUARE, type Track, type World } from '../sim/world';
import { around, DOJO, GATE_AT, HALL, RADIUS, SIDE_FOUNTAINS, WAYS } from '../sim/square';
import { WAY_Y } from '../sim/places/square';
import { seaMaterial, seaSheet } from './water';

export { groundHeight, MADE, meadow };

/** Ground, roads, square, beach, railway track, hills and sea. Heights here are what people walk on: y = 0. */

export { SEA_LEVEL };
export const KERB = 0.012;
export const ROAD = 0.02;

const C = (hex: string) => new THREE.Color(hex);
const ROCKS = [C('#8f8d88'), C('#a39c90'), C('#7b7d80')];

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

const DIRT = '#b08d5f';

function trails(land: Mainland, tracks: readonly Track[]) {
  strips(land, (on) => {
    for (const { points, width } of tracks) for (const line of pieces(new Curve(points).points)) {
      on(line[line.length >> 1]).ribbon(line, width, 0.005, DIRT, width * 0.2);
    }
  });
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
  for (const { rail } of LEVEL_CROSSINGS) for (const [aside, width] of [[-1.25, 0.85], [0, 1.2], [1.25, 0.85]])
    red.ribbon(Array.from({ length: 13 }, (_, i) => {
      const { x, y, z, heading } = RAIL.at(rail - 6 + i);
      return { x: x + Math.cos(heading) * aside, y, z: z - Math.sin(heading) * aside };
    }), width, 0.17, '#8b6f52');
  return [red, line].map((p) => p.join());
}

/** Paving in rings of big slabs, with a speech bubble laid out round the monument that only shows from the sky. */
function townSquare(p: Paint) {
  const { y } = SQUARE, PALE = '#d6c59d', WARM = '#cdb98f', GREY = '#c9c1ae', teal = '#3d8a8c', cream = '#f6efdb', coral = '#e08a6a', gold = '#eadcb6';
  const flat = (g: THREE.BufferGeometry, x: number, z: number, top: number, hex: string) => p.add(g.rotateX(-Math.PI / 2).translate(x, top, z), hex);
  const disc = (r: number, top: number, hex: string) => flat(new THREE.CircleGeometry(r, 128), FOUNTAIN.x, FOUNTAIN.z, top, hex);
  const ring = (from: number, to: number, top: number, hex: string) => flat(new THREE.RingGeometry(from, to, 128), FOUNTAIN.x, FOUNTAIN.z, top, hex);
  const shape = (corners: readonly (readonly [number, number])[]) => new THREE.Shape(corners.map(([a, b]) => new THREE.Vector2(a, b)));
  /** How large the speech bubble is, and where the walk along the houses runs. */
  const R = FOUNTAIN.r + 13.4, WALK = RADIUS - 4.6;
  // The ground that the houses and the arcades stand on, with the alleys beside the town hall, and the paths through the gardens.
  ring(RADIUS - 1, RADIUS + 8.4, 0.03, GREY);
  p.slab(HALL.x, HALL.z - 0.2, 34.4, 15.4, 0.032, GREY);
  for (const side of [-1, 1]) {
    const gate = around(side * GATE_AT, RADIUS + 9.6), walk = (...points: [number, number][]) => p.ribbon(points.map(([x, z]) => ({ x, y: 0, z })), 2.8, 0.034, GREY);
    walk([gate.x - side * 4, gate.z - 3.8], [gate.x, gate.z], [side * 47.4, 14.2], [side * 47.4, 22]);
    if (side < 0) walk([gate.x, gate.z], [-51.4, -4.5], [-54, -4.5]);
    else walk([side * 47.4, 14.2], [54.2, 2.8], [64.6, 2.8], [79, 2.8]);
  }
  // A kerb round the whole of it, and a bed for the slabs.
  flat(new THREE.ExtrudeGeometry(new THREE.Shape().absarc(0, 0, RADIUS, 0, Math.PI * 2), { depth: 0.3, bevelEnabled: false, curveSegments: 128 }), FOUNTAIN.x, FOUNTAIN.z, y - 0.33, '#a8946c');
  ring(RADIUS - 0.9, RADIUS, y - 0.014, GREY);
  const tile = 4, rings = 5, deep = (WALK - R + 0.5) / rings;
  for (let k = 0; k < rings; k++) {
    const from = R - 0.5 + k * deep, n = Math.round(((from + deep / 2) * Math.PI) / tile) * 2, turn = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) flat(new THREE.RingGeometry(from, from + deep, 3, 1, i * turn, turn), FOUNTAIN.x, FOUNTAIN.z, y - 0.022, (i + k) % 2 ? WARM : PALE);
  }
  // The walk along the houses goes all the way round.
  ring(WALK, RADIUS - 0.9, y - 0.02, cream);
  ring(WALK - 0.25, WALK + 0.25, y - 0.015, teal);
  ring(RADIUS - 1.3, RADIUS - 0.9, y - 0.015, teal);
  for (let i = 0; i < 90; i++) { const at = around((i / 90) * Math.PI * 2, (WALK + RADIUS - 1.1) / 2); flat(new THREE.CircleGeometry(0.62, 4).rotateZ((i / 90) * Math.PI * 2), at.x, at.z, y - 0.015, coral); }
  // Wide bands to the town hall, to the sea and to the streets on both sides.
  const band = (x: number, z: number, w: number, d: number, top = y) => {
    const along = d > w;
    p.slab(x, z, w, d, top - 0.012, cream, 0.02);
    for (const k of [-1, 1]) p.slab(x + (along ? (k * w) / 2 : 0), z + (along ? 0 : (k * d) / 2), along ? 0.5 : w, along ? d : 0.5, top - 0.006, teal, 0.02);
    for (let i = 0, n = Math.floor((along ? d : w) / 3); i < n; i++) flat(new THREE.CircleGeometry(0.75, 4), x + (along ? 0 : (i + 0.5 - n / 2) * 3), z + (along ? (i + 0.5 - n / 2) * 3 : 0), top - 0.003, coral);
  };
  const edge = RADIUS - 0.5, mid = (R - 1 + edge) / 2, long = edge - R + 1;
  for (const side of [-1, 1]) {
    band(0, FOUNTAIN.z + side * mid, 7, long);
    band(side * mid, FOUNTAIN.z, long, 5);
  }
  /** Outside the circle the same goes on a little lower, between slabs. */
  const way = (x0: number, x1: number, z0: number, z1: number) => {
    const nx = Math.round((x1 - x0) / 3.4), nz = Math.round((z1 - z0) / 3.4), w = (x1 - x0) / nx, d = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) p.slab(x0 + (i + 0.5) * w, z0 + (j + 0.5) * d, w, d, WAY_Y - 0.01, (i + j) % 2 ? WARM : PALE, 0.02);
  };
  const { sea, east, west } = WAYS, south = FOUNTAIN.z + RADIUS;
  way(-sea.half, sea.half, south - 1, sea.to);
  band(0, (south + sea.to) / 2, 7, sea.to - south, WAY_Y + 0.012);
  for (const [from, to, half] of [[west.to, FOUNTAIN.x - RADIUS + 1, west.half], [FOUNTAIN.x + RADIUS - 1, east.to, east.half]]) {
    way(from, to, FOUNTAIN.z - half, FOUNTAIN.z + half);
    band((from + to) / 2, FOUNTAIN.z, to - from - 1, 5, WAY_Y + 0.012);
  }
  for (const f of SIDE_FOUNTAINS) {
    flat(new THREE.CircleGeometry(f.r + 4, 48), f.x, f.z, y - 0.002, teal);
    flat(new THREE.CircleGeometry(f.r + 3.4, 48), f.x, f.z, y + 0.005, cream);
    for (let i = 0; i < 16; i++) flat(new THREE.RingGeometry(f.r + 0.9, f.r + 2.7, 2, 1, (i / 16) * Math.PI * 2, Math.PI / 16), f.x, f.z, y + 0.012, i % 2 ? coral : teal);
  }
  // The large speech bubble. Its tail points at the pier. Corners are x and minus z, from the middle.
  const tail = (grow: number) => new THREE.ShapeGeometry(shape([[4.2 - grow, -21], [17.6 + grow, -15.4 + grow], [16.4 + grow * 1.5, -39 - grow * 2.2]]));
  disc(R, y - 0.002, teal);
  flat(tail(0.9), FOUNTAIN.x, FOUNTAIN.z, y - 0.002, teal);
  disc(R - 1, y + 0.006, cream);
  flat(tail(0), FOUNTAIN.x, FOUNTAIN.z, y + 0.006, cream);
  // Inside it a sun with long and short rays round the fountain.
  const rays = 32;
  ring(R - 2.6, R - 2.1, y + 0.014, coral);
  for (let i = 0; i < 48; i += 2) flat(new THREE.RingGeometry(R - 5.4, R - 3.2, 3, 1, (i / 48) * Math.PI * 2, Math.PI / 24), FOUNTAIN.x, FOUNTAIN.z, y + 0.014, gold);
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2, half = Math.PI / rays, foot = FOUNTAIN.r + 1.6, tip = i % 4 ? (i % 2 ? foot + 2.2 : foot + 4) : R - 3.4, at = (r: number, t: number) => [Math.cos(t) * r, Math.sin(t) * r] as const;
    flat(new THREE.ShapeGeometry(shape([at(foot, a - half), at(tip, a), at(foot, a + half)])), FOUNTAIN.x, FOUNTAIN.z, y + 0.02 + (i % 4 ? 0 : 0.006), i % 4 ? (i % 2 ? gold : coral) : teal);
  }
  ring(FOUNTAIN.r - 0.3, FOUNTAIN.r + 1.7, y + 0.032, teal);
  ring(FOUNTAIN.r + 0.5, FOUNTAIN.r + 1.1, y + 0.04, cream);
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
  for (let k = 0; k < 7; k++) for (let i = -2; i <= 2; i++) if (noise(i * 3.3, k * 4.1) < 0.45) p.slab(x + i * 1.95, z + 24.6 + k * 1.95, 1.8, 1.8, 0.03, STONES[(i + k + 8) % 2], 0.06);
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
  // Large tiles in front of the Gorgon's Kitchen, up to the road.
  for (let i = -6; i < 6; i++) for (let j = 0; j < 6; j++) p.slab(KITCHEN.x + (i + 0.5) * 2.2, KITCHEN.z + 45 + (j + 0.5) * 2, 2.2, 2, 0.012, (i + j) % 2 ? '#d9bd95' : '#b9775a');
  // Dojo yard: raked earth with a stone path.
  p.slab(DOJO.x, DOJO.z + 9.5, 19, 13, 0.05, '#d9c08e');
  for (let i = 0; i < 9; i++) p.slab(DOJO.x - 8 + i * 2, DOJO.z + 9.5, 0.05, 12.6, 0.055, '#c4a873', 0.02);
  p.slab(DOJO.x, DOJO.z + 16.6, 2.6, 2.6, 0.06, '#b9b4a6');
  // Path to the platform, and boards over the rails at each crossing.
  p.slab(-12, 30, 2.6, 3.4, 0.02, '#c9c1ae');
  for (const x of CROSSINGS) for (const z of [-1.25, 0, 1.25]) p.slab(x, RAIL_Z + z, 8.4, z ? 0.85 : 1.2, 0.17, '#8b6f52', 0.15);
  // A worn trail over the sand from the end of the street to the pier.
  for (let i = 0; i < 9; i++) p.slab(24 + i * 0.68, 43 + i * 0.36, 1.5, 0.3, -0.16 - Math.min(0.12, i * 0.03), '#b98f5f', 0.05);
  p.slab(PIER.x, 45.4, 4, 1.4, 0.12, '#8b6f52', 0.4);
  return p.join();
}

export interface GroundUniforms {
  snow: { value: number };
  wet: { value: number };
  /** Fallen leaves. */
  litter: { value: number };
  /** Multiplies the colour of grass. */
  grass: { value: THREE.Color };
  /** What puddles mirror. */
  mirror: { value: THREE.Color };
  /** How many flowers are out, from 0 to 1. */
  bloom: { value: number };
  /** 1 in the dark. The mice of Cheese Mountain have their lights on then. */
  night: { value: number };
}

export interface Terrain {
  object: THREE.Object3D;
  sea: THREE.ShaderMaterial;
  ground: GroundUniforms;
  /** What most of the ground is drawn with. */
  matte: THREE.Material;
  /** The ground of the mainland, which comes in pieces. */
  land: Mainland;
  /** Grass and flowers near the cameras. */
  cover: Cover;
  /** Before drawing each camera: the sea goes on to the horizon from wherever it is. */
  follow(camera: THREE.Camera): void;
}

/** The colour of grass through the year, as a multiple of its summer colour. */
const GRASS_YEAR: [year: number, color: THREE.Color][] = ([
  [0, [1.3, 1.02, 0.8]], [0.3, [1.02, 1.08, 0.85]], [1, [1, 1, 1]], [2.1, [1, 1, 1]], [2.6, [1.42, 1.02, 0.6]], [3, [1.4, 1, 0.72]], [4, [1.3, 1.02, 0.8]],
] as [number, [number, number, number]][]).map(([year, rgb]) => [year, new THREE.Color(...rgb)]);

export function dressGround({ ground, sea, cover }: Terrain, { year, snowCover, wetness, wind }: Climate, night: number) {
  cover.wind(wind);
  ground.night.value = night;
  const next = Math.max(1, GRASS_YEAR.findIndex(([at]) => at >= year));
  const [from, a] = GRASS_YEAR[next - 1], [to, b] = GRASS_YEAR[next];
  ground.grass.value.copy(a).lerp(b, (year - from) / (to - from));
  ground.snow.value = snowCover;
  ground.wet.value = wetness;
  ground.litter.value = Math.max(0, Math.min(1, (year - 2.15) / 0.5, (3.08 - year) / 0.08));
  ground.bloom.value = Math.max(0, Math.min(1, (year - 0.15) / 0.4, (2.7 - year) / 0.6));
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
      /** Fields of every kind of crop, with hedges in between. Rows show from close by. */
      vec3 farmland(vec3 color, vec2 place, inout vec2 tilt) {
        vec2 p = mat2(.93, .37, -.37, .93) * place + 9. * vec2(sin(place.y * .011), sin(place.x * .013));
        float strip = floor(p.x / 118.), y = p.y / 82. + .37 * strip + .2 * sin(strip * 5.);
        vec2 cell = vec2(strip, floor(y)), in_ = vec2(fract(p.x / 118.), fract(y)), to = (.5 - abs(in_ - .5)) * vec2(118., 82.);
        float kind = dice(cell + 3.7), edge = min(to.x, to.y) + (cloudy(place * .7) - .5) * 1.6, sown = smoothstep(.35, .55, vCrops + (cloudy(place * .13) - .5) * .3);
        vec3 crop = kind < .24 ? vec3(.68, .47, .13) : kind < .4 ? vec3(.80, .62, .06) : kind < .55 ? vec3(.21, .37, .09) : kind < .7 ? vec3(.24, .14, .075) : kind < .8 ? vec3(.36, .26, .58) : kind < .9 ? vec3(.42, .5, .16) : color;
        float turned = step(.5, dice(cell + 11.)), row = (turned > .5 ? p.x : p.y) * (kind < .7 && kind >= .55 ? 5. : 3.2), fade = clamp(1.4 - fwidth(row) * .7, 0., 1.);
        crop *= (1. + .22 * sin(row) * fade) * (.86 + .28 * cloudy(place * .05 + 20.));
        // Wheel tracks, and a hedge round it.
        float wheel = abs(fract((turned > .5 ? p.x : p.y) / 14.) - .5) * 14.;
        crop *= 1. - .22 * smoothstep(.9, .5, abs(wheel - 1.1)) * clamp(1.5 - fwidth(p.x) * 1.2, 0., 1.);
        vec3 hedge = vec3(.05, .125, .03) * (.7 + .6 * cloudy(place * 1.7));
        crop = mix(mix(hedge, color, smoothstep(.7, 1.1, edge)), crop, smoothstep(2.4, 3., edge));
        tilt.x += .25 * cos(row) * fade * smoothstep(2.4, 3., edge) * turned * sown;
        tilt.y += .25 * cos(row) * fade * smoothstep(2.4, 3., edge) * (1. - turned) * sown;
        return mix(color, crop, sown);
      }
      /** Pastures: some mown in stripes, and others where the grass and the flowers stand high. */
      vec3 pasture(vec3 color, vec2 place, float each) {
        vec2 p = mat2(.93, .37, -.37, .93) * place + 9. * vec2(sin(place.y * .011), sin(place.x * .013));
        float strip = floor(p.x / 118.), y = p.y / 82. + .37 * strip + .2 * sin(strip * 5.);
        vec2 cell = vec2(strip, floor(y)), in_ = vec2(fract(p.x / 118.), fract(y)), to = (.5 - abs(in_ - .5)) * vec2(118., 82.);
        float edge = min(to.x, to.y), here = smoothstep(.3, .6, vGrazed + (cloudy(place * .11) - .5) * .4), own = dice(cell + 19.);
        vec3 field;
        if (dice(cell + vec2(7., 23.)) > ${UNCUT}) field = color * mix(vec3(1.06, 1.1, .9), vec3(.86, .97, .84), own) * (1. + .07 * sin((own > .5 ? p.x : p.y) * 1.05) * clamp(2. - each * .9, 0., 1.));
        else field = mix(color, vec3(.52, .47, .16), .16 + .34 * own) * (.86 + .28 * cloudy(place * .5));
        return mix(color, mix(color * .62, field, smoothstep(.4, 2.2, edge + cloudy(place) * .8)), here);
      }
      /** Flowers by the thousand, in drifts of one colour. From afar only their colour is left. */
      vec3 flowered(vec3 color, vec2 place, float each, float much) {
        float drift = cloudy(place * .023 + 7.) * .6 + cloudy(place * .083 + 31.) * .4, thick = smoothstep(.56, .8, drift) * much;
        if (thick < .01) return color;
        float hue = cloudy(place * .006 + 90.) + (cloudy(place * .05 + 13.) - .5) * .5;
        vec3 petal = hue < .36 ? vec3(.93, .9, .82) : hue < .52 ? vec3(.94, .68, .06) : hue < .66 ? vec3(.52, .28, .68) : vec3(.86, .3, .34);
        vec2 q = place * 3.4, cell = floor(q);
        float one = dice(cell + 41.), near = clamp(1.6 - each * 7., 0., 1.);
        float dot_ = step(one, thick * .5) * smoothstep(.27, .19, length(fract(q) - .5 - (vec2(dice(cell + 7.), dice(cell + 13.)) - .5) * .45));
        return mix(color, petal, mix(thick * .2, dot_, near));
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
            if (kind == ${MADE.ground}) {
              // Lush in the hollows and dry on the rises, in patches as large as a house and as a village.
              float each = max(fwidth(place.x), fwidth(place.y)), damp = cloudy(place * .013 + 55.) * .6 + cloudy(place * .047 + 17.) * .4;
              color *= mix(vec3(1.), mix(vec3(1.2, 1.05, .72), vec3(.76, .94, .84), smoothstep(.3, .7, damp)), green * .75);
              if (vGrazed > .05) color = pasture(color, place, each);
              color = flowered(color, place, each, bloom * green * (1. - smoothstep(.1, .4, vCrops)) * smoothstep(.13, .3, color.g));
            }
          }
          if (vCrops > .05) color = farmland(color, place, tilt);
          if (green < .98 && vStony < .7) t = mix(kind == ${MADE.ash} ? ${tileAt('soil', 'place', 1.6)} : ${tileAt('sand', 'place')}, t, clamp(green + vStony * 2., 0., 1.));
          // Rock comes through where it is steep, in large broken blocks.
          // From far away its ragged edge would only flicker, so it grows soft.
          float each = max(fwidth(place.x), fwidth(place.y)), ragged = clamp(1.5 - each * .7, 0., 1.);
          float edge = vStony + (cloudy(place * .55) - .5) * .5 * ragged + (cloudy(place * 2.6) - .5) * .22 * clamp(1.5 - each * 3., 0., 1.), stone = smoothstep(.36 - .2 * (1. - ragged), .46 + .24 * (1. - ragged), edge);
          if (stone > 0.) {
            // Seen from above, but pulled along by the height, so that steep walls have blocks as well.
            vec2 wall = place * 1.2 + vSpot.y * vec2(.55, -.75);
            wall += vec2(cloudy(wall * .5), cloudy(wall * .45 + 30.)) * 1.8;
            float wide = max(fwidth(wall.x), fwidth(wall.y));
            vec4 big = mix(vec4(0., 0., .5, 1.), blocksAt(wall / vec2(4.4, 3.)), clamp(1.7 - wide * .5, .16, 1.)), small = mix(vec4(0., 0., .5, 1.), blocksAt(wall / vec2(1.5, 1.05) + 40.), clamp(1.6 - wide * 1.4, 0., 1.));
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
    sh.vertexShader = `attribute vec2 lie;\nattribute float made;\nattribute vec3 stony;\nvarying float vStony;\nvarying float vCrops;\nvarying float vGrazed;\nattribute vec3 soft;\nflat varying float vMade;\nvarying vec3 vSoft;\nattribute vec3 cheese;\nattribute vec2 slope;\nvarying vec3 vCheese;\nvarying vec2 vSlope;\nvarying vec2 vLie;\nvarying vec3 vSpot;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLie = lie;\nvMade = made;\nvStony = stony.x;\nvCrops = stony.y;\nvGrazed = stony.z;\nvSoft = soft;\nvCheese = cheese;\nvSlope = slope;\nvSpot = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = /* glsl */ `
      uniform float snow, wet, litter, night, bloom;
      uniform vec3 grass, mirror;
      varying vec2 vLie;
      varying vec3 vCheese;
      varying vec2 vSlope;
      varying vec3 vSpot;
      flat varying float vMade;
      varying float vStony, vCrops, vGrazed;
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
        float puddle = smoothstep(.8, .84, cloudy(place * .8 + 90.) * .8 + cloudy(place * 2.3) * .2 + wet * .13 - vLie.x) * smoothstep(.2, .7, wet) * (1. - white) * step(.3, vLie.y) * (int(vMade + .5) == ${MADE.sand} ? .25 : 1.);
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
function railway(land: Mainland) {
  strips(land, (on) => {
    for (const line of pieces(RAIL.points)) {
      const p = on(line[line.length >> 1]), from = line[0].s, to = line[line.length - 1].s;
      p.ribbon(line, 3.4, 0.03, '#978d7c', 0.15);
      // Only the three sides that show.
      const corners: number[] = [];
      for (let k = Math.ceil(from / SLEEPERS); k * SLEEPERS < to; k++) {
        const { x, y, z, heading } = RAIL.at(k * SLEEPERS), c = Math.cos(heading), s = Math.sin(heading);
        const at = (across: number, up: number, along: number) => corners.push(x + c * across + s * along, y + up, z - s * across + c * along);
        const quad = (...q: [number, number, number][]) => { for (const i of [0, 1, 2, 2, 1, 3]) at(...q[i]); };
        quad([-1.15, 0.09, -0.18], [-1.15, 0.09, 0.18], [1.15, 0.09, -0.18], [1.15, 0.09, 0.18]);
        quad([-1.15, 0.09, 0.18], [-1.15, -0.01, 0.18], [1.15, 0.09, 0.18], [1.15, -0.01, 0.18]);
        quad([1.15, 0.09, -0.18], [1.15, -0.01, -0.18], [-1.15, 0.09, -0.18], [-1.15, -0.01, -0.18]);
      }
      p.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(corners.length), 3)), '#63493a');
      for (const side of [-0.72, 0.72]) {
        const rail = line.map((p_, i) => {
          const { heading } = RAIL.at(p_.s + (i ? 0 : 0.01));
          return { x: p_.x + Math.cos(heading) * side, y: p_.y, z: p_.z - Math.sin(heading) * side };
        });
        // The top, and both faces.
        p.ribbon(rail, 0.12, 0.2, '#c5cace');
        for (const k of [-0.06, 0.06]) p.fence(rail, k, 0.08, 0.2, '#8f9499');
      }
    }
  });
}
const SLEEPERS = 1.15;

/** Where nothing wild may grow: on paths, in the homes of magic creatures, and where something stands already. */
function takenBy({ tracks, glades, placements }: World): Float32Array {
  const out: number[] = [];
  for (const { points, width } of tracks) for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3));
    for (let k = 0; k <= n; k++) out.push(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, width / 2 + 1);
  }
  for (const g of glades) out.push(g.x, g.z, GLADE.edge * g.size + 1);
  for (const p of placements) { const m = MODELS[p.model as ModelId]; if (m) out.push(p.x, p.z, (Math.max(m.w, m.d) / 2) * p.scale); }
  for (const f of flocksOf(placements)) out.push(f.x, f.z, f.r + 1);
  return new Float32Array(out);
}
/** Where nobody has ploughed: where sheep graze, magic creatures live and old stones stand. */
const clearOf = ({ glades, placements, landmarks }: World) => new Float32Array([...flocksOf(placements).map((f) => [f.x, f.z, f.r]), ...glades.map((g) => [g.x, g.z, GLADE.edge * g.size]), ...landmarks.map((l) => [l.x, l.z, l.reach])].flat());

export function makeTerrain(world: World, field: Field): Terrain {
  const { tracks, glades: homes } = world;
  const object = new THREE.Group();
  const uniforms: GroundUniforms = { snow: { value: 0 }, wet: { value: 0 }, litter: { value: 0 }, grass: { value: new THREE.Color(1, 1, 1) }, mirror: { value: new THREE.Color() }, bloom: { value: 1 }, night: { value: 0 } };
  const matte = groundMaterial(uniforms);
  const lay = (g: THREE.BufferGeometry, layer = 0) => {
    const m = new THREE.Mesh(g, layer ? groundMaterial(uniforms, layer) : matte);
    m.receiveShadow = true;
    object.add(m);
  };
  const gulls = islandGround({ ...ISLE, shoreAt: () => ISLE.r, heightAt: (x, z) => isleHeight(Math.hypot(x - ISLE.x, z - ISLE.z)) }, 3, 0.6);
  const land = new Mainland(matte, homes.filter((g) => g.land === 'sand').map(({ x, z, size }) => ({ x, z, size })), takenBy(world), clearOf(world), field);
  const cover = new Cover(land, uniforms);
  object.add(land.object, cover.object);
  railway(land);
  trails(land, tracks);
  layExpress(land);
  layRiverBridges(land);
  for (const g of [gulls, places()]) lay(g);
  [...streets(), ...runningTrack()].forEach((g, i) => lay(g, i + 1));
  const sea = seaMaterial();
  for (const g of [islandGround(ISLAND, 1, 0.82, FLOOR.r + 3), arenaFloor(), arenaPaving(), ...royaleGround(), ...canyonGround()]) lay(g);
  const farhaven = new THREE.Mesh(islandGround({ ...FARHAVEN, shoreAt: farShoreAt, heightAt: farHeight }), matte);
  farhaven.receiveShadow = true;
  object.add(farhaven);
  const sheet = seaSheet(sea);
  object.add(sheet.object);
  return { object, sea, ground: uniforms, matte, land, cover, follow(camera) { sheet.follow(camera); land.follow(camera); cover.follow(camera); } };
}
