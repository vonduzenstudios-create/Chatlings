import { MODELS, type ModelId } from '../../models/catalogue';
import type { ModelInfo, PlaceId, Placement, Vec3 } from '../../shared';
import { FEET, HALT, STATION } from '../coach/roads';
import { SETTLEMENTS } from './country';
import { roundOf } from '../games/paintball/field';
import { fromLine, type Curve } from './curve';
import { ROADS, roadAt, ROADSIDE, TO_EAST_ROAD, TO_WEST_ROAD } from './countryRoads';
import { sheet } from './atlas';
import { HOUSES } from './houses';
import { LINES_TO, TRACKS } from '../coach/express';
import { type Chore, villages } from './places/settlements';
import { HOMEWARD, RUN_DOWN } from './cheesePath';
import { offCoast, shoreAt } from './coast';
import { groundHeight, lerp, noise, SHORE_Z, smooth } from './land';
import { PLACES } from './places';
import { TO_STATION } from './places/villages';
import type { Builder } from './places/kit';
import type { RideId } from '../fair/rides';
import { PASTURE } from './pasture';
import { CASE } from '../games/chairs/venue';
import { nearShrine } from '../faith/shrines';
import { BOARDING_HOUSE, onPlot, onQuay, PLOTS } from './plots';
import { pitBlockers } from './titansPit';
import { trackAt, VERGE } from '../run/track';
import { MOUNTAIN_Y, RAIL, RAIL_Z } from './rail';
import { BRIDGE, GUEST_HOUSE, STANDING } from './sites';
import { flightTo, RAY_STOPS, RAY_WAITING, type RayLine, raysOn, roundOn } from '../wilds/rays';
import { buildPerches } from './places/roost';
import { HALTS, rideBetween, STOPS, TRAIN_PERIOD, TRAINS, type RailStop, type StopId } from './transit';
import { makeRng, pick, type Rng } from './rng';
import { underLift } from '../lift/line';
import { CORNERS, CROSSINGS, nearestStreet, onStreet, PAVEMENT_WIDTH, ROAD_END_Z, STREETS, type Corner } from './streets';
import { buildCheeseMountain } from './places/cheeseMountain';
import { buildCoastline } from './places/coastline';
import { buildLandmarks, type Landmark } from './places/landmarks';
import { buildTrack } from './places/track';
import { buildLaughGlades, isleBlockers } from './places/laughGlades';
import { buildCanyon } from './places/canyon';
import { buildBridges } from './places/bridges';
import { bridgeAt, BRIDGES } from '../bridges/plan';
import { buildHomes, buildWildCorners, nearWildCorner } from './places/mobHomes';
import type { Glade } from '../wilds/land';
import { treeBlockers } from './places/forest';
import { BULL_LANE } from '../games/bulls/herd';
import { nearBullring, ringBlockers } from '../games/bulls/ring';
import { inStadium, stadiumBlockers } from '../run/stadium';
import { PIECES, poolBlockers } from '../skate/pieces';
import { SOLIDS } from '../../models/solids';
import type { TreePlan } from './woodland';

export { findPath } from './paths';
export { onStreet } from './streets';
export { RAIL_Z, SHORE_Z };

/** The town map: what stands where, and the network of paths people walk on. Units are metres. */

/** A solid box the camera must not look through. */
export interface Blocker { x0: number; x1: number; z0: number; z1: number; /** Its top. */ h: number; /** Its underside, if it hangs in the air. */ from?: number;
  /** Low or full of holes: one can look past it, but a camera must not stand in it. */
  open?: true;
  /** A bus or car that will drive past here in a moment. */
  brief?: true;
  /** For a box that stands askew: x0 to z1 is the space it takes up, and this is the box itself, seen from its middle. */
  askew?: { x: number; z: number; sin: number; cos: number; w: number; d: number } }

export interface PathNode extends Vec3 { id: number; road: boolean; /** How far to the right of the middle people walk here at most, on a bridge that is wider than a path. */ wide?: number; links: { to: number; cost: number; /** The cost of coming back from there, if it isn't the same. */ back?: number; /** By train or sky ray rather than on foot. */ rail?: true }[] }

export interface Spot extends Vec3 { node: number; heading: number; place: PlaceId; /** A bench or chair. */ sit?: boolean; /** The glade of magic creatures that it belongs to, in `World.glades`. */ glade?: number; /** Which small town or farm it is in, and what there is to do. */ village?: number; chore?: Chore; /** The tree to chop from here. */ tree?: number; /** At a bench, grinding and stirring, rather than on their knees. */ bench?: true; /** In line for this ride. */ ride?: RideId }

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
  /** The same in the small towns, hamlets and farms. */
  villageHomes: number[];
  /** The front door of the boarding house at the mine. */
  boardingHouse: number;
  /** Path nodes beside the running track, at even distances from the start line. */
  lap: number[];
  /** The front door of the guest house, whether the town has built it yet or not. */
  guestHouse: number;
  /** Dirt tracks, each a line of points. */
  tracks: Track[];
  /** Where magic creatures live, on the mainland and on the islands. */
  glades: Glade[];
  /** Ruins, stone circles and other things to come across out in the country. */
  landmarks: Landmark[];
  blockers: Blocker[];
}

/** The paved square in the middle of town, where two streets are closed to cars. */
export const SQUARE = { x0: -19.75, x1: 19.75, z0: -4.25, z1: 21.75, y: 0.1 };
export const inSquare = (x: number, z: number) => x > SQUARE.x0 && x < SQUARE.x1 && z > SQUARE.z0 && z < SQUARE.z1;
/** The monument in the middle of the square, with water round it. People sit on its edge. */
export const FOUNTAIN = { x: 0, z: 8.75, r: 6.6 };
export const CAMPFIRE = { x: -13, z: 49.4 };
export const PIER = { x: 30, z0: 45, z1: 72, halfWidth: 2 };
/** How far in front of somebody's feet the float hangs while they fish. */
export const CAST = 1.9;

/** Height of the sand beside the sea in front of the town. It dips under the water about two metres past the water's edge. */
export function sandHeight(x: number, z: number, beach = -0.3): number {
  const t = Math.min(1, Math.max(0, (offCoast(x, z) + 1.2) / 23.2));
  return beach + (-4 - beach) * t * t * (3 - 2 * t);
}
/** The cape where the stone bridge begins is grass, and higher than the sand on either side. How much of it is here, from 0 to 1. */
export const onCape = (x: number) => smooth(50, 56, x) * (1 - smooth(84, 90, x));
export interface Platform { x0: number; x1: number; z0: number; z1: number; y: number }
/** Where goods are loaded. */
export const PLATFORM: Platform = { x0: -20.5, x1: -3.5, z0: 30.2, z1: 33.8, y: 0.5 };
/** Where people wait for the train, at each station. */
export const WAITING = Object.fromEntries(STOPS.map((stop) => {
  const { x, z, side } = HALTS[stop], near = z + side * 1.7, far = z + side * 5.3;
  return [stop, { x0: x - 8.5, x1: x + 8.5, z0: Math.min(near, far), z1: Math.max(near, far), y: (stop === 'mountain' ? MOUNTAIN_Y : 0) + 0.5 }];
})) as Record<RailStop, Platform>;
export const PLATFORMS = [PLATFORM, ...Object.values(WAITING)];
export const onPlatform = (x: number, z: number, margin = 0) => PLATFORMS.find((p) => x > p.x0 - margin && x < p.x1 + margin && z > p.z0 - margin && z < p.z1 + margin);

/** Room for the places out of town, and for what goes on in front of their gates. */
const isReserved = (x: number, z: number, room = 3) => onPlot(x, z, room) || nearShrine(x, z, room) || !!bridgeAt(x, z, 3 + room) || nearWildCorner(x, z, room) || inStadium(x, z, room) || nearBullring(x, z, room) || !!roadAt(x, z, ROADSIDE + room) || Object.values(PLOTS).some(({ gate }) => Math.hypot(x - gate.x, z - gate.z) < 7 + room);

/** Would people in these two places strike up a conversation? They have to be in the same 3 m square, as in `Sim.meetings`. */
const canTalk = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z) < 2.4 && Math.floor(a.x / 3) === Math.floor(b.x / 3) && Math.floor(a.z / 3) === Math.floor(b.z / 3);

/** How high a seat is for someone sitting with their feet on the ground. */
export const SEAT = 0.45;

let built: World | null = null;
/** The world that every town is in. It never changes, so it is only laid out once. */
export const theWorld = () => (built ??= makeWorld());

/** The track of the express, wherever people live close by. It hangs in the air, and nobody can look through it. */
const trackBlockers = (): Blocker[] => TRACKS.flatMap((line) => line.slice(1).flatMap((b, i) => {
  const a = line[i], near = a.x > -170 && a.x < 150 && a.z > -120 || SETTLEMENTS.some((s) => Math.hypot(s.x - a.x, s.z - a.z) < s.r + 90);
  return near ? [{ x0: Math.min(a.x, b.x) - 1.4, x1: Math.max(a.x, b.x) + 1.4, z0: Math.min(a.z, b.z) - 1.4, z1: Math.max(a.z, b.z) + 1.4, from: Math.min(a.y, b.y) - 1.4, h: Math.max(a.y, b.y) + 0.1 }] : [];
}));

export function makeWorld(seed = 7): World {
  const r = makeRng(seed);
  const placements: Placement[] = [];
  const nodes: PathNode[] = [];
  const homes: number[] = [];
  const spots: World['spots'] = { village: [], pier: [], beach: [], dojo: [], market: [], station: [], square: [], tavern: [], bank: [], forest: [], mine: [], kitchen: [], scrapyard: [], harbour: [], shipyard: [], roost: [], mumblewood: [], brrrlands: [], grumble: [], gloop: [], sizzle: [], hollow: [], depot: [], saltmere: [], barleywick: [], track: [], clinic: [], forge: [], guesthouse: [], bridge: [], island: [], watchtower: [], library: [], skytower: [], busstation: [], green: [], gauntlet: [], deepend: [], cookoff: [], canyon: [], crowfield: [], splatter: [], pit: [], park: [], bullring: [], whalebay: [], bikeyard: [], cablecar: [], crown: [], cheeselift: [], cheese: [], gladiator: [], colosseum: [], helixshrine: [], duckshrine: [], cheeseshrine: [] };

  const country = villages(), doors = new Set([...HOUSES.map(([door]) => door), ...country.flatMap((v) => v.houses.map((h) => h.door))]);
  let unused = 0;
  /** A point on the paths. It gets the next number that isn't the front door of a house. */
  const node = (x: number, z: number, y = 0, road = false) => {
    while (doors.has(unused)) unused++;
    nodes[unused] = { id: unused, x, y, z, road, links: [] };
    return unused++;
  };
  /** `rough` makes a way seem longer than it is, for one that people should only take when they have to. */
  const link = (a: number, b: number, rough = 1) => {
    const cost = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z) * rough;
    nodes[a].links.push({ to: b, cost });
    nodes[b].links.push({ to: a, cost });
  };

  // Points where people get on or off a street, by how far along it they are. They are linked in order at the end.
  const corners = Object.fromEntries(Object.entries(CORNERS).map(([name, [x, z]]) => [name, node(x, z, 0, true)])) as Record<Corner, number>;
  const stops = STREETS.map(({ from, to, line }) => [{ s: 0, n: corners[from] }, { s: line.length, n: corners[to] }]);
  /** The point in the middle of the nearest street. */
  const streetAt = (x: number, z: number) => {
    const { street, s, ...at } = nearestStreet(x, z, 30)!;
    const found = stops[street].find((p) => Math.abs(p.s - s) < 0.8);
    if (found) return found.n;
    const n = node(at.x, at.z, 0, true);
    stops[street].push({ s, n });
    return n;
  };
  /** The way past the front doors on the square, from the street on one side of it to the one on the other. */
  const pastDoors = [corners.squareWest, corners.squareEast];
  const doorstep = (x: number) => {
    const found = pastDoors.find((n) => Math.abs(nodes[n].x - x) < 0.01);
    if (found !== undefined) return found;
    const n = node(x, 0, SQUARE.y);
    if (!inSquare(x, 0)) nodes[n].y = 0;
    pastDoors.push(n);
    return n;
  };

  const put = (model: ModelId, x: number, z: number, more: Partial<Placement> = {}) =>
    placements.push({ model, x, y: 0, z, yaw: 0, scale: 1, ...more, seed: more.seed ?? Math.floor(r() * 1e6) });
  const tree = (x: number, z: number, scale = 1) => {
    const model = r() < 0.5 ? 'tree_pine' : 'tree_oak', yaw = r() * Math.PI * 2;
    if (!isReserved(x, z) && !onStreet(x, z, 2.6)) put(model, x, z, { scale, yaw });
  };

  /** Seats of a bench or table, as places to sit. */
  const seats = (model: 'bench' | 'parasol_table', x: number, y: number, z: number, yaw: number, at: number, place: PlaceId) => {
    put(model, x, z, { y, yaw });
    for (const s of MODELS[model].anchors.seat) spots[place].push({
      x: x + s.x * Math.cos(yaw) + s.z * Math.sin(yaw), z: z - s.x * Math.sin(yaw) + s.z * Math.cos(yaw), y: y + s.y - SEAT,
      node: at, heading: model === 'bench' ? yaw : Math.atan2(-s.x, -s.z) + yaw, place, sit: true,
    });
  };

  /** Where a front door is, for a building that stands here. */
  const doorOf = (model: ModelId, x: number, z: number, yaw: number) => {
    const { d, anchors } = MODELS[model] as { d: number; anchors: { door: Vec3[] } };
    const across = anchors.door[0].x, out = d / 2 + 0.4;
    return { x: x + across * Math.cos(yaw) + out * Math.sin(yaw), z: z - across * Math.sin(yaw) + out * Math.cos(yaw) };
  };
  for (const [door, model, x, z, yaw, seed] of HOUSES) {
    put(model, x, z, { yaw, seed });
    const at = doorOf(model, x, z, yaw);
    nodes[door] = { id: door, ...at, y: 0, road: false, links: [] };
    link(streetAt(at.x, at.z), door);
    homes.push(door);
  }
  /** The tavern and the bank, with their doors on the square. */
  const onSquareFront = (model: ModelId, x: number, z: number) => {
    put(model, x, z);
    const at = doorOf(model, x, z, 0), door = node(at.x, at.z);
    link(doorstep(at.x), door);
    return door;
  };

  // Dojo: a hall at the back and a yard of training dummies in front.
  put('dojo', 36, 6);
  const yard = node(36, 22.5);
  link(streetAt(36, 26), yard);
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
  const tavernDoor = onSquareFront('tavern', -13, -7.4), bankDoor = onSquareFront('bank', 13, -7.4);
  for (let i = 0; i < 6; i++) spots.tavern.push({ x: -16 + i * 1.2, y, z: -3.4, node: tavernDoor, heading: 0.4 - i * 0.16, place: 'tavern' });
  // One at each teller window, then a line behind them.
  for (const row of [0, 1.1]) for (const t of MODELS.bank.anchors.stand) spots.bank.push({ x: 13 + t.x, y, z: -7.4 + t.z + row, node: bankDoor, heading: Math.PI, place: 'bank' });

  // A path round the monument. It meets the one past the front doors, where the street used to be, in the north.
  put('monument', FOUNTAIN.x, FOUNTAIN.z, { y });
  const ring = Array.from({ length: 12 }, (_, i) => {
    if (i === 6) return doorstep(0);
    const p = round((i / 12) * Math.PI * 2, FOUNTAIN.z);
    return pave(p.x, p.z);
  });
  ring.forEach((n, i) => link(n, ring[(i + 1) % 12]));
  link(corners.south, ring[0]);

  const stallZ = [2.4, 5.8, 11.7, 15.1, 18.5];
  const stalls: { x: number; z: number; side: number; front: number; back: number }[] = [];
  for (const side of [-1, 1]) {
    // One path in front of the stalls and one behind them.
    let front = doorstep(side * 15.2), back = doorstep(side * 19.2);
    for (const z of [...stallZ, FOUNTAIN.z].sort((a, b) => a - b)) {
      const f = pave(side * 15.2, z);
      link(front, f);
      front = f;
      if (z === FOUNTAIN.z) {
        // In from the street on this side.
        link(f, streetAt(side * 24, z));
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
    link(corner, streetAt(side * 12, 26));
    link(corner, ring[side > 0 ? 1 : 11]);
    link(doorstep(side * 8), ring[side > 0 ? 4 : 8]);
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
  link(streetAt(-12, 26), platform);
  for (const z of [32.6, 31.3]) for (let i = 0; i < 10; i++)
    spots.station.push({ x: -19.4 + i * 1.65, y: PLATFORM.y, z, node: platform, heading: 0, place: 'station' });

  // Down to the sea: across the railway at x = 24 and x = 0, then along the sand.
  const sand: number[] = [];
  for (let x = -64; x <= 72; x += 4) sand.push(node(x, 46.8, lerp(-0.3, 0, onCape(x))));
  for (let i = 1; i < sand.length; i++) link(sand[i - 1], sand[i]);
  for (const x of CROSSINGS) link(streetAt(x, ROAD_END_Z), sand.find((n) => nodes[n].x === x)!);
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
    const { x } = nodes[n];
    if (Math.abs(x - PIER.x) < 3.5) continue;
    // The trade post stands in the water at one end of the beach.
    for (const dx of [-1.33, 0, 1.33]) {
      const at = x + dx + row * 0.66, z = shoreAt(at) + 1.5 + row * 1.9;
      // Where the coast turns away, a float would lie on the sand.
      if (!onQuay(at, z, 1.2) && !bridgeAt(at, z, 3) && sandHeight(at, z + CAST) < -0.6) spots.beach.push({ x: at, y: sandHeight(at, z), z, node: n, heading: 0, place: 'beach' });
    }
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
  for (let i = 0; i < 40; i++) {
    const what = pick(r, ['shell', 'shell', 'rock', 'grass_tuft'] as const), x = -75 + r() * 160;
    // Nothing to stumble over where the street comes out on the sand.
    put(what === 'rock' && Math.abs(x - 24) < 5 ? 'shell' : what, x, 45 + r() * 0.7, { y: -0.2, yaw: r() * 6, scale: 0.4 + r() * 0.4 });
  }

  // Waiting for the bus, and goods beside the platform.
  put('bus_stop', 9, 31.2, { yaw: Math.PI });
  for (const [m, x, z] of [['crate', -22.6, 31.4], ['crate', -22.4, 32.6], ['barrel', -23.6, 32], ['handcart', -1.6, 31.6], ['crate', -23.4, 30.8]] as const) put(m, x, z, { yaw: r() * 0.6 });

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
  const [toForest, toMine, toKitchen, toScrapyard, toHarbour, toShipyard, toRoost, toDepot, toSaltmere, toBarleywick, toClinic, toForge, toGuestHouse, toBridge, toIsland, toWatchtower, toLibrary, toSkyTower, toPark, toBuses, toGreen, toGauntlet, toCrowField, toSplatter, toPit, toStadium, toBullring, toWhaleBay, toBikeYard, toDeepEnd, toCableCar, toCheeseLift, toCookoff, toClinicWest, toClinicNorth, toClinicBeach, toHelix, toDuck, toCheese] = gates;
  // Up behind the last houses to the forest.
  link(track(corners.north, [{ x: -10, z: -63.5 }, { x: -15, z: -70 }, { x: -18.5, z: -75 }, PLOTS.forest.gate], 0).at(-1)!, toForest);
  link(streetAt(PLOTS.kitchen.gate.x, 26), toKitchen);
  link(streetAt(-24, PLOTS.clinic.gate.z), toClinic);
  link(track(corners.west, [{ x: -77, z: 14.8 }, PLOTS.scrapyard.gate], 0).at(-1)!, toScrapyard);
  // Between the last houses in the north-east.
  link(track(streetAt(38.5, -66), [{ x: 39.5, z: -71 }, { x: 42.5, z: -78 }, { x: 47.5, z: -85 }, PLOTS.roost.gate], 0).at(-1)!, toRoost);
  // Along the sand to the trade post, and from both ends of the beach to the roads out of town, which people walk on as well.
  const far = (n: number, p: { x: number; z: number }) => Math.hypot(nodes[n].x - p.x, nodes[n].z - p.z);
  /** Whichever of these points is nearest to a place. */
  const closest = (row: number[], p: { x: number; z: number }) => row.reduce((a, b) => (far(b, p) < far(a, p) ? b : a));
  const footpath = (from: number, through: readonly (readonly [x: number, z: number])[]) => {
    const made = through.map(([x, z]) => node(x, z, groundHeight(x, z) + 0.05));
    made.forEach((n, i) => link(i ? made[i - 1] : from, n));
    tracks.push({ points: [from, ...made].map((n) => ({ x: nodes[n].x, y: nodes[n].y, z: nodes[n].z })), width: 2.8 });
    return made;
  };
  // The country roads. Points where people get on or off them are added as they are asked for, and all of them are linked in order further down.
  const joints = new Map<string, number>(), roadEnds: Record<string, number> = {};
  const joint = ({ x, y, z }: Vec3) => { const key = `${x.toFixed(0)} ${z.toFixed(0)}`, found = joints.get(key) ?? node(x, z, y); joints.set(key, found); return found; };
  const lanes = ROADS.map(({ from, to, line }) => {
    const [a, b] = [line.points[0], line.points[line.points.length - 1]].map(joint);
    if (from) roadEnds[from] = a;
    if (to) roadEnds[to] = b;
    return [{ s: 0, n: a }, { s: line.length, n: b }];
  });
  /** The point in the middle of the nearest country road, up to so many metres away. */
  const roadBy = (x: number, z: number, within = 90) => {
    const [i, at] = ROADS.reduce<[number, ReturnType<Curve['nearest']>]>((best, { line }, k) => { const n = line.nearest(x, z, best[1]?.d ?? within); return n ? [k, n] : best; }, [-1, null]);
    if (!at) throw new Error(`No road near ${x.toFixed(0)}, ${z.toFixed(0)}`);
    const found = lanes[i].find((p) => Math.abs(p.s - at.s) < 3);
    if (found) return found.n;
    const n = node(at.x, at.z, at.y);
    lanes[i].push({ s: at.s, n });
    return n;
  };
  /** From the nearest road to a gate, over a few points on the way. */
  const spur = (gate: number, through: readonly (readonly [x: number, z: number])[] = []) => {
    const { x, z } = nodes[gate], [fx, fz] = through[0] ?? [x, z], from = roadBy(fx, fz), way = footpath(from, through), last = way.at(-1) ?? from;
    link(last, gate);
    tracks.push({ points: [last, gate].map((n) => ({ x: nodes[n].x, y: nodes[n].y, z: nodes[n].z })), width: 2.8 });
    return from;
  };
  const toWest = footpath(sand[0], TO_WEST_ROAD), toEast = footpath(sand.at(-1)!, TO_EAST_ROAD);
  link(toWest.at(-1)!, roadEnds.beachwest);
  link(toEast.at(-1)!, roadEnds.beacheast);
  // Behind the forest the third road begins.
  const behindForest = footpath(nodes.find((n) => n?.x === 47.5 && n.z === -85)!.id, [[43.4, -90], [40.6, -97], [39.6, -108], [39, -122], [36.6, -140]]);
  link(behindForest.at(-1)!, roadEnds.north);
  /** The last few metres to a clinic, as far as its court. */
  const toCourt = (from: number, gate: number) => { link(from, gate); tracks.push({ points: [from, gate, nodes[gate].links[0].to].map((n) => ({ x: nodes[n].x, y: nodes[n].y, z: nodes[n].z })), width: 2.4 }); };
  toCourt(closest(behindForest, nodes[toClinicNorth]), toClinicNorth);
  toCourt(closest(sand, nodes[toClinicBeach]), toClinicBeach);
  const beforeDepot = node(PLOTS.depot.gate.x, 46.8, -0.3);
  link(toEast.at(-1)!, beforeDepot);
  link(beforeDepot, toDepot);
  for (const gate of [toSaltmere, toBarleywick]) {
    spur(gate);
    // The last stretch, over the village green to the trader, is the way people walk there anyway.
    const green = nodes[gate].links[0].to, counter = nodes[green].links.map((l) => l.to).find((n) => n !== gate)!;
    tracks.push({ points: [gate, green, counter].map((n) => ({ x: nodes[n].x, y: nodes[n].y, z: nodes[n].z })), width: 2.8 });
  }
  for (const gate of [toGauntlet, toDeepEnd, toCookoff, toHarbour, toShipyard, toCrowField, toSplatter, toGreen, toPit, toPark, toCableCar, toCheeseLift]) spur(gate);
  // To the shrines, and the last stretch over the grass to the edge of the court.
  for (const gate of [toHelix, toDuck, toCheese]) {
    spur(gate);
    const { x, y, z } = nodes[gate], court = nodes[nodes[gate].links[0].to];
    tracks.push({ points: [{ x, y, z }, { x: (x + court.x) / 2, y, z: (z + court.z) / 2 }], width: 2.8 });
  }
  // Up to the deck at Whale Bay.
  spur(nodes[toWhaleBay].links[0].to);
  link(closest(toWest, nodes[toBikeYard]), toBikeYard);

  // Everything in the small towns and farms, with the front doors on their streets.
  const villageHomes: number[] = [];
  for (const { id, y, houses, things, green, spots: here } of country) {
    placements.push(...things);
    for (const { door, model, x, y, z, yaw, seed, step, off } of houses) {
      put(model, x, z, { y, yaw, seed });
      nodes[door] = { id: door, ...step, road: false, links: [] };
      link(roadBy(off.x, off.z), door);
      villageHomes.push(door);
      // A garden path to the door.
      tracks.push({ points: [off, step].map((p) => ({ ...p, y: p.y + 0.04 })), width: 1.3 });
    }
    // Trodden earth round the well, and from there to the street.
    if (green) {
      const ring = Array.from({ length: 25 }, (_, i) => ({ x: green.x + Math.sin((i / 24) * Math.PI * 2) * green.r * 0.45, y: y + 0.04, z: green.z + Math.cos((i / 24) * Math.PI * 2) * green.r * 0.45 })), { off } = here.find((s) => s.sit) ?? here[0];
      tracks.push({ points: ring, width: 2.6 }, { points: [{ x: off.x, y: y + 0.04, z: off.z }, { x: green.x, y: y + 0.04, z: green.z }], width: 2.4 });
    }
    for (const { off, x, y, z, heading, sit, chore } of here) spots.village.push({ x, y, z, heading, sit, chore, village: id, place: 'village', node: roadBy(off.x, off.z) });
  }

  link(track(corners.farWest, [{ x: -78.5, z: -11.2 }, { x: -84, z: -9.6 }, PLOTS.forge.gate], 0).at(-1)!, toForge);

  // What the town builds together. The footbridge will start at the west end of the beach.
  link(streetAt(-69, 16), toGuestHouse);
  const bedroom = MODELS.boarding_house.anchors.door[0];
  const guestHouse = node(GUEST_HOUSE.x - bedroom.x, GUEST_HOUSE.z - bedroom.z - 0.4);
  link(toGuestHouse, guestHouse);
  link(streetAt(84, 19.2), toWatchtower);
  link(streetAt(45.5, -1), toLibrary);
  for (const [foot, n] of [[FEET.west, toBuses], [FEET.east, nodes.find((n) => n?.x === FEET.east.x && n.z === FEET.east.z)!.id]] as const) link(streetAt(foot.x, 26), n);
  // Past the last houses in the east to the stadium. The lane of the bulls leads over the running track to their ring, and a path turns off it to the sky tower.
  link(track(corners.east, [{ x: 87.5, z: -0.1 }, { x: 91.2, z: -1 }, { x: 94.4, z: -1.9 }, { x: 97.4, z: -0.6 }, { x: 97.3, z: 2 }, PLOTS.stadium.gate], 0).at(-1)!, toStadium);
  const along: number[] = [];
  for (let s = 4; s < BULL_LANE.length - 16; s += 5) { const { x, y, z } = BULL_LANE.at(s); along.push(node(x, z, y)); }
  [streetAt(BULL_LANE.points[0].x, BULL_LANE.points[0].z), ...along, toBullring].forEach((n, i, all) => i && link(all[i - 1], n));
  tracks.push({ points: BULL_LANE.points, width: 6.6 });
  const turn = along.reduce((a, b) => (Math.hypot(nodes[b].x + 66, nodes[b].z + 62) < Math.hypot(nodes[a].x + 66, nodes[a].z + 62) ? b : a));
  const toTower = track(turn, [{ x: -72.5, z: -63 }, PLOTS.skytower.gate], 0);
  link(toTower.at(-1)!, toSkyTower);
  toCourt(toTower[0], toClinicWest);
  for (const n of toWest) if (Math.abs(nodes[n].x - BRIDGE.x) < 10) link(n, toBridge);
  let deck = toBridge;
  for (const z of [BRIDGE.z0 - 3.2, BRIDGE.z0 - 0.1, 58, 65, 72, 79, 86, BRIDGE.z1 - 0.4]) {
    const n = node(BRIDGE.x, z, z < BRIDGE.z0 - 1 ? -0.3 : BRIDGE.y);
    link(deck, n);
    deck = n;
  }
  link(deck, toIsland);
  // Home on foot from the cheese roll.
  const walk = (points: readonly Vec3[]) => points.map(({ x, y, z }) => node(x, z, y)).map((n, i, all) => { if (i) link(all[i - 1], n); return n; });
  const run = walk(RUN_DOWN), homeward = walk(HOMEWARD);
  link(run.reduce((a, b) => (Math.hypot(nodes[b].x - HOMEWARD[0].x, nodes[b].z - HOMEWARD[0].z) < Math.hypot(nodes[a].x - HOMEWARD[0].x, nodes[a].z - HOMEWARD[0].z) ? b : a)), homeward[0]);
  link(homeward.at(-1)!, roadBy(HOMEWARD.at(-1)!.x, HOMEWARD.at(-1)!.z));
  tracks.push({ points: [...HOMEWARD], width: 2.6 });

  // The stations. People take the train between them, which counts as the walk they could have made in that time.
  const stations = Object.fromEntries(STOPS.map((stop) => {
    const { x0, x1, z0, z1, y } = WAITING[stop], { x, side } = HALTS[stop];
    put('platform', (x0 + x1) / 2, (z0 + z1) / 2, { y: y - 0.5, yaw: side < 0 ? 0 : Math.PI, seed: 5 });
    return [stop, node(x, side < 0 ? z0 + 1.4 : z1 - 1.4, y)];
  })) as Record<RailStop, number>;
  const beforePlatform = node(nodes[stations.town].x, 28.9);
  link(streetAt(nodes[stations.town].x, 26), beforePlatform);
  link(beforePlatform, stations.town);
  link(track(stations.mountain, [{ x: PLOTS.mine.gate.x, z: (PLOTS.mine.gate.z + nodes[stations.mountain].z) / 2 }], MOUNTAIN_Y, 2.8)[0], toMine);
  // From the others to the nearest road.
  spur(stations.pool);
  for (const stop of ['barley', 'salt'] as const) spur(stations[stop], TO_STATION[stop]);
  spur(nodes[stations.mountain].links.at(-1)!.to);
  const byTrain = (a: RailStop, b: RailStop) => (rideBetween(a, b) + TRAIN_PERIOD / TRAINS / 2) * 2.2;
  for (const a of STOPS) for (const b of STOPS) if (a !== b) nodes[stations[a]].links.push({ to: stations[b], cost: byTrain(a, b), back: byTrain(b, a), rail: true });
  put('boarding_house', BOARDING_HOUSE.x, BOARDING_HOUSE.z, { y: BOARDING_HOUSE.y });
  const door = MODELS.boarding_house.anchors.door[0];
  const boardingHouse = node(BOARDING_HOUSE.x + door.x, BOARDING_HOUSE.z + door.z + 0.4, BOARDING_HOUSE.y);
  const toBunks = track(boardingHouse, [{ x: BOARDING_HOUSE.x + 9, z: BOARDING_HOUSE.z + 6.5 }], BOARDING_HOUSE.y, 2);
  link(toBunks.at(-1)!, toMine);

  // The sky rays count as the walk that people could have made in that time, like the trains.
  const fly = (line: RayLine, home: number, far: number) => { const cost = (flightTo(line, RAY_STOPS[line][0]) + roundOn(line) / raysOn(line) / 2) * 2.2; for (const [a, b] of [[home, far], [far, home]]) nodes[a].links.push({ to: b, cost, rail: true }); };
  const roost = node((RAY_WAITING.roost.x0 + RAY_WAITING.roost.x1) / 2 - 6, RAY_WAITING.roost.z1 + 0.4);
  link(toRoost, roost);
  const perches = buildPerches({ put, node });
  const { forsnow, forred, fordunes } = perches;
  // The three on the ray meadow share a path along its east side.
  spur(perches.snow); spur(perches.red); spur(perches.dunes); spur(fordunes);
  for (const [from, to] of [[fordunes, forred], [forred, forsnow]]) { const a = nodes[from], b = nodes[to], x = a.x + 34; link(footpath(from, [[x, a.z - 4], [x, (a.z + b.z) / 2], [x, b.z + 4]]).at(-1)!, to); tracks.push({ points: [{ x, y: a.y, z: b.z + 4 }, { x: b.x, y: b.y, z: b.z }], width: 2.4 }); }
  for (const [line, home] of [['snow', forsnow], ['red', forred], ['dunes', fordunes]] as const) fly(line, home, perches[line]);

  // A green among the houses in the north, with a footpath over it from street to street.
  const green = { x: 28, z: -46.5 };
  put('fountain', green.x, green.z);
  for (const a of [0.5, 2.1, 3.9, 5.4]) put('bench', green.x + Math.sin(a) * 4.4, green.z + Math.cos(a) * 4.4, { yaw: a + Math.PI });
  link(track(streetAt(8, -37), [{ x: 14.5, z: -36.4 }, { x: 22, z: -40.4 }, { x: 30, z: -40.6 }, { x: 32.4, z: -33 }, { x: 31.4, z: -25 }], 0, 2).at(-1)!, streetAt(31, -21));

  const lap = buildTrack({ put, node, link, streetAt, nodes, placements, tracks, spots: spots.track });

  // Everybody has said where they join the streets, so now those can be linked up. Bends get points in between, to follow them closely.
  STREETS.forEach(({ line }, i) => {
    const row = stops[i].sort((a, b) => a.s - b.s);
    row.slice(1).forEach((to, k) => {
      const from = row[k], pieces = Math.ceil((to.s - from.s) / 7);
      let last = from.n;
      for (let n = 1; n < pieces; n++) {
        const p = line.at(from.s + ((to.s - from.s) * n) / pieces), next = node(p.x, p.z, 0, true);
        link(last, next);
        last = next;
      }
      link(last, to.n);
    });
  });
  // The same out in the country, where a point every now and then will do as long as the road runs straight.
  ROADS.forEach(({ line }, i) => {
    const row = lanes[i].sort((a, b) => a.s - b.s);
    row.slice(1).forEach((to, k) => {
      const from = row[k];
      let last = from.n, at = from.s;
      while (at < to.s) {
        let next = Math.min(to.s, at + 6);
        for (const a = line.at(at); next < to.s && next - at < 42; next += 6) {
          const b = line.at(next + 6), strays = [0.25, 0.5, 0.75].some((t) => { const p = line.at(at + (next + 6 - at) * t); return fromLine(p, a, b) > 0.45 || Math.abs(p.y - a.y - (b.y - a.y) * t) > 0.12; });
          if (strays) break;
        }
        if (next >= to.s - 2) break;
        const p = line.at(next), n = node(p.x, p.z, p.y);
        link(last, n);
        [last, at] = [n, next];
      }
      link(last, to.n);
    });
  });
  pastDoors.sort((a, b) => nodes[a].x - nodes[b].x);
  pastDoors.slice(1).forEach((n, i) => link(pastDoors[i], n));

  plantGreenery({ r, put, nodes, homes, tracks });
  buildCheeseMountain(placements);
  for (const { line: { points } } of ROADS) tracks.push({ points, width: ROADSIDE * 2 });

  // Where magic creatures live, before the hills get their trees.
  const glades: Glade[] = [], wild = { put, node, link, tracks, spots, nodes, trees, placements, glades };
  buildWildCorners(wild);
  buildHomes(wild, spots.square[0].node);
  const landmarks = buildLandmarks({ placements, tracks, glades });
  buildCoastline({ placements, tracks, glades });

  buildCanyon({ put });
  // The bridge starts from the beach.
  const { from } = BRIDGES.gladiator, near = [...sand].sort((a, b) => Math.hypot(nodes[a].x - from.x, nodes[a].z - from.z) - Math.hypot(nodes[b].x - from.x, nodes[b].z - from.z)).slice(0, 2);
  buildBridges(wild, near);
  // Nobody plants a tree under the express where its track is low.
  const lines = Object.values(LINES_TO), inTheWay = ({ model, x, z }: Placement) => model.startsWith('tree') && Math.hypot(x, z) > 160 && lines.some((l) => l.nearest(x, z, 4.5));
  for (let i = placements.length - 1; i >= 0; i--) if (inTheWay(placements[i])) placements.splice(i, 1);
  const lake = buildLaughGlades(wild);
  fly('laugh', roost, lake);

  return { placements, nodes, spots, camp, extra, trees, stops: { ...stations, ...perches, roost, lake }, homes, villageHomes, boardingHouse, lap, guestHouse, tracks, glades, landmarks, blockers: [...[...placements, ...STANDING, ...PIECES].flatMap(toBlocker), ...poolBlockers(), ...treeBlockers(trees, (id) => MODELS[id]), ...stadiumBlockers(), ...ringBlockers(), ...isleBlockers(),
    ...trackBlockers(),
    // The platform of the express with its roof, which people walk under.
    { x0: HALT.x0, x1: HALT.x1, z0: HALT.z0 - 0.3, z1: 34, from: STATION.y - 1.6, h: STATION.y + 4 }] };
}

const LIGHT = sheet('lighthouse');

/** Gardens between the houses, lamps along the streets, and trees out in the meadows, thicker towards the forest. */
function plantGreenery({ r, put, nodes, homes, tracks }: { r: Rng; put: (model: ModelId, x: number, z: number, more?: Partial<Placement>) => void; nodes: PathNode[]; homes: number[]; tracks: Track[] }) {
  const taken: { x: number; z: number; room: number }[] = [];
  const paths = [...tracks.map((t) => t.points), ...homes.map((h) => [nodes[h], nodes[nodes[h].links[0].to]])];
  const isFree = (x: number, z: number, room: number) => {
    if (onStreet(x, z, PAVEMENT_WIDTH + room) || isReserved(x, z, room) || RAIL.nearest(x, z, 2.8 + room) || trackAt(x, z, VERGE + room) || BULL_LANE.nearest(x, z, 4.4 + room) || nearBullring(x, z, room + 1) || onPlatform(x, z, 1.5 + room)) return false;
    // The square with the hall behind it, the dojo and its yard, and the bus stop.
    if ((Math.abs(x) < 20.4 && z > -17 && z < 26) || (Math.abs(x - 36) < 9.8 && z > 1 && z < 26) || (Math.abs(x - 9) < 4 && z > 26 && z < 34)) return false;
    for (const [, model, hx, hz, yaw] of HOUSES) {
      const dx = x - hx, dz = z - hz;
      if (Math.abs(dx) + Math.abs(dz) > 14) continue;
      const { w, d } = MODELS[model];
      if (Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < w / 2 + room && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < d / 2 + room) return false;
    }
    if (paths.some((points) => points.some((p, i) => i > 0 && Math.abs(p.x - x) + Math.abs(p.z - z) < 40 && fromLine({ x, z }, points[i - 1], p) < 1.3 + room))) return false;
    return !taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.room + room);
  };
  const plant = (model: ModelId, x: number, z: number, room: number, scale = 1) => {
    if (!isFree(x, z, room)) return false;
    taken.push({ x, z, room });
    put(model, x, z, { y: z > 28 ? 0 : groundHeight(x, z) + 0.05, yaw: r() * Math.PI * 2, scale });
    return true;
  };
  const tree = (x: number, z: number, scale: number) => !underLift(x, z, scale, 0) && plant(r() < 0.55 ? 'tree_pine' : 'tree_oak', x, z, 1.5 * scale, scale);

  // Under the platform of the express and beside its track.
  const onBusLane = (x: number, z: number, room: number) => x > HALT.x0 - HALT.stairs - 1 - room && x < HALT.x1 + HALT.stairs + 1 + room && z > HALT.z0 - 0.3 - room && z < 34 + room;
  for (let x = HALT.x0 - HALT.stairs; x < HALT.x1 + HALT.stairs + 1; x += 2) for (const z of [29.2, 32]) taken.push({ x, z, room: 1.6 });

  // Lamps on alternate sides of the streets.
  let side = 1;
  for (const { line, to } of STREETS) {
    if (to === 'sand' || to === 'pier') continue;
    for (let s = 7; s < line.length - 5; s += 14) {
      const p = line.at(s);
      side = -side;
      const x = p.x + Math.cos(p.heading) * side * 4.3, z = p.z - Math.sin(p.heading) * side * 4.3;
      if (onStreet(x, z, 1.6) || onBusLane(x, z, 0.4) || onPlot(x, z, 0.6) || inSquare(x, z) || onPlatform(x, z, 0.5) || homes.some((h) => Math.hypot(nodes[h].x - x, nodes[h].z - z) < 1.8) || tracks.some((t) => Math.hypot(t.points[0].x - x, t.points[0].z - z) < 6)) continue;
      put('street_lamp', x, z);
      taken.push({ x, z, room: 0.4 });
    }
  }
  // Landmarks at the edges of the map, to see from afar.
  for (const [model, x, z, yaw] of [['windmill', -96, -44, 0.9], ['lighthouse', LIGHT.x(193), LIGHT.z(49.5), -2.4]] as const) {
    put(model, x, z, { y: groundHeight(x, z) + 0.05, yaw });
    taken.push({ x, z, room: 6 });
  }
  // The bulls' field, with a fence all round, hay for the winter and a tree beside it.
  {
    const { x, z, w, d } = PASTURE, across = w / 8, deep = d / 7;
    const stand = (model: ModelId, px: number, pz: number, yaw: number, scale: number) => put(model, px, pz, { y: groundHeight(px, pz) + 0.05, yaw, scale });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) stand('fence', x - w / 2 + (i + 0.5) * across, z + side * (d / 2), 0, across / 2);
      for (let i = 0; i < 7; i++) stand('fence', x + side * (w / 2), z - d / 2 + (i + 0.5) * deep, Math.PI / 2, deep / 2);
    }
    for (const [px, pz] of [[-8.6, -7.6], [-7.2, -7.9], [-8.5, -6.2]]) stand('hay', x + px, z + pz, px, 1);
    stand('tree_oak', x - 12, z + 5.5, 1, 1);
    stand('barrel', x + 8.6, z + 7.6, 0, 1);
    for (const px of [-6, 0, 6]) taken.push({ x: x + px, z, room: 10 });
  }
  // Out past the houses there is grass and trees, on this side there are gardens.
  for (let i = 0; i < 4200; i++) {
    const x = -100 + r() * 200, z = -78 + r() * 104;
    if (!nearestStreet(x, z, 15)) continue;
    const what = r();
    if (what < 0.3) tree(x, z, 0.75 + r() * 0.35);
    else if (what < 0.42) plant(pick(r, ['hay', 'barrel', 'crate', 'log_pile', 'stump', 'rock'] as const), x, z, 0.9);
    else plant(pick(r, ['bush', 'bush', 'flowers', 'flowers', 'planter', 'grass_tuft'] as const), x, z, 0.7);
  }
  // Between the shore street and the beach.
  for (let i = 0; i < 170; i++) {
    const x = -92 + r() * 184, z = 29.6 + r() * 12;
    if (CROSSINGS.some((c) => Math.abs(c - x) < 4.8)) continue;
    if (r() < 0.45) tree(x, z, 0.8 + r() * 0.4);
    else plant(pick(r, ['bush', 'flowers', 'grass_tuft', 'grass_tuft', 'rock', 'stump'] as const), x, z, 0.7);
  }
  const { forest } = PLOTS;
  for (let i = 0; i < 2600; i++) {
    const x = -150 + r() * 270, z = -165 + r() * 200;
    // Thick round the forest, in clumps elsewhere.
    const far = Math.hypot(Math.max(0, Math.abs(x - forest.x) - forest.w / 2), Math.max(0, Math.abs(z - forest.z) - forest.d / 2));
    const thick = Math.max(0.95 * (1 - far / 26), noise(x * 1.7, z * 1.7) > 0.15 ? 0.4 : 0.02);
    if (r() > thick || nearestStreet(x, z, 13) || steepAt(x, z) > 0.7) continue;
    tree(x, z, 0.9 + r() * 0.8);
  }
}

const steepAt = (x: number, z: number) => Math.hypot(groundHeight(x + 1, z) - groundHeight(x - 1, z), groundHeight(x, z + 1) - groundHeight(x, z - 1)) / 2;

/** What is solid of the models that have a way through them, or of which the model's own box would hide too much. */
const HOLLOW: Partial<Record<ModelId, { x: number; z: number; w: number; d: number; h: number; from?: number }[]>> = {
  cheese_gate: [...[-18, 18].map((x) => ({ x, z: 0, w: 9, d: 9, h: 30 })), { x: 0, z: 0, w: 30, d: 6, h: 18, from: 8 }],
  cheese_span: [...[-18.6, 18.6].map((x) => ({ x, z: 0, w: 6, d: 6.4, h: 15 })), { x: 0, z: 0, w: 38, d: 6.4, h: 20.5, from: 11 }],
  // The rows in front, and the high rind behind them.
  cheese_stand: [{ x: 0, z: -4, w: 5, d: 7, h: 4.6 }, { x: 0, z: -10.5, w: 7, d: 7, h: 9 }],
  cheese_benches: [{ x: 0, z: -2.4, w: 8, d: 6, h: 4.4 }],
  mousetrap: [{ x: 0, z: -2.5, w: 17.4, d: 6, h: 12 }, { x: 0, z: -8, w: 17.4, d: 7, h: 25.5, from: 9 }],
};

const LAMPS = new Set(['street_lamp', 'note_lamp', 'cheese_lamp', 'orb_lamp', 'ice_lamp']);

/** A box that is part of a model: the middle of it from the middle of the model, its size, its top and its underside. It turns and grows with the model. */
export function turned(p: Placement, px: number, pz: number, width: number, depth: number, top: number, under?: number): Blocker {
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), k = p.scale, w = width * k, d = depth * k;
  const x = p.x + (px * cos + pz * sin) * k, z = p.z + (pz * cos - px * sin) * k, rx = (Math.abs(w * cos) + Math.abs(d * sin)) / 2, rz = (Math.abs(w * sin) + Math.abs(d * cos)) / 2;
  return { x0: x - rx, x1: x + rx, z0: z - rz, z1: z + rz, h: p.y + top * k, ...(under !== undefined && { from: p.y + under * k }), ...(Math.abs(sin * cos) > 0.02 && { askew: { x, z, sin, cos, w, d } }) };
}

function toBlocker(p: Placement): Blocker[] {
  if (p.model.startsWith('titan_') || p.model.startsWith('pit_stand')) return pitBlockers(p);
  const m = MODELS[p.model as ModelId];
  const boxes = (m as ModelInfo).boxes ?? SOLIDS[p.model as ModelId];
  if (boxes) return boxes.map(([x0, x1, y0, y1, z0, z1]) => turned(p, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y1, y0 > 0 ? y0 : undefined));
  const ring = (r: number, h: number) => ({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r, h: p.y + h });
  // Miners stand close to all sides of the front, so only its middle counts.
  if (p.model === 'ore_rock') return [ring(0.95, 1.5)];
  if (p.model === 'fountain') {
    // Low basin, slim column.
    return [ring(m.w * 0.42, 1), ring(0.7, m.h)];
  }
  // Somebody close to a round thing on the paintball field would otherwise be inside a corner of its box, and hidden from all sides.
  const round = roundOf(p.model);
  if (round) return [ring(round.r * 0.78, round.h)];
  // Only the two stacks of a fort and the bridge between them hide anybody, not its mast.
  if (p.model === 'fort') return [{ ...ring(Math.abs(Math.cos(p.yaw)) * m.w / 2 + 0.4, 3.4), z0: p.z - Math.abs(Math.sin(p.yaw)) * m.w / 2 - 0.4, z1: p.z + Math.abs(Math.sin(p.yaw)) * m.w / 2 + 0.4, askew: { x: p.x, z: p.z, sin: Math.sin(p.yaw), cos: Math.cos(p.yaw), w: m.w + 0.2, d: 1.7 } }];
  // The way in is open below the arch.
  if (p.model === 'works_gate') return [
    ...[-1, 1].map((k) => ({ x0: p.x + k * 10.7 - 6, x1: p.x + k * 10.7 + 6, z0: p.z - m.d / 2, z1: p.z + m.d / 2, h: p.y + 12 })),
    { x0: p.x - m.w / 2, x1: p.x + m.w / 2, z0: p.z - m.d / 2, z1: p.z + m.d / 2, from: p.y + 7, h: p.y + m.h },
  ];
  // The hall, the tin on its roof, and the paint in front.
  if (p.model === 'works_tin') return [
    { x0: p.x - 13.5, x1: p.x + 13.5, z0: p.z - 20, z1: p.z + 0.5, h: p.y + 15 },
    { x0: p.x - 10, x1: p.x + 10, z0: p.z - 19, z1: p.z + 10.5, from: p.y + 14, h: p.y + m.h },
    { x0: p.x - 11, x1: p.x + 11, z0: p.z, z1: p.z + 14, h: p.y + 18 },
  ];
  // The front of the kitchen is open, so just its back wall blocks the view.
  if (p.model === 'kitchen') return [{ x0: p.x - m.w / 2, x1: p.x + m.w / 2, z0: p.z - m.d / 2, z1: p.z - 2.4, h: p.y + 5.5 }];
  // So does that of a clinic, whichever way it faces, and its roof.
  if (p.model === 'clinic') {
    const sin = Math.round(Math.sin(p.yaw)), cos = Math.round(Math.cos(p.yaw));
    /** All of its width, from so far behind its middle to so far in front of it. */
    const slab = (back: number, front: number, more: { h: number; from?: number }): Blocker => {
      const xs = [-m.w / 2, m.w / 2].flatMap((x) => [back, front].map((z) => p.x + x * cos + z * sin)), zs = [-m.w / 2, m.w / 2].flatMap((x) => [back, front].map((z) => p.z - x * sin + z * cos));
      return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), ...more };
    };
    return [slab(-m.d / 2, -m.d / 2 + 0.6, { h: p.y + 4.7 }), slab(-m.d / 2, m.d / 2, { h: p.y + 4.7, from: p.y + 3.1 })];
  }
  // The forge is open in front as well. Its roof hides whoever is under it from above.
  if (p.model === 'forge') return [
    { x0: p.x - m.w / 2, x1: p.x + m.w / 2, z0: p.z - m.d / 2, z1: p.z - 1, h: p.y + 7.2 },
    { x0: p.x - m.w / 2, x1: p.x + m.w / 2, z0: p.z - 1, z1: p.z + 3, from: p.y + 3.2, h: p.y + 6 },
  ];
  // Under the horn there is room for a camera, and the shell is a wall that leans over.
  if (p.model === 'gramophone_horn') return [[2.5, 18, -2, 2], [15, 38, -5, 21]].map(([r, h, z0, z1], i) => ({ x0: p.x - r, x1: p.x + r, z0: p.z + z0, z1: p.z + z1, from: p.y + i * 11, h: p.y + h }));
  if (p.model === 'gramophone_shell') return [{ x0: p.x - 46, x1: p.x + 46, z0: p.z - 59, z1: p.z - 50, h: p.y + 38 }];
  if (p.model === 'gramophone_case') return [{ x0: p.x - CASE.half, x1: p.x + CASE.half, z0: p.z + CASE.back, z1: p.z + CASE.front, h: p.y + CASE.top - 0.2 }];
  if (p.model === 'monument') {
    const box = (r: number, h: number) => ({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r, h: p.y + h });
    return [box(4.6, 1.1), box(2.7, 4.6), box(1.5, 11), box(1.9, m.h)];
  }
  // Cheese Mountain has things to walk under and stands to sit in. Each part is given from the middle of the model: to its side, to its front, and how large it is.
  const hollow = HOLLOW[p.model as ModelId];
  if (hollow) return hollow.map(({ x, z, w, d, h, from }) => turned(p, x, z, w, d, h, from));
  // Anybody can be seen past a lamp, unless it stands right in front of the lens.
  if (LAMPS.has(p.model)) return [{ ...turned(p, 0, 0, 1.6, 1.6, m.h), open: true }];
  if (p.model === 'tree_palm') return [turned(p, 0, 0, 0.5, 0.5, 3), turned(p, 0, 0, 2.2, 2.2, m.h, 3)];
  // People walk under a banner, but a camera can't see through one.
  if (!m.solid && p.model !== 'banner') return [];
  // Only the roof of a platform hides anything, and people wait under it.
  if (p.model === 'platform') return [turned(p, 0, -0.55, 17, 2.7, m.h, 2.95)];
  const { d } = m;
  const sideways = Math.abs(Math.sin(p.yaw)) > 0.8;
  const [w, dd] = (sideways ? [d, m.w] : [m.w, d]).map((size) => size * p.scale + 0.6);
  if (p.model === 'market_stall') {
    // The sellers can be seen between the counter and the awning.
    return [turned(p, 0, 0.45, 2.7, 1.1, 1), turned(p, 0, 0, m.w + 0.6, d + 0.6, m.h, 1.9)];
  }
  const h = p.y + m.h * p.scale, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
  if (p.model.startsWith('tree_') || Math.abs(sin * cos) < 0.02) return [{ x0: p.x - w / 2, x1: p.x + w / 2, z0: p.z - dd / 2, z1: p.z + dd / 2, h }];
  const [aw, ad] = [m.w, d].map((size) => size * p.scale + 0.6), rx = (Math.abs(aw * cos) + Math.abs(ad * sin)) / 2, rz = (Math.abs(aw * sin) + Math.abs(ad * cos)) / 2;
  return [{ x0: p.x - rx, x1: p.x + rx, z0: p.z - rz, z1: p.z + rz, h, askew: { x: p.x, z: p.z, sin, cos, w: aw, d: ad } }];
}

/** Is the straight line between two points free of buildings, trees and stalls? */
export function clearView(blockers: Blocker[], a: Vec3, b: Vec3): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  // Nearly everything in town is nowhere near the line. A hair wider, so that rounding never decides here.
  const x0 = Math.min(a.x, b.x) - 1e-6, x1 = Math.max(a.x, b.x) + 1e-6, z0 = Math.min(a.z, b.z) - 1e-6, z1 = Math.max(a.z, b.z) + 1e-6;
  for (const k of blockers) {
    if (k.open || k.x0 > x1 || k.x1 < x0 || k.z0 > z1 || k.z1 < z0) continue;
    let t0 = 0, t1 = 1;
    const cut = (o: number, d: number, lo: number, hi: number) => {
      if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
      const p = (lo - o) / d, q = (hi - o) / d;
      t0 = Math.max(t0, Math.min(p, q));
      t1 = Math.min(t1, Math.max(p, q));
      return t0 <= t1;
    };
    if (!(cut(a.x, dx, k.x0, k.x1) && cut(a.z, dz, k.z0, k.z1) && cut(a.y, dy, k.from ?? -1, k.h))) continue;
    const { askew: q } = k;
    if (!q) return false;
    // The same line again, as seen from the box.
    const x = a.x - q.x, z = a.z - q.z;
    if (cut(x * q.cos - z * q.sin, dx * q.cos - dz * q.sin, -q.w / 2, q.w / 2) && cut(x * q.sin + z * q.cos, dx * q.sin + dz * q.cos, -q.d / 2, q.d / 2)) return false;
  }
  return true;
}
