import { MODELS, type ModelId } from '../../../models/catalogue';
import type { PlaceId, Placement } from '../../../shared';
import type { House } from '../houses';
import type { Rng } from '../rng';
import { ALLEY_X, arcadePieces, around, BANK, beside, COLUMNS, facingIn, FOUNTAIN, GATE_AT, HALL, inSquare, MARKET, MASTS, RADIUS, SIDE_FOUNTAINS, SQUARE, TAVERN, turn, WAYS } from '../square';
import type { Corner } from '../streets';
import type { PathNode, Spot } from '../world';

/**
 * The town square, a circle all the way round. The town hall looks down on it from the north, between the tavern and the bank, with
 * the guild houses on either side, and arcades close it in the south. The monument is in the middle. There is a market in front of each
 * of the arcades, and three wide ways lead out: to the sea, through gardens and between two columns, and to the streets in the east and the west.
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

/** The paving of the ways out is a little lower than the square. */
export const WAY_Y = 0.05;
/** How high a seat is for someone sitting with their feet on the ground. */
export const SEAT = 0.45;
/** How far the path along the houses is from the middle of the square, and the flower beds and the benches in front of them. */
const PROMENADE = RADIUS - 2.8, BED = RADIUS - 6.8, BENCH = RADIUS - 8.4;
/** Flower beds along the promenade in the north, and the ways through between them. Degrees from the way to the sea. */
const BEDS = [106, 119.5, 133, 146.5].map(turn), THROUGH = [112.8, 139.8].map(turn), BED_LAMPS = [99.5, 126.3, 153].map(turn);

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
  /** Seats of a bench or table, as places to sit. */
  const seats = (model: 'bench' | 'parasol_table', x: number, z: number, yaw: number, at: number, place: PlaceId) => {
    put(model, x, z, { y, yaw });
    for (const s of MODELS[model].anchors.seat) spots[place].push({
      x: x + s.x * Math.cos(yaw) + s.z * Math.sin(yaw), z: z - s.x * Math.sin(yaw) + s.z * Math.cos(yaw), y: y + s.y - SEAT,
      node: at, heading: model === 'bench' ? yaw : Math.atan2(-s.x, -s.z) + yaw, place, sit: true,
    });
  };

  // --- Paths --------------------------------------------------------------------------------
  const circle = (at: Point, distance: number, count: number) => {
    const ring = Array.from({ length: count }, (_, i) => { const p = round(at, (i / count) * Math.PI * 2, distance); return pave(p.x, p.z); });
    ring.forEach((n, i) => link(n, ring[(i + 1) % count]));
    return ring;
  };
  const on = (angle: number, distance: number) => { const p = around(angle, distance); return pave(p.x, p.z); };
  // One round the water, and one further out.
  const ring = circle(FOUNTAIN, FOUNTAIN.r + 3.6, 16), outer = circle(FOUNTAIN, FOUNTAIN.r + 10.4, 16);
  for (let i = 0; i < 16; i += 2) link(ring[i], outer[i]);
  // Past the town hall, and through the alleys beside it to the street in the north.
  const front = HALL.z + 10.2, across = [-ALLEY_X, 0, ALLEY_X].map((x) => pave(x, front));
  chain(across);
  link(across[1], outer[8]);
  /** In front of the tavern and of the bank. */
  const steps = [TAVERN, BANK].map((at) => { const p = beside(at, 0, 6.2); return pave(p.x, p.z); });
  link(steps[0], across[0]);
  link(steps[1], across[2]);
  for (const side of [-1, 1] as const) {
    const x = side * ALLEY_X, alley = node(x, HALL.z - 7.6);
    link(across[1 + side], alley);
    link(alley, streetAt(x, HALL.z - 10.4));
  }
  const seaward = [pave(0, SQUARE.z1 - 2.8), node(0, 14.6, WAY_Y)];
  chain([outer[0], ...seaward, corners.south]);
  const gates: Record<'clinic' | 'library' | 'yard', number> = { clinic: 0, library: 0, yard: 0 };
  for (const side of [-1, 1] as const) {
    const west = side < 0, a = (angle: number) => side * angle, ringAt = (sixteenth: number) => outer[west ? (16 - sixteenth) % 16 : sixteenth];
    // The promenade, past the doors of the guild houses, and on past the arcades. Out to the street on the way.
    const homes = guilds.filter((h) => h[2] * side > 0), angles = [...new Set(homes.map((h) => Math.abs(Math.atan2(h[2] - FOUNTAIN.x, h[3] - FOUNTAIN.z)).toFixed(5)))].map(Number).sort((p, q) => q - p);
    const past = angles.map((angle) => on(a(angle), PROMENADE));
    for (const [door] of homes) link(nearest(nodes[door], past), door);
    const way = on(a(Math.PI / 2), PROMENADE), out = side * Math.abs(west ? WAYS.west.to : WAYS.east.to);
    chain([steps[west ? 0 : 1], ...past, way]);
    chain([way, node(side * (RADIUS + 9), FOUNTAIN.z, WAY_Y), node(out, FOUNTAIN.z, WAY_Y), streetAt(out + side * 5, FOUNTAIN.z)]);
    link(way, ringAt(4));
    const gate = on(a(GATE_AT), PROMENADE), south = [72, 62].map((d) => on(a(turn(d)), PROMENADE)), by = [27, 17].map((d) => on(a(turn(d)), PROMENADE));
    chain([way, ...south]);
    chain([...by, seaward[0]]);
    // Round the small fountain on this side, and between the flower beds.
    const fountain = SIDE_FOUNTAINS[west ? 0 : 1], small = circle(fountain, fountain.r + 2, 8), to = (n: number) => nearest(nodes[n], small);
    link(to(ringAt(6)), ringAt(6));
    for (const angle of THROUGH) { const gap = on(a(angle), BED); link(gap, nearest(nodes[gap], past)); link(gap, to(gap)); }
    // The market, and the gate behind it that leads to the gardens.
    const aisle = [MARKET.from, ...MARKET.stalls, MARKET.to].map((angle) => on(a(angle), MARKET.aisle));
    chain(aisle);
    link(aisle[0], ringAt(1));
    link(aisle[0], by[0]);
    link(aisle.at(-1)!, ringAt(3));
    link(aisle.at(-1)!, south[1]);
    link(aisle[3], ringAt(2));
    const backs = [-1, 1].map((k) => MARKET.stalls.map((angle) => on(a(angle), MARKET.aisle + k * MARKET.behind)));
    chain([aisle[0], ...backs[0], aisle.at(-1)!]);
    chain([by[0], ...backs[1], south[1]]);
    link(gate, nearest(nodes[gate], backs[1]));
    const stalls = [-1, 1].flatMap((k, row) => MARKET.stalls.map((angle, i) => ({ ...around(a(angle), MARKET.aisle + k * MARKET.row), yaw: a(angle) + (k > 0 ? Math.PI : 0), front: aisle[i + 1], back: backs[row][i] })));
    stalls.forEach((s, i) => put('market_stall', s.x, s.z, { y, yaw: s.yaw, seed: (i + 1 + (west ? 10 : 0)) * 7 }));
    // Sellers behind the counter first, then helpers in front and in the gaps. One market fills up before the other.
    const row: Spot[] = [[-0.6, -1.05, 0], [0.6, -1.05, 0], [0, 1.6, Math.PI], [1.7, 0.2, 0], [1.1, 1.7, Math.PI], [-1.1, 1.7, Math.PI]].flatMap(([along, ahead, turned]) =>
      stalls.map((s) => ({ ...beside(s, along, ahead), y, node: ahead < 0 ? s.back : s.front, heading: s.yaw + turned, place: 'market' as const })));
    if (!west) spots.market.unshift(...row); else spots.market.push(...row);
    // Through the gate to the clinic and the library, or to the dojo and the kitchen, and down to the shore.
    const behind = around(a(GATE_AT), RADIUS + 9.6), garden = node(behind.x, behind.z), lane = node(side * 47.4, 14.2);
    chain([gate, garden, lane, streetAt(side * 47.4, 26)]);
    if (west) {
      const court = node(-51.4, -4.5);
      link(garden, court);
      [gates.clinic, gates.library] = [court, lane];
    } else {
      const walk = [node(54.2, 2.8), node(64.6, 2.8), node(77, 2.8)];
      chain([garden, ...walk, streetAt(83, 2.8)]);
      link(lane, walk[0]);
      gates.yard = walk[1];
    }
  }

  // --- Buildings ----------------------------------------------------------------------------
  put('town_hall', HALL.x, HALL.z, { yaw: 0 });
  const entrance = pave(0, HALL.z + 8.1);
  link(entrance, across[1]);
  const open = (model: ModelId, at: Point & { yaw: number }, step: number) => {
    put(model, at.x, at.z, { yaw: at.yaw });
    const d = doorOf(model, at.x, at.z, at.yaw), door = node(d.x, d.z);
    link(step, door);
    return door;
  };
  const tavernDoor = open('tavern', TAVERN, steps[0]), bankDoor = open('bank', BANK, steps[1]);
  for (let i = 0; i < 6; i++) spots.tavern.push({ ...beside(TAVERN, -3 + i * 1.2, 4), y, node: tavernDoor, heading: TAVERN.yaw + 0.4 - i * 0.16, place: 'tavern' });
  for (const [right, out] of [[-4.6, 8.8], [-0.6, 9.3], [3.6, 8.8]]) { const p = beside(TAVERN, right, out); seats('parasol_table', p.x, p.z, r() * 6, nearest(p), 'tavern'); }
  // One at each teller window, then a line behind them.
  for (const row of [0, 1.1]) for (const t of MODELS.bank.anchors.stand) spots.bank.push({ ...beside(BANK, t.x, t.z + row), y, node: bankDoor, heading: BANK.yaw + Math.PI, place: 'bank' });
  for (const side of [-1, 1] as const) arcadePieces(side).forEach(({ model, x, z, yaw }, i) => put(model, x, z, { y, yaw, seed: i * 5 + (side > 0 ? 2 : 0) }));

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
    const a = (angle: number) => side * angle;
    BEDS.forEach((angle, i) => {
      const bed = facingIn(a(angle), BED), bench = facingIn(a(angle), BENCH);
      put('parterre', bed.x, bed.z, { y, yaw: bed.yaw, seed: i * 3 + (side > 0 ? 1 : 0) });
      seats('bench', bench.x, bench.z, bench.yaw, nearest(bench), 'square');
    });
    for (const angle of [...BED_LAMPS, turn(80.5), turn(24)]) { const p = facingIn(a(angle), BED); put('candelabra', p.x, p.z, { y, yaw: p.yaw }); }
    // In front of the town hall, and where the ways out begin.
    for (const [x, z] of [[9.4, HALL.z + 11.4], [WAYS.sea.half + 1.4, SQUARE.z1 - 2.2]]) put('candelabra', side * x, z, { y });
    put('banner', side * 12.2, HALL.z + 9, { y });
    for (const k of [-1, 1]) put('banner', side * (RADIUS + 8.6), FOUNTAIN.z + k * (WAYS.east.half + 0.8), { y: 0, yaw: Math.PI / 2 });
    // Trees in the shade of the arcades, and along both sides of the way to the sea and the ways to the streets.
    for (const d of [19, 66.5, 72]) { const p = around(a(turn(d)), RADIUS - 6.5); put('tree_street', p.x, p.z, { y, scale: 1.15 + r() * 0.2, yaw: r() * 6 }); }
    for (const z of [10.6, 13.8]) put('tree_street', side * (WAYS.sea.half + 2.6), z, { y: 0, scale: 1.15 + r() * 0.2, yaw: r() * 6 });
    put('candelabra', side * (WAYS.sea.half + 1), 20.4, { y: 0 });
  }
  put('news_board', 8.2, HALL.z + 9.4, { y });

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
  for (let i = 0; i < 8; i++) here.push({ x: -3.5 + i, y, z: HALL.z + 11.2 - (i % 2) * 0.9, node: across[1], heading: i % 3 ? (r() - 0.5) * 2 : Math.PI, place: 'square' });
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
