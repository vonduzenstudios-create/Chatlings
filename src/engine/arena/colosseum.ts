import type { Placement } from '../../shared';
import { COLOSSEUM } from '../../models/catalogue';
import { arcSeats, type Seat } from '../sim/seats';
import type { Blocker } from '../sim/world';
import type { Bulk } from './island';

/**
 * The colosseum in the middle of the arena island. Every battle is fought on its floor, which is cut into four landscapes by
 * two roads: the Sands, the Wilds, the Frost and the Ashes. No three.js in here: the battle, the cameras and the pictures
 * share this plan. Angles are as everywhere: 0 is +z, which is south, and a quarter turn is +x.
 */

const { bays: BAYS, lower, upper, terrace, facade, wall, origin } = COLOSSEUM;
const ARC = (Math.PI * 2) / BAYS;
/** The floor is level, this high, and so is the ground that the ring stands on, out to `level` metres. */
export const FLOOR = { y: 1.6, r: COLOSSEUM.floor, level: 152 };
/** Half the width of the roads, and the size of the paved circle where they cross. */
export const ROAD = 4.2, PLAZA = 13;
/** The way from the mooring mast to the north gate. */
export const AVENUE = { from: 262, half: 5 };

export type Land = 'sands' | 'wilds' | 'frost' | 'ashes';
export const LANDS: readonly Land[] = ['wilds', 'sands', 'frost', 'ashes'];
/** The landscape at a place, given in metres from the middle. The roads belong to the one beside them. */
export const landAt = (dx: number, dz: number): Land => (dz > 0 ? (dx > 0 ? 'wilds' : 'ashes') : dx > 0 ? 'sands' : 'frost');

export type Bay = 'gate' | 'ruin' | 'whole';
/** The north side, which the town sees, is whole. In the south it has lost its top, and the sea shows. */
export function bayAt(i: number): Bay {
  if (i % (BAYS / 4) === 0) return 'gate';
  return (i >= 3 && i <= 10) || (i >= 41 && i <= 45) ? 'ruin' : 'whole';
}

/** How high the stands and their people are, this far from the middle. Above the floor. */
export function bowlAt(d: number): number {
  if (d < wall.r - 0.8 || d > facade.r + 3) return 0;
  const people = 2.2;
  if (d < lower.r) return wall.h + 0.6;
  if (d < upper.r - 0.8) return Math.min(lower.rows, Math.ceil((d - lower.r) / lower.deep) + 1) * lower.rise + lower.y + people;
  if (d < COLOSSEUM.colonnade.r - 13) return upper.y + 4 + people;
  // The sails, the colonnade and the facade.
  return facade.h + 1;
}
/** The nearest to the middle that something this high above the floor would touch it. */
const EDGES = [wall.r - 0.8, lower.r, ...Array.from({ length: lower.rows }, (_, i) => lower.r + i * lower.deep + 0.01), upper.r - 0.79, COLOSSEUM.colonnade.r - 12.99];
export function bowlEdge(up: number): number {
  for (const d of EDGES) if (bowlAt(d) > up) return d;
  return Infinity;
}

/** Where a camera sees the floor from the last row of the lower stands: how far from the middle, and how high above the floor. */
export const seatsTop = { d: upper.r - 1.4, up: bowlAt(upper.r - 1.4) + 0.65 };

/** The ring, what guards it and what lines the avenue, for a middle at x, z. */
export function buildColosseum(x: number, z: number, groundAt: (x: number, z: number) => number) {
  const placements: Placement[] = [], blockers: Blocker[] = [], bulky: Bulk[] = [];
  const at = (a: number, d: number) => ({ x: x + Math.sin(a) * d, z: z + Math.cos(a) * d });
  const y = FLOOR.y;
  /** A box that faces the middle, between two distances from it. */
  const block = (a: number, near: number, far: number, wide: number, h: number) => {
    const d = far - near, mid = at(a, (near + far) / 2), sin = Math.sin(a), cos = Math.cos(a);
    const rx = (Math.abs(wide * cos) + Math.abs(d * sin)) / 2, rz = (Math.abs(wide * sin) + Math.abs(d * cos)) / 2;
    blockers.push({ x0: mid.x - rx, x1: mid.x + rx, z0: mid.z - rz, z1: mid.z + rz, h, askew: { ...mid, sin, cos, w: wide, d } });
  };
  for (let i = 0; i < BAYS; i++) {
    const a = i * ARC, kind = bayAt(i);
    placements.push({ model: kind === 'gate' ? 'colosseum_gate' : kind === 'ruin' ? 'colosseum_ruin' : 'colosseum_bay', ...at(a, origin), y, yaw: a + Math.PI, scale: 1, seed: i });
    block(a, wall.r, upper.r, ARC * upper.r, y + lower.y + lower.rise * lower.rows * 0.6);
    block(a, upper.r, COLOSSEUM.colonnade.r - 1, ARC * upper.r, y + terrace);
    block(a, COLOSSEUM.colonnade.r - 1, facade.r + 1, ARC * facade.r, y + (kind === 'ruin' ? 30 : facade.h));
  }
  const giant = (px: number, pz: number, yaw: number) => {
    placements.push({ model: 'colossus', x: px, y: groundAt(px, pz), z: pz, yaw, scale: 1, seed: 1 });
    bulky.push({ x: px, z: pz, r: 13, top: y + 57, low: false });
    blockers.push({ x0: px - 10, x1: px + 10, z0: pz - 9, z1: pz + 9, h: y + 52 });
  };
  // Two look out to the town, and two look in over the broken wall.
  for (const k of [-1, 1]) giant(x + k * 33, z - 162, Math.PI);
  for (const i of [6.5, 43]) { const p = at(i * ARC, 164); giant(p.x, p.z, i * ARC + Math.PI); }
  for (let px = AVENUE.from + 8; px < z - 158; px += 11) for (const k of [-1, 1]) {
    const statue = Math.round((px - AVENUE.from - 8) / 11) % 2 === 1, sx = x + k * (AVENUE.half + 2.6);
    placements.push({ model: statue ? 'champion_statue' : 'fire_bowl', x: sx, y: groundAt(sx, px), z: px, yaw: -k * Math.PI / 2, scale: statue ? 1.5 : 1, seed: 1 });
    bulky.push({ x: sx, z: px, r: 1.6, top: y + 9, low: false });
  }
  return { placements, blockers, bulky };
}

/** Where the spectators sit: a stand for each quarter of the ring, behind the landscape of the same number in LANDS. */
export function seatsAt(x: number, z: number): Seat[][] {
  const quarter = Math.PI / 2, order: Land[] = ['wilds', 'sands', 'frost', 'ashes'];
  return LANDS.map((land) => {
    const from = order.indexOf(land) * quarter;
    const rows = { x, z, apart: 1 };
    return [
      // A gate takes up a whole bay, half of it on each side of the quarter.
      ...arcSeats({ ...rows, ...lower, r: lower.r + 0.75, y: FLOOR.y + lower.y, from: from + ARC * 0.56, to: from + quarter - ARC * 0.56 }),
      ...arcSeats({ ...rows, ...upper, r: upper.r + 0.75, y: FLOOR.y + upper.y, from, to: from + quarter }),
    ];
  });
}
