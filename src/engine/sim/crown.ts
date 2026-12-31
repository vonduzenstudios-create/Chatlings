import { sheet } from './atlas';
import type { Vec3 } from '../../shared';

/**
 * The Frozen Crown: a crater lake on a mountain of its own in the north-east, ringed by spires of ice. Where everything there
 * stands, and the lie of the land. Places are given as an angle round the lake (0 is south, a quarter turn is east) and metres
 * from its middle.
 */

const ON = sheet('crown');

export const CROWN = {
  x: ON.x(240), z: ON.z(-236),
  /** The top of the ice, which people walk on. */
  y: 46,
  /** The sheet of ice reaches this far out. */
  lake: 65,
  /** The open water under it, once there is a hole. */
  water: 46 - 0.52,
  /** The round of level ground. Outside it the mountain falls away. */
  rim: 96,
  /** Angles of the way in, of the palace across from it, and of the waterfall. */
  gate: -0.6585, palace: Math.PI - 0.6585, falls: -1.72,
  /** Height of the terrace that people arrive on, above the ice. */
  terrace: 2.6,
};

/** A point round the lake. */
export function round(a: number, r: number, up = 0): Vec3 {
  return { x: CROWN.x + Math.sin(a) * r, y: CROWN.y + up, z: CROWN.z + Math.cos(a) * r };
}

/** The shortest way round from one angle to another, -π to π. */
export const between = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Measured from the lake along the way in: metres out from the middle, and to one side. */
export function onWay(out: number, side: number, up = 0): Vec3 {
  const s = Math.sin(CROWN.gate), c = Math.cos(CROWN.gate);
  return { x: CROWN.x + s * out + c * side, y: CROWN.y + up, z: CROWN.z + c * out - s * side };
}

/** Half the width of the terrace and of the steps that lead down to the ice, and where the steps begin and end. */
export const STEPS = { half: 7, top: 73.4, foot: 65.2 };
const TERRACE_HALF = 13;

/** Where people sit: from one angle to another. The steps, the palace and the waterfall are in between. */
export const STANDS = [
  { from: CROWN.gate + 0.3, to: CROWN.palace - 0.52 },
  { from: CROWN.palace + 0.52, to: CROWN.falls - 0.34 + Math.PI * 2 },
  { from: CROWN.falls + 0.34, to: CROWN.gate - 0.3 },
];
/** Their rows: metres from the middle to the first, how high that is above the ice, and what each further one adds. */
export const ROWS = { r: 68.2, y: 0.85, rows: 8, rise: 0.55, deep: 1 };
/** How far round one piece of the stands goes, in radians. */
export const STAND_ARC = 0.17;

const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (off: number, wide: number) => 1 - ease(wide * 0.6, wide, Math.abs(off));
const FALLS_AWAY = 46;

/** The level ground, from the middle outwards. */
function top(a: number, r: number, side: number, out: number): number {
  const shore = -5 + 4.85 * ease(60.5, 64.6, r) + 0.6 * ease(64.4, 67, r);
  // Snow banks behind the stands, and the cliff that the waterfall comes down from.
  const drifts = 1.5 * ease(77, 90, r) + 0.5 * Math.sin(a * 23) * Math.sin(r * 0.32) * ease(78, 86, r);
  const cliff = 25 * bump(between(CROWN.falls, a), 0.3) * ease(89, 95, r);
  const palace = bump(between(CROWN.palace, a), 0.52);
  const land = shore + (drifts * (1 - palace) + cliff) * (r > 66 ? 1 : 0) + palace * 0.4 * ease(66, 70, r);
  if (out < 60) return land;
  const terrace = 1 - ease(TERRACE_HALF - 1, TERRACE_HALF + 3, Math.abs(side));
  const slope = CROWN.terrace * ease(STEPS.foot + 1, STEPS.top, out) - 0.5 * (1 - ease(STEPS.top - 1, STEPS.top + 0.5, out));
  return land + (Math.max(shore - 0.4, slope - 0.05) - land) * terrace * ease(64, 66, out);
}

/** The ground here and how much of it is the crown's, from 0 to 1. Null where the mountain ends. */
export function crownAt(x: number, z: number): { y: number; share: number; r: number } | null {
  const dx = x - CROWN.x, dz = z - CROWN.z, r = Math.hypot(dx, dz);
  if (r > 152) return null;
  const a = Math.atan2(dx, dz), s = Math.sin(CROWN.gate), c = Math.cos(CROWN.gate);
  const out = dx * s + dz * c, side = dx * c - dz * s;
  const rim = CROWN.rim + 14 * bump(between(CROWN.palace, a), 0.62) + 26 * bump(between(CROWN.falls, a), 0.5) + 6 * bump(between(CROWN.gate, a), 0.3) + 2.4 * Math.sin(a * 9 + 1) + 1.3 * Math.sin(a * 21);
  const y = CROWN.y + top(a, Math.min(r, rim), side, Math.min(out, rim));
  if (r <= rim) return { y, share: 1, r };
  // Ribs of rock run down it. It is steepest at the top.
  const ribs = 1 + 0.26 * Math.sin(a * 13 + 0.7) + 0.14 * Math.sin(a * 29 + 2);
  const down = ((r - rim) / Math.min(FALLS_AWAY, 152 - rim)) * (1 + (ribs - 1) * ease(0, 8, r - rim));
  return down >= 1 ? null : { y, share: (1 - down) ** 1.5, r };
}
