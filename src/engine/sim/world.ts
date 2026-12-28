import { MODELS, type ModelId } from '../../models/catalogue';
import type { PlaceId, Placement, Vec3 } from '../../shared';
import { SHORE_Z } from './land';
import { PLACES } from './places';
import type { Builder } from './places/kit';
import { BOARDING_HOUSE } from './plots';
import { RAIL_Z } from './rail';
import { makeRng, pick } from './rng';

export { RAIL_Z, SHORE_Z };

/** The town map: what stands where, and the network of paths people walk on. Units are metres. */

/** A solid box the camera must not look through. */
export interface Blocker { x0: number; x1: number; z0: number; z1: number; h: number }

export interface PathNode extends Vec3 { id: number; road: boolean; links: { to: number; cost: number }[] }

export interface Spot extends Vec3 { node: number; heading: number; place: PlaceId; /** A bench or chair. */ sit?: boolean }

export interface Track { points: Vec3[]; width: number }

export interface World {
  /** Every model that stands still, for the renderer. */
  placements: Placement[];
  nodes: PathNode[];
  /** Places to stand, the best ones first. */
  spots: Record<PlaceId, Spot[]>;
  /** Round the campfire on the beach: seats on the logs, then places to lie down. */
  camp: Spot[];
  /** Spots with a list of their own, such as the tables at the kitchen. */
  extra: Record<string, Spot[]>;
  /** One front-door node per house. */
  homes: number[];
  /** The front door of the boarding house at the mine. */
  boardingHouse: number;
  /** Dirt tracks, each a line of points. */
  tracks: Track[];
  blockers: Blocker[];
}

export const ROADS_X = [-48, -24, 0, 24, 48];
export const ROADS_Z = [-50, -26, 0, 26];
export const ROAD_WIDTH = 5;
export const ROAD_END_X = 75;
export const ROAD_END_Z = 42;
export const FOUNTAIN = { x: 12, z: 12.5, r: 2.9 };
export const CAMPFIRE = { x: -13, z: 49.4 };
export const PIER = { x: 30, z0: 45, z1: 72, halfWidth: 2 };
/** How far in front of somebody's feet the float hangs while they fish. */
export const CAST = 1.9;

/** Height of the sand beside the sea. It dips under the water about two metres past SHORE_Z. */
export function sandHeight(z: number, beach = -0.3): number {
  const t = Math.min(1, Math.max(0, (z - SHORE_Z + 1.2) / 23.2));
  return beach + (-4 - beach) * t * t * (3 - 2 * t);
}
export const PLATFORM = { x0: -20.5, x1: -3.5, z0: 30.2, z1: 33.8, y: 0.5 };

const HOUSES = ['house_1', 'house_2', 'house_3', 'house_4', 'house_5', 'house_6'] as const;
const TOWNHOUSES = ['townhouse_1', 'townhouse_2', 'townhouse_3'] as const;
/** How high a seat is for someone sitting with their feet on the ground. */
const SEAT = 0.45;

export function makeWorld(seed = 7): World {
  const r = makeRng(seed);
  const placements: Placement[] = [];
  const nodes: PathNode[] = [];
  const homes: number[] = [];
  const spots: World['spots'] = { pier: [], beach: [], dojo: [], market: [], station: [], square: [], tavern: [], bank: [], forest: [], mine: [], kitchen: [], scrapyard: [] };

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

  /** Seats of a bench or table, as places to sit. */
  const seats = (model: 'bench' | 'parasol_table', x: number, y: number, z: number, yaw: number, at: number, place: PlaceId) => {
    put(model, x, z, { y, yaw });
    for (const s of MODELS[model].anchors.seat) spots[place].push({
      x: x + s.x * Math.cos(yaw) + s.z * Math.sin(yaw), z: z - s.x * Math.sin(yaw) + s.z * Math.cos(yaw), y: y + s.y - SEAT,
      node: at, heading: model === 'bench' ? yaw : Math.atan2(-s.x, -s.z) + yaw, place, sit: true,
    });
  };

  /** Fill the gap between neighbours and the yards behind the houses. */
  const dressBlock = (bx: number, bz: number, depth: number) => {
    const gap = bx + 12;
    for (const z of [bz + 6.2, bz + depth - 6.2]) {
      const what = r();
      if (what < 0.4) put('tree_street', gap, z);
      else if (what < 0.6) { put('barrel', gap - 0.5, z); put('crate', gap + 0.5, z + 0.2, { yaw: r() }); }
      else if (what < 0.8) { put('bush', gap - 0.5, z); put('flowers', gap + 0.7, z); }
      else put('log_pile', gap, z, { yaw: Math.PI / 2 });
    }
    const middle = bz + depth / 2;
    for (let i = 0; i < 7; i++) {
      const x = bx + 5.5 + i * 2.2 + r();
      const z = middle + (r() - 0.5) * (depth - 21.4);
      const what = r();
      if (what < 0.28) tree(x, z, 0.75 + r() * 0.2);
      else put(pick(r, ['bush', 'flowers', 'flowers', 'grass_tuft', 'hay', 'planter', 'barrel'] as const), x, z, { yaw: r() * 6 });
    }
  };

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
        // Opposite the square, where everyone passes.
        const bank = bx === 0 && bz === -26 && ox < 10 && !north;
        if (!tavern && r() < 0.13 && !bank) {
          for (let i = 0; i < 3; i++) tree(x - 2 + r() * 4, z - 2 + r() * 4);
          continue;
        }
        const central = Math.abs(bx + 12) < 30;
        // Drawn for the bank's lot as well, so that the rest of the town stays as it was.
        const home = tavern ? 'tavern' : pick<(typeof HOUSES | typeof TOWNHOUSES)[number]>(r, central && r() < 0.5 ? TOWNHOUSES : HOUSES);
        const model = bank ? 'bank' : home;
        const { d, anchors } = MODELS[model];
        put(model, x, z, { yaw: north ? Math.PI : 0 });
        const side = north ? -1 : 1;
        // Walk up to the front door, wherever this house has it.
        const doorX = x + side * anchors.door[0].x;
        const access = roadPoint(doorX, north ? bz : bz + depth);
        const door = node(doorX, z + side * (d / 2 + 0.4));
        link(access, door);
        if (tavern) {
          for (let i = 0; i < 6; i++) spots.tavern.push({ x: x - 3 + i * 1.2, y: 0, z: z + d / 2 + 1, node: door, heading: 0.4 - i * 0.16, place: 'tavern' });
        } else if (bank) {
          // One at each teller window, then a line behind them.
          for (const row of [0, 1.1]) for (const t of MODELS.bank.anchors.stand) spots.bank.push({ x: x + t.x, y: t.y, z: z + t.z + row, node: door, heading: Math.PI, place: 'bank' });
        } else homes.push(door);
      }
      dressBlock(bx, bz, depth);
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

  for (let x = 27.6; x < 45; x += 2.05) if (Math.abs(x - 36) > 2.2) put('fence', x, 22.1);
  for (const side of [-1, 1]) {
    for (let z = 10.2; z < 21.5; z += 2.05) put('fence', 36 + side * 9.35, z, { yaw: Math.PI / 2 });
    put('banner', 36 + side * 2.6, 22.2);
  }

  // Town square: market stalls round the edge, fountain in the middle.
  const square = node(12, 21, 0.1);
  link(roadPoint(12, 26), square);
  put('fountain', FOUNTAIN.x, FOUNTAIN.z, { y: 0.1 });
  for (const [x, z, yaw] of [[6.6, 12.5, Math.PI / 2], [17.6, 12.5, -Math.PI / 2], [9, 18.6, Math.PI * 0.86], [15, 18.6, -Math.PI * 0.86]]) seats('bench', x, 0.1, z, yaw, square, 'square');
  for (const [x, z] of [[8.6, 21.2], [15.4, 21.2]]) put('planter', x, z, { y: 0.1 });
  put('news_board', 18.4, 21.2, { y: 0.1 });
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
    // Only where there is water beside the pier.
    if (z > 55) for (const side of [-1, 1]) for (const dz of [-1.33, 0, 1.33])
      spots.pier.push({ x: PIER.x + side * 1.45, y: 0.5, z: z + dz, node: n, heading: (side * Math.PI) / 2, place: 'pier' });
  }
  // Beach spots nearest the pier fill first. One row stands at the water's edge and casts between those who wade out.
  const byPier = [...sand].sort((a, b) => Math.abs(nodes[a].x - PIER.x) - Math.abs(nodes[b].x - PIER.x));
  for (const row of [0, 1]) for (const n of byPier) {
    const { x } = nodes[n], z = SHORE_Z + 1.5 + row * 1.9;
    if (Math.abs(x - PIER.x) < 3.5) continue;
    for (const dx of [-1.33, 0, 1.33]) spots.beach.push({ x: x + dx + row * 0.66, y: sandHeight(z), z, node: n, heading: 0, place: 'beach' });
  }

  // Along the beach: palms, boats pulled up on the sand, a campfire, things washed ashore.
  for (const x of [-58, -47, -31, -18, -9, 9, 17, 47, 58, 70]) put('tree_palm', x + r() * 3, 44.6 + r(), { y: -0.22, yaw: r() * 6, scale: 0.9 + r() * 0.3 });
  for (const x of [-24, 13, 40, 63]) put('rowboat', x, 49.1, { y: -0.3, yaw: Math.PI + (r() - 0.5) });
  put('campfire', CAMPFIRE.x, CAMPFIRE.z, { y: -0.3 });
  const camp: Spot[] = [];
  const campSpot = (x: number, y: number, z: number, more: { sit?: boolean } = {}) => {
    // Come from the outside, not across the fire.
    const node = sand.reduce((a, b) => (Math.abs(nodes[b].x - x) < Math.abs(nodes[a].x - x) ? b : a));
    camp.push({ x, y, z, node, heading: Math.atan2(CAMPFIRE.x - x, CAMPFIRE.z - z), place: 'beach', ...more });
  };
  for (const [dx, dz, yaw] of [[-1.7, 0, Math.PI / 2], [1.7, 0, -Math.PI / 2], [0, -1.7, 0]]) {
    const x = CAMPFIRE.x + dx, z = CAMPFIRE.z + dz;
    put('log', x, z, { y: -0.3, yaw });
    for (const s of MODELS.log.anchors.seat) campSpot(x + s.x * Math.cos(yaw), -0.3 + s.y - SEAT, z - s.x * Math.sin(yaw), { sit: true });
  }
  // Lying with their feet to the fire, between the path along the sand and the water.
  for (const column of [0, 1, 2]) for (const dz of [0, 1.45, -1.3]) for (const side of [-1, 1])
    campSpot(CAMPFIRE.x + side * (3.7 + column * 2.2 - Math.abs(dz) * 0.3), -0.3, CAMPFIRE.z + dz);
  for (let i = 0; i < 40; i++) put(pick(r, ['shell', 'shell', 'rock', 'grass_tuft'] as const), -75 + r() * 160, 43.6 + r() * 1.6, { y: -0.2, yaw: r() * 6, scale: 0.4 + r() * 0.4 });

  // Waiting for the bus, and goods beside the platform.
  put('bus_stop', 9, 31.2, { yaw: Math.PI });
  for (const [m, x, z] of [['crate', -22.6, 31.4], ['crate', -22.4, 32.6], ['barrel', -23.6, 32], ['handcart', -1.6, 31.6], ['crate', -23.4, 30.8]] as const) put(m, x, z, { yaw: r() * 0.6 });

  // Greenery, kept clear of the platform, crossings, paths and railway.
  for (let i = 0; i < 150; i++) {
    const x = -80 + r() * 160;
    const z = 29.6 + r() * 12;
    const onPlatform = x > PLATFORM.x0 - 5 && x < PLATFORM.x1 + 4 && z < 35 || (Math.abs(x - 9) < 4 && z < 34);
    if (Math.abs(z - RAIL_Z) < 3 || onPlatform || ROADS_X.some((rx) => Math.abs(rx - x) < 4.4)) continue;
    if (r() < 0.45) tree(x, z, 0.8 + r() * 0.4);
    else put(pick(r, ['bush', 'flowers', 'grass_tuft', 'grass_tuft', 'rock', 'stump'] as const), x, z, { yaw: r() * 6 });
  }
  for (let i = 0; i < 130; i++) tree(-95 + r() * 190, -56 - r() * 24, 0.9 + r() * 0.8);
  for (let i = 0; i < 60; i++) tree((r() < 0.5 ? -1 : 1) * (79 + r() * 22), -55 + r() * 95, 0.9 + r() * 0.7);

  // Lamps on alternate sides of the main streets.
  for (const x of [-24, 0, 24]) for (let z = -44; z < 24; z += 14) put('street_lamp', x + (z % 4 ? 4.3 : -4.3), z);

  // --- Out of town ---------------------------------------------------------
  // Everything from here on comes after the front doors, whose numbers are saved with the characters.

  const tracks: Track[] = [];
  const extra: World['extra'] = {};
  const track = (from: number, through: { x: number; z: number }[], y: number, width = 2.4) => {
    const made = through.map((p) => node(p.x, p.z, y));
    made.forEach((n, i) => link(i ? made[i - 1] : from, n));
    tracks.push({ points: [from, ...made].map((n) => ({ x: nodes[n].x, y: nodes[n].y, z: nodes[n].z })), width });
    return made;
  };
  const gates = PLACES.map(({ plot, build }, i) => {
    const gate = node(plot.gate.x, plot.gate.z, plot.y);
    const luck = makeRng(seed * 1000 + i);
    const b: Builder = {
      r: luck,
      put: (model, x, z, more = {}) => {
        const p: Placement = { model, x, y: plot.y, z, yaw: 0, scale: 1, seed: Math.floor(luck() * 1e6), ...more };
        placements.push(p);
        return p;
      },
      node: (x, z, y = plot.y) => node(x, z, y),
      link,
      track: (from, through, width) => track(from, through, plot.y, width),
      spot: (s) => {
        const made: Spot = { y: plot.y, place: plot.place, ...s };
        spots[made.place].push(made);
        return made;
      },
      extra: (list, s) => {
        const made: Spot = { y: plot.y, place: plot.place, ...s };
        (extra[list] ??= []).push(made);
        return made;
      },
    };
    build(b, plot, gate);
    return gate;
  });
  const [toForest, toMine, toKitchen, toScrapyard] = gates;
  // Up behind the last houses to the forest.
  link(track(roadPoint(0, -50), [{ x: -5, z: -58 }, { x: -16, z: -66 }, { x: -17, z: -74 }], 0).at(-1)!, toForest);
  link(roadPoint(48, 26), toKitchen);
  link(roadPoint(-48, 26), toScrapyard);
  // Stands in for the train.
  link(roadPoint(24, -50), toMine);
  put('boarding_house', BOARDING_HOUSE.x, BOARDING_HOUSE.z, { y: BOARDING_HOUSE.y });
  const door = MODELS.boarding_house.anchors.door[0];
  const boardingHouse = node(BOARDING_HOUSE.x + door.x, BOARDING_HOUSE.z + door.z + 0.4, BOARDING_HOUSE.y);
  track(boardingHouse, [{ x: BOARDING_HOUSE.x + 9, z: BOARDING_HOUSE.z + 6.5 }], BOARDING_HOUSE.y, 2);
  link(nodes.length - 1, toMine);

  return { placements, nodes, spots, camp, extra, homes, boardingHouse, tracks, blockers: placements.flatMap(toBlocker) };
}

function toBlocker(p: Placement): Blocker[] {
  const m = MODELS[p.model as ModelId];
  if (p.model === 'fountain') {
    // Low basin, slim column.
    const ring = (r: number, h: number) => ({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r, h });
    return [ring(m.w * 0.42, 1), ring(0.7, m.h)];
  }
  // People walk under a banner, but a camera can't see through one.
  if (!m.solid && p.model !== 'banner') return [];
  // The platform is only a roof on posts, so just its middle blocks the view.
  const deep = p.model === 'platform' ? 1.4 : m.d;
  // Boxes lie square to the compass, so only a quarter turn makes a difference.
  const [wide, d] = Math.abs(Math.sin(p.yaw)) > 0.9 ? [deep, m.w] : [m.w, deep];
  const w = wide * p.scale + 0.6, dd = d * p.scale + 0.6;
  return [{ x0: p.x - w / 2, x1: p.x + w / 2, z0: p.z - dd / 2, z1: p.z + dd / 2, h: p.y + m.h * p.scale }];
}

/** Shortest walk to a node, starting from one or more nodes with a head start cost each. */
export function findPath(world: World, starts: { node: number; cost: number }[], goal: number): number[] {
  const { nodes } = world;
  const cost = new Float64Array(nodes.length).fill(Infinity);
  const from = new Int32Array(nodes.length).fill(-1);
  // A heap of nodes still to visit, the nearest on top. A node may be on it more than once.
  const heap: { node: number; cost: number }[] = [];
  const push = (node: number, c: number) => {
    let i = heap.length;
    const item = { node, cost: c };
    for (; i > 0; i = (i - 1) >> 1) {
      const up = heap[(i - 1) >> 1];
      if (up.cost <= c) break;
      heap[i] = up;
    }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (!heap.length) return top;
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= heap.length) break;
      if (k + 1 < heap.length && heap[k + 1].cost < heap[k].cost) k++;
      if (heap[k].cost >= last.cost) break;
      heap[i] = heap[k];
      i = k;
    }
    heap[i] = last;
    return top;
  };
  for (const s of starts) if (s.cost < cost[s.node]) push(s.node, (cost[s.node] = s.cost));
  for (;;) {
    if (!heap.length) return [];
    const { node, cost: c } = pop();
    if (c > cost[node]) continue;
    if (node === goal) break;
    for (const l of nodes[node].links) {
      if (c + l.cost < cost[l.to]) {
        from[l.to] = node;
        push(l.to, (cost[l.to] = c + l.cost));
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
