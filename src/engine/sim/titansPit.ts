/**
 * The Titans' Pit, where the tug of war is held: a floor sunk into the hills, stands cut from the rock on both long sides,
 * and at either end a stone titan that leans back with the other end of an enormous rope in its hands. No three.js in here.
 *
 * Everything is given as `along`, metres to the south of the middle, and `across`, metres to the west of it. The cameras
 * are mostly in the west, where the stands are low, and look at the high ones that go up the mountain in the east.
 */
import type { Blocker } from './world';

export const PIT = {
  x: 190, z: -34,
  /** The floor is as wide as this to either side. Its long walls are straight up to `straight`, and then they bend towards the titans. */
  half: 21, straight: 36,
  /** Where the titans stand, and how high they hold the rope. */
  titan: 54, hands: 49.7, held: 27.5,
  /** The rope hangs down to this height in the middle. */
  sags: 18,
} as const;

/** What turns something that was made with `along` as its x and `across` as its z. */
export const PIT_TURN = -Math.PI / 2;
export const pitToWorld = (along: number, across: number) => ({ x: PIT.x - across, z: PIT.z + along });
export const worldToPit = (x: number, z: number) => ({ along: z - PIT.z, across: PIT.x - x });

/** How high the rope of the titans hangs above the floor. */
export const ropeOver = (along: number) => PIT.sags + (PIT.held - PIT.sags) * (along / PIT.hands) ** 2;

// --- The stands ---------------------------------------------------------------

export interface Tier {
  rows: number; rise: number; deep: number;
  /** Where the feet of the first row are, above the floor. The wall in front of it is a little higher. */
  y: number;
  /** How high the rock behind the last row goes. */
  top: number;
}
export const HIGH: Tier = { rows: 14, rise: 0.62, deep: 0.95, y: 1.6, top: 16 };
export const LOW: Tier = { rows: 7, rise: 0.5, deep: 0.95, y: 1.3, top: 6.1 };
/** From the front of the wall to the first row of feet, and from the wall to the back of everything. */
export const FIRST = 0.95;
export const depthOf = (t: Tier) => FIRST + t.rows * t.deep + 1.9;
/** A straight piece of the stands is this wide, and one in the bend turns this far. */
export const BAY = 8, WEDGE = (13.5 * Math.PI) / 180;
export const BAYS = (PIT.straight * 2) / BAY, WEDGES = 3;

/** One piece of the stands. `end` is -1 or 1 in the bends, and `turn` how far round it is from the straight part. */
export interface StandPiece { tier: 'high' | 'low'; end: -1 | 0 | 1; turn: number; along: number; across: number; yaw: number }

export const STAND_PIECES: StandPiece[] = (['high', 'low'] as const).flatMap((tier) => {
  // The high ones are in the east.
  const t = tier === 'high' ? HIGH : LOW, way = tier === 'high' ? -1 : 1, out = PIT.half + depthOf(t) / 2;
  const pieces: StandPiece[] = [];
  for (let i = 0; i < BAYS; i++) pieces.push({ tier, end: 0, turn: 0, along: -PIT.straight + (i + 0.5) * BAY, across: way * out, yaw: facing(0, way) });
  for (const end of [-1, 1] as const) for (let i = 0; i < WEDGES; i++) {
    const turn = (i + 0.5) * WEDGE, a = Math.sin(turn) * end, c = Math.cos(turn) * way;
    pieces.push({ tier, end, turn, along: end * PIT.straight + a * out, across: c * out, yaw: facing(a, c) });
  }
  return pieces;
});
/** The way that somebody looks who sits in this direction from the middle. */
function facing(along: number, across: number) { return Math.atan2(across, -along); }

/** How far a place is from the line down the middle that the walls go round. */
export const outOfPit = (along: number, across: number) => Math.hypot(Math.max(0, Math.abs(along) - PIT.straight), across);

// --- The ground ----------------------------------------------------------------

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** What the pit does to the land: level inside, and banked up behind the stands. `natural` is the hill that was there. */
export function pitGround(x: number, z: number, natural: number, floor: number): number {
  const { along, across } = worldToPit(x, z);
  if (Math.abs(along) > 100 || Math.abs(across) > 70) return natural;
  const east = across < 0, tier = east ? HIGH : LOW, wall = PIT.half + depthOf(tier), d = outOfPit(along, across);
  // Rock behind the rows, as high as the stands, and from there on out it meets the hill.
  const bank = (east ? 12.5 : 4.4) * (1 - smooth(46, 62, Math.abs(along)));
  const outside = Math.max(natural, bank * (1 - smooth(wall + 1, wall + 13, d)));
  // Between and behind the titans' feet the floor goes on.
  const end = Math.hypot(Math.max(0, Math.abs(across) - 15), Math.max(0, Math.abs(along) - PIT.titan - 12));
  const sides = smooth(wall - 2.5, wall + (natural > 14 ? 8 : 1), d);
  return floor + (outside - floor) * Math.min(sides, smooth(0, 13, end));
}
/** 0 on the floor and under the rows in the west, and 1 from the back of the stands on out. Whatever comes that close may not bury them. */
export function besidePit(x: number, z: number): number {
  const { along, across } = worldToPit(x, z), wall = PIT.half + depthOf(LOW);
  return Math.abs(along) > PIT.titan + 6 ? 1 : smooth(wall - 1.6, wall + 0.8, outOfPit(along, Math.max(0, across)));
}

/**
 * The chasm across the middle of the floor, between the two sides, which the losers go into. `half` is along the rope and `wide` across it, both from
 * the middle. Between its ends and the walls there is just enough room to walk past.
 */
export const CHASM = { half: 7.5, wide: 16.4, round: 3.2, deep: 9 } as const;
/** Metres from its edge: above 0 in the open air over the chasm, and below 0 on the floor. */
export function overChasm(along: number, across: number): number {
  const a = Math.abs(along) - CHASM.half + CHASM.round, c = Math.abs(across) - CHASM.wide + CHASM.round;
  return CHASM.round - Math.hypot(Math.max(0, a), Math.max(0, c)) - Math.min(0, Math.max(a, c));
}
/** How far the ground has gone down here. The sides are as good as straight. */
export function chasmDepth(x: number, z: number): number {
  const { along, across } = worldToPit(x, z);
  return CHASM.deep * Math.min(1, Math.max(0, overChasm(along, across) / 0.4));
}
/** Is this part of the land that needs small triangles, because of the steep cuts? */
export const nearPit = (x: number, z: number) => Math.abs(x - PIT.x) < 50 && Math.abs(z - PIT.z) < 82;

// --- What a camera has to stay out of ---------------------------------------------

/** Boxes round one titan, in its own frame: it faces +z. Across, up, forward, each from and to. People walk in between its legs. */
const TITAN: readonly (readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number])[] = [
  [6, 13, 0, 17, -5, 9.5], [-13, -6, 0, 17, -5, 9.5], [-9, 9, 11, 26, -17, 1], [-15, 15, 24, 38, -23, -4], [-6, 6, 37, 47, -22, -9], [-12, 12, 22, 31, -9, 4],
];

/** Boxes round a titan, or under and behind the rows of a piece of the stands, going up in steps like the rows. The rope is thin enough to look past. */
export function pitBlockers({ model, x, y, z, yaw }: { model: string; x: number; y: number; z: number; yaw: number }): Blocker[] {
  if (model === 'titan_rope') return [];
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const box = (x0: number, x1: number, z0: number, z1: number, top: number, from?: number): Blocker => {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, cx = x + mx * cos + mz * sin, cz = z - mx * sin + mz * cos;
    const rx = (Math.abs(w * cos) + Math.abs(d * sin)) / 2, rz = (Math.abs(w * sin) + Math.abs(d * cos)) / 2;
    return { x0: cx - rx, x1: cx + rx, z0: cz - rz, z1: cz + rz, h: y + top, ...(from ? { from: y + from } : {}), ...(Math.abs(sin * cos) < 0.02 ? {} : { askew: { x: cx, z: cz, sin, cos, w, d } }) };
  };
  if (model.startsWith('titan_')) return TITAN.map(([x0, x1, y0, y1, z0, z1]) => box(x0, x1, z0, z1, y1, y0));
  const tier = model.includes('high') ? HIGH : LOW, deep = depthOf(tier), face = deep / 2, STEPS = 4;
  const boxes: Blocker[] = [];
  for (let i = 0; i < STEPS; i++) {
    // The people in the rows count as well.
    const near = (i / STEPS) * (deep - 1.9), far = ((i + 1) / STEPS) * (deep - 1.9);
    boxes.push(box(-BAY / 2, BAY / 2, face - far, face - near, tier.y + (far / tier.deep) * tier.rise + 1.4));
  }
  boxes.push(box(-BAY / 2, BAY / 2, -face, -face + 1.9, tier.top + 1));
  return boxes;
}
