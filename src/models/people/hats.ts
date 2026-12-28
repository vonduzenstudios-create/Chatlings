import { C, Glow, hair, lit, metal, pulse, type Paint } from '../kit/paint';
import type { Sculpt, V2, V3 } from '../kit/sculpt';
import { headPoint } from './body';
import { B, HEAD_Y } from './rig';

/** Hats are modelled in place on the head. `rim` is the height below which hair still shows. */
export interface HatShape { build(s: Sculpt): void; rim: number | null }

const TOP = HEAD_Y + 0.28;

/** A soft cap that hugs the skull down to `down` at the front, sides and back. */
function shell(s: Sculpt, paint: Paint, front: number, side: number, back: number, k = 1.1, lift = 0) {
  s.cloth(24, 7, (u, v) => {
    const a = u * Math.PI * 2, c = Math.cos(a);
    const edge = c > 0 ? side + (front - side) * c ** 1.5 : side + (back - side) * (-c);
    const t = Math.min(1, v / 0.92);
    const p = headPoint(a, edge * t, v > 0.95 ? 1.0 : k);
    return [p[0], p[1] + lift * (1 - t * t), p[2]];
  }, paint, { centre: [0, HEAD_Y, 0], closed: true, shade: [0.84, 1.04] });
}
/** Leans everything in `fn` back (negative) or forward around the middle of the head at height y. */
const tilted = (s: Sculpt, y: number, tilt: number, fn: () => void) => s.at(0, y, 0, () => s.at(0, -y, 0, fn), { rx: tilt });

/** A ring round the head, sitting at height y. */
function band(s: Sculpt, y: number, h: number, paint: Paint, k = 1.12, tilt = 0) {
  const r = (yy: number) => { const p = headPoint(Math.PI / 2, Math.acos(Math.min(1, Math.max(-1, (yy - HEAD_Y) / 0.28))), k); return p[0]; };
  tilted(s, y, tilt, () => s.lathe(0, 0, 0, [[r(y) - 0.02, y], [r(y), y], [r(y + h), y + h], [r(y + h) - 0.02, y + h]], paint, { seg: 22, flat: 0.95 }));
}
/** A round brim with thickness. */
const brim = (s: Sculpt, y: number, r0: number, r1: number, droop: number, paint: Paint, t = 0.022) =>
  s.lathe(0, y, 0, [[r0, 0], [(r0 + r1) / 2, -droop * 0.3], [r1, -droop], [r1 + 0.008, -droop + t / 2], [r1, -droop + t], [(r0 + r1) / 2, -droop * 0.3 + t], [r0, t]], paint, { seg: 26, smooth: true, flat: 0.96 });

const straw = (s: Sculpt) => {
  const c = 0xe8c66a;
  brim(s, 1.475, 0.24, 0.45, 0.02, c);
  s.lathe(0, 0, 0, [[0.283, 1.47], [0.275, 1.6], [0.235, 1.69], [0, 1.715]], c, { seg: 22, flat: 0.95 });
  s.lathe(0, 0, 0, [[0.288, 1.49], [0.292, 1.495], [0.286, 1.555], [0.27, 1.56]], C.red, { seg: 22, flat: 0.95 });
  if (s.fine) for (const r of [0.33, 0.38, 0.43]) s.lathe(0, 1.4965, 0, [[r, 0.002 - (r - 0.24) * 0.09], [r + 0.006, 0.006 - (r - 0.24) * 0.09], [r + 0.012, 0.001 - (r - 0.24) * 0.09]], 0xc9a34a, { seg: 26, flat: 0.96 });
};

export const HATS = {
  'straw-hat': { rim: 1.47, build: straw },
  'wool-cap': {
    rim: 1.44,
    build(s) {
      shell(s, 0xc8553f, 1.0, 1.3, 1.55, 1.13, 0.02);
      // Ribbed turn-up.
      band(s, 1.43, 0.085, 0xe0dccb, 1.18, -0.16);
      if (s.fine) tilted(s, 1.43, -0.16, () => { for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; s.at(Math.sin(a) * 0.303, 1.432, Math.cos(a) * 0.288, () => s.box(0, 0, 0, 0.026, 0.08, 0.02, 0xcfcab6, { bevel: 0.009 }), { ry: a }); } });
      s.blob(0, 1.725, -0.02, 0.07, 0xe0dccb, { lumps: 0.09, seed: 4 });
    },
  },
  'rain-hat': {
    rim: 1.45,
    build(s) {
      const c = { c: 0xf6c62f, shine: 0.25 };
      shell(s, c, 1.05, 1.3, 1.5, 1.14, 0.03);
      // Brim that dips lower at the back.
      s.cloth(26, 4, (u, v) => {
        const a = u * Math.PI * 2, k = Math.cos(a), r = 0.262 + v * (k < 0 ? 0.17 : 0.125);
        return [Math.sin(a) * r, 1.487 - v * (0.075 - k * 0.035), Math.cos(a) * r * 0.96];
      }, c, { closed: true, back: 0xd9a81f });
      if (s.fine) for (const a of [0, 1.57, -1.57]) s.tube([0.1, 0.6, 1.1].map((d) => headPoint(a, d, 1.15)).map((p): V3 => [p[0], p[1] + 0.02, p[2]]), 0.008, 0xd9a81f, { seg: 5, smooth: 6 });
    },
  },
  'party-hat': {
    rim: null,
    build(s) {
      const cs = [C.coral, C.yellow, C.teal, C.purple];
      const n = s.mid ? 6 : 2;
      for (let i = 0; i < n; i++) { const a = 0.165 * (1 - i / n), b = 0.165 * (1 - (i + 1) / n); s.cyl(0, 1.585 + (i * 0.36) / n, 0, a, Math.max(0.002, b), 0.36 / n + 0.001, cs[i % 4], { seg: 16, bevel: 0.001 }); }
      s.blob(0, 1.955, 0, 0.05, C.white, { lumps: 0.15, seed: 2, detail: 1 });
      if (s.fine) s.both(() => s.tube([[0.155, 1.6, 0.02], [0.266, 1.42, 0.045], [0.235, 1.2, 0.06], [0.03, 1.082, 0.12]], 0.005, C.white, { seg: 4, smooth: 9 }));
    },
  },
  'captains-cap': {
    rim: 1.47,
    build(s) {
      band(s, 1.465, 0.075, C.navy, 1.12);
      s.lathe(0, 0, 0, [[0.27, 1.535], [0.345, 1.6], [0.33, 1.645], [0.2, 1.685], [0, 1.69]], C.white, { seg: 24, flat: 0.98, smooth: true });
      peak(s, 0x1d2430, 1.468, 0.14, 0.35);
      if (s.mid) {
        s.tube([-1, -0.5, 0, 0.5, 1].map((k): V3 => [Math.sin(k) * 0.292, 1.488, Math.cos(k) * 0.285]), 0.011, metal(C.gold), { seg: 6, smooth: 8 });
        // Anchor badge.
        s.at(0, 1.575, 0.312, () => { s.tube([[0, 0.035, 0], [0, -0.035, 0.01]], 0.007, metal(C.gold), { seg: 5 }); s.tube([[-0.035, -0.01, 0], [-0.025, -0.032, 0.008], [0, -0.04, 0.01], [0.025, -0.032, 0.008], [0.035, -0.01, 0]], 0.007, metal(C.gold), { seg: 5, smooth: 8 }); s.box(0, 0.018, 0, 0.04, 0.01, 0.012, metal(C.gold), { centre: true }); }, { rx: 0.25 });
      }
    },
  },
  'top-hat': {
    rim: 1.49,
    build(s) {
      const c = 0x5d3c8f;
      brim(s, 1.505, 0.22, 0.385, -0.035, c, 0.024);
      s.lathe(0, 0, 0, [[0.262, 1.51], [0.248, 1.68], [0.282, 1.93], [0.272, 1.945], [0, 1.945]], { c, shine: 0.25 }, { seg: 24, flat: 0.96 });
      s.lathe(0, 0, 0, [[0.264, 1.527], [0.27, 1.53], [0.261, 1.6], [0.25, 1.605]], metal(C.gold, 0.5), { seg: 24, flat: 0.96 });
      feather(s, [0.255, 1.56, 0.03], 0x4fb4d8, 0x2f7fb0);
    },
  },
} satisfies Record<string, HatShape>;

/** A stiff peak at the front of a cap. */
function peak(s: Sculpt, paint: Paint, y: number, out: number, dip: number, wide = 1.05) {
  s.cloth(14, 4, (u, v) => {
    const a = (u * 2 - 1) * wide, r = 0.275 + v * out * Math.cos(a * 0.95);
    return [Math.sin(a) * r, y + 0.012 - (r - 0.275) * dip, Math.cos(a) * r * 0.97];
  }, paint);
}

export function feather(s: Sculpt, at: V3, c: number, dark: number, k = 1, lean = -0.35) {
  s.at(at[0], at[1], at[2], () => {
    s.tube([[0, 0, 0], [0.03, 0.2, -0.05], [0.1, 0.4, -0.14]], [0.009, 0.007, 0.003], C.cream, { seg: 5, smooth: 6 });
    for (const [side, col] of [[1, c], [-1, dark]] as const) s.cloth(8, 2, (u, v) => {
      const w = Math.sin(Math.min(1, u * 1.08) * Math.PI) ** 0.7 * 0.062 * (1 + (Math.round(u * 8) % 2) * 0.12);
      return [0.03 * Math.min(1, u * 2) + u * u * 0.08, 0.06 + u * 0.37, -0.04 * u - u * u * 0.12 + side * v * w];
    }, col);
  }, { rz: lean, s: k });
}

export type { V2 };
export { B, Glow, hair, lit, pulse, shell, band, brim, peak, TOP };
