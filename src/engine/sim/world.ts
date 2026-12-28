import { MODELS, type ModelId } from '../../models/catalogue';
import type { PlaceId, Placement, Vec3 } from '../../shared';
import { makeRng, pick } from './rng';

/** The town map: what stands where, and the network of paths people walk on. Units are metres. */

/** A solid box the camera must not look through. */
export interface Blocker { x0: number; x1: number; z0: number; z1: number; h: number }

export interface PathNode extends Vec3 { id: number; road: boolean; links: { to: number; cost: number }[] }

export interface Spot extends Vec3 { node: number; heading: number; place: PlaceId }

export interface World {
  /** Every model that stands still, for the renderer. */
  placements: Placement[];
  nodes: PathNode[];
  /** Places to stand, the best ones first. */
  spots: Record<PlaceId, Spot[]>;
  /** One front-door node per house. */
  homes: number[];
  blockers: Blocker[];
}

export const ROADS_X = [-48, -24, 0, 24, 48];
export const ROADS_Z = [-50, -26, 0, 26];
export const ROAD_WIDTH = 5;
export const ROAD_END_X = 75;
export const ROAD_END_Z = 42;
export const RAIL_Z = 35.5;
export const FOUNTAIN = { x: 12, z: 12.5, r: 2.9 };
export const PIER = { x: 30, z0: 45, z1: 72, halfWidth: 2 };
export const SHORE_Z = 52.5;
export const PLATFORM = { x0: -20.5, x1: -3.5, z0: 30.2, z1: 33.8, y: 0.5 };

const HOUSES: ModelId[] = ['house_1', 'house_2', 'house_3'];
const TOWNHOUSES: ModelId[] = ['townhouse_1', 'townhouse_2'];

export function makeWorld(seed = 7): World {
  const r = makeRng(seed);
  const placements: Placement[] = [];
  const nodes: PathNode[] = [];
  const homes: number[] = [];
  const spots: World['spots'] = { pier: [], beach: [], dojo: [], market: [], station: [], square: [], tavern: [] };

  const node = (x: number, z: number, y = 0, road = false) => {
    nodes.push({ id: nodes.length, x, y, z, road, links: [] });
    return nodes.length - 1;
  };
  const link = (a: number, b: number) => {
    const cost = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    nodes[a].links.push({ to: b, cost });
    nodes[b].links.push({ to: a, cost });
  };

  // Points that must join a road running along x, collected first and linked in order at the end.
  const alongX = new Map<number, number[]>(ROADS_Z.map((z) => [z, [] as number[]]));
  const roadPoint = (x: number, z: number) => {
    const found = alongX.get(z)!.find((n) => Math.abs(nodes[n].x - x) < 0.01);
    if (found !== undefined) return found;
    const n = node(x, z, 0, true);
    alongX.get(z)!.push(n);
    return n;
  };
  for (const z of ROADS_Z) for (const x of ROADS_X) roadPoint(x, z);

  const put = (model: ModelId, x: number, z: number, more: Partial<Placement> = {}) =>
    placements.push({ model, x, y: 0, z, yaw: 0, scale: 1, seed: Math.floor(r() * 1e6), ...more });
  const tree = (x: number, z: number, scale = 1) =>
    put(r() < 0.5 ? 'tree_pine' : 'tree_oak', x, z, { scale, yaw: r() * Math.PI * 2 });

  // Houses: four lots a block, every front door facing a road that runs along x.
  for (let bx = -72; bx < 72; bx += 24) {
    ROADS_Z.slice(0, 3).forEach((bz, row) => {
      const depth = ROADS_Z[row + 1] - bz;
      const isSquare = bx === 0 && bz === 0;
      const isDojo = bx === 24 && bz === 0;
      if (isSquare || isDojo) return;
      for (const ox of [7.4, 16.6]) for (const north of [true, false]) {
        const x = bx + ox;
        const z = north ? bz + 7.4 : bz + depth - 7.4;
        const tavern = bx === -24 && bz === 0 && ox > 10 && !north;
        if (!tavern && r() < 0.13) {
          for (let i = 0; i < 3; i++) tree(x - 2 + r() * 4, z - 2 + r() * 4);
          continue;
        }
        const central = Math.abs(bx + 12) < 30;
        const model = tavern ? 'tavern' : pick(r, central && r() < 0.5 ? TOWNHOUSES : HOUSES);
        const { d } = MODELS[model];
        put(model, x, z, { yaw: north ? Math.PI : 0 });
        const side = north ? -1 : 1;
        const access = roadPoint(x, north ? bz : bz + depth);
        const door = node(x, z + side * (d / 2 + 0.5));
        link(access, door);
        if (tavern) {
          for (let i = 0; i < 6; i++) spots.tavern.push({ x: x - 3 + i * 1.2, y: 0, z: z + d / 2 + 1.1, node: door, heading: 0.4 - i * 0.16, place: 'tavern' });
        } else homes.push(door);
      }
    });
  }

  // Dojo: a hall at the back and a yard of training dummies in front.
  put('dojo', 36, 6);
  const yard = node(36, 22.5);
  link(roadPoint(36, 26), yard);
  for (const z of [11.5, 15, 18.5]) for (let i = 0; i < 6; i++) {
    const x = 28.6 + i * 2.95;
    put('training_dummy', x, z - 1.15);
    spots.dojo.push({ x, y: 0.1, z, node: yard, heading: Math.PI, place: 'dojo' });
  }

  // When every dummy is taken, people drill in rows between them.
  for (const z of [20, 16.7, 13.2]) for (let i = 0; i < 12; i++) spots.dojo.push({ x: 28 + i * 1.46, y: 0.05, z, node: yard, heading: Math.PI, place: 'dojo' });

  // Town square: market stalls round the edge, fountain in the middle.
  const square = node(12, 21, 0.1);
  link(roadPoint(12, 26), square);
  put('fountain', FOUNTAIN.x, FOUNTAIN.z, { y: 0.1 });
  const stalls = [{ x: 5.2, z: 6 }, { x: 9.6, z: 4.8 }, { x: 18.6, z: 6 }, { x: 19.4, z: 19.6 }, { x: 4.6, z: 19.6 }];
  for (const s of stalls) put('market_stall', s.x, s.z, { y: 0.1 });
  // Sellers behind the counter first, then helpers at the ends and in front.
  for (const [dx, dz, heading] of [[-0.6, -1.05, 0], [0.6, -1.05, 0], [1.9, 0, -Math.PI / 2], [-1.9, 0, Math.PI / 2], [0, 1.6, Math.PI], [1.1, 1.7, Math.PI], [-1.1, 1.7, Math.PI]])
    for (const s of stalls) spots.market.push({ x: s.x + dx, y: 0.1, z: s.z + dz, node: square, heading, place: 'market' });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const d = i % 2 ? 4.6 : 6.4;
    const x = FOUNTAIN.x + Math.sin(a) * d;
    const z = FOUNTAIN.z + Math.cos(a) * d;
    if (stalls.some((s) => Math.hypot(s.x - x, s.z - z) < 2)) continue;
    spots.square.push({ x, y: 0.1, z, node: square, heading: a + Math.PI + (r() - 0.5), place: 'square' });
  }

  // Station platform beside the railway.
  put('platform', (PLATFORM.x0 + PLATFORM.x1) / 2, (PLATFORM.z0 + PLATFORM.z1) / 2);
  const platform = node(-12, 31.6, PLATFORM.y);
  link(roadPoint(-12, 26), platform);
  for (const z of [32.6, 31.3]) for (let i = 0; i < 10; i++)
    spots.station.push({ x: -19.4 + i * 1.65, y: PLATFORM.y, z, node: platform, heading: 0, place: 'station' });

  for (const z of ROADS_Z) {
    const row = alongX.get(z)!.sort((a, b) => nodes[a].x - nodes[b].x);
    for (let i = 1; i < row.length; i++) link(row[i - 1], row[i]);
  }
  for (const x of ROADS_X) for (let i = 1; i < ROADS_Z.length; i++) link(roadPoint(x, ROADS_Z[i - 1]), roadPoint(x, ROADS_Z[i]));

  // Down to the sea: across the railway at x = 24 and x = 0, then along the sand.
  const sand: number[] = [];
  for (let x = -64; x <= 72; x += 4) sand.push(node(x, 46.8, -0.3));
  for (let i = 1; i < sand.length; i++) link(sand[i - 1], sand[i]);
  for (const x of [0, 24]) {
    const end = node(x, ROAD_END_Z, 0, true);
    link(roadPoint(x, 26), end);
    link(end, sand.find((n) => nodes[n].x === x)!);
  }
  put('pier', PIER.x, (PIER.z0 + PIER.z1) / 2);
  let prev = node(PIER.x, PIER.z0 + 1.5, 0.5);
  link(sand.find((n) => nodes[n].x === 28)!, prev);
  link(sand.find((n) => nodes[n].x === 32)!, prev);
  for (let z = 50; z <= 70; z += 4) {
    const n = node(PIER.x, z, 0.5);
    link(prev, n);
    prev = n;
    for (const side of [-1, 1]) for (const dz of [-1, 1])
      spots.pier.push({ x: PIER.x + side * 1.45, y: 0.5, z: z + dz, node: n, heading: (side * Math.PI) / 2, place: 'pier' });
  }
  // Beach spots nearest the pier fill first. The second row stands in the gaps of the first.
  const byPier = [...sand].sort((a, b) => Math.abs(nodes[a].x - PIER.x) - Math.abs(nodes[b].x - PIER.x));
  for (const row of [0, 1]) for (const n of byPier) {
    const { x } = nodes[n];
    if (Math.abs(x - PIER.x) < 3.5) continue;
    for (const dx of [-1.33, 0, 1.33]) spots.beach.push({ x: x + dx + row * 0.66, y: -0.3, z: SHORE_Z - 0.9 - row * 1.7, node: n, heading: 0, place: 'beach' });
  }

  // Greenery, kept clear of the platform, crossings, paths and railway.
  for (let i = 0; i < 70; i++) {
    const x = -80 + r() * 160;
    const z = 29.6 + r() * 12;
    const onPlatform = x > PLATFORM.x0 - 2 && x < PLATFORM.x1 + 2 && z < 35;
    if (Math.abs(z - RAIL_Z) < 3 || onPlatform || ROADS_X.some((rx) => Math.abs(rx - x) < 4.4)) continue;
    tree(x, z, 0.8 + r() * 0.5);
  }
  for (let i = 0; i < 130; i++) tree(-95 + r() * 190, -56 - r() * 24, 0.9 + r() * 0.8);
  for (let i = 0; i < 60; i++) tree((r() < 0.5 ? -1 : 1) * (79 + r() * 22), -55 + r() * 95, 0.9 + r() * 0.7);

  // Lamps on alternate sides of the main streets.
  for (const x of [-24, 0, 24]) for (let z = -44; z < 24; z += 14) put('street_lamp', x + (z % 4 ? 4.3 : -4.3), z);

  return { placements, nodes, spots, homes, blockers: placements.flatMap(toBlocker) };
}

function toBlocker(p: Placement): Blocker[] {
  const m = MODELS[p.model as ModelId];
  if (p.model === 'fountain') {
    // Low basin, slim column.
    const ring = (r: number, h: number) => ({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r, h });
    return [ring(m.w * 0.42, 1), ring(0.7, m.h)];
  }
  if (!m.solid) return [];
  // The platform is only a roof on posts, so just its middle blocks the view.
  const d = p.model === 'platform' ? 1.4 : m.d;
  const w = m.w * p.scale + 0.6, dd = d * p.scale + 0.6;
  return [{ x0: p.x - w / 2, x1: p.x + w / 2, z0: p.z - dd / 2, z1: p.z + dd / 2, h: p.y + m.h * p.scale }];
}

/** Shortest walk to a node, starting from one or more nodes with a head start cost each. */
export function findPath(world: World, starts: { node: number; cost: number }[], goal: number): number[] {
  const { nodes } = world;
  const cost = new Float64Array(nodes.length).fill(Infinity);
  const from = new Int32Array(nodes.length).fill(-1);
  const done = new Uint8Array(nodes.length);
  for (const s of starts) cost[s.node] = Math.min(cost[s.node], s.cost);
  for (;;) {
    let best = -1;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && cost[i] < Infinity && (best < 0 || cost[i] < cost[best])) best = i;
    if (best < 0) return [];
    if (best === goal) break;
    done[best] = 1;
    for (const l of nodes[best].links) {
      if (cost[best] + l.cost < cost[l.to]) {
        cost[l.to] = cost[best] + l.cost;
        from[l.to] = best;
      }
    }
  }
  const path = [goal];
  while (from[path[0]] >= 0) path.unshift(from[path[0]]);
  return path;
}

/** Is the straight line between two points free of buildings, trees and stalls? */
export function clearView(blockers: Blocker[], a: Vec3, b: Vec3): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  for (const k of blockers) {
    let t0 = 0, t1 = 1;
    const cut = (o: number, d: number, lo: number, hi: number) => {
      if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
      const p = (lo - o) / d, q = (hi - o) / d;
      t0 = Math.max(t0, Math.min(p, q));
      t1 = Math.min(t1, Math.max(p, q));
      return t0 <= t1;
    };
    if (cut(a.x, dx, k.x0, k.x1) && cut(a.z, dz, k.z0, k.z1) && cut(a.y, dy, -1, k.h)) return false;
  }
  return true;
}
