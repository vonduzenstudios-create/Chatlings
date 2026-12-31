import { smooth } from '../sim/bareLand';
import { openAt, regionsAt, rolling, SETTLEMENTS, type RegionId } from '../sim/country';

/**
 * The patchwork of fields that people have made of the open country: ploughed land round every village and in the Golden Fields, and
 * pastures between hedges and walls further out. The shader of the ground paints the same fields: see `fieldAt` in terrain.ts.
 */

/** How long and wide a field is, in metres. */
const LONG = 118, WIDE = 82;

/** Where a place is among the fields: across their strips and along them, in fields. */
function onFields(x: number, z: number) {
  const X = x + 500, Z = z + 500, u = (0.93 * X - 0.37 * Z + 9 * Math.sin(Z * 0.011)) / LONG, strip = Math.floor(u);
  return { u, strip, v: (0.37 * X + 0.93 * Z + 9 * Math.sin(X * 0.013)) / WIDE + 0.37 * strip + 0.2 * Math.sin(strip * 5) };
}
/** Which field this is, and how many metres it is to its edge. */
export function fieldAt(x: number, z: number) {
  const { u, strip, v } = onFields(x, z), a = u - strip, b = v - Math.floor(v);
  return { strip, row: Math.floor(v), /** Metres across the strips, and along them. */ across: u * LONG, along: (v - 0.37 * strip - 0.2 * Math.sin(strip * 5)) * WIDE, edge: Math.min((0.5 - Math.abs(a - 0.5)) * LONG, (0.5 - Math.abs(b - 0.5)) * WIDE) };
}
/** The other way round. The bends are gentle, so a few steps get there. */
function place(u: number, v: number, strip: number): [x: number, z: number] {
  const p = u * LONG, q = (v - 0.37 * strip - 0.2 * Math.sin(strip * 5)) * WIDE, k = 0.93 * 0.93 + 0.37 * 0.37;
  let X = 0, Z = 0;
  for (let i = 0; i < 6; i++) { const a = p - 9 * Math.sin(Z * 0.011), b = q - 9 * Math.sin(X * 0.013); X = (0.93 * a + 0.37 * b) / k; Z = (0.93 * b - 0.37 * a) / k; }
  return [X - 500, Z - 500];
}

/** The same dice as in the shader: a number from 0 to 1 for every pair of whole ones. */
export function dice(x: number, y: number): number {
  const f = (v: number) => v - Math.floor(v);
  let a = f(x * 0.1031), b = f(y * 0.1137);
  const d = a * (b + 33.33) + b * (a + 33.33);
  a += d; b += d;
  return f((a + b) * a);
}

/** How far the fields of a village reach, beyond its last house. */
const REACH = [0, 90, 150, 230] as const;
/** Where farmers plough, and where there is none of it because of rock, sand or snow. */
const TILLED: Partial<Record<RegionId, number>> = { fields: 1, meadow: 1, pastures: 0.55, birches: 0.8, steppe: 0.7, moor: 0.45, forest: 0.7, pines: 0.4, storm: 0.3, marsh: 0.3 };
/** How much of a landscape is pasture. */
const GRAZED: Partial<Record<RegionId, number>> = { meadow: 0.62, pastures: 0.74, birches: 0.4, steppe: 0.3, moor: 0.42, storm: 0.36, fields: 0.5 };

/** How much of a place is ploughed, from 0 to 1, going by the village it belongs to. */
export function ploughed(x: number, z: number): number {
  let most = 0;
  for (const s of SETTLEMENTS) {
    const reach = s.r + REACH[s.size], dx = x - s.x, dz = z - s.z;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const d = Math.hypot(dx, dz);
    if (d < reach) most = Math.max(most, smooth(reach, reach - 55, d + 70 * rolling(x, z, 130)));
  }
  if (!most) return 0;
  return most * regionsAt(x, z).reduce((sum, [id, share]) => sum + share * (TILLED[id] ?? 0), 0);
}
/** How much of a place is pasture with something round it. */
export function grazed(x: number, z: number): number {
  const share = regionsAt(x, z).reduce((sum, [id, part]) => sum + part * (GRAZED[id] ?? 0), 0);
  return share ? smooth(0.02, 0.14, 0.62 * rolling(x + 300, z - 90, 620) + share - 0.5) : 0;
}

/** A piece of an edge between two fields. */
export interface Edge { x: number; z: number; /** So that its x runs along the edge. */ yaw: number; /** The same for all of one side of a field, from 0 to 1. */ luck: number; /** Where it is on that side, from 0 to 1. */ along: number }
/** Every edge inside a square, in pieces of about `step` metres. */
export function edgesIn(x0: number, z0: number, side: number, step: number): Edge[] {
  const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => onFields(x0 + a * side, z0 + b * side)), out: Edge[] = [];
  const u0 = Math.floor(Math.min(...corners.map((c) => c.u))) - 1, u1 = Math.ceil(Math.max(...corners.map((c) => c.u))) + 1;
  const add = (u: number, v: number, du: number, dv: number, strip: number, luck: number, along: number) => {
    const [x, z] = place(u, v, strip);
    if (x < x0 || z < z0 || x >= x0 + side || z >= z0 + side) return;
    const [a, b] = place(u + du, v + dv, strip);
    out.push({ x, z, yaw: Math.atan2(-(b - z), a - x), luck, along });
  };
  for (let strip = u0; strip <= u1; strip++) {
    // The rows of every strip begin somewhere else.
    const rows = corners.map((c) => c.v - 0.37 * c.strip - 0.2 * Math.sin(c.strip * 5) + 0.37 * strip + 0.2 * Math.sin(strip * 5)), v0 = Math.floor(Math.min(...rows)) - 1, v1 = Math.ceil(Math.max(...rows)) + 1;
    for (let row = v0; row <= v1; row++) {
      for (let k = 0, n = Math.round(WIDE / step); k < n; k++) add(strip, row + (k + 0.5) / n, 0, 0.02, strip, dice(strip + 0.5, row + 71), (k + 0.5) / n);
      for (let k = 0, n = Math.round(LONG / step); k < n; k++) add(strip + (k + 0.5) / n, row, 0.02, 0, strip, dice(strip + 31, row + 0.5), (k + 0.5) / n);
    }
  }
  return out;
}

/** Fields of any kind need open country. */
export const roomForFields = (x: number, z: number) => smooth(0.5, 0.8, openAt(x, z));

/** The share of pastures that nobody has mown. */
export const UNCUT = 0.42;

/** What share of each landscape is woods. */
const WOODS: Record<RegionId, number> = { forest: 0.86, fields: 0.05, redrock: 0, steppe: 0.12, snow: 0.36, pines: 0.82, pastures: 0.16, birches: 0.62, moor: 0.09, dunes: 0.08, marsh: 0.42, storm: 0.3, mountains: 0.44, meadow: 0.27 };
/** How much of a place is wood. Woods and clearings come in patches of all sizes, thinner towards the sea and round the places people go to. */
export function woodAt(x: number, z: number, region: RegionId, open: number, off: number): number {
  const share = WOODS[region];
  return share && open > 0.35 ? smooth(-0.06, 0.06, 0.5 + 0.55 * rolling(x, z, 170) + 0.25 * rolling(z + 90, x, 60) - (1 - share)) * smooth(0.35, 0.7, open) * smooth(-6, -30, off) : 0;
}

/** The same soft noise as in the shader of the ground, from 0 to 1. */
export function cloudy(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
  return (dice(i, j) * (1 - a) + dice(i + 1, j) * a) * (1 - b) + (dice(i, j + 1) * (1 - a) + dice(i + 1, j + 1) * a) * b;
}
