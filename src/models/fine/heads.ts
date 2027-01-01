import { Slot } from '../kit/paint';
import { LID_TURN, Motion, type V3 } from '../kit/sculpt';
import { HEAD, MOODS, type Mood } from '../people/body';
import { SITS, type Cut, type Fit } from '../people/fit';
import { B, HEAD_Y } from '../people/rig';
import { bell, carve, cut, ease, ellipsoid, melt, rod, type Form, type P3 } from './clay';
import { Fine } from './fine';
import type { Shape } from './mesh';
import { TILE } from './tiles';

/**
 * Caricature heads: strong shapes, big features and nobody alike. A head is a face with its hair, and every hat fits
 * on every head: hats are resized to it, and hair makes room (see people/fit.ts). Everything is measured from the middle of the head; +x is the person's own left.
 */

type Sculptor = (d: number, x: number, ax: number, y: number, z: number) => number;
interface Eyes { x: number; y: number; r: number; out?: number; pupil: number; iris: number; lid: number; low?: number; roll?: number; gaze?: readonly [number, number] }
interface Brows { up: number; wide: number; thick: number; arch: number; slant: number; lift?: number }
interface Mouth { y: number; w: number; curve: number; open: number; teeth?: 'row' | 'gap' | 'grit'; skew?: number; x?: number; line?: number }
export interface Face {
  /** The large masses: where, how large, and how square (2 is round). The first is the skull. */
  mass: readonly (readonly [at: V3, size: V3, pow: number, soft: number])[];
  /** Cheeks, chin, nose and folds. */
  clay: Sculptor;
  ears: { x: number; y: number; r: number; out: number };
  eyes: Eyes; brows: Brows; mouth: Mouth;
  /** The tip of the nose, which is redder. */
  nose: V3; red?: number;
  hair: (head: Form) => Form;
  beard?: (head: Form) => Form;
  freckles?: boolean;
  /** Rings in the ears, of this colour. */
  rings?: number;
  glasses?: { x: number; r: number; c: number };
}

const lump = (x: number, y: number, z: number, at: V3, r: V3, pow: number) => ((Math.abs((x - at[0]) / r[0]) ** pow + Math.abs((y - at[1]) / r[1]) ** pow + Math.abs((z - at[2]) / r[2]) ** pow) ** (1 / pow) - 1) * Math.min(...r) * 0.94;

function headForm(f: Face): Form {
  const { y: ey, r, out } = f.ears;
  let ex = 0.4;
  while (ex > 0.1 && Math.min(...f.mass.map(([at, size, pow], i) => lump(at[0] && !i ? 0 : ex, ey, -0.02, at, size, pow))) > 0) ex -= 0.002;
  f.ears.x = ex;
  const co = Math.cos(-out), si = Math.sin(-out);
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = 1;
    f.mass.forEach(([at, r, pow, soft], i) => { const e = lump(at[0] ? ax : x, y, z, at, r, pow); d = i ? melt(d, e, soft) : e; });
    d = f.clay(d, x, ax, y, z);
    // Ears: a thick rim round a hollow.
    const px = ax - ex + 0.004, pz = z + 0.02, py = y - ey;
    if (px > -0.05 && Math.abs(py) < 0.14) {
      const rx = px * co - pz * si, rz = px * si + pz * co;
      let ear = ellipsoid(rx, py, rz, [0.004, 0, -r * 0.5], [0.024, r, r * 0.74 * (1 + py * 2.4)]);
      ear = cut(ear, ellipsoid(rx, py, rz, [0.03, 0.006, -r * 0.5], [0.026, r * 0.7, r * 0.46]), 0.01);
      d = melt(d, ear, 0.018);
    }
    return melt(d, rod(x, y, z, [0, -0.3, -0.012], [0, -0.2, 0.0], 0.082, 0.076), 0.045);
  };
}

/** Where the face begins, seen from the front. */
const front = (f: Form, x: number, y: number) => { let z = 0.55; for (let i = 0; i < 160 && z > -0.1; i++) { const d = f(x, y, z); if (d < 0.0003) return z; z -= Math.max(0.0005, d * 0.6); } return z; };

/** Hair that lies on the head down to a line that depends on the direction: 1 is the front, -1 the back. */
const onHead = (head: Form, thick: number, line: (c: number) => number, comb = 0): Form => (x, y, z) => {
  const turn = Math.atan2(x, z), above = y - line(Math.cos(turn));
  // Thin at the edge, so that it grows out of the skin instead of lying on it like a hat.
  const deep = above < -0.02 ? -0.02 : thick * ease(-0.012, 0.075, above) - 0.004 * ease(0.01, -0.02, above) - (comb ? 0.0065 * ease(0, 0.03, above) * (0.5 + 0.5 * Math.cos(turn * comb)) ** 3 : 0);
  return head(x, y, z) - deep;
};
const at = (l: readonly (readonly [c: number, y: number])[]) => (c: number) => { let i = 0; while (i < l.length - 2 && l[i + 1][0] < c) i++; const [a, b] = [l[i], l[i + 1]]; return a[1] + (b[1] - a[1]) * ease(a[0], b[0], c); };
/** Round the ears, with short sideburns in front of them. */
const LINE = at([[-1, -0.2], [-0.62, -0.17], [-0.42, -0.04], [-0.28, 0.07], [0.12, 0.075], [0.25, -0.01], [0.33, 0.0], [0.45, 0.09], [0.62, 0.14], [1, 0.165]]);

/** Thick pointed locks that rise from the forehead and fall over to one side. */
const quiff = (up: number, wide: number, root: number): Face['hair'] => (head) => {
  const base = onHead(head, 0.03, LINE, 30);
  type Lock = { p: P3[]; r: number[] };
  const lock = (u: number, back: number, r: number): Lock => {
    const h = up * (1.15 - 0.45 * Math.abs(u - 0.2)) * (1 - back * 0.35), x = u * wide, z = 0.165 - Math.abs(u) * 0.045 - back * 0.13, y = root - Math.abs(u) * 0.025 + back * 0.045;
    return { p: [[x, y - 0.012, z], [x + 0.012, y + h * 0.75 + 0.03, z + 0.035], [x + 0.055, y + h * 1.15 + 0.035, z - 0.02], [x + 0.115, y + h * 0.95 + 0.03, z - 0.075], [x + 0.165, y + h * 0.6 + 0.045, z - 0.12]], r: [r * 0.72, r, r * 0.95, r * 0.7, r * 0.16] };
  };
  const locks = [lock(-0.95, 0, 0.044), lock(-0.45, 0, 0.05), lock(0.1, 0, 0.054), lock(0.62, 0, 0.048), lock(-0.7, 1, 0.05), lock(-0.1, 1, 0.056), lock(0.5, 1, 0.052), lock(-0.4, 1.9, 0.052), lock(0.2, 1.9, 0.052)];
  return (x, y, z) => {
    let d = base(x, y, z);
    if (y > 0.05) for (const k of locks) {
      let e = 1;
      for (let i = 0; i < 4; i++) e = melt(e, rod(x, y, z, k.p[i], k.p[i + 1], k.r[i], k.r[i + 1]), 0.012);
      d = melt(d, e, 0.006);
    }
    return d;
  };
};
/** Combed back tightly, with a bun on top. */
const bun = (size: number, y0: number, z0: number): Face['hair'] => (head) => {
  const base = onHead(head, 0.03, at([[-1, -0.17], [-0.5, -0.15], [-0.28, 0.0], [-0.2, 0.05], [0.12, 0.06], [0.3, 0.03], [0.5, 0.1], [0.8, 0.165], [1, 0.19]]), 26);
  return (x, y, z) => {
    const bx = x - 0.015, by = y - y0, bz = z - z0, turn = Math.atan2(bx, bz);
    let d = melt(base(x, y, z), lump(bx, by, bz, [0, 0, 0], [size, size * 0.84, size], 2) - 0.008 * Math.cos(turn * 2 + by * 50), 0.012);
    d = melt(d, Math.hypot(Math.hypot(bx, bz) - size * 0.62, by + size * 0.72) - 0.02, 0.008);
    return d;
  };
};
/** A cloud of curls. */
const curls = (r: V3, y0: number, size: number, seed: number): Face['hair'] => (head) => {
  const base = onHead(head, 0.034, LINE), balls: number[][] = [], n = 74;
  for (let i = 0; i < n; i++) {
    const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, q = Math.sqrt(1 - h * h), w = Math.sin(i * 12.99 + seed) * 0.5 + 0.5, x = Math.sin(a) * q, z = Math.cos(a) * q;
    // Not over the face.
    if (h < -0.62 || (z > 0.25 && h < 0.36 + z * 0.12 - Math.abs(x) * 0.55)) continue;
    balls.push([x * r[0], y0 + h * r[1], z * r[2] - 0.03, size * (0.82 + w * 0.36)]);
  }
  return (x, y, z) => {
    let d = melt(base(x, y, z), z < 0.13 && y > -0.05 ? ellipsoid(x, y, z, [0, y0, -0.04], [r[0] * 0.92, r[1] * 0.92, r[2] * 0.9]) : 1, 0.02);
    for (const b of balls) { const e = Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3]; if (e < d + 0.03) d = melt(d, e, 0.012); }
    return d;
  };
};
/** Bald on top, with tufts over the ears. */
const fringe = (x0: number, y0: number, r: number): Face['hair'] => (head) => {
  const base = onHead(head, 0.022, at([[-1, -0.18], [-0.55, -0.15], [-0.36, 0.02], [-0.25, 0.065], [0.1, 0.05], [0.2, 0.0], [0.3, 0.4], [1, 0.6]]), 34);
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = Math.max(base(x, y, z), y - 0.115);
    for (const [i, dz] of [[0, 0.0], [1, -0.06], [2, -0.12], [3, -0.16]] as const) d = melt(d, rod(ax, y, z, [x0 - i * i * 0.012, y0 + 0.055 - i * 0.012, dz], [x0 + 0.06 - i * i * 0.016, y0 + 0.075 - i * 0.05, dz - 0.04], r, r * 0.22), 0.009);
    return d;
  };
};
const moustache = (big: number, y0: number, z0: number, droop = 0): Form => (x, y, z) => {
  const ax = Math.abs(x);
  return melt(rod(ax, y, z, [0.018, y0 + 0.012, z0 + 0.012], [0.075, y0 - 0.004 - droop * 0.3, z0 - 0.004], 0.03 * big, 0.034 * big), rod(ax, y, z, [0.075, y0 - 0.004 - droop * 0.3, z0 - 0.004], [0.15 * big, y0 + 0.012 - droop, z0 - 0.07], 0.034 * big, 0.009), 0.012);
};
/** Hanging down all round to the jaw, with a fringe. */
const bob = (long: number): Face['hair'] => (head) => {
  const base = onHead(head, 0.045, at([[-1, -0.2], [0.1, -0.1], [0.45, 0.05], [0.7, 0.115], [1, 0.12]]), 22), locks: [P3, P3, P3, number][] = [];
  for (let i = 0; i < 19; i++) {
    const a = 0.92 + (i / 18) * (Math.PI * 2 - 1.84), x = Math.sin(a), z = Math.cos(a), tip = 0.012 * (i % 2);
    locks.push([[x * 0.205, 0.1, z * 0.2 - 0.02], [x * 0.247, -0.06, z * 0.235 - 0.025], [x * 0.222, -long - tip, z * 0.21 - 0.02], 0.043]);
  }
  return (x, y, z) => {
    let d = base(x, y, z);
    if (y < 0.18) for (const [a, b, c, r] of locks) d = melt(d, melt(rod(x, y, z, a, b, r * 0.8, r), rod(x, y, z, b, c, r, r * 0.62), 0.02), 0.012);
    // The fringe, in a few broad locks.
    for (let i = -2; i <= 2; i++) d = melt(d, rod(x, y, z, [i * 0.03 + 0.03, 0.25, 0.1], [i * 0.062, 0.125 + Math.abs(i) * 0.004, 0.212 - i * i * 0.012], 0.03, 0.03), 0.014);
    return d;
  };
};
/** Combed back into a tail that hangs over one shoulder, tied low enough that a hat fits over it. */
const tail = (long: number): Face['hair'] => (head) => {
  const base = onHead(head, 0.032, at([[-1, -0.16], [-0.5, -0.13], [-0.28, 0.0], [-0.2, 0.06], [0.12, 0.07], [0.3, 0.02], [0.42, 0.08], [0.75, 0.17], [1, 0.2]]), 24);
  const strands = [-1, 0, 1].map((k) => [[0.03, 0.02, -0.19], [0.13 + k * 0.012, 0.0, -0.25 + k * 0.03], [0.235 + k * 0.012, -0.17, -0.12 + k * 0.04], [0.215 - k * 0.03, -long * 0.8, 0.09 + k * 0.03], [0.15 - k * 0.012, -long, 0.2 - k * 0.012]] as P3[]);
  return (x, y, z) => {
    let d = base(x, y, z);
    if (x > 0.02 && y < 0.1) {
      for (const p of strands) d = melt(d, melt(melt(rod(x, y, z, p[0], p[1], 0.03, 0.042), rod(x, y, z, p[1], p[2], 0.042, 0.044), 0.02), melt(rod(x, y, z, p[2], p[3], 0.044, 0.036), rod(x, y, z, p[3], p[4], 0.036, 0.006), 0.02), 0.02), 0.007);
    }
    if (z > 0) {
      // A lock that has come loose at the front.
      d = melt(d, melt(rod(x, y, z, [-0.05, 0.215, 0.13], [-0.115, 0.12, 0.185], 0.03, 0.026), rod(x, y, z, [-0.115, 0.12, 0.185], [-0.17, -0.03, 0.13], 0.026, 0.006), 0.02), 0.008);
    }
    return d;
  };
};
/** Short at the sides and cut flat on top. */
const flatTop = (size: V3, y0: number): Face['hair'] => (head) => {
  const base = onHead(head, 0.014, LINE);
  return (x, y, z) => melt(base(x, y, z), lump(x, y, z, [0, y0, -0.02], [size[0] * (1 + (y - y0) * 0.6), size[1], size[2]], 5) + 0.004 * Math.sin(x * 95) * Math.sin(z * 95) * ease(0, 0.05, y - y0), 0.03);
};
/** A few last hairs, combed from one ear to the other. */
const combOver = (top: number, wide: number): Face['hair'] => (head) => {
  const base = onHead(head, 0.03, at([[-1, -0.18], [-0.55, -0.15], [-0.36, 0.02], [-0.25, 0.065], [0.1, 0.05], [0.2, 0.0], [0.3, 0.4], [1, 0.6]]), 30);
  return (x, y, z) => {
    let d = -melt(-base(x, y, z), 0.11 + 0.012 * Math.sin(Math.atan2(x, z) * 11) - y, 0.03);
    if (y > 0.04) for (let i = 0; i < 4; i++) {
      const z0 = 0.075 - i * 0.055;
      for (let k = 0; k < 6; k++) { const p = (t: number): P3 => { const a = (t / 6 - 0.5) * 2.5; return [Math.sin(a) * wide * 1.03, 0.06 + Math.cos(a) * (top - 0.055) + 0.006, z0 + Math.cos(a) * 0.02]; }; d = melt(d, rod(x, y, z, p(k), p(k + 1), 0.012 + 0.002 * (i % 2), k === 5 ? 0.004 : 0.012), 0.006); }
    }
    return d;
  };
};
/** A tuft on the chin. */
const goatee = (y0: number, z0: number): Face['beard'] => (head) => (x, y, z) => {
  const shell = Math.max(head(x, y, z) - 0.02, lump(x, y, z, [0, y0, z0], [0.075, 0.062, 0.09], 2.4));
  return melt(shell, rod(x, y, z, [0, y0 - 0.03, z0 + 0.01], [0.012, y0 - 0.105, z0 + 0.022], 0.045, 0.008), 0.02);
};
/** A full beard of thick locks, and a moustache over the mouth. */
const beard = (o: { long: number; wide: number; top: number; tash: number; my: number; mz: number }): Face['beard'] => (head) => (x, y, z) => {
  const ax = Math.abs(x);
  let d = 1;
  if (y < 0.14) {
    // Only below the cheeks, up in front of the ears, thin where it begins, and combed downwards.
    const below = o.top + ease(0.1, 0.24, ax) * 0.15 - y, turn = Math.atan2(x, z + 0.05);
    d = z < -0.03 ? 0.05 - z : head(x, y, z) - (below < -0.02 ? -0.02 : 0.036 * ease(-0.01, 0.1, below) * ease(-0.03, 0.05, z) - 0.004 * ease(0.01, -0.02, below)) + 0.011 * ease(0, 0.05, below) * (0.5 + 0.5 * Math.cos(turn * 17 + Math.sin(y * 30 + x * 9) * 0.5)) ** 2;
    for (let i = -3; i <= 3; i++) { const u = (i + 0.12 * (i % 2)) / 3, q = Math.abs(u); d = melt(d, melt(rod(x, y, z, [u * o.wide * 0.86, -0.14 + q * 0.05, 0.18 - q * 0.1], [u * o.wide * 0.76, -0.2 - o.long * (0.45 - 0.35 * u * u), 0.205 - q * 0.1], 0.055, 0.056), rod(x, y, z, [u * o.wide * 0.76, -0.2 - o.long * (0.45 - 0.35 * u * u), 0.205 - q * 0.1], [u * o.wide * 0.5 + 0.022, -0.225 - o.long * (1 - 0.7 * u * u), 0.2 - q * 0.08], 0.056, 0.01), 0.01), 0.007); }
    d = melt(d, moustache(o.tash, o.my, o.mz)(x, y, z), 0.006);
  }
  return d;
};

// ---- everybody ------------------------------------------------------------

const noseBall = (at: V3, r: V3, wing: number): Sculptor => (d, _x, ax, y, z) => melt(melt(d, ellipsoid(ax, y, z, at, r), 0.022), ellipsoid(ax, y, z, [r[0] * 0.86, at[1] - r[1] * 0.3, at[2] - r[2] * 0.42], [wing, wing * 0.86, wing]), 0.014);
const cheek = (d: number, ax: number, y: number, z: number, at: V3, r: number, k = 0.06) => melt(d, ellipsoid(ax, y, z, at, [r, r * 0.86, r * 0.8]), k);
/** A fold from beside the nose to beyond the corner of the mouth. */
const fold = (d: number, ax: number, y: number, z: number, a: V3, b: V3, deep: number) => cut(d, rod(ax, y, z, a, b, deep, 0.0005), 0.024);

/** Long, with a bump on the bridge. Solid all the way back to the face, or it hangs in the air when seen from the side. */
const longNose: Sculptor = (d, x, ax, y, z) => {
  let n = rod(x, y, z, [0, 0.078, 0.172], [0, 0.03, 0.222], 0.019, 0.023);
  n = melt(n, rod(x, y, z, [0, 0.03, 0.222], [0, -0.044, 0.288], 0.023, 0.034), 0.03);
  // What holds it up: from the bridge down to the lip.
  n = melt(n, rod(x, y, z, [0, 0.0, 0.19], [0, -0.05, 0.235], 0.028, 0.04), 0.03);
  n = melt(n, ellipsoid(ax, y, z, [0.036, -0.056, 0.232], [0.025, 0.026, 0.038]), 0.016);
  n = cut(n, ellipsoid(ax, y, z, [0.02, -0.092, 0.262], [0.0105, 0.014, 0.018]), 0.01);
  return melt(d, n, 0.026);
};

/** Expressive eyes under strong brows, and everything else exaggerated: jaws, noses, chins, ears and hair. */
export const FACES: Record<string, Face> = {
  quiff: {
    mass: [[[0, 0.09, -0.015], [0.17, 0.19, 0.2], 2.4, 0], [[0, -0.14, 0.045], [0.232, 0.13, 0.18], 3.2, 0.13]],
    clay: (d, x, ax, y, z) => { d = melt(d, lump(x, y, z, [0, -0.2, 0.2], [0.115, 0.075, 0.062], 2.8), 0.04); d = cut(d, ellipsoid(x, y, z, [0, -0.215, 0.276], [0.006, 0.034, 0.024]), 0.02); d = melt(d, rod(ax, y, z, [0.0, 0.082, 0.19], [0.12, 0.075, 0.14], 0.026, 0.02), 0.04); d = melt(d, rod(x, y, z, [0, 0.07, 0.2], [0.006, -0.04, 0.29], 0.026, 0.048), 0.024); return melt(d, ellipsoid(ax, y, z, [0.042, -0.054, 0.25], [0.026, 0.021, 0.028]), 0.012); },
    ears: { x: 0.178, y: 0.0, r: 0.073, out: 0.45 }, eyes: { x: 0.074, y: 0.034, r: 0.046, out: 0.16, pupil: 0.56, iris: 0x4f7f9a, lid: 0.5, low: -0.6, roll: 0.1 }, brows: { up: 0.062, wide: 0.06, thick: 0.021, arch: 0.012, slant: -0.3, lift: 0.024 },
    mouth: { y: -0.124, w: 0.092, curve: 0.026, open: 0.036, teeth: 'row', skew: 0.2, x: 0.012 }, nose: [0, -0.035, 0.31], hair: quiff(0.12, 0.115, 0.2),
  },
  bun: {
    mass: [[[0, 0.07, -0.015], [0.175, 0.205, 0.2], 2.1, 0], [[0, -0.16, 0.05], [0.115, 0.125, 0.14], 2.2, 0.15]],
    clay: (d, x, ax, y, z) => { d = cheek(d, ax, y, z, [0.115, -0.05, 0.13], 0.066, 0.045); d = melt(d, ellipsoid(x, y, z, [0, -0.262, 0.165], [0.045, 0.036, 0.05]), 0.03); d = melt(d, rod(x, y, z, [0, 0.055, 0.18], [0, 0.0, 0.265], 0.018, 0.026), 0.02); d = melt(d, rod(x, y, z, [0, 0.0, 0.265], [0, -0.08, 0.325], 0.029, 0.026), 0.02); d = melt(d, ellipsoid(ax, y, z, [0.022, -0.052, 0.265], [0.015, 0.014, 0.022]), 0.01); return fold(d, ax, y, z, [0.05, -0.05, 0.2], [0.082, -0.13, 0.166], 0.0075); },
    ears: { x: 0.17, y: -0.01, r: 0.066, out: 0.35 }, eyes: { x: 0.07, y: 0.04, r: 0.043, out: 0.2, pupil: 0.56, iris: 0x6f8a52, lid: 0.75, low: -0.6, roll: 0.16 }, brows: { up: 0.082, wide: 0.05, thick: 0.01, arch: 0.03, slant: -0.4, lift: 0.02 },
    mouth: { y: -0.148, w: 0.078, curve: 0.034, open: 0, skew: 0.08 }, nose: [0, -0.08, 0.34], red: 1.1, glasses: { x: 0.074, r: 0.058, c: 0x8f2f3a }, hair: bun(0.115, 0.36, -0.06),
  },
  beard: {
    mass: [[[0, 0.07, -0.015], [0.16, 0.185, 0.19], 2.3, 0], [[0, -0.12, 0.03], [0.262, 0.165, 0.21], 2.8, 0.13]],
    clay: (d, x, ax, y, z) => { d = cheek(d, ax, y, z, [0.13, -0.05, 0.15], 0.072); d = melt(d, rod(ax, y, z, [0.0, 0.078, 0.185], [0.115, 0.07, 0.14], 0.03, 0.022), 0.04); d = melt(d, rod(x, y, z, [0, 0.05, 0.2], [0, -0.02, 0.26], 0.028, 0.04), 0.03); return noseBall([0, -0.04, 0.285], [0.078, 0.064, 0.07], 0.038)(d, x, ax, y, z); },
    ears: { x: 0.19, y: 0.0, r: 0.078, out: 0.6 }, eyes: { x: 0.072, y: 0.034, r: 0.041, out: 0.12, pupil: 0.6, iris: 0x4c3420, lid: 0.48, low: -0.5 }, brows: { up: 0.056, wide: 0.06, thick: 0.031, arch: 0.01, slant: -0.22 },
    mouth: { y: -0.165, w: 0.075, curve: 0.02, open: 0.04, teeth: 'row' }, nose: [0, -0.04, 0.345], red: 1.8, hair: fringe(0.185, 0.07, 0.046), beard: beard({ long: 0.26, wide: 0.27, top: -0.12, tash: 1.3, my: -0.115, mz: 0.265 }),
  },
  curls: {
    mass: [[[0, 0.04, -0.015], [0.21, 0.2, 0.205], 2.1, 0], [[0, -0.13, 0.035], [0.225, 0.13, 0.18], 2.2, 0.12]],
    clay: (d, x, ax, y, z) => { d = cheek(d, ax, y, z, [0.145, -0.085, 0.13], 0.082, 0.05); d = melt(d, ellipsoid(x, y, z, [0, -0.225, 0.165], [0.045, 0.035, 0.045]), 0.03); d = melt(d, rod(x, y, z, [0, 0.03, 0.19], [0, -0.012, 0.26], 0.016, 0.042), 0.03); return melt(d, ellipsoid(ax, y, z, [0.044, -0.026, 0.234], [0.03, 0.023, 0.028]), 0.012); },
    ears: { x: 0.205, y: -0.02, r: 0.068, out: 0.7 }, eyes: { x: 0.082, y: 0.034, r: 0.05, out: 0.12, pupil: 0.6, iris: 0x5b3a20, lid: 0.75, low: -0.65 }, brows: { up: 0.078, wide: 0.055, thick: 0.013, arch: 0.022, slant: -0.15 },
    mouth: { y: -0.1, w: 0.11, curve: 0.04, open: 0.06, teeth: 'gap' }, nose: [0, -0.012, 0.284], hair: curls([0.29, 0.29, 0.26], 0.18, 0.074, 7), freckles: true,
  },
  bob: {
    mass: [[[0, 0.05, -0.015], [0.2, 0.205, 0.2], 2.1, 0], [[0, -0.1, 0.04], [0.2, 0.125, 0.17], 2.1, 0.1]],
    clay: (d, x, ax, y, z) => { d = cheek(d, ax, y, z, [0.125, -0.075, 0.14], 0.078, 0.05); d = melt(d, ellipsoid(x, y, z, [0, -0.225, 0.165], [0.034, 0.03, 0.036]), 0.045); return melt(d, melt(rod(x, y, z, [0, 0.03, 0.18], [0, -0.012, 0.225], 0.012, 0.024), ellipsoid(x, y, z, [0, -0.014, 0.24], [0.034, 0.027, 0.034]), 0.02), 0.02); },
    ears: { x: 0.2, y: -0.02, r: 0.05, out: 0.4 }, eyes: { x: 0.086, y: 0.03, r: 0.056, out: 0.1, pupil: 0.62, iris: 0x4e7d5a, lid: 0.7, low: -0.7, roll: 0.06, gaze: [0.06, 0] }, brows: { up: 0.077, wide: 0.046, thick: 0.012, arch: 0.014, slant: -0.25, lift: 0.012 },
    mouth: { y: -0.122, w: 0.062, curve: 0.02, open: 0.032, teeth: 'row', skew: 0.16, x: 0.014 }, nose: [0, -0.014, 0.27], red: 1.1, hair: bob(0.2),
  },
  tail: {
    mass: [[[0, 0.08, -0.015], [0.178, 0.195, 0.2], 2.2, 0], [[0, -0.155, 0.05], [0.145, 0.155, 0.17], 2.5, 0.13]],
    clay: (d, x, ax, y, z) => { d = cheek(d, ax, y, z, [0.11, -0.035, 0.14], 0.054, 0.05); d = melt(d, lump(x, y, z, [0, -0.262, 0.175], [0.07, 0.05, 0.062], 2.4), 0.035); return longNose(d, x, ax, y, z); },
    ears: { x: 0.175, y: -0.005, r: 0.064, out: 0.5 }, eyes: { x: 0.072, y: 0.038, r: 0.053, out: 0.18, pupil: 0.58, iris: 0x6a4526, lid: 0.62, low: -0.6, roll: 0.05, gaze: [-0.08, 0.02] }, brows: { up: 0.08, wide: 0.055, thick: 0.015, arch: 0.02, slant: -0.12, lift: -0.02 },
    mouth: { y: -0.142, w: 0.115, curve: 0.042, open: 0.05, teeth: 'row', skew: -0.08 }, nose: [0, -0.05, 0.325], hair: tail(0.4), rings: 0xe3b04b,
  },
  moustache: {
    mass: [[[0, 0.075, -0.015], [0.165, 0.21, 0.19], 2.2, 0], [[0, -0.14, 0.035], [0.168, 0.14, 0.165], 2.3, 0.13]],
    clay: (d, x, ax, y, z) => { d = cheek(d, ax, y, z, [0.105, -0.06, 0.13], 0.06, 0.05); d = melt(d, rod(ax, y, z, [0, 0.082, 0.175], [0.105, 0.07, 0.13], 0.028, 0.018), 0.04); d = melt(d, rod(x, y, z, [0, 0.055, 0.19], [0, -0.01, 0.262], 0.024, 0.04), 0.03); d = melt(d, ellipsoid(x, y, z, [0, -0.062, 0.29], [0.06, 0.07, 0.056]), 0.03); return melt(d, ellipsoid(ax, y, z, [0.048, -0.066, 0.252], [0.03, 0.026, 0.032]), 0.012); },
    ears: { x: 0.165, y: -0.02, r: 0.1, out: 0.95 }, eyes: { x: 0.068, y: 0.036, r: 0.04, out: 0.12, pupil: 0.58, iris: 0x5c7f94, lid: 0.42, low: -0.3, roll: 0.24 }, brows: { up: 0.06, wide: 0.055, thick: 0.026, arch: 0.01, slant: -0.4 },
    mouth: { y: -0.196, w: 0.05, curve: 0.014, open: 0 }, nose: [0, -0.07, 0.345], red: 1.6, hair: combOver(0.29, 0.168), beard: () => moustache(1.5, -0.142, 0.238, 0.075),
  },
  flat: {
    mass: [[[0, 0.06, -0.015], [0.2, 0.185, 0.2], 2.7, 0], [[0, -0.125, 0.035], [0.218, 0.14, 0.185], 3, 0.11]],
    clay: (d, x, ax, y, z) => { d = melt(d, rod(ax, y, z, [0, 0.085, 0.185], [0.12, 0.08, 0.145], 0.024, 0.02), 0.04); d = melt(d, lump(x, y, z, [0, -0.22, 0.18], [0.085, 0.05, 0.06], 2.6), 0.04); d = melt(d, rod(x, y, z, [0, 0.045, 0.19], [0, -0.03, 0.248], 0.02, 0.034), 0.03); d = melt(d, ellipsoid(x, y, z, [0, -0.044, 0.255], [0.046, 0.036, 0.042]), 0.02); return melt(d, ellipsoid(ax, y, z, [0.054, -0.048, 0.222], [0.034, 0.028, 0.032]), 0.012); },
    ears: { x: 0.2, y: -0.01, r: 0.058, out: 0.35 }, eyes: { x: 0.082, y: 0.034, r: 0.044, out: 0.1, pupil: 0.62, iris: 0x3f2a1c, lid: 0.22, low: -0.5, gaze: [0.12, 0] }, brows: { up: 0.052, wide: 0.06, thick: 0.02, arch: 0.006, slant: 0.05, lift: 0.036 },
    mouth: { y: -0.136, w: 0.082, curve: 0.016, open: 0, skew: 0.22, x: 0.012, line: 1.5 }, nose: [0, -0.044, 0.29], hair: flatTop([0.196, 0.13, 0.185], 0.235), beard: goatee(-0.225, 0.205),
  },
};

// ---- from a description to a shape ---------------------------------------------------------------

const lift = (f: Form): Form => (x, y, z) => f(x, y - HEAD_Y, z);
const LO: P3 = [-0.42, 0.93, -0.5], HI: P3 = [0.42, 1.92, 0.4];

export interface Head {
  skin: Shape; whiskers: Shape | null;
  /** Eyes, brows and what they wear. */
  features: Shape;
  mouths: Record<Mood, Shape>;
  tears: Shape;
  hair: Record<Cut, Shape>;
  fit: Fit;
}
export function buildHead(f: Face, k = 1): Head {
  const head = headForm(f), hair = f.hair(head), whiskers = f.beard?.(head), solid: Form = whiskers ? (x, y, z) => Math.min(head(x, y, z), whiskers(x, y, z)) : head;
  const bone = [B.head, B.head, 0] as const, red = f.red ?? 0.8;
  const skin = carve(lift(head), [-0.36, 1.03, -0.27], [0.36, 1.7, 0.4], 0.0062 * k, (x, Y, z) => {
    const y = Y - HEAD_Y, warm = Math.min(1, red * 0.42 * bell(Math.hypot(x - f.nose[0], y - f.nose[1], z - f.nose[2]), 0.062) + 0.2 * bell(Math.hypot(Math.abs(x) - 0.15, y + 0.06), 0.07) * ease(0.02, 0.12, z) + 0.28 * ease(f.ears.x + 0.004, f.ears.x + 0.04, Math.abs(x)));
    return { c: [1, 1 - 0.34 * warm, 1 - 0.4 * warm], slot: Slot.skin, tile: TILE.none, shine: 0.04, bone };
  }, { shade: lift(solid) });
  const strands = (form: Form) => carve(lift(form), LO, HI, 0.0064 * k, (_x, y) => { const v = 0.94 + 0.12 * ease(1.2, 1.7, y); return { c: [v, v, v], slot: Slot.hair, tile: TILE.none, shine: 0.08, bone }; }, { shade: lift((x, y, z) => Math.min(solid(x, y, z), form(x, y, z))) });
  const line = hatLine(f);
  const under = pressed(head, hair, (y) => 0.017 + Math.max(0, line - 0.045 - y) * 1.4), tied = pressed(head, hair, (y) => 0.016 + Math.max(0, Math.abs(y - line - 0.028) - 0.042) * 3.2), low = pressed(head, hair, (y) => 0.006 + Math.max(0, -0.05 - y) * 1.1);
  return {
    skin, whiskers: whiskers ? strands(whiskers) : null, features: features(f, solid), tears: tears(f, solid),
    mouths: Object.fromEntries(MOODS.map((mood) => [mood, mouth(f, solid, mood)])) as Record<Mood, Shape>, hair: { full: strands(hair), hat: strands(under), band: strands(tied), low: strands(low) }, fit: measure(head, hair, under, solid, line),
  };
}

// ---- hats ----------------------------------------------------------------------------------------

const POW = 2.35;
const level = (x: number, y: number, z: number) => (Math.abs(x / HEAD[0]) ** POW + Math.abs(y / HEAD[1]) ** POW + Math.abs(z / HEAD[2]) ** POW) ** (1 / POW);
/** Hats come down to the top of the brows. */
const hatLine = (f: Face) => Math.min(0.15, Math.max(0.112, 0.01 + f.eyes.y + f.brows.up + f.brows.arch + Math.max(0, f.brows.lift ?? 0) * 0.5));
/** Hair that comes no further off the head than `room` at each height. */
const pressed = (head: Form, hair: Form, room: (y: number) => number): Form => (x, y, z) => -melt(-hair(x, y, z), -(head(x, y, z) - room(y)), 0.012);

function measure(head: Form, hair: Form, under: Form, solid: Form, line: number): Fit {
  /** How far out a form comes in a direction, from a point inside it. */
  const reach = (f: Form, from: V3, d: V3) => { let t = 0.62; while (t > 0 && f(from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t) > 0) t -= 0.003; return t; };
  const crown: Form = (x, y, z) => Math.min(head(x, y, z), under(x, y, z)), at0 = (y: number): V3 => [0, y, -0.02];
  const w = Math.max(reach(crown, at0(line), [1, 0, 0]), reach(crown, at0(line), [-1, 0, 0])), f = reach(crown, at0(line), [0, 0, 1]) - 0.02, b = reach(crown, at0(line), [0, 0, -1]) + 0.02;
  const r = (1 - (SITS / HEAD[1]) ** POW) ** (1 / POW), c = { x: w / (HEAD[0] * r), z: (f + b) / 2 / (HEAD[2] * r), y: 1, dz: (f - b) / 2, dy: line - SITS };
  const band = { x: (w + 0.016) / 0.272, z: ((f + b) / 2 + 0.016) / 0.262, dz: c.dz, dy: c.dy };
  // Not too narrow for how deep it is, or a round hat would look squashed.
  c.x = Math.max(c.x, c.z * 0.84); c.y = (c.x + c.z) / 2;
  const dirs: V3[] = [];
  for (let i = 1; i < 260; i++) { const y = i / 260, a = i * 2.39996, q = Math.sqrt(1 - y * y); dirs.push([Math.sin(a) * q, y, Math.cos(a) * q]); }
  const crownPoints = dirs.map((d): V3 => { const t = reach(crown, at0(line), d); return [d[0] * t, line + d[1] * t, -0.02 + d[2] * t]; });
  // Bigger until nothing sticks out.
  for (let i = 0; i < 80; i++) {
    const out = crownPoints.filter((p) => level(p[0] / c.x, SITS + (p[1] - line) / c.y, (p[2] - c.dz) / c.z) > 1.05);
    if (!out.length) break;
    const high = out.some((p) => p[1] > line + 0.1), low = out.some((p) => p[1] <= line + 0.1);
    if (high) c.y *= 1.01;
    if (low || c.y > c.x * 1.12) { c.x *= 1.008; c.z *= 1.008; }
  }
  // The whole head, with ears and beard.
  let hx = 0, hf = 0, hb = 0;
  for (let y = -0.2; y < 0.2; y += 0.02) { for (let z = -0.14; z < 0.1; z += 0.03) hx = Math.max(hx, reach(solid, [0, y, z], [1, 0, 0]) / (1 - 0.7 * (z / 0.26) ** 2) ** 0.4); hb = Math.max(hb, reach(head, at0(y), [0, 0, -1]) + 0.02); if (y > 0.02) hf = Math.max(hf, reach(head, at0(y), [0, 0, 1]) - 0.02); }
  const top = reach(head, [0, 0, -0.01], [0, 1, 0]), hood = { x: hx / (HEAD[0] * 1.1), z: Math.max(0.9, (hf + hb) / 2 / HEAD[2]), y: Math.max(0.92, top / HEAD[1]), dz: (hf - hb) / 2 };
  const all: V3[] = dirs.concat(dirs.map(([x, y, z]): V3 => [x, -y * 0.35, z])).filter((d) => d[2] < 0.55 || d[1] > 0.6).map((d) => { const t = reach(head, at0(0), d); return [d[0] * t, d[1] * t, -0.02 + d[2] * t]; });
  for (let i = 0; i < 60; i++) {
    const out = all.filter((p) => level(p[0] / hood.x, p[1] / (p[1] > 0 ? hood.y : 1), (p[2] - hood.dz) / hood.z) > 1.07);
    if (!out.length) break;
    if (out.some((p) => Math.abs(p[0]) > 0.12)) hood.x *= 1.008;
    if (out.some((p) => Math.abs(p[2]) > 0.1)) hood.z *= 1.008;
    if (out.some((p) => p[1] > 0.1)) hood.y *= 1.008;
  }
  // A ring on top of the hair, where a party hat stands.
  const ring = (f: Form) => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return reach(f, [Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12 - 0.02], [0, 1, 0]); }), full = ring((x, y, z) => Math.min(head(x, y, z), hair(x, y, z))), middle = reach((x, y, z) => Math.min(head(x, y, z), hair(x, y, z)), [0, 0, -0.02], [0, 1, 0]);
  const mean = (l: number[]) => l.reduce((p, q) => p + q, 0) / l.length, messy = Math.max(...full) - Math.min(...full) > 0.07 || middle > Math.max(...full) + 0.09, seat = messy ? ring(crown) : full;
  const tall = Math.max(middle, ...full);
  return { crown: c, band, hood, top: { up: mean(seat) - 0.232, cut: messy ? 'hat' : 'full', chin: -reach(head, [0, 0, 0.1], [0, -1, 0]), x: reach(solid, at0(-0.08), [1, 0, 0]) + 0.014 }, over: Math.max(0, tall - 0.44) };
}

const INSIDE = 0x4a1518, TONGUE = 0xc75f5c, TEETH = 0xfffaf0;
/** Works out how far every point of the upper lids goes down when the eyes close, so that their edge lands on the lower lid. */
function shutters(s: Shape, e: Eyes): Shape {
  for (let i = 0; i < s.anim.length / 4; i++) {
    if (s.anim[i * 4] !== Motion.lid) continue;
    const [x, y, z] = [0, 1, 2].map((c) => s.pos[i * 3 + c] - s.anim[i * 4 + 1 + c]), r = Math.hypot(x, y, z), roll = Math.sign(s.anim[i * 4 + 1]) * (e.roll ?? 0);
    const up = Math.asin(y / r), along = Math.asin(Math.max(-1, Math.min(1, (y * Math.cos(roll) + x * Math.sin(roll)) / r)));
    const share = Math.max(0, Math.min(1.08, (Math.PI / 2 - along) / (Math.PI / 2 - e.lid)));
    // In steps, because a file holds only so many different motions.
    s.anim[i * 4] += Math.round(Math.max(0, share * (up - along + e.lid - (e.low ?? -0.5))) * 45) / 45 / LID_TURN;
  }
  return s;
}
/** Darker and redder than the skin round it, whatever colour that is. */
const LIP = { c: 0x9c5c56, slot: Slot.skin, shine: 0.05 };
function features(f: Face, solid: Form): Shape {
  const s = new Fine(0, true), { eyes: e, brows: b } = f;
  const depth = Math.max(front(solid, e.x, e.y), front(solid, e.x, e.y + e.r * 0.6)) + e.r * ((e.out ?? 0.42) - 0.45);
  const skin = (k: number, shine = 0.04) => ({ c: [0, 0, 0].reduce((v) => (v << 8) | Math.round(255 * k), 0), slot: Slot.skin, shine });
  s.bone(B.eyes, () => {
    for (const k of [1, -1]) {
      s.at(k * e.x, HEAD_Y + e.y, depth, () => s.moving(Motion.eye, [0, 0, 0], () => {
        s.ball(0, 0, 0, e.r, { c: 0xfdfaf2, shine: 0.3 }, { seg: 26 });
        // A cap of the ball in one direction, a little proud of it.
        const [gx, gy] = e.gaze ?? [0, 0];
        const cap = (a: number, up: number, c: number, shine: number) => s.at(0, 0, 0, () => s.ball(0, 0, 0, e.r * up, { c, shine }, { seg: 24, to: a / Math.PI }), { rx: Math.PI / 2 - gy, ry: gx - k * 0.06 });
        cap(e.pupil * 1.08, 1.008, 0x2a1c18, 0.3); cap(e.pupil * 0.98, 1.016, e.iris, 0.3); cap(e.pupil * 0.56, 1.026, 0x120c0c, 0.3);
        const p = e.pupil * 0.5, t = gx - k * 0.06 - p, q = gy + p, R = e.r * 0.975;
        s.ball(Math.sin(t) * Math.cos(q) * R, Math.sin(q) * R, Math.cos(t) * Math.cos(q) * R, e.r * e.pupil * 0.2, { c: 0xffffff }, { seg: 9 });
        // Lids, with a thick edge.
        const lid = (edge: number, top: boolean) => {
          const L = e.r * 1.1, c = skin(top ? 0.9 : 0.94);
          s.ball(0, 0, 0, L, c, { seg: 28, from: top ? 0 : 0.5 - edge / Math.PI, to: top ? 0.5 - edge / Math.PI : 1 });
          s.tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12 - 0.5) * Math.PI * 1.1; return [Math.sin(a) * Math.cos(edge) * L * 0.985, Math.sin(edge) * L, Math.cos(a) * Math.cos(edge) * L * 0.985]; }), e.r * 0.075, skin(0.8), { seg: 8, smooth: 20 });
        };
        // The upper lid comes down to the lower one when the eyes close.
        s.moving(Motion.lid, [0, 0, 0], () => s.at(0, 0, 0, () => lid(e.lid, true), { rz: -k * (e.roll ?? 0) }));
        if (e.low !== undefined) lid(e.low, false);
      }));
    }
  });
  s.bone(B.brows, () => s.moving(Motion.own, [0, HEAD_Y + e.y + b.up, front(solid, e.x, e.y + b.up)], () => {
    for (const k of [1, -1]) {
      const pts = [-1, -0.5, 0, 0.5, 1].map((u): V3 => {
        const x = k * (e.x + u * b.wide), y = e.y + b.up + b.arch * (1 - u * u) - u * b.slant * -b.wide + (k > 0 ? (b.lift ?? 0) : 0);
        const dy = y - e.y, dx = x - k * e.x, ball = Math.hypot(dx, dy) < e.r ? depth + Math.sqrt(e.r ** 2 - dx * dx - dy * dy) : -1;
        return [x, y + HEAD_Y, Math.max(front(solid, x, y), ball) + b.thick * 0.3];
      });
      s.tube(pts, [0.62, 1, 1.05, 0.85, 0.35].map((v) => v * b.thick), { c: 0xd8d8d8, slot: Slot.hair, shine: 0.05 }, { seg: 12, smooth: 18, flat: 0.7 });
    }
  }));
  if (f.glasses) s.bone(B.head, () => {
    const g = f.glasses!, z = Math.max(front(solid, e.x, e.y + g.r * 0.5), front(solid, e.x + g.r * 0.7, e.y), depth + e.r * 0.8) + 0.02, ear = f.ears, c = { c: g.c, shine: 0.35 };
    for (const k of [1, -1]) {
      s.tube(Array.from({ length: 28 }, (_, i): V3 => { const a = (i / 28) * Math.PI * 2; return [k * (g.x + Math.cos(a) * g.r), HEAD_Y + e.y - 0.004 + Math.sin(a) * g.r * 0.92, z - Math.max(0, Math.cos(a)) * 0.012]; }), 0.0085, c, { seg: 9, smooth: 56, closed: true });
      s.tube([[k * (g.x + g.r), HEAD_Y + e.y, z - 0.012], [k * (Math.max(ear.x, g.x + g.r) + 0.012), HEAD_Y + e.y + 0.004, z - 0.07], [k * (ear.x + 0.014), HEAD_Y + ear.y + 0.052, 0.0]], 0.0065, c, { seg: 8, smooth: 14 });
    }
    s.tube([[g.x - g.r, HEAD_Y + e.y, z], [0, HEAD_Y + e.y + 0.012, z + 0.006], [g.r - g.x, HEAD_Y + e.y, z]], 0.008, c, { seg: 8, smooth: 10 });
  });
  if (f.rings) s.bone(B.head, () => { for (const k of [1, -1]) s.at(k * (f.ears.x + 0.028), HEAD_Y + f.ears.y - f.ears.r * 1.35, -0.02, () => s.tube(Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [0, Math.sin(a) * 0.026, Math.cos(a) * 0.026]; }), 0.006, { c: f.rings!, shine: 0.6 }, { seg: 8, smooth: 32, closed: true })); });
  if (f.freckles) s.bone(B.head, () => { for (let i = 0; i < 16; i++) { const k = i % 2 ? 1 : -1, x = k * (0.05 + ((i * 0.618) % 1) * 0.12), y = -0.03 - ((i * 0.377) % 1) * 0.05, z = front(solid, x, y); s.at(x, y + HEAD_Y, z, () => s.ball(0, 0, 0, [0.0062, 0.0056, 0.0022], { c: 0xc98d70, slot: Slot.skin }, { seg: 8 }), { ry: x * 4 }); } });
  return shutters(s.shape(), e);
}

/** The same mouth in another mood. Everybody smiles their own smile. */
function feeling(m: Mouth, mood: Mood): Mouth {
  const { w, y, curve } = m;
  switch (mood) {
    case 'happy': return m;
    case 'calm': return { ...m, w: w * 0.78, curve: curve * 0.35, open: 0 };
    case 'joy': return { ...m, y: y + 0.004, w: w * 1.02, curve: Math.max(curve, 0.034), open: Math.max(m.open * 1.25, 0.062), teeth: m.teeth ?? 'row' };
    case 'talk': return { ...m, w: w * 0.68, curve: curve * 0.4, open: 0.04, teeth: 'row', skew: 0 };
    case 'sad': return { ...m, y: y + 0.012, w: w * 0.8, curve: -0.026, open: 0, skew: 0 };
    case 'angry': return { ...m, y: y + 0.014, w: w * 0.88, curve: -0.014, open: 0.034, teeth: 'grit', skew: 0 };
    case 'gasp': return { ...m, y: y + 0.024, w: 0.034, curve: 0, open: 0.066, teeth: undefined, skew: 0 };
    case 'wail': return { ...m, y: y + 0.03, w: w * 0.92, curve: -0.024, open: 0.074, teeth: undefined, skew: 0 };
  }
}
function mouth(f: Face, solid: Form, mood: Mood): Shape {
  const s = new Fine(0, true), m = feeling(f.mouth, mood), on = (x: number, y: number, out: number): V3 => [x, y + HEAD_Y, front(solid, x, y) + out];
  s.bone(B.mouth, () => s.moving(Motion.own, [m.x ?? 0, HEAD_Y + m.y, front(solid, m.x ?? 0, m.y)], () => {
    const mx = m.x ?? 0, upper = (u: number) => m.y + m.curve * u * u + (m.skew ?? 0) * u * m.w, gape = (u: number) => m.open * Math.max(0, 1 - u * u) ** 0.62;
    // Pieces of the mouth lie on the face one over the other.
    const patch = (hi: (u: number) => number, lo: (u: number) => number, from: number, to: number, out: number, c: number, shine: number) => s.cloth(30, 8, (a, v) => { const u = from + (to - from) * a; return on(mx + u * m.w, hi(u) + (lo(u) - hi(u)) * v, out); }, { c, shine }, { centre: [0, HEAD_Y, -0.4] });
    if (m.open) {
      patch(upper, (u) => upper(u) - gape(u), -0.97, 0.97, 0.002, INSIDE, 0);
      patch((u) => upper(u) - gape(u) * 0.62 - 0.004 + 0.012 * u * u, (u) => upper(u) - gape(u) * 0.97, -0.62, 0.62, 0.0035, TONGUE, 0.1);
      if (m.teeth) { const t = (u: number) => upper(u) - Math.min(gape(u) * 0.9, m.open * (m.teeth === 'grit' ? 0.88 : 0.4)); if (m.teeth === 'gap') { patch(upper, t, -0.84, -0.075, 0.004, TEETH, 0.3); patch(upper, t, 0.075, 0.84, 0.004, TEETH, 0.3); } else patch(upper, t, -0.82, 0.82, 0.004, TEETH, 0.3); }
      const ring = Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * Math.PI * 2, u = Math.cos(a) * 1.01; return on(mx + u * m.w, Math.sin(a) > 0 ? upper(u) : upper(u) - gape(u), 0.002); });
      s.tube(ring, 0.005 * (m.line ?? 1), LIP, { seg: 7, smooth: 60, closed: true });
    } else {
      const n = 13, pts = Array.from({ length: n }, (_, i) => { const u = (i / (n - 1)) * 2 - 1; return on(mx + u * m.w, upper(u), 0.001); });
      s.tube(pts, pts.map((_, i) => 0.0035 + 0.0042 * Math.sin((i / (n - 1)) * Math.PI)).map((v) => v * (m.line ?? 1)), LIP, { seg: 8, smooth: 26 });
    }
  }));
  return s.shape();
}

/** A stream down each cheek, and drops that fly off to the sides. */
function tears(f: Face, solid: Form): Shape {
  const s = new Fine(0, true), water = { c: 0x8fd8f7, shine: 0.7 }, { x, y, r } = f.eyes;
  const on = (px: number, py: number, out: number): V3 => [px, HEAD_Y + py, front(solid, px, py) + out];
  s.bone(B.head, () => s.both(() => {
    s.tube([on(x + r * 0.3, y - r * 0.9, 0.004), on(x + r * 0.6, y - r * 2.1, 0.006), on(x + r * 0.7, y - r * 3.4, 0.006), on(x + r * 0.4, y - r * 4.6, 0.004)], [0.01, 0.016, 0.018, 0.021], water, { seg: 10, smooth: 12 });
    s.moving(Motion.bob, [0.2, 1.4, 0.2], () => { for (const [a, b, c, q] of [[0.2, 1.43, 0.3, 0.019], [0.265, 1.455, 0.32, 0.023], [0.33, 1.42, 0.32, 0.018], [0.37, 1.35, 0.31, 0.014]]) s.ball(a, b, c, [q, q * 1.25, q], water, { seg: 10 }); });
  }));
  return s.shape();
}
