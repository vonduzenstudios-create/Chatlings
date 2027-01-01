import { MODELS, type ModelId } from '../../../models/catalogue';
import type { PlaceId, Placement } from '../../../shared';
import type { House } from '../houses';
import type { Rng } from '../rng';
import { ALLEY_X, BANK, BEND, COLUMNS, FOUNTAIN, HALL, inSquare, LIBRARY, MASTS, onBend, SIDE_FOUNTAINS, SQUARE, TAVERN } from '../square';
import type { Corner } from '../streets';
import type { PathNode, Spot } from '../world';

/**
 * The town square. The town hall looks down on it from the north, between the tavern and the bank, and the guild houses
 * stand in a crescent on either side. The monument is in the middle with a small fountain left and right of it, there is a
 * market in each of the southern corners, and the way to the sea leads out between two columns.
 */

interface Point { x: number; z: number }
export interface SquareBuilder {
  r: Rng;
  nodes: PathNode[];
  spots: Record<PlaceId, Spot[]>;
  corners: Record<Corner, number>;
  /** Everything that stands in town so far. */
  placements: Placement[];
  put(model: ModelId, x: number, z: number, more?: Partial<Placement>): void;
  node(x: number, z: number, y?: number): number;
  link(a: number, b: number): void;
  /** The point in the middle of the nearest street. */
  streetAt(x: number, z: number): number;
  doorOf(model: ModelId, x: number, z: number, yaw: number, which?: number): Point;
}

/** How high a seat is for someone sitting with their feet on the ground. */
export const SEAT = 0.45;
/** How far the path along the guild houses is from the middle of the bend. */
const PROMENADE = BEND.r - 2.6;
/** The same path along the straight sides. */
const SIDE_X = BEND.x + PROMENADE;
/** The stalls of a market stand in two rows that face each other. */
const ROWS = [{ x: 37.5, face: 1, behind: 34.9 }, { x: 45, face: -1, behind: 47.6 }], AISLE = 41.25, STALLS_Z = [2.4, 5.8, 9.2, 12.6, 16];
/** Flower beds along the promenade, and the two ways through between them. */
const BEDS = [0.42, 0.7, 0.98, 1.26], THROUGH = [0.56, 1.12];

/** Would people in these two places strike up a conversation? They have to be in the same 3 m square, as in `Sim.meetings`. */
const canTalk = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z) < 2.4 && Math.floor(a.x / 3) === Math.floor(b.x / 3) && Math.floor(a.z / 3) === Math.floor(b.z / 3);

/** Builds it, and returns where the gates of the clinic and the library join it, and the way past the dojo's yard. */
export function buildSquare({ r, nodes, spots, corners, placements, put, node, link, streetAt, doorOf }: SquareBuilder, guilds: readonly House[]) {
  const { y } = SQUARE, onSquare: number[] = [];
  const pave = (x: number, z: number) => { const n = node(x, z, y); onSquare.push(n); return n; };
  const far = (n: number, p: Point) => Math.hypot(nodes[n].x - p.x, nodes[n].z - p.z);
  const nearest = (p: Point, among = onSquare) => among.reduce((a, b) => (far(b, p) < far(a, p) ? b : a));
  /** Links points one after another. */
  const chain = (row: readonly number[]) => { row.slice(1).forEach((n, i) => link(row[i], n)); return row; };
  const round = (at: Point, angle: number, distance: number) => ({ x: at.x + Math.sin(angle) * distance, z: at.z + Math.cos(angle) * distance });
  const circle = (at: Point, distance: number, count: number) => {
    const ring = Array.from({ length: count }, (_, i) => { const p = round(at, (i / count) * Math.PI * 2, distance); return pave(p.x, p.z); });
    ring.forEach((n, i) => link(n, ring[(i + 1) % count]));
    return ring;
  };
  /** Seats of a bench or table, as places to sit. */
  const seats = (model: 'bench' | 'parasol_table', x: number, z: number, yaw: number, at: number, place: PlaceId) => {
    put(model, x, z, { y, yaw });
    for (const s of MODELS[model].anchors.seat) spots[place].push({
      x: x + s.x * Math.cos(yaw) + s.z * Math.sin(yaw), z: z - s.x * Math.sin(yaw) + s.z * Math.cos(yaw), y: y + s.y - SEAT,
      node: at, heading: model === 'bench' ? yaw : Math.atan2(-s.x, -s.z) + yaw, place, sit: true,
    });
  };

  // --- Paths --------------------------------------------------------------------------------
  // One round the water, and one further out.
  const ring = circle(FOUNTAIN, FOUNTAIN.r + 3.6, 16), outer = circle(FOUNTAIN, FOUNTAIN.r + 10.4, 16);
  for (let i = 0; i < 16; i += 2) link(ring[i], outer[i]);
  // Past the town hall, and through the alleys beside it to the street in the north.
  const across = [-BEND.x, -ALLEY_X, 0, ALLEY_X, BEND.x].map((x) => pave(x, BEND.z - PROMENADE));
  chain(across);
  link(across[2], outer[8]);
  for (const side of [-1, 1] as const) {
    const x = side * ALLEY_X, alley = node(x, HALL.z - 7.6);
    link(across[2 + side], alley);
    link(alley, streetAt(x, -59.6));
  }
  const gates: Record<'clinic' | 'library' | 'yard', number> = { clinic: 0, library: 0, yard: 0 };
  for (const side of [-1, 1] as const) {
    const at = (x: number, z: number) => pave(side * x, z), [west, east] = [side < 0, side > 0];
    // The promenade, past the doors of the guild houses and down the straight side.
    const homes = guilds.filter((h) => h[2] * side > 0), turns = [...new Set(homes.map((h) => Math.atan2(BEND.z - h[3], Math.abs(h[2]) - BEND.x).toFixed(5)))].map(Number).sort((a, b) => b - a);
    const past = turns.map((turn) => { const p = onBend(side, turn, PROMENADE); return pave(p.x, p.z); });
    for (const [door] of homes) link(nearest(nodes[door], past), door);
    const down = [-10, -4.5, 2.8, 11.8, 19.2].map((z) => at(SIDE_X, z));
    chain([across[2 + side * 2], ...past, ...down]);
    // Round the small fountain on this side.
    const small = circle(SIDE_FOUNTAINS[west ? 0 : 1], SIDE_FOUNTAINS[0].r + 2, 8), to = (x: number, z: number) => nearest({ x: side * x, z }, small);
    chain([outer[east ? 4 : 12], to(34, -10)]);
    chain([to(48, -10), down[0]]);
    // Between the flower beds.
    const middle = at(30, -23.4);
    link(middle, outer[east ? 6 : 10]);
    link(middle, to(36, -15));
    for (const turn of THROUGH) { const p = onBend(side, turn, PROMENADE - 4), gap = pave(p.x, p.z); link(gap, middle); link(gap, nearest(p, past)); }
    // The market.
    const aisle = [-1, ...STALLS_Z, 19.2].map((z) => at(AISLE, z));
    chain([to(41, -3), ...aisle]);
    const shore = [[10.5, 1], [30, 2]].map(([x, k]) => { const n = at(x, 19.2); link(n, outer[east ? k : 16 - k]); return n; });
    for (const n of [...shore, aisle.at(-1)!]) link(n, streetAt(nodes[n].x, 26));
    link(shore[1], aisle.at(-1)!);
    link(aisle.at(-1)!, down[4]);
    link(aisle[0], outer[east ? 2 : 14]);
    const backs = ROWS.map(({ behind }) => STALLS_Z.map((z) => at(behind, z)));
    chain([aisle[0], ...backs[0], shore[1]]);
    chain([down[2], ...backs[1], down[4]]);
    const stalls = ROWS.flatMap(({ x, face }, row) => STALLS_Z.map((z, i) => ({ x: side * x, z, face: face * side, front: aisle[i + 1], back: backs[row][i] })));
    stalls.forEach((s, i) => put('market_stall', s.x, s.z, { y, yaw: (s.face * Math.PI) / 2, seed: (i + 1 + (west ? 10 : 0)) * 7 }));
    // Sellers behind the counter first, then helpers in front and in the gaps. One market fills up before the other.
    const row: Spot[] = [[-0.6, -1.05, 0], [0.6, -1.05, 0], [0, 1.6, Math.PI], [1.7, 0.2, 0], [1.1, 1.7, Math.PI], [-1.1, 1.7, Math.PI]].flatMap(([along, out, turn]) =>
      stalls.map((s) => ({ x: s.x + s.face * out, y, z: s.z + along, node: out < 0 ? s.back : s.front, heading: (s.face * Math.PI) / 2 + turn, place: 'market' as const })));
    if (east) spots.market.unshift(...row); else spots.market.push(...row);
    // Out to the next street: in the west between the clinic and the guild houses, in the east between the dojo and the kitchen.
    if (west) {
      const way = [node(-55.5, -14.2), node(-66.5, -14.2)];
      chain([down[0], ...way, streetAt(-73, -14.2)]);
      [gates.clinic, gates.library] = [down[1], down[3]];
    } else {
      const way = [node(55.5, 2.8), node(64.6, 2.8), node(77, 2.8)];
      chain([down[2], ...way, streetAt(83, 2.8)]);
      gates.yard = way[1];
    }
  }
  // To the sea, between the columns.
  const gate = pave(0, 19.2);
  chain([corners.south, gate, outer[0]]);

  // --- Buildings ----------------------------------------------------------------------------
  put('town_hall', HALL.x, HALL.z, { yaw: 0 });
  const entrance = pave(0, HALL.z + 8.1);
  link(entrance, across[2]);
  const open = (model: ModelId, { x, z }: Point) => {
    put(model, x, z);
    const at = doorOf(model, x, z, 0), door = node(at.x, at.z), step = pave(at.x, BEND.z - PROMENADE), end = across[x < 0 ? 0 : 4], alley = across[x < 0 ? 1 : 3];
    link(step, door);
    link(step, end);
    link(step, alley);
    return door;
  };
  const tavernDoor = open('tavern', TAVERN), bankDoor = open('bank', BANK);
  for (let i = 0; i < 6; i++) spots.tavern.push({ x: TAVERN.x - 3 + i * 1.2, y, z: TAVERN.z + 4, node: tavernDoor, heading: 0.4 - i * 0.16, place: 'tavern' });
  for (const [x, z] of [[-25.6, -36.4], [-21.6, -36.7], [-17.6, -36.4]]) seats('parasol_table', x, z, r() * 6, nearest({ x, z }), 'tavern');
  // One at each teller window, then a line behind them.
  for (const row of [0, 1.1]) for (const t of MODELS.bank.anchors.stand) spots.bank.push({ x: BANK.x + t.x, y, z: BANK.z + t.z + row, node: bankDoor, heading: Math.PI, place: 'bank' });

  // --- What stands on it ----------------------------------------------------------------------
  put('monument', FOUNTAIN.x, FOUNTAIN.z, { y });
  for (const { x, z } of SIDE_FOUNTAINS) put('side_fountain', x, z, { y });
  for (const angle of MASTS.angles) {
    const p = round(FOUNTAIN, angle, MASTS.r);
    put('square_lights', p.x, p.z, { y, yaw: angle + Math.PI, seed: 3 });
    // A bench on either side of its foot.
    for (const k of [-1, 1]) { const b = { x: p.x + Math.cos(angle) * k * 1.9, z: p.z - Math.sin(angle) * k * 1.9 }; seats('bench', b.x, b.z, angle + Math.PI, nearest(b), 'square'); }
  }
  COLUMNS.forEach(({ x, z }, i) => put('statue_column', x, z, { y, yaw: -Math.sign(x) * 0.5, seed: i * 2 }));
  for (const side of [-1, 1] as const) {
    BEDS.forEach((turn, i) => {
      const bed = onBend(side, turn, PROMENADE - 4), bench = onBend(side, turn, PROMENADE - 5.6);
      put('parterre', bed.x, bed.z, { y, yaw: bed.yaw, seed: i * 3 + (side > 0 ? 1 : 0) });
      seats('bench', bench.x, bench.z, bench.yaw, nearest(bench), 'square');
    });
    for (const turn of [0.28, 0.84, 1.4]) { const p = onBend(side, turn, PROMENADE - 4); put('candelabra', p.x, p.z, { y, yaw: p.yaw }); }
    for (const [x, z] of [[8.6, 20.6], [34.6, 0.2], [48.4, 0.2], [53.1, 20.9], [26.6, 20.9], [10.6, -40.6]]) put('candelabra', side * x, z, { y });
    for (const x of [17.6, 22.2, 35.4, 47, 50.4]) put('tree_street', side * x, 20.5, { y, scale: 1.15 + r() * 0.2, yaw: r() * 6 });
    for (const [x, z] of [[9.4, 20.9], [12.6, -40.9], [53.2, 1]]) put('banner', side * x, z, { y, yaw: z === 1 ? (-side * Math.PI) / 2 : 0 });
  }
  // Trees between the square and the yards in the east. In the west people build the library there.
  for (const z of [-5, -1.6, 7, 11, 15]) put('tree_street', 53, z, { y, scale: 1.15 + r() * 0.2, yaw: r() * 6 });
  for (const z of [1.4, LIBRARY.z - 9.4]) put('tree_street', -53.1, z, { y, scale: 1.2, yaw: r() * 6 });
  put('news_board', 8.2, -40.4, { y });

  // --- Places to be -------------------------------------------------------------------------
  // On the step round the water, then standing about, looking at the monument or at each other.
  const here: Spot[] = MODELS.monument.anchors.seat.map((s) => {
    const p = { x: FOUNTAIN.x + s.x, z: FOUNTAIN.z + s.z };
    return { ...p, y: y + s.y - SEAT, node: nearest(p, ring), heading: Math.atan2(s.x, s.z), place: 'square', sit: true };
  });
  for (const f of SIDE_FOUNTAINS) for (const s of MODELS.side_fountain.anchors.seat) {
    const p = { x: f.x + s.x, z: f.z + s.z };
    here.push({ ...p, y: y + s.y - SEAT, node: nearest(p), heading: Math.atan2(s.x, s.z), place: 'square', sit: true });
  }
  const things = placements.filter((p) => inSquare(p.x, p.z) && !['monument', 'side_fountain'].includes(p.model));
  for (const d of [1.7, 5.6, 8, 12.4, 15]) {
    const out = FOUNTAIN.r + d, count = Math.round((out * Math.PI * 2) / 2.35);
    for (let i = 0; i < count; i++) {
      const angle = ((i + 0.5) / count) * Math.PI * 2, p = round(FOUNTAIN, angle, out);
      // Leave room for whatever stands here.
      if (things.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1.3)) continue;
      here.push({ ...p, y, node: nearest(p), heading: angle + (r() < 0.75 ? Math.PI : 0) + (r() - 0.5) * 1.4, place: 'square' });
    }
  }
  for (let i = 0; i < 8; i++) here.push({ x: -3.5 + i, y, z: -38.6 - (i % 2) * 0.9, node: across[2], heading: i % 3 ? (r() - 0.5) * 2 : Math.PI, place: 'square' });
  // People fill the square in twos and threes, close enough to talk, a little thicker by the water.
  here.push(...spots.square.splice(0));
  const late = new Map(here.map((s) => [s, Math.hypot(s.x - FOUNTAIN.x, s.z - FOUNTAIN.z) + r() * 7]));
  const waiting = [...here].sort((a, b) => late.get(a)! - late.get(b)!), filled: Spot[] = [];
  for (let i = 0; waiting.length; i++) {
    // Each group goes to the next quarter of the square, while there is room.
    const first = waiting.find((s) => (s.x > FOUNTAIN.x ? 1 : 0) + (s.z > FOUNTAIN.z ? 2 : 0) === i % 4) ?? waiting[0];
    waiting.splice(waiting.indexOf(first), 1);
    const beside = waiting.filter((s) => canTalk(first, s)).slice(0, 2);
    filled.push(first, ...beside);
    for (const s of beside) waiting.splice(waiting.indexOf(s), 1);
  }
  spots.square.push(...filled);
  return gates;
}
