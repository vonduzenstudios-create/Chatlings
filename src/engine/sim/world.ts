import { MODELS, type ModelId } from '../../models/catalogue';
import type { PlaceId, Placement, Vec3 } from '../../shared';
import { SHORE_Z } from './land';
import { PLACES } from './places';
import type { Builder } from './places/kit';
import { BOARDING_HOUSE, onPlot, PLOTS } from './plots';
import { MOUNTAIN_RAIL_Z, MOUNTAIN_Y, RAIL_Z } from './rail';
import { RIDE, TRAIN_PERIOD, TRAINS, type StopId } from './transit';
import { makeRng, pick } from './rng';
import { treeBlockers } from './places/forest';
import type { TreePlan } from './woodland';

export { findPath } from './paths';
export { RAIL_Z, SHORE_Z };

/** The town map: what stands where, and the network of paths people walk on. Units are metres. */

/** A solid box the camera must not look through. */
export interface Blocker { x0: number; x1: number; z0: number; z1: number; /** Its top. */ h: number; /** Its underside, if it hangs in the air. */ from?: number; /** Low or full of holes: one can look past it, but a camera must not stand in it. */ open?: true }

export interface PathNode extends Vec3 { id: number; road: boolean; links: { to: number; cost: number; /** By train rather than on foot. */ rail?: true }[] }

export interface Spot extends Vec3 { node: number; heading: number; place: PlaceId; /** A bench or chair. */ sit?: boolean; /** The tree to chop from here. */ tree?: number }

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
  /** The node of each station that a train leaves from. */
  stops: Record<StopId, number>;
  /** The trees people cut down. They aren't in `placements`, because they come and go. */
  trees: TreePlan[];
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
/** The paved square in the middle of town, where two streets are closed to cars. */
export const SQUARE = { x0: -19.75, x1: 19.75, z0: -4.25, z1: 21.75, y: 0.1 };
export const inSquare = (x: number, z: number) => x > SQUARE.x0 && x < SQUARE.x1 && z > SQUARE.z0 && z < SQUARE.z1;
/** The monument in the middle of the square, with water round it. People sit on its edge. */
export const FOUNTAIN = { x: 0, z: 8.75, r: 6.6 };
export const CAMPFIRE = { x: -13, z: 49.4 };
export const PIER = { x: 30, z0: 45, z1: 72, halfWidth: 2 };
/** How far in front of somebody's feet the float hangs while they fish. */
export const CAST = 1.9;

/** Height of the sand beside the sea. It dips under the water about two metres past SHORE_Z. */
export function sandHeight(z: number, beach = -0.3): number {
  const t = Math.min(1, Math.max(0, (z - SHORE_Z + 1.2) / 23.2));
  return beach + (-4 - beach) * t * t * (3 - 2 * t);
}
export interface Platform { x0: number; x1: number; z0: number; z1: number; y: number }
/** Where goods are loaded. */
export const PLATFORM: Platform = { x0: -20.5, x1: -3.5, z0: 30.2, z1: 33.8, y: 0.5 };
/** Where people wait for the train, at each station. The rails run along the south side of both. */
export const WAITING: Record<StopId, Platform> = {
  town: { x0: -43.5, x1: -26.5, z0: 30.2, z1: 33.8, y: 0.5 },
  mountain: { x0: 71.5, x1: 88.5, z0: MOUNTAIN_RAIL_Z - 5.3, z1: MOUNTAIN_RAIL_Z - 1.7, y: MOUNTAIN_Y + 0.5 },
};
export const PLATFORMS = [PLATFORM, ...Object.values(WAITING)];
export const onPlatform = (x: number, z: number, margin = 0) => PLATFORMS.find((p) => x > p.x0 - margin && x < p.x1 + margin && z > p.z0 - margin && z < p.z1 + margin);

/** Where streets run down to the beach, over the railway. */
export const CROSSINGS = [0, 24];

/** A stretch of street between two corners. x0 and z0 are the smaller ones. */
export interface Street { x0: number; x1: number; z0: number; z1: number }

/** Every stretch that cars can drive on. The two that would cross in the square are missing. */
export const STREETS: Street[] = [
  ...ROADS_Z.flatMap((z) => between([-ROAD_END_X, ...ROADS_X, ROAD_END_X]).map(([x0, x1]) => ({ x0, x1, z0: z, z1: z }))),
  ...ROADS_X.flatMap((x) => between(CROSSINGS.includes(x) ? [...ROADS_Z, ROAD_END_Z] : ROADS_Z).map(([z0, z1]) => ({ x0: x, x1: x, z0, z1 }))),
].filter((s) => !(s.z0 === 0 && s.z1 === 0 && Math.abs(s.x0 + s.x1) < 48) && !(s.x0 === 0 && s.x1 === 0 && Math.abs(s.z0 + s.z1) < 52));

function between(stops: number[]) { return stops.slice(1).map((to, i) => [stops[i], to] as const); }

/** Is this point on a street, or within `margin` metres of its edge? */
export const onStreet = (x: number, z: number, margin = 0) => {
  const reach = ROAD_WIDTH / 2 + margin;
  // At the beach a street just stops. Everywhere else it goes on to the far side of the corner.
  return z < ROAD_END_Z + margin && STREETS.some((s) => x > s.x0 - reach && x < s.x1 + reach && z > s.z0 - reach && z < s.z1 + reach);
};

/** Room for the places out of town, and for what goes on in front of their gates. */
const isReserved = (x: number, z: number) => onPlot(x, z, 3) || Object.values(PLOTS).some(({ gate }) => Math.hypot(x - gate.x, z - gate.z) < 10);

/** Would people in these two places strike up a conversation? They have to be in the same 3 m square, as in `Sim.meetings`. */
const canTalk = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z) < 2.4 && Math.floor(a.x / 3) === Math.floor(b.x / 3) && Math.floor(a.z / 3) === Math.floor(b.z / 3);

const HOUSES = ['house_1', 'house_2', 'house_3', 'house_4', 'house_5', 'house_6'] as const;
const TOWNHOUSES = ['townhouse_1', 'townhouse_2', 'townhouse_3'] as const;
/** How high a seat is for someone sitting with their feet on the ground. */
export const SEAT = 0.45;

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
    // Where a street is closed, people have it to themselves.
    const n = node(x, z, inSquare(x, z) ? SQUARE.y : 0, onStreet(x, z));
    alongX.get(z)!.push(n);
    return n;
  };
  for (const z of ROADS_Z) for (const x of ROADS_X) roadPoint(x, z);

  const put = (model: ModelId, x: number, z: number, more: Partial<Placement> = {}) =>
    placements.push({ model, x, y: 0, z, yaw: 0, scale: 1, ...more, seed: more.seed ?? Math.floor(r() * 1e6) });
  /** Where houses moved to. */
  let plots: Lot[] = [];
  const tree = (x: number, z: number, scale = 1) => {
    const model = r() < 0.5 ? 'tree_pine' : 'tree_oak', yaw = r() * Math.PI * 2;
    if (!isReserved(x, z) && !plots.some((l) => Math.abs(x - l.x) < 6 && Math.abs(z - l.z) < 6)) put(model, x, z, { scale, yaw });
  };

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

  interface Lot { x: number; z: number; /** The street it faces, which is north or south of it. */ street: number }
  /** Puts up a building and gives its front door, wherever this one has it, a path to the street. */
  const build = (model: ModelId, { x, z, street }: Lot, door: number, seed?: number) => {
    const { d, anchors } = MODELS[model] as { d: number; anchors: { door: Vec3[] } };
    const side = Math.sign(street - z);
    put(model, x, z, { yaw: side < 0 ? Math.PI : 0, seed });
    Object.assign(nodes[door], { x: x + side * anchors.door[0].x, z: z + side * (d / 2 + 0.4) });
    link(roadPoint(nodes[door].x, street), door);
  };

  /** The square and the kitchen took the place of what stood here. */
  const isTaken = (x: number, z: number, margin = 0) => (Math.abs(x) < 20 && z > -16 && z < 22) || (z < 26 && onPlot(x, z, margin));

  // Houses: four lots a block, every front door facing a road that runs along x.
  // A home is saved as the number of its front door, so the doors must always be made in this order, with the same luck.
  const empty: Lot[] = [];
  const inTheWay: { model: ModelId; door: number; seed: number }[] = [];
  let tavernDoor = -1, bankDoor = -1;
  for (let bx = -72; bx < 72; bx += 24) {
    ROADS_Z.slice(0, 3).forEach((bz, row) => {
      const depth = ROADS_Z[row + 1] - bz;
      const isSquare = bx === 0 && bz === 0;
      const isDojo = bx === 24 && bz === 0;
      if (isSquare || isDojo) return;
      for (const ox of [7.4, 16.6]) for (const north of [true, false]) {
        const lot = { x: bx + ox, z: north ? bz + 7.4 : bz + depth - 7.4, street: north ? bz : bz + depth };
        const { x, z } = lot;
        const tavern = bx === -24 && bz === 0 && ox > 10 && !north;
        const bank = bx === 0 && bz === -26 && ox < 10 && !north;
        const built = isTaken(x, z);
        if (!tavern && r() < 0.13 && !bank) {
          for (let i = 0; i < 3; i++) tree(x - 2 + r() * 4, z - 2 + r() * 4);
          if (!built) empty.push(lot);
          continue;
        }
        const central = Math.abs(bx + 12) < 30;
        // Drawn for the bank's lot as well, so that the rest of the town stays as it was.
        const model = tavern ? 'tavern' : pick<(typeof HOUSES | typeof TOWNHOUSES)[number]>(r, central && r() < 0.5 ? TOWNHOUSES : HOUSES);
        const seed = Math.floor(r() * 1e6);
        const side = north ? -1 : 1;
        roadPoint(x + side * MODELS[bank ? 'bank' : model].anchors.door[0].x, lot.street);
        const door = node(x, z);
        if (tavern) tavernDoor = door;
        else if (bank) bankDoor = door;
        else homes.push(door);
        if (!built) build(model, lot, door, seed);
        else if (!tavern && !bank) inTheWay.push({ model, door, seed });
      }
      dressBlock(bx, bz, depth);
    });
  }

  // The square and the kitchen took the place of a few houses. Those moved to empty lots, front door and all, so nobody lost their home.
  const outskirts = [[-26, -33.4], [-26, -18.6], [-50, -42.6]].flatMap(([street, z]) => [-79, 79].map((x) => ({ x, z, street })));
  plots = [{ x: 0, z: -18.6, street: -26 }, ...empty.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), ...outskirts].slice(0, inTheWay.length);
  const kept = placements.filter((p) => !isTaken(p.x, p.z, 1) && !plots.some((l) => p.model.startsWith('tree_') && Math.abs(p.x - l.x) < 2.5 && Math.abs(p.z - l.z) < 2.5));
  placements.splice(0, placements.length, ...kept);
  inTheWay.forEach(({ model, door, seed }, i) => build(model, plots[i], door, seed));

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

  // Town square. The town hall looks down on it from the north, between the tavern and the bank, with the monument
  // in the middle, a row of market stalls on either side, and the street to the sea in the south.
  const { y } = SQUARE;
  const round = (angle: number, distance: number) => ({ x: FOUNTAIN.x + Math.sin(angle) * distance, z: FOUNTAIN.z + Math.cos(angle) * distance });
  const onSquare: number[] = [];
  const pave = (x: number, z: number) => { const n = node(x, z, y); onSquare.push(n); return n; };

  put('town_hall', 0, -10.8);
  build('tavern', { x: -13, z: -7.4, street: 0 }, tavernDoor);
  build('bank', { x: 13, z: -7.4, street: 0 }, bankDoor);
  for (let i = 0; i < 6; i++) spots.tavern.push({ x: -16 + i * 1.2, y, z: -3.4, node: tavernDoor, heading: 0.4 - i * 0.16, place: 'tavern' });
  // One at each teller window, then a line behind them.
  for (const row of [0, 1.1]) for (const t of MODELS.bank.anchors.stand) spots.bank.push({ x: 13 + t.x, y, z: -7.4 + t.z + row, node: bankDoor, heading: Math.PI, place: 'bank' });

  // A path round the monument. It meets the one past the front doors, where the street used to be, in the north.
  put('monument', FOUNTAIN.x, FOUNTAIN.z, { y });
  const ring = Array.from({ length: 12 }, (_, i) => {
    if (i === 6) return roadPoint(0, 0);
    const p = round((i / 12) * Math.PI * 2, FOUNTAIN.z);
    return pave(p.x, p.z);
  });
  ring.forEach((n, i) => link(n, ring[(i + 1) % 12]));
  link(roadPoint(0, 26), ring[0]);

  const stallZ = [2.4, 5.8, 11.7, 15.1, 18.5];
  const stalls: { x: number; z: number; side: number; front: number; back: number }[] = [];
  /** Where people come in from the streets on either side. */
  const sideStreet = new Map<number, number>();
  for (const side of [-1, 1]) {
    // One path in front of the stalls and one behind them.
    let front = roadPoint(side * 15.2, 0), back = roadPoint(side * 19.2, 0);
    for (const z of [...stallZ, FOUNTAIN.z].sort((a, b) => a - b)) {
      const f = pave(side * 15.2, z);
      link(front, f);
      front = f;
      if (z === FOUNTAIN.z) {
        const street = node(side * 24, z, 0, true);
        sideStreet.set(side * 24, street);
        link(f, street);
        link(f, ring[side > 0 ? 3 : 9]);
        continue;
      }
      const b = pave(side * 19.2, z);
      link(back, b);
      back = b;
      stalls.push({ x: side * 17.4, z, side, front: f, back: b });
      put('market_stall', side * 17.4, z, { y, yaw: (-side * Math.PI) / 2, seed: stalls.length * 7 });
    }
    const corner = pave(side * 12, 20.4);
    link(front, corner);
    link(corner, roadPoint(side * 12, 26));
    link(corner, ring[side > 0 ? 1 : 11]);
    link(roadPoint(side * 8, 0), ring[side > 0 ? 4 : 8]);
  }
  // Sellers behind the counter first, then helpers in front and in the gaps.
  for (const [along, out, turn] of [[-0.6, -1.05, 0], [0.6, -1.05, 0], [0, 1.6, Math.PI], [1.7, 0.2, 0], [1.1, 1.7, Math.PI], [-1.1, 1.7, Math.PI]])
    for (const s of stalls) spots.market.push({ x: s.x - s.side * out, y, z: s.z + along, node: out < 0 ? s.back : s.front, heading: (-s.side * Math.PI) / 2 + turn, place: 'market' });

  // The sides stay open, for people to gather and for a fight now and then.
  for (const a of [28, 60, 120]) for (const side of [-1, 1]) {
    const p = round((side * a * Math.PI) / 180, 13.4);
    put('string_lights', p.x, p.z, { y, yaw: (side * a * Math.PI) / 180 + Math.PI });
  }
  const nearest = (p: { x: number; z: number }) => [...onSquare, ...ring].reduce((a, b) => (Math.hypot(nodes[b].x - p.x, nodes[b].z - p.z) < Math.hypot(nodes[a].x - p.x, nodes[a].z - p.z) ? b : a));
  for (const a of [14, 44]) for (const side of [-1, 1]) {
    const angle = (side * a * Math.PI) / 180, p = round(angle, 11.4);
    seats('bench', p.x, y, p.z, angle + Math.PI, nearest(p), 'square');
    for (const k of [-1, 1]) put('planter', p.x + Math.cos(angle) * k * 1.6, p.z - Math.sin(angle) * k * 1.6, { y, yaw: angle });
  }
  for (const x of [-8.1, 8.1]) seats('bench', x, y, 20.9, Math.PI, nearest({ x, z: 20.9 }), 'square');
  for (const [x, z] of [[-17.9, -1.9], [-8.3, -2.6], [-7.9, -5.4]]) seats('parasol_table', x, y, z, r() * 6, tavernDoor, 'tavern');
  for (const side of [-1, 1]) {
    for (const x of [6, 10, 16.6]) put('tree_street', side * x, 21, { y, scale: 0.95 });
    put('tree_street', side * 8.2, -8, { scale: 1.1 });
    for (const [x, z] of [[3.2, 21], [4.7, -3.6], [19.2, 21]]) put('banner', side * x, z, { y });
    for (const [x, z] of [[9.2, -2.6], [13.4, 21], [19.1, 0.9]]) put('street_lamp', side * x, z, { y });
    // Behind the buildings.
    for (const [x, z] of [[8.6, -12.5], [12.4, -13.6], [17.9, -12.2]]) tree(side * x, z, 0.8 + r() * 0.2);
    for (const [x, z] of [[18, -7], [18.4, -8.6], [15.2, -13.2]]) put('bush', side * x, z, { yaw: r() * 6 });
  }
  put('news_board', 7.8, -3.4, { y });

  // On the step round the water, then standing about, looking at the monument or at each other.
  const inSquareSpots: Spot[] = MODELS.monument.anchors.seat.map((s) => {
    const p = { x: FOUNTAIN.x + s.x, z: FOUNTAIN.z + s.z };
    return { ...p, y: y + s.y - SEAT, node: nearest(p), heading: Math.atan2(s.x, s.z), place: 'square', sit: true };
  });
  const things = placements.filter((p) => inSquare(p.x, p.z) && !['monument', 'town_hall', 'tavern', 'bank'].includes(p.model));
  for (const [d, count] of [[7.6, 20], [10.1, 26], [12.4, 34]]) for (let i = 0; i < count; i++) {
    const angle = ((i + 0.5) / count) * Math.PI * 2, p = round(angle, d);
    // Leave room for the way past the front doors, and for whatever stands here.
    if (p.z < 1.2 || p.z > 20.4 || things.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < (o.model === 'market_stall' ? 2.4 : 1.15))) continue;
    inSquareSpots.push({ ...p, y, node: nearest(p), heading: angle + (r() < 0.75 ? Math.PI : 0) + (r() - 0.5) * 1.4, place: 'square' });
  }
  for (let i = 0; i < 8; i++) inSquareSpots.push({ x: -3.5 + i, y, z: -2 - (i % 2) * 0.9, node: ring[6], heading: i % 3 ? (r() - 0.5) * 2 : Math.PI, place: 'square' });
  // People fill the square in twos and threes, close enough to talk, a little thicker by the water.
  const late = new Map(inSquareSpots.map((s) => [s, Math.hypot(s.x - FOUNTAIN.x, s.z - FOUNTAIN.z) + r() * 7]));
  const waiting = inSquareSpots.sort((a, b) => late.get(a)! - late.get(b)!);
  for (let i = 0; waiting.length; i++) {
    // Each group goes to the next quarter of the square, while there is room.
    const first = waiting.find((s) => (s.x > FOUNTAIN.x ? 1 : 0) + (s.z > FOUNTAIN.z ? 2 : 0) === i % 4) ?? waiting[0];
    waiting.splice(waiting.indexOf(first), 1);
    const beside = waiting.filter((s) => canTalk(first, s)).slice(0, 2);
    spots.square.push(first, ...beside);
    for (const s of beside) waiting.splice(waiting.indexOf(s), 1);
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
  for (const n of alongX.get(0)!) if (inSquare(nodes[n].x, 0)) Object.assign(nodes[n], { y, road: false });
  for (const { x0, x1, z0, z1 } of STREETS) {
    if (x0 !== x1 || z1 > 26) continue;
    const ends = [roadPoint(x0, z0), roadPoint(x0, z1)];
    const half = z0 === 0 ? sideStreet.get(x0) : undefined;
    if (half === undefined) link(ends[0], ends[1]);
    else for (const end of ends) link(end, half);
  }

  // Down to the sea: across the railway at x = 24 and x = 0, then along the sand.
  const sand: number[] = [];
  for (let x = -64; x <= 72; x += 4) sand.push(node(x, 46.8, -0.3));
  for (let i = 1; i < sand.length; i++) link(sand[i - 1], sand[i]);
  for (const x of CROSSINGS) {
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
    const nearPlatform = (onPlatform(x, 32, 4.5) && z < 35) || (Math.abs(x - 9) < 4 && z < 34);
    if (Math.abs(z - RAIL_Z) < 3 || nearPlatform || ROADS_X.some((rx) => Math.abs(rx - x) < 4.4)) continue;
    if (r() < 0.45) tree(x, z, 0.8 + r() * 0.4);
    else put(pick(r, ['bush', 'flowers', 'grass_tuft', 'grass_tuft', 'rock', 'stump'] as const), x, z, { yaw: r() * 6 });
  }
  for (let i = 0; i < 130; i++) tree(-95 + r() * 190, -56 - r() * 24, 0.9 + r() * 0.8);
  for (let i = 0; i < 60; i++) tree((r() < 0.5 ? -1 : 1) * (79 + r() * 22), -55 + r() * 95, 0.9 + r() * 0.7);

  // Lamps on alternate sides of the main streets.
  for (const x of [-24, 0, 24]) for (let z = -44; z < 24; z += 14) {
    const at = x + (z % 4 ? 4.3 : -4.3);
    if (onStreet(at, z, 2) && !inSquare(at, z)) put('street_lamp', at, z);
  }

  // --- Out of town ---------------------------------------------------------
  // Everything from here on comes after the front doors, whose numbers are saved with the characters.

  const tracks: Track[] = [];
  const extra: World['extra'] = {};
  const trees: TreePlan[] = [];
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
      tree: (t) => {
        const made = { id: trees.length, ...t };
        trees.push(made);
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

  // The stations. People take the train between them, which counts as the walk they could have made in that time.
  const { town, mountain } = WAITING;
  const stops = { town: node((town.x0 + town.x1) / 2, 31.6, town.y), mountain: node((mountain.x0 + mountain.x1) / 2, mountain.z0 + 1.4, mountain.y) };
  for (const p of [town, mountain]) put('platform', (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, { y: p.y - 0.5, seed: 5 });
  const stationRoad = roadPoint(-24, 26), beforePlatform = node(nodes[stops.town].x, 28.9);
  link(node(nodes[stops.town].x, 26, 0, true), beforePlatform);
  link(beforePlatform, stops.town);
  link(nodes.length - 1, stationRoad);
  link(nodes.length - 1, roadPoint(-48, 26));
  link(track(stops.mountain, [{ x: 80, z: -168.5 }], MOUNTAIN_Y, 2.8)[0], toMine);
  const seconds = (Math.min(RIDE.town, RIDE.mountain) + TRAIN_PERIOD / TRAINS / 2);
  for (const [a, b] of [[stops.town, stops.mountain], [stops.mountain, stops.town]]) nodes[a].links.push({ to: b, cost: seconds * 2.2, rail: true });
  put('boarding_house', BOARDING_HOUSE.x, BOARDING_HOUSE.z, { y: BOARDING_HOUSE.y });
  const door = MODELS.boarding_house.anchors.door[0];
  const boardingHouse = node(BOARDING_HOUSE.x + door.x, BOARDING_HOUSE.z + door.z + 0.4, BOARDING_HOUSE.y);
  track(boardingHouse, [{ x: BOARDING_HOUSE.x + 9, z: BOARDING_HOUSE.z + 6.5 }], BOARDING_HOUSE.y, 2);
  link(nodes.length - 1, toMine);

  return { placements, nodes, spots, camp, extra, trees, stops, homes, boardingHouse, tracks, blockers: [...placements.flatMap(toBlocker), ...treeBlockers(trees, (id) => MODELS[id])] };
}

function toBlocker(p: Placement): Blocker[] {
  const m = MODELS[p.model as ModelId];
  const ring = (r: number, h: number) => ({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r, h: p.y + h });
  // Miners stand close to all sides of the front, so only its middle counts.
  if (p.model === 'ore_rock') return [ring(0.95, 1.5)];
  if (p.model === 'fountain') {
    // Low basin, slim column.
    return [ring(m.w * 0.42, 1), ring(0.7, m.h)];
  }
  // The front of the kitchen is open, so just its back wall blocks the view.
  if (p.model === 'kitchen') return [{ x0: p.x - m.w / 2, x1: p.x + m.w / 2, z0: p.z - m.d / 2, z1: p.z - 2.4, h: p.y + 5.5 }];
  if (p.model === 'monument') {
    const box = (r: number, h: number) => ({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r, h: p.y + h });
    return [box(4.6, 1.1), box(2.7, 4.6), box(1.5, 11), box(1.9, m.h)];
  }
  // People walk under a banner, but a camera can't see through one.
  if (!m.solid && p.model !== 'banner') return [];
  // The platform is only a roof on posts, so just its middle blocks the view.
  const d = p.model === 'platform' ? 1.4 : m.d;
  const sideways = Math.abs(Math.sin(p.yaw)) > 0.8;
  const [w, dd] = (sideways ? [d, m.w] : [m.w, d]).map((size) => size * p.scale + 0.6);
  if (p.model === 'market_stall') {
    // The sellers can be seen between the counter and the awning.
    const front = 0.45, x = p.x + Math.sin(p.yaw) * front, z = p.z + Math.cos(p.yaw) * front;
    const [cw, cd] = sideways ? [1.1, 2.7] : [2.7, 1.1];
    return [
      { x0: x - cw / 2, x1: x + cw / 2, z0: z - cd / 2, z1: z + cd / 2, h: p.y + 1 },
      { x0: p.x - w / 2, x1: p.x + w / 2, z0: p.z - dd / 2, z1: p.z + dd / 2, from: p.y + 1.9, h: p.y + m.h },
    ];
  }
  return [{ x0: p.x - w / 2, x1: p.x + w / 2, z0: p.z - dd / 2, z1: p.z + dd / 2, h: p.y + m.h * p.scale }];
}

/** Is the straight line between two points free of buildings, trees and stalls? */
export function clearView(blockers: Blocker[], a: Vec3, b: Vec3): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  for (const k of blockers) {
    if (k.open) continue;
    let t0 = 0, t1 = 1;
    const cut = (o: number, d: number, lo: number, hi: number) => {
      if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
      const p = (lo - o) / d, q = (hi - o) / d;
      t0 = Math.max(t0, Math.min(p, q));
      t1 = Math.min(t1, Math.max(p, q));
      return t0 <= t1;
    };
    if (cut(a.x, dx, k.x0, k.x1) && cut(a.z, dz, k.z0, k.z1) && cut(a.y, dy, k.from ?? -1, k.h)) return false;
  }
  return true;
}
