import type { GoodsId } from '../../shared';
import { C, darker, Glow, lighter, metal, pulse, type Paint } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { fishShape } from '../world/props';
import { onBack, straps } from './backs';
import { B } from './rig';

/**
 * Trade packs, carried on the back in place of whatever they wear there. They are far too big, so that one can tell from
 * across the street who is on their way to a far-off land, and with what.
 */

const ROPE = 0xd8c08c, CANVAS = 0xe6d6ae;

/** The wooden frame that everything is tied to. Goods stand on its shelf, at y = 0.6, and lean on it at z = -0.21. */
function frame(s: Sculpt, high = 1.22) {
  straps(s, 0x8a5a34);
  onBack(s, () => {
    s.both(() => s.box(0.17, 0.55, -0.19, 0.04, high - 0.55, 0.035, C.woodDark, { bevel: 0.01 }));
    if (s.mid) for (const y of [0.7, 0.95, high - 0.06]) s.box(0, y, -0.185, 0.4, 0.035, 0.025, C.wood, { bevel: 0.008 });
    s.box(0, 0.56, -0.37, 0.5, 0.04, 0.36, C.wood, { bevel: 0.012 });
  });
}
const goods = (s: Sculpt, high: number, fn: () => void) => { frame(s, high); onBack(s, fn); };

/** A rope round a load that is `w` wide and `d` deep, at some heights. */
function ropes(s: Sculpt, w: number, d: number, z: number, at: readonly number[]) {
  if (s.mid) for (const y of at) s.box(0, y, z, w, 0.028, d, ROPE, { bevel: 0.01 });
}
/** A log or a roll that lies across the back. */
function across(s: Sculpt, y: number, z: number, r: number, w: number, paint: Paint, ends?: Paint) {
  s.at(0, y, z, () => {
    s.cyl(0, -w / 2, 0, r, r, w, paint, { seg: 11, bevel: 0.01 });
    if (ends && s.mid) for (const k of [-w / 2 - 0.004, w / 2 - 0.006]) s.cyl(0, k, 0, r * 0.82, r * 0.82, 0.01, ends, { seg: 11, bevel: 0.001 });
  }, { rz: Math.PI / 2 });
}
const block = (s: Sculpt, x: number, y: number, z: number, w: number, h: number, d: number, c: number) => s.box(x, y, z, w, h, d, c, { bevel: 0.022, shade: [0.85, 1.05] });
const nugget = (s: Sculpt, x: number, y: number, z: number, r: number, c: number, seed: number) => s.blob(x, y, z, r, { c, shine: 0.45 }, { lumps: 0.2, seed, facet: true, detail: 0 });
const crystal = (s: Sculpt, x: number, y: number, z: number, h: number, c: number, lean = 0) => s.at(x, y, z, () => s.lathe(0, 0, 0, [[h * 0.2, 0], [h * 0.26, h * 0.55], [0, h]], { c, shine: 0.9, glow: Glow.pulse }, { seg: 6 }), { rz: lean });
/** An open crate with its rim at 0.6 + h. */
function box(s: Sculpt, h: number, c: number) {
  s.box(0, 0.6, -0.38, 0.48, h, 0.33, c, { bevel: 0.018, shade: [0.84, 1] });
  if (!s.mid) return;
  for (const y of [0.6, 0.6 + h - 0.05]) s.box(0, y, -0.38, 0.51, 0.06, 0.36, darker(c, 0.2), { bevel: 0.012 });
  s.both(() => s.box(0.225, 0.6, -0.54, 0.055, h, 0.03, darker(c, 0.2), { bevel: 0.01 }));
}
const FISH = [0x6d9fb5, 0xe08a5b, 0x9cb8a5];

/** A warm blanket round the shoulders and both arms, open at the front, where they hold it shut. */
function blanket(s: Sculpt) {
  const red = 0xc4453c, cream = 0xf6e7c8, bands = [red, red, cream, red, 0x2f6f86, red, cream, red, cream];
  const round = (from: number, to: number, bulge: number, wide: number) => (u: number, vv: number): V3 => {
    const v = from + (to - from) * vv, a = (u * 2 - 1) * (2.62 - 0.16 * v), out = Math.min(1, v / 0.3), r = 0.11 + (wide - 0.11) * Math.sin(out * Math.PI / 2) + bulge;
    // It hangs from the shoulders, folded, and lower at the back.
    return [Math.sin(a) * r, 1.115 - v * (0.6 + 0.07 * Math.cos(a)) - 0.05 * Math.sin(out * Math.PI / 2) * Math.abs(Math.sin(a)), -Math.cos(a) * r * 0.86 + 0.02 + Math.sin(a * 7) * 0.012 * v];
  };
  s.bone((_x, y) => [B.hips, B.chest, Math.min(1, Math.max(0, (y - 0.6) / 0.15))], () => {
    for (let i = 0; i < bands.length; i++) s.cloth(26, 2, round(i / bands.length, (i + 1) / bands.length, 0, 0.365), bands[i], { back: darker(bands[i], 0.18), shade: [0.86, 1.04] });
    // Rolled over round the neck.
    s.tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 6 - 1) * 2.7; return [Math.sin(a) * 0.125, 1.1 - 0.035 * (1 - Math.cos(a - Math.PI)) * 0.4 - (Math.abs(a) > 2.2 ? 0.03 : 0), -Math.cos(a) * 0.115 + 0.01]; }), 0.036, cream, { seg: 7, smooth: 26 });
  });
}

export const PACKS: Record<GoodsId | 'blanket', (s: Sculpt) => void> = {
  blanket,
  mail: (s) => {
    straps(s, 0x8a5a34);
    onBack(s, () => {
      s.ball(0, 0.8, -0.34, [0.23, 0.28, 0.19], 0xb98d5a, { seg: 16, pow: 2.6, shade: [0.78, 1.05] });
      s.cyl(0, 1.03, -0.34, 0.12, 0.17, 0.1, 0xb98d5a, { seg: 14, bevel: 0.03 });
      s.cyl(0, 1.03, -0.34, 0.125, 0.125, 0.035, C.red, { seg: 14, bevel: 0.01 });
      // Letters that did not quite fit, and an envelope on the back of the sack.
      for (const [x, z, a] of [[-0.05, -0.33, 0.25], [0.05, -0.36, -0.3], [0, -0.3, 0]] as const) s.at(x, 1.1, z, () => s.box(0, 0, 0, 0.15, 0.13, 0.012, C.white, { bevel: 0.003 }), { rz: a });
      if (s.mid) { s.box(0, 0.74, -0.535, 0.2, 0.14, 0.02, C.white, { bevel: 0.005 }); s.ball(0, 0.81, -0.547, [0.028, 0.028, 0.012], C.red, { seg: 8 }); }
    });
  },
  timber: (s) => goods(s, 1.24, () => {
    const rows = [[0.69, -0.3], [0.69, -0.47], [0.85, -0.385], [1.0, -0.3], [1.0, -0.47], [1.15, -0.385]] as const;
    rows.forEach(([y, z], i) => across(s, y, z, 0.088, 0.78 + (i % 3) * 0.05, i % 2 ? C.bark : darker(C.bark, 0.12), 0xe2b87c));
    if (s.mid) s.both(() => s.box(0.22, 0.6, -0.385, 0.03, 0.66, 0.37, ROPE, { bevel: 0.012 }));
  }),
  stone: (s) => goods(s, 1.18, () => {
    block(s, -0.12, 0.6, -0.38, 0.24, 0.2, 0.33, 0xb9bcb8); block(s, 0.125, 0.6, -0.38, 0.23, 0.2, 0.32, 0x9fa5a6);
    block(s, 0, 0.81, -0.38, 0.4, 0.2, 0.32, 0xaeb3b2);
    block(s, -0.09, 1.02, -0.37, 0.21, 0.16, 0.27, 0xc6c7c0); block(s, 0.12, 1.02, -0.37, 0.18, 0.13, 0.25, 0xa4a9a9);
    ropes(s, 0.49, 0.35, -0.38, [0.69]); ropes(s, 0.42, 0.34, -0.38, [0.9]);
    if (s.mid) s.box(0, 0.6, -0.38, 0.04, 0.42, 0.345, ROPE, { bevel: 0.01 });
  }),
  fish: (s) => goods(s, 1.16, () => {
    s.lathe(0, 0.6, -0.4, [[0, 0], [0.17, 0], [0.225, 0.16], [0.235, 0.28], [0.22, 0.4], [0.18, 0.5], [0.15, 0.5], [0.15, 0.46], [0, 0.46]], C.wood, { seg: 14 });
    if (s.mid) for (const y of [0.68, 0.97]) s.cyl(0, y, -0.4, 0.226, 0.23, 0.045, metal(C.steelDark, 0.4), { seg: 14, bevel: 0.006 });
    for (const [x, z, a, i] of [[-0.07, -0.37, 0.35, 0], [0.07, -0.42, -0.4, 1], [0.01, -0.47, 0.05, 2]] as const) s.at(x, 1.16, z, () => s.at(0, 0, 0, () => fishShape(s, FISH[i], 0.38), { rx: Math.PI / 2 }), { rz: a, ry: i });
  }),
  ore: (s) => goods(s, 1.14, () => {
    box(s, 0.32, C.wood);
    [0x4d4a52, C.copper, 0x8b6f5e, 0xc2b8a8, 0x4d4a52, C.copper, 0x7d8794].forEach((c, i) => nugget(s, -0.16 + (i % 4) * 0.11, 0.95 + (i > 3 ? 0.08 : 0), -0.32 - (i % 2) * 0.12, 0.09, c, i + 1));
  }),
  'smoked-fish': (s) => goods(s, 1.3, () => {
    // A rack with a row of golden fish, hung up by their tails.
    s.box(0, 0.6, -0.38, 0.46, 0.12, 0.3, C.woodLight, { bevel: 0.02 });
    s.both(() => s.box(0.24, 0.6, -0.4, 0.035, 0.68, 0.035, C.woodDark, { bevel: 0.01 }));
    across(s, 1.27, -0.4, 0.022, 0.58, C.woodDark);
    for (let i = 0; i < 4; i++) s.at(-0.165 + i * 0.11, 1.03, -0.4, () => fishShape(s, [0xc9863c, 0xb5702f][i % 2], 0.42), { rx: Math.PI / 2, rz: 0 });
    across(s, 0.79, -0.33, 0.06, 0.52, C.bark, 0xe2b87c);
  }),
  mason: (s) => goods(s, 1.26, () => {
    block(s, -0.115, 0.6, -0.38, 0.22, 0.22, 0.32, 0xb9bcb8); block(s, 0.12, 0.6, -0.38, 0.22, 0.22, 0.32, 0xa7acac);
    block(s, 0, 0.83, -0.38, 0.44, 0.16, 0.31, 0xc6c7c0);
    across(s, 1.07, -0.31, 0.075, 0.74, C.bark, 0xe2b87c); across(s, 1.07, -0.46, 0.075, 0.7, darker(C.bark, 0.1), 0xe2b87c); across(s, 1.2, -0.385, 0.07, 0.72, C.bark, 0xe2b87c);
    ropes(s, 0.47, 0.34, -0.38, [0.7]);
    // Their tools go along.
    if (s.mid) s.at(0.285, 0.66, -0.36, () => { s.cyl(0, 0, 0, 0.016, 0.016, 0.36, C.woodLight, { seg: 7 }); s.box(0, 0.33, 0, 0.055, 0.075, 0.17, metal(C.steel), { bevel: 0.01 }); });
  }),
  foundry: (s) => goods(s, 1.2, () => {
    box(s, 0.24, 0x6d5a4c);
    // Bars stacked crosswise, still warm.
    for (let row = 0; row < 3; row++) for (const k of [-1, 0, 1]) s.box(k * 0.14, 0.85 + row * 0.085, -0.38, 0.12, 0.08, 0.3 - row * 0.03, metal([0xc9764a, 0xb4bec8, 0xc99542][row], 0.7), { bevel: 0.014, taper: [0.8, 0.94] });
    if (s.mid) for (const k of [-0.18, 0, 0.18]) s.ball(k, 0.73, -0.55, [0.035, 0.05, 0.012], pulse(0xff8a3c), { seg: 8 });
    ropes(s, 0.44, 0.32, -0.38, [1.0]);
  }),
  jewels: (s) => {
    straps(s, 0x5a2f52);
    onBack(s, () => {
      s.box(0, 0.62, -0.33, 0.42, 0.34, 0.27, 0x6b3a78, { bevel: 0.03, shade: [0.85, 1.05] });
      s.box(0, 0.95, -0.33, 0.44, 0.05, 0.29, metal(C.gold), { bevel: 0.012 });
      s.both(() => s.box(0.19, 0.61, -0.33, 0.05, 0.36, 0.285, metal(C.gold), { bevel: 0.01 }));
      crystal(s, 0, 0.98, -0.33, 0.3, 0x5fe0b0); crystal(s, -0.1, 0.98, -0.31, 0.2, 0xb07af0, 0.35); crystal(s, 0.1, 0.98, -0.35, 0.22, 0xf0596a, -0.35);
      if (s.mid) s.at(0, 0.78, -0.475, () => s.blob(0, 0, 0, [0.05, 0.06, 0.03], pulse(0x7fd4ff), { lumps: 0, facet: true, detail: 0 }));
    });
  },
  pioneer: (s) => goods(s, 1.36, () => {
    // A bit of everything, under a canvas roll.
    box(s, 0.22, C.woodLight);
    block(s, -0.13, 0.83, -0.4, 0.2, 0.15, 0.26, 0xb9bcb8);
    s.lathe(0.12, 0.83, -0.4, [[0, 0], [0.085, 0], [0.115, 0.1], [0.115, 0.17], [0.09, 0.27], [0, 0.27]], C.wood, { seg: 11 });
    nugget(s, -0.14, 1.03, -0.42, 0.075, C.copper, 3); nugget(s, -0.05, 1.03, -0.35, 0.06, 0x4d4a52, 5);
    across(s, 1.19, -0.33, 0.085, 0.66, CANVAS, darker(CANVAS, 0.2));
    across(s, 1.17, -0.48, 0.06, 0.74, C.bark, 0xe2b87c);
    if (s.mid) {
      s.both(() => s.cyl(0.29, 0.62, -0.38, 0.05, 0.05, 0.16, metal(C.copper), { seg: 10 }));
      s.at(0.05, 0.98, -0.56, () => fishShape(s, FISH[0], 0.34), { rx: Math.PI / 2 });
      ropes(s, 0.51, 0.36, -0.38, [0.72]);
    }
    s.tube([[0.2, 1.2, -0.3], [0.2, 1.62, -0.3]], 0.012, C.woodDark, { seg: 6 });
    s.slab(0.09, 1.5, -0.3, [[-0.1, 0], [0.105, 0], [0.105, 0.12], [-0.1, 0.12], [-0.04, 0.06]], 0.014, C.red, { bevel: 0.003 });
  }),
  royal: (s) => {
    straps(s, 0x8c2230);
    onBack(s, () => {
      const red = 0xb0303f, gold = metal(C.gold);
      s.box(0, 0.58, -0.38, 0.58, 0.34, 0.36, red, { bevel: 0.03, shade: [0.82, 1.05] });
      // The lid is a barrel on its side, so full that it won't close.
      s.at(0, 1.02, -0.36, () => s.at(0, 0, 0, () => s.lathe(0, -0.29, 0, [[0, 0], [0.18, 0], [0.18, 0.58], [0, 0.58]], lighter(red, 0.06), { seg: 14, from: 0, arc: Math.PI }), { rz: Math.PI / 2 }), { rx: 0.22 });
      s.box(0, 0.9, -0.38, 0.54, 0.12, 0.33, pulse(0xffc84a), { bevel: 0.03 });
      for (const x of [-0.24, 0, 0.24]) s.box(x, 0.57, -0.38, 0.06, 0.36, 0.385, gold, { bevel: 0.012 });
      s.box(0, 0.56, -0.38, 0.61, 0.05, 0.39, gold, { bevel: 0.014 });
      if (s.mid) {
        s.box(0, 0.8, -0.575, 0.12, 0.14, 0.03, gold, { bevel: 0.01 }); s.ball(0, 0.87, -0.592, [0.022, 0.028, 0.01], C.ink, { seg: 8 });
        [0x5fe0b0, 0xf0596a, 0x7fd4ff].forEach((c, i) => crystal(s, -0.18 + i * 0.18, 0.95, -0.53, 0.13, c, 0.3 - i * 0.3));
      }
      s.both(() => s.ball(0.27, 1.17, -0.38, 0.045, gold, { seg: 9 }));
    });
  },
};
