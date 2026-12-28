import { hair } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { headPoint } from './body';
import type { HairStyle } from './hairStyles';
import { B, HEAD_Y } from './rig';

const PI = Math.PI;
const mid: V3 = [0, HEAD_Y, 0];

interface CapOpts {
  /** How far down the hair comes at the face, the ears and the back, as an angle from the crown. */
  front?: number; side?: number; back?: number;
  /** Thickness of the hair. */
  puff?: number;
  /** Extra height on top. */
  lift?: number;
  wave?: (turn: number, v: number) => number;
}

/** Hair that follows the skull, tucked in at its edge. */
function cap(s: Sculpt, o: CapOpts = {}) {
  const front = o.front ?? 1.02, side = o.side ?? 1.5, back = o.back ?? 2.05, puff = o.puff ?? 0.1;
  s.cloth(28, 9, (u, v) => {
    const a = u * PI * 2, c = Math.cos(a);
    // Blend the three edge heights around the head.
    const edge = c > 0 ? side + (front - side) * c ** 1.6 : side + (back - side) * (-c) ** 0.8;
    const t = Math.min(1, v / 0.9);
    const k = 1.012 + puff * (t < 1 ? Math.min(1, (1 - t) * 3.2 + 0.35) : 0) + (o.wave ? o.wave(a, t) : 0);
    const p = headPoint(a, edge * t, v > 0.95 ? 0.97 : k);
    return [p[0], p[1] + (o.lift ?? 0) * (1 - t) ** 1.5, p[2]];
  }, hair(), { centre: mid, closed: true, shade: [0.78, 1.08] });
}

/** A lock of hair: a tapering strand through points on or off the head. */
const lock = (s: Sculpt, pts: V3[], r: number[], shade = 1, flat = 0.75) => s.tube(pts, r, hair(shade), { seg: 7, smooth: 7, flat });
const P = (turn: number, down: number, k: number) => headPoint(turn, down, k);

const STYLES: Record<HairStyle, (s: Sculpt) => void> = {
  bald: () => {},
  crop: (s) => cap(s, { puff: 0.03, front: 0.92, back: 1.95, side: 1.42 }),
  short: (s) => {
    cap(s, { puff: 0.09 });
    if (s.mid) for (const [a, b] of [[-0.5, -0.75], [-0.1, -0.4], [0.35, 0.05], [0.72, 0.5]]) lock(s, [P(a, 0.35, 1.12), P((a + b) / 2, 0.75, 1.16), P(b, 1.12, 1.05)], [0.05, 0.06, 0.018], 0.97);
  },
  'side-part': (s) => {
    cap(s, { puff: 0.08, front: 0.9 });
    if (s.mid) for (let i = 0; i < 5; i++) lock(s, [P(0.62 - i * 0.08, 0.28 + i * 0.06, 1.1), P(0.1 - i * 0.16, 0.62 + i * 0.04, 1.2), P(-0.6 - i * 0.16, 1.05 + i * 0.05, 1.06)], [0.04, 0.062, 0.02], i % 2 ? 0.94 : 1.0);
  },
  swept: (s) => {
    cap(s, { puff: 0.09, front: 0.86, lift: 0.02 });
    if (s.mid) for (let i = -2; i <= 2; i++) lock(s, [P(i * 0.3, 0.98, 1.04), P(i * 0.28, 0.66, 1.26), [Math.sin(i * 0.25) * 0.24, HEAD_Y + 0.335 - Math.abs(i) * 0.012, -0.03], P(PI - i * 0.35, 0.7, 1.12)], [0.028, 0.066, 0.062, 0.02], i % 2 ? 0.94 : 1);
  },
  spiky: (s) => {
    cap(s, { puff: 0.07, front: 0.92 });
    const rings: [number, number, number][] = [[0, 1, 0], [0.5, 6, 0.3], [0.98, 9, 0], [1.4, 7, 0.5]];
    for (const [d, n, o] of rings) for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + o;
      if (d > 1.2 && Math.cos(a) > 0.2) continue;
      const b = P(a, d, 1.0), t = P(a + 0.12, d * 0.96, 1.36);
      s.tube([b, t], [0.06, 0.004], hair(i % 2 ? 0.93 : 1), { seg: 6 });
    }
  },
  curly: (s) => {
    cap(s, { puff: 0.08, back: 1.95 });
    curls(s, 0.075, 1.09, 1.12, 1);
  },
  afro: (s) => {
    s.blob(0, HEAD_Y + 0.115, -0.055, [0.37, 0.33, 0.33], hair(), { lumps: 0.045, seed: 3, shade: [0.74, 1.08], detail: 2 });
    s.warp((x, y, z) => {
      // Open the hair up around the face.
      const cx = x / 1.02, cy = y - (HEAD_Y - 0.05), d = Math.hypot(cx, cy);
      if (z < 0.02 || d > 0.262) return null;
      const k = 0.262 / Math.max(0.02, d);
      return [cx * k * 1.02, HEAD_Y - 0.05 + cy * k, Math.min(z, 0.13)];
    });
  },
  bob: (s) => {
    cap(s, { puff: 0.12, front: 0.98, side: 1.7, back: 2.3 });
    curtain(s, { from: 0.85, long: 0.26, puff: 1.17, curl: 0.05 });
    if (s.mid) fringe(s, 0.75, 1.14);
  },
  long: (s) => {
    cap(s, { puff: 0.11, front: 0.9, side: 1.6, back: 2.2 });
    curtain(s, { from: 1.02, long: 0.52, puff: 1.14, curl: 0 });
    if (s.mid) for (const k of [1, -1]) lock(s, [P(k * 0.12, 0.2, 1.1), P(k * 0.62, 0.72, 1.15), P(k * 1.02, 1.3, 1.1), P(k * 1.12, 1.9, 1.1)], [0.03, 0.055, 0.05, 0.02]);
  },
  wavy: (s) => {
    cap(s, { puff: 0.13, front: 0.92, side: 1.62, back: 2.2 });
    curtain(s, { from: 0.98, long: 0.42, puff: 1.19, curl: 0.03, wave: 0.045 });
    if (s.mid) for (const k of [1, -1]) lock(s, [P(k * -0.15, 0.25, 1.12), P(k * 0.45, 0.72, 1.2), P(k * 0.95, 1.2, 1.12), P(k * 1.08, 1.7, 1.18), P(k * 1.0, 2.05, 1.1)], [0.03, 0.06, 0.05, 0.05, 0.015]);
  },
  fringe: (s) => {
    cap(s, { puff: 0.11, front: 1.0, side: 1.65, back: 2.15 });
    fringe(s, 0.95, 1.24);
  },
  ponytail: (s) => {
    cap(s, { puff: 0.06, front: 0.88, side: 1.42, back: 1.95 });
    s.ball(0, HEAD_Y + 0.13, -0.27, 0.052, 0xd9583f, { seg: 9 });
    tail(s, [[0, HEAD_Y + 0.14, -0.28], [0, HEAD_Y + 0.13, -0.4], [0, HEAD_Y - 0.06, -0.44], [0, HEAD_Y - 0.27, -0.4]], [0.05, 0.085, 0.08, 0.015]);
    if (s.mid) lock(s, [P(0.35, 0.5, 1.07), P(-0.2, 0.85, 1.11), P(-0.75, 1.15, 1.04)], [0.03, 0.05, 0.015]);
  },
  pigtails: (s) => {
    cap(s, { puff: 0.07, front: 0.9, side: 1.45, back: 1.95 });
    s.both(() => {
      s.ball(0.27, HEAD_Y + 0.07, -0.09, 0.046, 0xf0b63a, { seg: 8 });
      tail(s, [[0.28, HEAD_Y + 0.07, -0.1], [0.39, HEAD_Y + 0.04, -0.12], [0.41, HEAD_Y - 0.13, -0.1], [0.37, HEAD_Y - 0.26, -0.07]], [0.04, 0.075, 0.068, 0.012]);
    });
    if (s.mid) fringe(s, 0.6, 1.1);
  },
  bun: (s) => {
    cap(s, { puff: 0.05, front: 0.86, side: 1.4, back: 1.95 });
    s.blob(0, HEAD_Y + 0.27, -0.15, [0.12, 0.11, 0.12], hair(), { lumps: 0.05, seed: 2, shade: [0.8, 1.08] });
    if (s.fine) s.tube([[-0.17, HEAD_Y + 0.33, -0.13], [0.17, HEAD_Y + 0.23, -0.17]], 0.012, 0xd3a266, { seg: 5 });
  },
  topknot: (s) => {
    cap(s, { puff: 0.03, front: 0.88, side: 1.3, back: 1.7 });
    s.cyl(0, HEAD_Y + 0.265, -0.03, 0.045, 0.045, 0.05, 0x4c6fb5, { seg: 8 });
    s.blob(0, HEAD_Y + 0.365, -0.03, [0.075, 0.08, 0.075], hair(), { lumps: 0.06, seed: 5, detail: 1 });
  },
  braids: (s) => {
    cap(s, { puff: 0.06, front: 0.88, side: 1.45, back: 2 });
    s.both(() => {
      for (let i = 0; i < (s.mid ? 7 : 3); i++) {
        const t = i / 6, k = s.mid ? 1 : 2;
        s.ball(0.235 - t * 0.02, HEAD_Y - 0.09 - t * 0.33 * (s.mid ? 1 : 2.5), 0.04 + t * 0.09, [0.042 * k ** 0.4, 0.038 * k, 0.04 * k ** 0.4], hair(i % 2 ? 0.88 : 1), { seg: 7 });
      }
      s.ball(0.215, HEAD_Y - 0.46, 0.135, 0.026, 0x3f8fa8, { seg: 7 });
    });
  },
  mohawk: (s) => {
    cap(s, { puff: 0.015, front: 0.9, side: 1.25, back: 1.8 });
    for (let i = 0; i < 9; i++) {
      const d = -0.85 + i * 0.29, a = d < 0 ? 0 : PI, down = Math.abs(d);
      const h = 1.62 - Math.abs(i - 3.2) * 0.055;
      s.tube([P(a, down, 0.98), P(a, down * 0.93, h)], [0.062, 0.012], hair(i % 2 ? 0.9 : 1.0), { seg: 6, flat: 1 });
    }
  },
};

/** Straight fringe across the forehead. */
function fringe(s: Sculpt, wide: number, low: number) {
  const n = s.mid ? 7 : 3;
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1) - 0.5) * 2 * wide;
    lock(s, [P(a * 0.6, 0.35, 1.1), P(a * 0.9, 0.78, 1.17), P(a, low, 1.07)], [0.045, (wide / n) * 0.36 + 0.028, 0.026], i % 2 ? 0.93 : 1);
  }
}

/** Hair that hangs around the sides and back. */
function curtain(s: Sculpt, o: { from: number; long: number; puff: number; curl: number; wave?: number }) {
  s.cloth(18, 7, (u, v) => {
    const a = o.from + u * (PI * 2 - o.from * 2);
    const top = P(a, 1.45, o.puff);
    const t = Math.min(1, v / 0.92), y = top[1] - o.long * t;
    const back = 1 - Math.max(0, Math.cos(a)) * 0.2;
    // Falls from the widest part of the head, then narrows towards the neck.
    const k = (v > 0.96 ? 0.88 : 1) * (1 - (o.long > 0.35 ? 0.16 : 0.08) * t * t + o.curl * -Math.sin(t * PI * 0.9) * 0.6) + (o.wave ?? 0) * Math.sin(t * 9 + a * 2);
    return [top[0] * k, y, top[2] * k * back - (o.long > 0.35 ? 0.02 * t : 0)];
  }, hair(0.6), { shade: [0.76, 1.02], back: hair() });
}

function curls(s: Sculpt, r: number, k: number, front: number, seedy: number) {
  const n = s.fine ? 46 : s.mid ? 24 : 9;
  for (let i = 0; i < n; i++) {
    // Even spread over the scalp.
    const y = 1 - (i / (n - 1)) * 1.35, a = i * 2.39996 + seedy;
    const down = Math.acos(Math.max(-1, y));
    if (Math.cos(a) > 0.25 && down > front) continue;
    if (Math.abs(Math.sin(a)) > 0.6 && down > 1.55) continue;
    const p = P(a, down, k), q = r * (s.fine ? 1 : s.mid ? 1.35 : 2);
    s.ball(p[0], p[1], p[2], q * (0.85 + ((i * 7) % 5) * 0.07), hair(0.9 + ((i * 3) % 4) * 0.033), { seg: 7 });
  }
}

/** A tail that swings a little with the head. */
function tail(s: Sculpt, pts: V3[], r: number[]) {
  s.tube(pts, r, hair(0.96), { seg: 8, smooth: 9, shade: [0.82, 1.05] });
}

/**
 * Builds a hair style. Under a hat only the hair below `under` shows; the rest is pulled in to fit beneath it.
 */
export function buildHair(s: Sculpt, style: HairStyle, under?: number) {
  s.bone(B.head, () => STYLES[style](s));
  if (under === undefined) return;
  s.warp((x, y, z) => {
    if (y < under) return null;
    const dx = x, dy = y - HEAD_Y, dz = z;
    const l = Math.hypot(dx / 0.262, dy / 0.28, dz / 0.248);
    // Everything above the rim shrinks to just inside the skull.
    return l > 0.95 ? [(dx / l) * 0.95, HEAD_Y + (dy / l) * 0.95, (dz / l) * 0.95] : null;
  });
}
