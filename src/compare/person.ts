import { faceZ, HEAD, headPoint } from '../models/people/body';
import { B, HEAD_Y } from '../models/people/rig';
import { Slot } from '../models/kit/paint';
import { bell, block, carve, cut, ease, ellipsoid, lumps, melt, mixf, rod, type Form, type Look, type P3 } from './clay';
import { Fine } from './fine';
import { join, type Shape } from './mesh';
import { TILE } from './tiles';

/**
 * One character at higher quality, on the same skeleton and with the same proportions as everybody in the game, so all
 * animations, hats and tools fit. They wear the knitted sweater, plain trousers and work boots.
 */

/** sRGB hex to the linear numbers that shapes store. */
export const ink = (hex: number, k = 1): P3 => { const f = (s: number) => { const v = ((hex >> s) & 255) / 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * k; }; return [f(16), f(8), f(0)]; };
const blend = (a: P3, b: P3, t: number): P3 => [mixf(a[0], b[0], t), mixf(a[1], b[1], t), mixf(a[2], b[2], t)];
const times = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];

// ---- head ------------------------------------------------------------------------------------

const POW = 2.35;
/** The skull that hair and hats are fitted to, measured from the middle of the head. */
const skull: Form = (x, y, z) => {
  const t = Math.max(0, -y / HEAD[1]), jx = x / (1 - t * t * 0.2), jz = (z - t * 0.012) / (1 - t * t * 0.1);
  return ((Math.abs(jx / HEAD[0]) ** POW + Math.abs(y / HEAD[1]) ** POW + Math.abs(jz / HEAD[2]) ** POW) ** (1 / POW) - 1) * 0.255;
};
const EYE = { x: 0.099, y: 0.006 } as const;
const MOUTH = -0.128;

const smileAt = (x: number) => MOUTH - 0.012 + (Math.abs(x) / 0.062) ** 2 * 0.026;

const headForm: Form = (X, Y, z) => {
  const x = Math.abs(X), y = Y - HEAD_Y;
  let d = skull(x, y, z);
  // Soft cheeks, a small chin, and a brow over the eyes.
  d = melt(d, ellipsoid(x, y, z, [0.118, -0.088, 0.146], [0.08, 0.066, 0.074]), 0.07);
  d = melt(d, ellipsoid(x, y, z, [0, -0.222, 0.146], [0.056, 0.04, 0.058]), 0.07);
  d = melt(d, rod(x, y, z, [0.0, 0.086, 0.226], [0.15, 0.08, 0.186], 0.01, 0.008), 0.07);
  // Hollows for the eyes, and the fold of the lid over them.
  d = cut(d, ellipsoid(x, y, z, [EYE.x, EYE.y, 0.262], [0.056, 0.064, 0.026]), 0.03);
  // The nose: hardly a bridge, and a round tip.
  d = melt(d, rod(x, y, z, [0, 0.01, 0.232], [0, -0.036, 0.256], 0.01, 0.018), 0.05);
  d = melt(d, ellipsoid(x, y, z, [0, -0.043, 0.27], [0.0275, 0.0235, 0.026]), 0.02);
  d = melt(d, ellipsoid(x, y, z, [0.021, -0.049, 0.254], [0.013, 0.0115, 0.014]), 0.016);
  // A smile, pressed into the face, with a dimple at each end and a hint of a lower lip.
  const m = y - smileAt(x), fz = z - 0.243 + x * x * 1.3;
  d = melt(d, ellipsoid(x, m, fz, [0, -0.016, -0.012], [0.032, 0.011, 0.0125]), 0.026);
  if (x < 0.08) d = cut(d, Math.hypot(m, Math.max(0, x - 0.056) * 1.4, (z - 0.258 + x * x * 1.5) * 0.35) - 0.003, 0.01);
  d = cut(d, ellipsoid(x, y, z, [0.069, MOUTH + 0.018, 0.246], [0.006, 0.01, 0.008]), 0.014);
  // Ears with a rim and a hollow.
  const ex = x - 0.262, ey = y + 0.012, ez = z + 0.012, a = 0.42, rx = ex * Math.cos(a) - ez * Math.sin(a), rz = ex * Math.sin(a) + ez * Math.cos(a), tilt = ey * 0.97 + rz * 0.2;
  const w = 0.043 + ey * 0.16, ring = Math.hypot(rz / w, tilt / 0.059);
  const ear = Math.hypot(Math.max(0, ring - 0.8) * 0.05, (rx - 0.012 - ring * ring * 0.01) * 1) - 0.0135;
  d = melt(d, ear, 0.024);
  d = cut(d, ellipsoid(rx, tilt, rz, [0.026, -0.004, 0.006], [0.013, 0.03, 0.02]), 0.012);
  // Neck.
  return melt(d, rod(X, Y, z, [0, 1.0, -0.012], [0, 1.16, 0.004], 0.082, 0.076), 0.05);
};

const headLook = (X: number, Y: number, z: number): Look => {
  const x = Math.abs(X), y = Y - HEAD_Y;
  let c: P3 = [1, 1, 1];
  // Warm cheeks, nose and ears.
  const blush = 0.62 * bell(Math.hypot(x - 0.158, (y + 0.076) * 1.2), 0.044) * ease(0.02, 0.1, z) + 0.28 * bell(Math.hypot(x, y + 0.046), 0.03) * ease(0.24, 0.27, z) + 0.3 * ease(0.258, 0.285, x);
  c = blend(c, [1.06, 0.7, 0.64], blush);
  const m = y - smileAt(x), lip = ease(0.05, 0.02, x) * bell(m + 0.012, 0.009) * ease(0.18, 0.22, z);
  c = blend(c, [1, 0.72, 0.68], lip * 0.6);
  c = blend(c, [0.95, 0.84, 0.82], 0.4 * bell(Math.hypot(x - EYE.x, (y - EYE.y) * 0.9), 0.066) * ease(0.1, 0.18, z));
  if (y < -0.24) c = times(c, 0.92);
  return { c, slot: Slot.skin, tile: TILE.skin, shine: lip * 0.22, bone: [B.head, B.head, 0] };
};

// ---- hair ------------------------------------------------------------------------------------

const scalp = (turn: number, down: number, k: number) => { const p = headPoint(turn, down, k); return [p[0], p[1], p[2]] as P3; };
const hairEdge = (turn: number) => { const c = Math.cos(turn); return c > 0 ? mixf(1.42, 0.92, c ** 1.3) : mixf(1.42, 1.98, (-c) ** 0.8); };

/** What lies close to the skin, under the strands. */
const capForm: Form = (x, y, z) => {
  const h = y - HEAD_Y, turn = Math.atan2(x, z), tilt = Math.acos(Math.max(-1, Math.min(1, h / Math.hypot(x, h, z))));
  return -melt(-(skull(x, h, z) - 0.022), (hairEdge(turn) - 0.03 - tilt) * 0.27, 0.03);
};

/**
 * One strand: a flat tube along a curve, pointed at the end, with the furrows of a comb in it. It lies flat against
 * the head. `r` is half its width.
 */
function strand(s: Fine, pts: P3[], r: number, o: { flat?: number; root?: number; tip?: number; tone?: number; end?: number } = {}) {
  const n = 18, seg = 20, m = pts.length - 1, flat = o.flat ?? 0.42, tone = 1 + (o.tone ?? 0);
  const curve = (t: number): P3 => {
    const f = Math.min(0.9999, Math.max(0, t)) * m, k = Math.floor(f), u = f - k, [a, b, c, d] = [pts[Math.max(0, k - 1)], pts[k], pts[k + 1], pts[Math.min(m, k + 2)]];
    return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u)) as unknown as P3;
  };
  const furrows = 5, phase = tone * 40;
  s.strip(n, seg, (v, u) => {
    const p = curve(v), q = curve(v + 0.02), b = curve(v - 0.02), t = [q[0] - b[0], q[1] - b[1], q[2] - b[2]], tl = Math.hypot(t[0], t[1], t[2]);
    let ox = p[0], oy = p[1] - HEAD_Y + 0.02, oz = p[2];
    const dot = (ox * t[0] + oy * t[1] + oz * t[2]) / (tl * tl);
    ox -= t[0] * dot; oy -= t[1] * dot; oz -= t[2] * dot;
    const ol = Math.hypot(ox, oy, oz); ox /= ol; oy /= ol; oz /= ol;
    const sx = (t[1] * oz - t[2] * oy) / tl, sy = (t[2] * ox - t[0] * oz) / tl, sz = (t[0] * oy - t[1] * ox) / tl;
    const w = r * (v < 0.42 ? mixf(o.root ?? 0.6, 1, ease(0, 0.42, v)) : mixf(1, o.tip ?? 0.04, ((v - 0.42) / 0.58) ** 2.1));
    const a = u * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), k = 1 + 0.05 * Math.cos(ca * furrows * 3.1 + phase + v * 2) * (1 - v * 0.5);
    return { at: [p[0] + (sx * ca + ox * sa * flat) * w * k, p[1] + (sy * ca + oy * sa * flat) * w * k, p[2] + (sz * ca + oz * sa * flat) * w * k], uv: [ca * r + phase, v * 0.24], shade: tone * mixf(0.78, 1.3, ease(0, 0.8, v)) * mixf(0.7, 1, ease(-0.6, 0.5, sa)) };
  }, Slot.hair, TILE.hair, 0.16);
}

/** Hair swept back from the forehead, short at the sides: the game's style "swept". */
function hair(): Shape {
  const s = new Fine(0, true), wob = (i: number, k = 1) => (((Math.sin(i * 12.9898) * 43758.5453) % 1) * k);
  s.bone(B.head, () => {
    // Sides and back, in rows like roof tiles from the bottom up.
    for (const [row, from, n] of [[0, 0.66, 17], [1, 0.42, 15], [2, 0.16, 12]] as const) for (let i = 0; i < n; i++) {
      const t = ((i + (row % 2) * 0.5 + wob(i + row * 9, 0.2)) / n) * Math.PI * 2;
      if (Math.cos(t) > 0.5) continue;
      const e = hairEdge(t), a = from * e, b = Math.min(e + 0.03, a + e * (0.52 + wob(i * 3 + row, 0.08))), drift = Math.sin(t) * -0.2 + wob(i * 7 + row, 0.09);
      strand(s, [scalp(t, a, 1.0), scalp(t + drift * 0.3, mixf(a, b, 0.33), 1.1 + row * 0.022), scalp(t + drift * 0.75, mixf(a, b, 0.7), 1.09 + row * 0.02), scalp(t + drift * 1.2, b + wob(i, 0.05), 1.025)], 0.068 + wob(i + 4, 0.012), { flat: 0.42, tone: wob(i + row * 5, 0.09) });
    }
    // In front of the ears.
    for (const k of [1, -1]) strand(s, [scalp(k * 1.12, 0.8, 1.02), scalp(k * 1.2, 1.1, 1.09), scalp(k * 1.27, 1.4, 1.055), scalp(k * 1.24, 1.66, 1.01)], 0.05, { flat: 0.4 });
    // The quiff: up from the forehead, over, and back, leaning to one side.
    const wave = (n: number, wide: number, back: number, up: number, r: number, seed: number) => {
      for (let i = 0; i < n; i++) {
        const u = (i / (n - 1)) * 2 - 1, t = u * wide, k = 1 - u * u, lean = 0.055 + wob(i + seed, 0.03), x = Math.sin(t) * 0.225;
        strand(s, [
          scalp(t, 0.93 - back * 1.6 + u * u * 0.2 + wob(i + seed * 3, 0.05), 0.985), scalp(t * 1.02 + 0.02, 0.78 - back * 1.6 + u * u * 0.08, 1.15 + up * 0.7 + k * 0.07 + wob(i + seed * 7, 0.03)),
          [x + lean * 0.35, HEAD_Y + 0.29 + up + k * 0.06 + wob(i * 11 + seed, 0.018), 0.128 - back],
          [x * 0.94 + lean * 0.8, HEAD_Y + 0.32 + up * 0.9 + k * 0.045 - u * u * 0.03 + wob(i * 5 + seed, 0.018), 0.0 - back],
          [x * 0.82 + lean * 1.1, HEAD_Y + 0.285 + up * 0.5 - u * u * 0.05, -0.115 - back * 0.8],
          scalp(Math.PI - t * 0.7 - lean, 0.86 + wob(i, 0.12), 1.05),
        ], r + wob(i * 5 + seed, 0.008), { flat: 0.5, root: 0.62, tone: wob(i * 3 + seed, 0.1) });
      }
    };
    wave(6, 0.95, 0.1, 0.0, 0.064, 3);
    wave(7, 0.9, 0.045, 0.022, 0.062, 11);
    wave(7, 0.84, 0, 0.028, 0.056, 23);
    // A few that won't lie down.
    strand(s, [scalp(0.3, 0.98, 1.0), scalp(0.36, 0.84, 1.17), scalp(0.5, 0.92, 1.25), scalp(0.6, 1.12, 1.17)], 0.02, { flat: 0.6 });
    strand(s, [scalp(Math.PI - 0.2, 0.3, 1.12), scalp(Math.PI - 0.1, 0.46, 1.28), scalp(Math.PI + 0.12, 0.66, 1.34)], 0.024, { flat: 0.6 });
  });
  return s.shape();
}

// ---- clothes ---------------------------------------------------------------------------------

const trunkBone = (y: number) => [B.hips, B.chest, ease(0.66, 0.82, y)] as const;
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
  return { c: hem ? GREEN_DARK : GREEN, tile: TILE.knit, pattern: hem ? 2 : 1, uv: [((a / (Math.PI * 2)) * ROUND) / 8, ((y - BAND) * UP) / 8], bone: y > 0.6 ? trunkBone(y) : [B.hips, x > 0 ? B.thighL : B.thighR, (1 - ease(0.5, 0.6, y)) * 0.5 * ease(0, 0.09, Math.abs(x))] };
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
const legForm: Form = (x, y, z) => {
  const mx = 0.098 + (0.57 - y) * 0.012, a = Math.atan2(z, x - mx);
  let r = 0.071 + ease(0.2, 0.5, y) * 0.016 - ease(0.47, 0.56, y) * 0.01;
  r += bell(y - 0.185, 0.03) * 0.005;
  let d = Math.hypot(x - mx, z * 0.97 + 0.004) - r;
  // Creases behind the knee, across the lap, and where they rest on the boots.
  d += bell(y - 0.335, 0.05) * 0.0055 * Math.sin(y * 135 + a * 1.2) * (0.3 + 0.7 * Math.max(0, -Math.sin(a)));
  d += bell(y - 0.205, 0.038) * 0.006 * Math.sin(y * 150 + 1.6 * Math.sin(a * 2 + 1));
  d += bell(y - 0.5, 0.04) * 0.004 * Math.sin((y + (x - mx) * 0.7) * 120) * Math.max(0, Math.sin(a));
  // The seam down the outside.
  d += 0.0028 * bell(a, 0.05) - 0.0018 * bell(a - 0.12, 0.05);
  // Turned up at the bottom.
  const turn = melt(Math.max(Math.hypot(x - mx, z * 0.97 + 0.004) - 0.0835 - 0.002 * lumps(x * 30, y * 9, z * 30), Math.abs(y - 0.142) - 0.024), 1, 0.001);
  d = Math.max(d, 0.13 - y);
  return Math.min(d, Math.hypot(Math.max(turn, -0.004) + 0.004, 0) - 0.004);
};
const trousers: Form = (x, y, z) => {
  const l = legForm(Math.abs(x), y, z), seat = ellipsoid(x, y, z, [0, 0.585, -0.004], [0.166, 0.105, 0.122]);
  const d = Math.max(melt(l, seat, 0.03), y - 0.66), ax = Math.abs(x), hole = Math.max(Math.hypot(ax - 0.103, z) - 0.062, y - 0.16);
  return Math.max(d, -hole);
};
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

// ---- eyes, mouth and small things --------------------------------------------------------------

/** Where a form begins, coming from one side. */
const meet = (f: (t: number) => number, from: number, to: number) => { let t = from; const step = Math.sign(to - from); for (let i = 0; i < 80 && (to - t) * step > 0; i++) { const d = f(t); if (d < 0.0002) return t; t += step * Math.max(0.0004, d * 0.7); } return t; };

function details(): Shape {
  const s = new Fine(0, true), white = 0xfdfbf6;
  s.bone(B.eyes, () => s.both((side) => {
    const w = 0.0405, h = 0.052, y = HEAD_Y + EYE.y;
    s.at(EYE.x, y, 0.2215, () => {
      const dome = (cx: number, cy: number, rx: number, ry: number, out: number, rings: [r: number, c: number, shine: number][]) => {
        // Every ring twice, so that colours end sharply.
        for (let i = 0; i < rings.length - 1; i++) {
          const [r0, c0, sh] = rings[i], [r1] = rings[i + 1], n = 30;
          s.cloth(n, 3, (u, v) => {
            const r = r0 + (r1 - r0) * v, a = u * Math.PI * 2, x = cx + Math.cos(a) * r * rx, yy = cy + Math.sin(a) * r * ry;
            return [x, yy, out + 0.03 * Math.sqrt(Math.max(0, 1 - (x / (w * 1.02)) ** 2 - (yy / (h * 1.02)) ** 2))];
          }, { c: c0, shine: sh }, { closed: true, centre: [0, 0, -0.3] });
        }
      };
      dome(0, 0, w, h, 0, [[0, white, 0.5], [0.86, 0xe9e2dc, 0.4], [0.94, 0xcdb9b0, 0.2], [1, white, 0]]);
      const ix = -0.002 * side, iy = -0.002;
      dome(ix, iy, 0.0335, 0.045, 0.0012, [[0, 0x0e090d, 0.8], [0.56, 0x3d2212, 0.8], [0.7, 0x5e3718, 0.8], [0.86, 0x2a1710, 0.8], [0.94, 0x170d0c, 0.8], [1, 0, 0]]);
      // The light in the eye is on the same side in both.
      const lx = -0.011 * side;
      s.ball(ix + lx, iy + 0.017, 0.0305, [0.0098, 0.0118, 0.0022], { c: 0xffffff, glow: 3 }, { seg: 14 });
      s.ball(ix - lx * 0.9, iy - 0.018, 0.0305, [0.0048, 0.0056, 0.0018], { c: 0xe8e4f4, glow: 3 }, { seg: 10 });
      // Upper lashes.
      const lash = (a: number, k = 1): [number, number, number] => { const x = Math.cos(a) * w * k, yy = Math.sin(a) * h * k; return [x, yy, 0.006 + 0.03 * Math.sqrt(Math.max(0, 1 - (x / (w * 1.06)) ** 2 - (yy / (h * 1.06)) ** 2))]; };
      const arc = Array.from({ length: 9 }, (_, i) => lash(2.75 - i * 0.31));
      arc.push([w * 1.12, 0.018, 0.0]);
      s.tube(arc, [0.002, 0.0045, 0.006, 0.0068, 0.0072, 0.0072, 0.0068, 0.0062, 0.005, 0.001], 0x2a1a1c, { seg: 8, smooth: 26, flat: 0.8 });
    }, { ry: 0.3, s: [1.14, 1.14, 1.04] });
  }));
  s.bone(B.brows, () => s.of(TILE.hair, () => s.both(() => {
    const pts = [-1, -0.5, 0, 0.5, 1].map((k): [number, number, number] => { const x = 0.102 + k * 0.046, y = 1.454 + 0.012 * (1 - k * k) - k * 0.004; return [x, y, faceZ(x, y) + 0.006]; });
    s.tube(pts, [0.009, 0.0125, 0.012, 0.0095, 0.003], { c: 0xd0c8c4, slot: Slot.hair, shine: 0.05 }, { seg: 9, smooth: 14, flat: 0.62 });
  })));
  s.bone(B.mouth, () => {
    const pts = Array.from({ length: 13 }, (_, i): [number, number, number] => { const x = ((i / 6) - 1) * 0.058, y = HEAD_Y + smileAt(x); return [x, y, 0.2435 - x * x * 1.35]; });
    s.tube(pts, pts.map((_, i) => 0.0012 + 0.003 * Math.sin((i / 12) * Math.PI)), 0x6d2f33, { seg: 7, smooth: 24 });
  });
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

const upper: Form = (x, y, z) => Math.min(sweater(x, y, z), roll(x, y, z), y > 1 ? headForm(x, y, z) : 1);
const lower: Form = (x, y, z) => Math.min(trousers(x, y, z), sweater(x, y, z), y < 0.22 ? bootForm(Math.abs(x), y, z) : 1);
const top: Form = (x, y, z) => Math.min(headForm(x, y, z), capForm(x, y, z) - 0.012, y < 1.12 ? roll(x, y, z) : 1);
const arm: Form = (x, y, z) => Math.min(sleeve(x, y, z), y < 0.66 ? handForm(x, y, z) : 1);

/** Every piece by itself. Larger `k` makes quicker, coarser drafts. */
export const PERSON: Record<string, (k: number) => Shape> = {
  head: (k) => carve(headForm, [-0.33, 1.02, -0.29], [0.33, 1.68, 0.34], 0.0062 * k, headLook, { shade: top }),
  cap: (k) => carve(capForm, [-0.33, 1.2, -0.33], [0.33, 1.7, 0.33], 0.009 * k, () => ({ c: [0.55, 0.54, 0.52], slot: Slot.hair, tile: TILE.hair, bone: [B.head, B.head, 0] })),
  hair,
  sweater: (k) => carve(sweater, [-0.28, 0.48, -0.24], [0.28, 1.1, 0.24], 0.0062 * k, sweaterLook, { shade: upper, wrap: ROUND / 8 }),
  roll: (k) => carve(roll, [-0.16, 1.0, -0.16], [0.16, 1.12, 0.16], 0.0052 * k, rollLook, { shade: upper, wrap: 7 }),
  sleeves: (k) => both(carve(sleeve, [0.1, 0.58, -0.1], [0.34, 1.03, 0.1], 0.0055 * k, sleeveLook, { shade: arm, wrap: 4 })),
  hands: (k) => both(carve(handForm, [0.16, 0.4, -0.09], [0.33, 0.67, 0.13], 0.0042 * k, handLook, { shade: arm, reach: 0.5 })),
  trousers: (k) => carve(trousers, [-0.24, 0.1, -0.18], [0.24, 0.68, 0.18], 0.0062 * k, trouserLook, { shade: lower }),
  boots: (k) => both(carve(bootForm, [0.02, 0.01, -0.12], [0.19, 0.22, 0.2], 0.0048 * k, bootLook, { shade: (x, y, z) => Math.min(bootForm(x, y, z), soleForm(x, y, z)) })),
  soles: (k) => both(carve(soleForm, [0.02, -0.01, -0.12], [0.19, 0.07, 0.22], 0.0046 * k, (_x, y) => ({ c: ink(y > 0.034 ? 0xd9bd86 : 0x3a2f2a), tile: TILE.leather, bone: shinBone(y) }))),
  details,
};
