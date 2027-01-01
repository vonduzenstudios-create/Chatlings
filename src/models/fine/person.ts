import { HEAD } from '../people/body';
import { B, HEAD_Y } from '../people/rig';
import { Slot } from '../kit/paint';
import { bell, block, carve, cut, ease, ellipsoid, lumps, melt, mixf, rod, type Form, type Look, type P3 } from './clay';
import { Fine } from './fine';
import { join, type Shape } from './mesh';
import { TILE } from './tiles';

/**
 * A body at higher quality, on the same skeleton and with the same proportions as everybody in the game, so all
 * animations and tools fit. The pieces are their own plain clothes, the knitted sweater and the work boots.
 */

/** sRGB hex to the linear numbers that shapes store. */
export const ink = (hex: number, k = 1): P3 => { const f = (s: number) => { const v = ((hex >> s) & 255) / 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * k; }; return [f(16), f(8), f(0)]; };
const blend = (a: P3, b: P3, t: number): P3 => [mixf(a[0], b[0], t), mixf(a[1], b[1], t), mixf(a[2], b[2], t)];
const times = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];

// ---- clothes ---------------------------------------------------------------------------------

/**
 * How far the cloth over a shoulder goes along with the arm. Without it the round end of the shoulder stays behind as a
 * lump on the side of the chest when the arm goes up. Keep it under a half: an arm that points straight up would turn
 * the cloth inside out.
 */
const shoulder = (x: number, y: number) => 0.46 * ease(0.11, 0.21, Math.abs(x)) * ease(0.82, 0.93, y);
/** Follows the hips below the waist, the chest above it, and at the shoulders the arms a little. */
const trunk = (x: number, y: number) => (y > 0.82 ? ([B.chest, x > 0 ? B.armL : B.armR, shoulder(x, y)] as const) : ([B.hips, B.chest, ease(0.66, 0.82, y)] as const));
const FLAT = 0.76;
/** Half the width of the sweater at each height. */
const WIDE: [y: number, r: number][] = [[0.5, 0.19], [0.545, 0.193], [0.575, 0.209], [0.62, 0.201], [0.72, 0.188], [0.82, 0.19], [0.9, 0.197], [0.97, 0.18], [1.02, 0.13], [1.06, 0.1], [1.1, 0.09]];
const wideAt = (y: number) => {
  let i = 0;
  while (i < WIDE.length - 2 && WIDE[i + 1][0] < y) i++;
  const [a, b] = [WIDE[i], WIDE[i + 1]], p = WIDE[Math.max(0, i - 1)], q = WIDE[Math.min(WIDE.length - 1, i + 2)], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))), h = b[0] - a[0];
  const ma = ((b[1] - p[1]) / (b[0] - p[0] || 1)) * h, mb = ((q[1] - a[1]) / (q[0] - a[0] || 1)) * h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * ma + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * mb;
};
const RIBS = 58;
const sweater: Form = (x, y, z) => {
  const a = Math.atan2(x, z / FLAT), r = Math.hypot(x, z / FLAT);
  let d = (r - wideAt(y)) * 0.84;
  // Shoulders.
  d = melt(d, rod(Math.abs(x), y, z, [0.07, 1.005, -0.004], [0.185, 0.95, 0], 0.058, 0.06), 0.05);
  // Creases where it bunches up over the hem, and pulls from under the arms.
  const low = bell(y - 0.625, 0.045), side = Math.abs(Math.sin(a));
  d += low * 0.0055 * Math.sin(y * 105 + 1.8 * Math.sin(a * 3 + 0.6) + a) * (0.35 + 0.65 * side);
  d += bell(y - 0.82, 0.075) * 0.006 * Math.sin((y - Math.abs(x) * 0.9) * 78 + a) * ease(0.45, 0.95, side);
  d += 0.0025 * lumps(x * 16, y * 12, z * 16);
  // Ribbed hem, open underneath.
  const hem = ease(0.558, 0.55, y);
  d += hem * 0.0032 * Math.cos(a * RIBS);
  d = Math.max(d, 0.498 - y, y - 1.075);
  return Math.max(d, -Math.max(r - (wideAt(y) - 0.02), y - 0.53) * 0.84);
};
const GREEN: P3 = ink(0x2f7d6b), GREEN_DARK: P3 = ink(0x235f55);
/** Five repeats of the chart go round the body: 80 stitches, of which 8 are one unit on the tile. */
const ROUND = 80, UP = 1 / 0.0118;
const BAND = 0.735;
const sweaterLook = (x: number, y: number, z: number): Look => {
  const a = Math.atan2(x, z / FLAT), hem = y < 0.552;
  return { c: hem ? GREEN_DARK : GREEN, tile: TILE.knit, pattern: hem ? 2 : 1, uv: [((a / (Math.PI * 2)) * ROUND) / 8, ((y - BAND) * UP) / 8], bone: y > 0.6 ? trunk(x, y) : [B.hips, x > 0 ? B.thighL : B.thighR, (1 - ease(0.5, 0.6, y)) * 0.5 * ease(0, 0.09, Math.abs(x))] };
};

const roll: Form = (x, y, z) => {
  const zz = (z + 0.004) / 0.9, a = Math.atan2(x, zz), droop = y - 1.062 + z * 0.12;
  return Math.hypot((Math.hypot(x, zz) - 0.098) * 0.95, droop * 0.8) - 0.023 + 0.0028 * Math.cos(a * 40);
};
const rollLook = (x: number, y: number, z: number): Look => ({ c: GREEN_DARK, tile: TILE.knit, pattern: 2, uv: [((Math.atan2(x, z) / (Math.PI * 2)) * 56) / 8, (y * UP) / 8], bone: [B.chest, B.chest, 0] });

/** Down the middle of the left arm. */
const armAt = (y: number) => 0.204 + (0.99 - y) * 0.115 - Math.max(0, 0.8 - y) * 0.02;
const sleeve: Form = (x, y, z) => {
  const mx = armAt(y), a = Math.atan2(z, x - mx);
  const r = y > 0.655 ? 0.055 + ease(0.76, 0.95, y) * 0.013 + bell(y - 0.685, 0.03) * 0.009 : mixf(0.048, 0.062, ease(0.638, 0.668, y));
  let d = Math.hypot(x - mx, z) - r;
  const cuff = ease(0.65, 0.642, y);
  d += bell(y - 0.79, 0.06) * 0.0052 * Math.sin(y * 128 + 1.5 * Math.sin(a * 2 + 0.4)) * (0.45 + 0.55 * Math.max(0, Math.cos(a + 1.2)));
  d += bell(y - 0.69, 0.03) * 0.0045 * Math.sin(y * 170 + Math.sin(a * 2)) + 0.002 * lumps(x * 20, y * 14, z * 20);
  d += cuff * 0.0024 * Math.cos(a * 22);
  // A round top that goes into the shoulder.
  d = Math.max(melt(d, 1, 0.001), 0.598 - y);
  d = -melt(-d, -(Math.hypot(x - 0.196, (y - 0.93) * 0.9, z) - 0.07 - Math.max(0, 0.93 - y) * 2), 0.03);
  return Math.max(d, -Math.max(Math.hypot(x - mx, z) - 0.036, y - 0.63));
};
const sleeveLook = (x: number, y: number, z: number): Look => {
  const cuff = y < 0.648, a = Math.atan2(z, x - armAt(y));
  return { c: cuff ? GREEN_DARK : GREEN, tile: TILE.knit, pattern: 2, uv: [((a / (Math.PI * 2)) * 32) / 8, (y * UP) / 8], bone: [B.armL, B.foreL, 1 - ease(0.755, 0.825, y)] };
};

const DENIM = 1.0;
/** One leg of the trousers: hanging over the shoes, or narrow and `inside` tall boots. */
const legForm = (inside: boolean): Form => (x, y, z) => {
  const mx = 0.098 + (0.57 - y) * 0.012, a = Math.atan2(z, x - mx);
  let r = 0.071 + ease(0.2, 0.5, y) * 0.016 - ease(0.47, 0.56, y) * 0.01;
  if (inside) r = Math.min(r, 0.067 + ease(0.23, 0.33, y) * 0.03);
  else r += bell(y - 0.185, 0.03) * 0.005;
  let d = Math.hypot(x - mx, z * 0.97 + 0.004) - r;
  // Creases behind the knee, across the lap, and where they rest on the boots.
  d += bell(y - 0.335, 0.05) * 0.0055 * Math.sin(y * 135 + a * 1.2) * (0.3 + 0.7 * Math.max(0, -Math.sin(a)));
  if (!inside) d += bell(y - 0.205, 0.038) * 0.006 * Math.sin(y * 150 + 1.6 * Math.sin(a * 2 + 1));
  d += bell(y - 0.5, 0.04) * 0.004 * Math.sin((y + (x - mx) * 0.7) * 120) * Math.max(0, Math.sin(a));
  // The seam down the outside.
  d += 0.0028 * bell(a, 0.05) - 0.0018 * bell(a - 0.12, 0.05);
  if (inside) return Math.max(d, 0.1 - y);
  // Turned up at the bottom.
  const turn = melt(Math.max(Math.hypot(x - mx, z * 0.97 + 0.004) - 0.0835 - 0.002 * lumps(x * 30, y * 9, z * 30), Math.abs(y - 0.142) - 0.024), 1, 0.001);
  d = Math.max(d, 0.13 - y);
  return Math.min(d, Math.hypot(Math.max(turn, -0.004) + 0.004, 0) - 0.004);
};
const trousersWith = (inside: boolean, leg = legForm(inside)): Form => (x, y, z) => {
  const l = leg(Math.abs(x), y, z), seat = ellipsoid(x, y, z, [0, 0.585, -0.004], [0.166, 0.105, 0.122]);
  const d = Math.max(melt(l, seat, 0.03), y - 0.66), ax = Math.abs(x), hole = Math.max(Math.hypot(ax - 0.103, z) - 0.062, y - 0.16);
  return inside ? d : Math.max(d, -hole);
};
const trousers = trousersWith(false), narrow = trousersWith(true);
const trouserLook = (x: number, y: number, z: number, nx: number, _ny: number, nz: number): Look => {
  const l = x > 0, ax = Math.abs(x), mx = 0.098 + (0.57 - y) * 0.012, a = Math.atan2(z, ax - mx), cuff = y < 0.1665 && Math.hypot(ax - mx, z * 0.97) > 0.079;
  // Faded where they rub, and along the seam.
  const worn = 1.5 * bell(Math.hypot((ax - 0.1) * 1.3, (y - 0.38) * 0.7), 0.055) * ease(0.02, 0.06, z) + 0.7 * bell(a - 0.12, 0.05) + 0.3 * bell(y - 0.166, 0.006);
  const k = cuff ? 1.5 : DENIM + worn * 0.75;
  const bone = y > 0.53 ? ([B.hips, l ? B.thighL : B.thighR, 1 - ease(0.48, 0.6, y)] as const) : y > 0.42 ? ([l ? B.thighL : B.thighR, B.hips, ease(0.48, 0.6, y)] as const) : ([l ? B.thighL : B.thighR, l ? B.shinL : B.shinR, 1 - ease(0.295, 0.375, y)] as const);
  void nx; void nz;
  return { c: cuff ? [1.45, 1.42, 1.36] : [k, k, k * 0.98], slot: Slot.secondary, tile: TILE.denim, bone };
};

const bootForm: Form = (X, y, z) => {
  const x = X - 0.105;
  // Upper: heel, instep and a bumped-up toe.
  let d = ellipsoid(x, y, z, [0, 0.07, -0.022], [0.058, 0.062, 0.066]);
  d = melt(d, ellipsoid(x, y, z, [0.002, 0.06, 0.1], [0.064, 0.05, 0.072]), 0.045);
  d = melt(d, rod(x, y, z, [0, 0.082, 0.052], [0, 0.135, 0.002], 0.049, 0.053), 0.04);
  d = melt(d, rod(x, y, z, [0, 0.12, -0.006], [0, 0.188, -0.008], 0.055, 0.059), 0.03);
  // A seam round the toe cap and one round the heel.
  d += 0.003 * bell(z - 0.098 + x * x * 5, 0.005) * ease(0.04, 0.055, y) - 0.0016 * bell(z - 0.106 + x * x * 5, 0.005);
  d += 0.0022 * bell(z + 0.04 - Math.abs(y - 0.08) * 0.3, 0.004);
  d += bell(y - 0.125, 0.028) * 0.003 * Math.sin(y * 210 + z * 60);
  // Padded top.
  const top = Math.hypot(Math.hypot(x, z + 0.008) - 0.052, (y - 0.192) * 0.85) - 0.0135;
  d = melt(Math.max(d, y - 0.196), top, 0.008);
  d = Math.max(d, -Math.max(Math.hypot(x, z + 0.008) - 0.047, 0.15 - y));
  d = cut(d, block(x, y - 0.03, z - 0.04, [0.09, 0.008, 0.2], 0.003), 0.004);
  return d;
};
const outline = (x: number, z: number, grow: number) => { const w = 0.057 + ease(0, 0.09, z) * 0.011 - ease(0.1, 0.0, z + 0.02) * 0; return Math.min(Math.hypot(x / w, Math.max(0, z - 0.1) / 0.08, Math.min(0, z + 0.02) / 0.072) - 1, 1) * w - grow; };
const soleForm: Form = (X, y, z) => {
  const x = X - 0.105, o = outline(x, z, 0.007), lift = Math.max(0, z - 0.09) * 0.16;
  let d = -melt(-o, -(Math.abs(y - 0.019 - lift * 0.4) - 0.0185), 0.008);
  // A welt on top, tread below, and a gap in front of the heel.
  d = melt(d, -melt(-(o + 0.002), -(Math.abs(y - 0.037 - lift * 0.4) - 0.005), 0.004), 0.003);
  d = cut(d, block(x, y - 0.002, z - 0.022, [0.09, 0.008, 0.012], 0.003), 0.004);
  return d + 0.002 * Math.max(0, Math.sin(Math.atan2(x, z - 0.04) * 34)) * ease(0.024, 0.016, y);
};
const shinBone = (y: number) => [B.footL, B.shinL, ease(0.07, 0.12, y)] as const;
const LEATHER: P3 = ink(0xb98144), LEATHER_DARK: P3 = ink(0x7a4f2b);
const bootLook = (X: number, y: number, z: number): Look => {
  const x = X - 0.105, cap = ease(0.1, 0.106, z + x * x * 5), top = ease(0.178, 0.182, y);
  const scuff = 0.5 * bell(Math.hypot(x, y - 0.075, z - 0.165), 0.035);
  return { c: blend(blend(LEATHER, times(LEATHER, 0.8), cap), LEATHER_DARK, top).map((v) => v * (1 + scuff * 0.5)) as unknown as P3, tile: TILE.leather, shine: 0.12, bone: shinBone(y) };
};

// ---- their own plain clothes ---------------------------------------------------------

const SHADE = (v: number): P3 => [v, v, v];
const NECK = 1.05;
/** `tucked` into whatever goes round their waist. */
const teeForm = (tucked: boolean): Form => (x, y, z) => {
  const a = Math.atan2(x, z / FLAT), r = Math.hypot(x, z / FLAT), side = Math.abs(Math.sin(a)), wide = wideAt(Math.max(0.575, y)) - 0.006 + ease(0.62, 0.5, y) * 0.004, w = tucked ? wide + (Math.min(wide, 0.172) - wide) * ease(0.72, 0.635, y) : wide;
  let d = (r - w) * 0.84;
  d = melt(d, rod(Math.abs(x), y, z, [0.07, 1.0, -0.004], [0.18, 0.945, 0], 0.052, 0.056), 0.045);
  // Long soft creases from the armpits, and a little slack over the belt.
  d += bell(y - 0.8, 0.09) * 0.005 * Math.sin((y - Math.abs(x) * 0.8) * 62 + a) * ease(0.4, 0.95, side);
  d += bell(y - 0.6, 0.05) * 0.0042 * Math.sin(y * 84 + 1.7 * Math.sin(a * 2 + 0.5) + a * 2) * (0.3 + 0.7 * side) + 0.0022 * lumps(x * 14, y * 9, z * 14);
  // A double hem.
  d += 0.0022 * bell(y - 0.541, 0.0035);
  d = Math.max(d, (tucked ? 0.614 : 0.518) - y, y - NECK);
  return Math.max(d, -Math.max(r - (w - 0.018), y - 0.55) * 0.84);
};
const tee = teeForm(false), tuckedTee = teeForm(true);
const collar: Form = (x, y, z) => { const zz = (z + 0.002) / 0.9; return Math.hypot((Math.hypot(x, zz) - 0.094) * 0.95, (y - 1.043 + z * 0.12) * 0.75) - 0.0135 + 0.0012 * Math.cos(Math.atan2(x, zz) * 44); };
const shortSleeve: Form = (x, y, z) => {
  const mx = armAt(y), a = Math.atan2(z, x - mx), q = Math.hypot(x - mx, z);
  let d = q - (0.067 - ease(0.8, 0.95, y) * 0.004 + bell(y - 0.8, 0.02) * 0.002);
  d += bell(y - 0.86, 0.05) * 0.0045 * Math.sin(y * 96 + 1.6 * Math.sin(a * 2 + 0.4)) + 0.0022 * bell(y - 0.807, 0.0035);
  d = Math.max(d, 0.786 - y);
  d = -melt(-d, -(Math.hypot(x - 0.196, (y - 0.93) * 0.9, z) - 0.069 - Math.max(0, 0.93 - y) * 2), 0.03);
  return Math.max(d, -Math.max(q - 0.05, y - 0.85));
};
/** From under the sleeve to the wrist, with a bit of an elbow. */
const forearm: Form = (x, y, z) => {
  // The hand starts inside it.
  const mx = armAt(y) + (0.246 - armAt(y)) * (1 - ease(0.61, 0.72, y)), r = 0.0425 - ease(0.6, 0.68, y) * 0.004 - (1 - ease(0.612, 0.638, y)) * 0.009 + ease(0.6, 0.74, y) * 0.0085 - bell(y - 0.79, 0.025) * 0.002;
  return Math.max(Math.hypot(x - mx, (z + bell(y - 0.785, 0.03) * 0.003) * 0.97) - r, 0.612 - y, y - 0.87);
};
const cotton = (v: number, bone: (x: number, y: number) => Look['bone']) => (x: number, y: number): Look => ({ c: SHADE(v), slot: Slot.primary, tile: TILE.canvas, bone: bone(x, y) });
const armBone = (_x: number, y: number) => [B.armL, B.foreL, 1 - ease(0.755, 0.825, y)] as const;

/** A low shoe, cut from the same last as the boot. */
const shoeForm: Form = (X, y, z) => {
  const x = X - 0.105;
  let d = ellipsoid(x, y, z, [0, 0.066, -0.022], [0.057, 0.06, 0.066]);
  d = melt(d, ellipsoid(x, y, z, [0.002, 0.056, 0.1], [0.063, 0.047, 0.074]), 0.045);
  d = melt(d, rod(x, y, z, [0, 0.078, 0.052], [0, 0.118, 0.004], 0.048, 0.05), 0.04);
  d += 0.003 * bell(z - 0.108 + x * x * 6, 0.005) * ease(0.035, 0.05, y) - 0.0014 * bell(z - 0.115 + x * x * 6, 0.004);
  d += 0.002 * bell(z + 0.032 - Math.abs(y - 0.07) * 0.3, 0.004);
  const lip = y - 0.112 - z * 0.12, rim = Math.hypot(Math.hypot(x, z + 0.008) - 0.05, lip * 0.85) - 0.0085;
  d = melt(Math.max(d, lip), rim, 0.007);
  d = Math.max(d, -Math.max(Math.hypot(x, z + 0.008) - 0.044, 0.085 - y));
  return cut(d, block(x, y - 0.028, z - 0.04, [0.09, 0.006, 0.2], 0.003), 0.004);
};
const BROWN: P3 = ink(0x7a563f), RIM: P3 = ink(0x4f3a2e), RUBBER: P3 = ink(0xe9e0cd);
const shoeLook = (X: number, y: number, z: number): Look => {
  const x = X - 0.105, cap = ease(0.105, 0.112, z + x * x * 6), top = ease(0.1, 0.104, y - z * 0.12 + 0.002);
  return { c: blend(blend(BROWN, times(BROWN, 0.82), cap), RIM, top), tile: TILE.leather, shine: 0.1, bone: shinBone(Math.min(0.07, y)) };
};
function shoeLaces(): Shape {
  const s = new Fine(0, true);
  s.bone((x) => [x > 0 ? B.footL : B.footR, x > 0 ? B.footL : B.footR, 0], () => s.both(() => s.of(TILE.canvas, () => {
    const on = (x: number, z: number, out: number): [number, number, number] => [0.105 + x, meet((t) => shoeForm(0.105 + x, t, z), 0.2, 0.02) + out, z];
    for (let i = 0; i < 4; i++) { const z = 0.05 + i * 0.0155, w = 0.027; s.tube([on(-w, z, 0), on(-w * 0.5, z, 0.0035), on(0, z, 0.004), on(w * 0.5, z, 0.0035), on(w, z, 0)], 0.0038, 0xf0e6cf, { seg: 7, smooth: 8 }); }
    for (const k of [-1, 1]) s.tube([on(0, 0.05, 0.007), on(k * 0.017, 0.043, 0.011), on(k * 0.031, 0.053, 0.007), on(k * 0.018, 0.06, 0.008), on(0, 0.052, 0.007)], 0.0033, 0xf0e6cf, { seg: 7, smooth: 14 });
  })));
  return s.shape();
}

const FINGERS: { base: P3; mid: P3; tip: P3; r: number }[] = [
  { base: [0.254, 0.534, 0.036], mid: [0.262, 0.497, 0.044], tip: [0.25, 0.47, 0.044], r: 0.0148 },
  { base: [0.258, 0.529, 0.012], mid: [0.267, 0.489, 0.014], tip: [0.252, 0.458, 0.015], r: 0.0155 },
  { base: [0.256, 0.531, -0.012], mid: [0.264, 0.494, -0.015], tip: [0.248, 0.466, -0.013], r: 0.0148 },
  { base: [0.251, 0.538, -0.034], mid: [0.257, 0.508, -0.04], tip: [0.243, 0.486, -0.037], r: 0.0128 },
];
const BIG = 1.16;
const handForm: Form = (X, Y, Z) => handShape(0.247 + (X - 0.247) / BIG, 0.625 + (Y - 0.625) / BIG, Z / BIG) * BIG;
const handShape: Form = (x, y, z) => {
  // The palm, thicker at the thumb.
  let d = block(x - 0.25 + (y - 0.56) * 0.06, y - 0.566, z, [0.0225, 0.04, 0.045 - (y < 0.56 ? 0 : (y - 0.56) * 0.25)], 0.02);
  d = melt(d, ellipsoid(x, y, z, [0.239, 0.572, 0.028], [0.022, 0.032, 0.024]), 0.02);
  d = melt(d, rod(x, y, z, [0.247, 0.6, 0], [0.245, 0.65, 0], 0.03, 0.033), 0.028);
  let f = 1;
  for (const g of FINGERS) f = Math.min(f, melt(rod(x, y, z, g.base, g.mid, g.r * 1.04, g.r), rod(x, y, z, g.mid, g.tip, g.r, g.r * 0.9), 0.006));
  d = melt(d, f, 0.012);
  const thumb = melt(rod(x, y, z, [0.238, 0.576, 0.04], [0.231, 0.548, 0.064], 0.0175, 0.0165), rod(x, y, z, [0.231, 0.548, 0.064], [0.23, 0.52, 0.07], 0.0165, 0.0142), 0.007);
  return melt(d, thumb, 0.014);
};
const handLook = (X: number, Y: number, Z: number): Look => {
  const x = 0.247 + (X - 0.247) / BIG, y = 0.625 + (Y - 0.625) / BIG, z = Z / BIG;
  let k = 0;
  for (const g of FINGERS) k = Math.max(k, bell(Math.hypot(x - g.tip[0], y - g.tip[1], z - g.tip[2]), 0.02), 0.5 * bell(Math.hypot(x - g.base[0] - 0.012, y - g.base[1], z - g.base[2]), 0.012));
  return { c: blend([0.98, 0.98, 0.98], [1.04, 0.74, 0.68], k * 0.7), slot: Slot.skin, tile: TILE.skin, bone: [B.handL, B.foreL, ease(0.6, 0.64, y) * 0.6] };
};

/** The same piece for the other side of the body. */
function mirror(s: Shape): Shape {
  const swap: Record<number, number> = { [B.armL]: B.armR, [B.foreL]: B.foreR, [B.handL]: B.handR, [B.footL]: B.footR, [B.shinL]: B.shinR, [B.thighL]: B.thighR };
  const flip = (list: number[], size: number) => list.map((v, i) => (i % size === 0 ? -v : v));
  const idx: number[] = [];
  for (let i = 0; i < s.idx.length; i += 3) idx.push(s.idx[i], s.idx[i + 2], s.idx[i + 1]);
  return { ...s, pos: flip(s.pos, 3), nor: flip(s.nor, 3), bone: s.bone.map((b, i) => (i % 4 < 2 ? (swap[b] ?? b) : b)), idx };
}
const both = (s: Shape) => join(s, mirror(s));

// ---- laces and stitches --------------------------------------------------------------

/** Where a form begins, coming from one side. */
const meet = (f: (t: number) => number, from: number, to: number) => { let t = from; const step = Math.sign(to - from); for (let i = 0; i < 80 && (to - t) * step > 0; i++) { const d = f(t); if (d < 0.0002) return t; t += step * Math.max(0.0004, d * 0.7); } return t; };

function details(): Shape {
  const s = new Fine(0, true);
  // Laces, and the tongue of each boot.
  s.bone((x, y) => (x > 0 ? shinBone(y) : [B.footR, B.shinR, ease(0.07, 0.12, y)]), () => s.both(() => {
    const front = (x: number, y: number) => meet((t) => bootForm(x, y, t), 0.2, 0);
    const row = (i: number) => { const y = 0.093 + i * 0.0125, w = 0.027 - i * 0.0014; return { y, w, side: front(0.105 + w, y) + 0.002, z: front(0.105, y + 0.006) + 0.004 }; };
    s.of(TILE.canvas, () => {
      for (let i = 0; i < 5; i++) {
        const a = row(i), b = row(Math.min(4, i + 1));
        for (const k of i < 4 ? [-1, 1] : [1]) s.tube([[0.105 - k * a.w, a.y, a.side], [0.105, (a.y + b.y) / 2, (a.z + b.z) / 2], [0.105 + k * b.w, b.y, b.side]], 0.0034, 0xf0dfb4, { seg: 6, smooth: 8 });
      }
      const t = row(4);
      for (const k of [-1, 1]) {
        const on = (x: number, y: number, out: number): [number, number, number] => [0.105 + k * x, y, front(0.105 + k * x, y) + out];
        s.tube([on(0, t.y, 0.006), on(0.016, t.y + 0.004, 0.009), on(0.03, t.y - 0.012, 0.008), on(0.017, t.y - 0.015, 0.008), on(0, t.y - 0.002, 0.007)], 0.0031, 0xf0dfb4, { seg: 6, smooth: 14 });
        s.tube([on(0, t.y, 0.008), on(0.014, t.y - 0.024, 0.006), on(0.024, t.y - 0.044, 0.004)], 0.003, 0xf0dfb4, { seg: 6, smooth: 8 });
      }
    });
    for (let i = 0; i < 5; i++) { const a = row(i); for (const k of [-1, 1]) s.ball(0.105 + k * (a.w + 0.001), a.y, a.side - 0.001, [0.0058, 0.0058, 0.0045], { c: 0xc99542, shine: 0.8 }, { seg: 9 }); }
    // Stitches round the welt.
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), w = 0.0615 + ease(0, 0.09, z * 0.09 + 0.03) * 0.0105, X = 0.105 + x * w, Z = 0.04 + z * (z > 0 ? 0.141 : 0.135);
      s.at(X, meet((t) => soleForm(X, t, Z), 0.08, 0.02) + 0.0008, Z, () => s.box(0, 0, 0, 0.003, 0.003, 0.0085, 0xf3e2b8, { centre: true, bevel: 0.001, round: 1 }), { ry: Math.atan2(Math.cos(a) * w, -Math.sin(a) * 0.13) });
    }
  }));
  return s.shape();
}

/** With a plain ball for a head, because any head throws about the same shade on the shoulders. */
const upper: Form = (x, y, z) => Math.min(sweater(x, y, z), roll(x, y, z), y > 1 ? ellipsoid(x, y - HEAD_Y, z, [0, 0, 0], HEAD) : 1);
const lower: Form = (x, y, z) => Math.min(trousers(x, y, z), sweater(x, y, z), y < 0.22 ? bootForm(Math.abs(x), y, z) : 1);
const arm: Form = (x, y, z) => Math.min(sleeve(x, y, z), y < 0.66 ? handForm(x, y, z) : 1);

const bare: Form = (x, y, z) => Math.min(forearm(x, y, z), shortSleeve(x, y, z), y < 0.66 ? handForm(x, y, z) : 1);
const light: Form = (x, y, z) => Math.min(tee(x, y, z), collar(x, y, z), y > 1 ? ellipsoid(x, y - HEAD_Y, z, [0, 0, 0], HEAD) : 1);
const shod: Form = (x, y, z) => Math.min(shoeForm(x, y, z), soleForm(x, y, z));

/** Every piece by itself. Larger `k` makes quicker, coarser drafts. */
export const PIECES: Record<string, (k: number) => Shape> = {
  sweater: (k) => carve(sweater, [-0.28, 0.48, -0.24], [0.28, 1.1, 0.24], 0.0062 * k, sweaterLook, { shade: upper, wrap: ROUND / 8 }),
  roll: (k) => carve(roll, [-0.16, 1.0, -0.16], [0.16, 1.12, 0.16], 0.0052 * k, rollLook, { shade: upper, wrap: 7 }),
  sleeves: (k) => both(carve(sleeve, [0.1, 0.58, -0.1], [0.34, 1.03, 0.1], 0.0055 * k, sleeveLook, { shade: arm, wrap: 4 })),
  hands: (k) => both(carve(handForm, [0.16, 0.4, -0.09], [0.33, 0.67, 0.13], 0.0042 * k, handLook, { shade: handForm, reach: 0.5 })),
  tee: (k) => carve(tee, [-0.28, 0.48, -0.24], [0.28, 1.1, 0.24], 0.006 * k, cotton(1, trunk), { shade: light }),
  'tucked-tee': (k) => carve(tuckedTee, [-0.28, 0.48, -0.24], [0.28, 1.1, 0.24], 0.006 * k, cotton(1, trunk), { shade: light }),
  collar: (k) => carve(collar, [-0.15, 0.99, -0.15], [0.15, 1.1, 0.15], 0.005 * k, cotton(0.8, () => [B.chest, B.chest, 0]), { shade: light }),
  'short-sleeves': (k) => both(carve(shortSleeve, [0.1, 0.76, -0.1], [0.34, 1.03, 0.1], 0.0055 * k, cotton(1, armBone), { shade: bare })),
  forearms: (k) => both(carve(forearm, [0.14, 0.58, -0.08], [0.34, 0.9, 0.08], 0.0055 * k, (x, y) => ({ c: SHADE(1), slot: Slot.skin, tile: TILE.skin, bone: armBone(x, y) }), { shade: bare, reach: 0.5 })),
  trousers: (k) => carve(trousers, [-0.24, 0.1, -0.18], [0.24, 0.68, 0.18], 0.0062 * k, trouserLook, { shade: lower }),
  'narrow-trousers': (k) => carve(narrow, [-0.24, 0.07, -0.18], [0.24, 0.68, 0.18], 0.0062 * k, trouserLook, { shade: narrow }),
  boots: (k) => both(carve(bootForm, [0.02, 0.01, -0.12], [0.19, 0.22, 0.2], 0.0048 * k, bootLook, { shade: (x, y, z) => Math.min(bootForm(x, y, z), soleForm(x, y, z)) })),
  soles: (k) => both(carve(soleForm, [0.02, -0.01, -0.12], [0.19, 0.07, 0.22], 0.0046 * k, (_x, y) => ({ c: ink(y > 0.034 ? 0xd9bd86 : 0x3a2f2a), tile: TILE.leather, bone: shinBone(y) }))),
  details,
  shoes: (k) => both(carve(shoeForm, [0.02, 0.01, -0.12], [0.19, 0.15, 0.2], 0.0048 * k, shoeLook, { shade: shod })),
  'shoe-soles': (k) => both(carve(soleForm, [0.02, -0.01, -0.12], [0.19, 0.07, 0.22], 0.0046 * k, (_x, y) => ({ c: y > 0.034 ? RUBBER : times(RUBBER, 0.8), bone: shinBone(0) }), { shade: shod })),
  'shoe-laces': shoeLaces,
};
/** What the pieces make up. The names are those of items, or of what people wear without any. */
export const WORN: Record<string, readonly string[]> = {
  hands: ['hands'], plain_top: ['tee', 'collar', 'short-sleeves', 'forearms'], tucked_top: ['tucked-tee', 'collar', 'short-sleeves', 'forearms'], plain_legs: ['trousers'], narrow_legs: ['narrow-trousers'], plain_feet: ['shoes', 'shoe-soles', 'shoe-laces'],
  'knit-sweater': ['sweater', 'roll', 'sleeves'], 'work-boots': ['boots', 'soles', 'details'],
};
