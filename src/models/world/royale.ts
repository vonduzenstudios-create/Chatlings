import { C, darker, Glow, lighter, lit, primary, pulse } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';
import { boughs } from './nature';

/** What stands on Last Laugh Island, where the battle royale is fought. `v` picks one of a few shapes. */

const TAU = Math.PI * 2;
const RED = [0xc4623c, 0xd47a4a, 0xab4f33, 0xdc9059];

/** A colossal stone head that finds all of this very funny. It faces +z. The big one stands on the summit, small ones by the sea. */
export function laughingHead(s: Sculpt) {
  const stone = 0x9aa09c, dark = 0x7d8582, light = 0xb4b9b0, moss = 0x6f9a55;
  s.box(0, -0.6, 0, 11, 2.2, 10, dark, { bevel: 0.4, taper: 0.94 });
  if (s.mid) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; s.blob(Math.sin(a) * 6.1, 0.2, Math.cos(a) * 5.6, [1.1, 0.8, 1], i % 2 ? stone : dark, { facet: true, seed: i, detail: 1 }); }
  // A broad jaw, a mouth wide open, and a long forehead.
  s.box(0, 1.5, -0.5, 8.6, 3.6, 7.6, stone, { bevel: 0.7, taper: 1.04 });
  s.box(0, 4.6, -1.4, 8.6, 4.4, 5.8, darker(stone, 0.5), { bevel: 0.3 });
  s.box(0, 8.6, -0.6, 9.2, 7.6, 7.4, stone, { bevel: 0.8, taper: [0.82, 0.86] });
  for (const k of [-1, 1]) {
    // Cheeks pushed up by the grin, and ears.
    s.box(k * 3.7, 3.6, -0.3, 1.7, 5.6, 7.2, stone, { bevel: 0.5 });
    s.ball(k * 2.9, 8.9, 3.1, [1.5, 1.15, 1], light, { seg: 12 });
    s.box(k * 4.9, 6.8, -1, 1, 5, 2.2, dark, { bevel: 0.35 });
    // Eyes squeezed shut with laughter: arches with a lamp behind them.
    s.tube(Array.from({ length: 7 }, (_, i): V3 => { const a = (i / 6) * Math.PI; return [k * 2.1 + Math.cos(a) * 1.25, 10.7 + Math.sin(a) * 1.1, 3.05 - Math.sin(a) * 0.12]; }), 0.27, darker(stone, 0.75), { seg: 6 });
    s.box(k * 2.1, 12.5, 2.75, 3, 0.8, 1, light, { bevel: 0.25 });
    // A tear.
    s.ball(k * 3.75, 9.7, 3.2, [0.4, 0.62, 0.3], lit(0x7fe0ff, Glow.lamp), { seg: 9 });
  }
  s.box(0, 8.9, 3.0, 1.7, 3.8, 1.9, light, { bevel: 0.45, taper: [0.62, 0.55] });
  // Teeth and tongue, with a fire glowing down in the throat.
  for (let i = -2; i <= 2; i++) { s.box(i * 1.18, 7.6, 2.5, 1.06, 1.1, 0.9, C.cream, { bevel: 0.16 }); if (Math.abs(i) < 2) s.box(i * 1.18, 4.9, 2.6, 1.06, 0.8, 0.9, C.cream, { bevel: 0.16 }); }
  s.box(0, 4.7, 0.9, 4, 0.7, 3.2, 0xb84f4a, { bevel: 0.3 });
  s.box(0, 5.2, -0.1, 5.6, 2.6, 3.0, lit(0xff9a3c, Glow.lamp), { bevel: 0.2 });
  // A crown, of course.
  s.cyl(0, 15.7, -0.6, 3.7, 3.9, 1.1, { c: C.gold, shine: 0.7 }, { seg: 14, bevel: 0.12 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; s.at(Math.sin(a) * 3.6, 16.6, -0.6 + Math.cos(a) * 3.6, () => { s.cyl(0, 0, 0, 0.62, 0.06, 1.7, { c: C.gold, shine: 0.7 }, { seg: 6 }); s.ball(0, 1.75, 0, 0.27, pulse([0xff6a5a, 0x6fd2ff, 0x9dff7a][i % 3]), { seg: 7 }); }); }
  if (s.mid) for (let i = 0; i < 8; i++) { const r = rng(i + 4), a = 1.8 + r() * 2.7; s.blob(Math.sin(a) * 4.5, 2 + r() * 10, Math.cos(a) * 3.9 - 0.6, [1.1, 0.9, 0.9], moss, { seed: i, detail: 1 }); }
  s.grounded(3);
}

/** A natural bridge of red rock over a valley, along x. People run under it: 11 m free, and 8 m high. */
export function rockArch(s: Sculpt, v: number) {
  const r = rng(v * 7 + 3);
  for (const k of [-1, 1]) for (let j = 0; j < 5; j++) {
    const w = 5.4 - j * 0.35 + (r() - 0.5) * 0.7;
    s.box(k * (8.2 - j * 0.42), j * 2 - 0.8, (r() - 0.5) * 0.5, w, 2.15, w * 1.05, RED[(j + v) % 4], { bevel: 0.35, taper: 0.96 });
  }
  const n = s.mid ? 7 : 5;
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * 2 - 1;
    s.at(u * 6.8, 9.3 + 1.7 * (1 - u * u), 0, () => { s.box(0, -0.9, 0, 15 / n + 0.5, 1.5, 4.4, RED[0], { bevel: 0.35 }); s.box(0, 0.5, 0, 15 / n + 0.3, 1.1, 3.9, RED[1], { bevel: 0.35 }); }, { rz: -u * 0.38 });
  }
  if (s.mid) for (let i = 0; i < 5; i++) s.blob((r() - 0.5) * 13, 11.4, (r() - 0.5) * 2.5, [0.8, 0.45, 0.7], 0x8d9a4e, { seed: i, detail: 1 });
  s.grounded(2);
}

/** A block of the same stone as the red cliffs, in layers. */
export function redRock(s: Sculpt, v: number) {
  const r = rng(v * 11 + 5);
  for (let j = 0; j < 3; j++) s.at((r() - 0.5) * 0.5, j * 0.82 - 0.25, (r() - 0.5) * 0.4, () => s.box(0, 0, 0, 3.3 - j * 0.6 - r() * 0.3, 0.92, 2.8 - j * 0.5, RED[(j + v) % 4], { bevel: 0.24, taper: 0.93 }), { ry: (r() - 0.5) * 0.5 });
  s.at(1.5, -0.2, 0.9, () => s.box(0, 0, 0, 1.2, 0.9, 1.1, RED[(v + 2) % 4], { bevel: 0.2, taper: 0.9 }), { ry: 0.6 + v });
  s.grounded(0.9);
}

export function cactus(s: Sculpt, v: number) {
  const green = [0x5d9a55, 0x4d8b52, 0x6ca75a][v % 3], h = 3 + v * 0.5;
  s.tube([[0, -0.2, 0], [0, h * 0.5, 0], [0, h, 0]], [0.36, 0.42, 0.3], green, { seg: 9, caps: 'round' });
  const arm = (k: number, y: number, up: number) => s.tube([[0, y, 0], [k * 0.75, y + 0.05, 0.1], [k * 0.95, y + 0.4, 0.1], [k * 0.95, y + up, 0.1]], [0.2, 0.24, 0.24, 0.19], lighter(green, 0.08), { seg: 8, caps: 'round', smooth: s.mid ? 10 : 5 });
  arm(1, h * 0.42, 1.5);
  if (v !== 1) arm(-1, h * 0.58, 1.1);
  if (s.fine) for (let i = 0; i < 3; i++) s.ball(Math.sin(i * 2.1) * 0.15, h + 0.27, Math.cos(i * 2.1) * 0.15, 0.13, C.pink, { seg: 7 });
}

/** A pirate ship that ran aground long ago, on its side. Its bow points to +z. */
export function shipwreck(s: Sculpt) {
  const old = 0x7a5c44, pale = 0x9a7a5a, dark = 0x54402f;
  s.at(0, 0.3, 0, () => {
    // Ribs, with planks on what is left of the hull.
    for (let i = 0; i < 9; i++) {
      const z = -9 + i * 2.2, w = 3.7 * Math.sqrt(Math.max(0.05, 1 - ((z + 1.5) / 11.8) ** 2)), up = 4.4 + (i > 6 ? (i - 6) * 0.7 : i < 2 ? 1 : 0);
      for (const k of [-1, 1]) if (!(k === 1 && (i === 4 || i === 5))) s.tube([[0, -0.7, z], [k * w * 0.75, 0.2, z], [k * w, 2.2, z], [k * w * 0.93, k === 1 && i > 2 && i < 7 ? 3 : up, z]], [0.24, 0.22, 0.18, 0.12], dark, { seg: 5, smooth: s.mid ? 8 : 4 });
    }
    s.tube([[0, -0.6, -10.4], [0, -0.8, 0], [0, -0.3, 9], [0, 2.6, 11.6], [0, 5.6, 12.4]], [0.3, 0.34, 0.32, 0.26, 0.2], dark, { seg: 6, smooth: 12 });
    const rows = s.mid ? 6 : 3;
    for (const k of [-1, 1]) for (let j = 0; j < rows; j++) {
      const y = 0.1 + (j * 4.4) / rows, from = k === 1 && j > rows * 0.3 ? 3.5 : -10;
      const at = (z: number): V3 => { const w = 3.72 * Math.sqrt(Math.max(0.02, 1 - ((z + 1.5) / 12.6) ** 2)) * Math.min(1, 0.62 + (y + 0.3) / 4); return [k * w, y + (z > 5 ? (z - 5) * 0.18 : 0), z]; };
      const zs = [from, from + 3, from + 6, 10.2].filter((z, i, all) => z <= 10.2 && (i === 0 || z > all[i - 1]));
      s.tube(zs.map(at), (4.4 / rows) * 0.52, j % 2 ? old : pale, { seg: 5, flat: 0.45, smooth: s.mid ? 10 : 5 });
    }
    s.box(0, 2.7, -7.2, 6.2, 0.25, 6, pale, { bevel: 0.06 });
    s.box(0, 2.9, -8.8, 5.2, 2.4, 2.8, old, { bevel: 0.12 });
    for (const k of [-1.4, 0, 1.4]) s.box(k, 3.5, -7.38, 0.8, 0.9, 0.1, lit(C.windowLight, Glow.lamp), { bevel: 0.03 });
    s.box(0, 5.3, -8.8, 5.8, 0.28, 3.3, dark, { bevel: 0.08 });
    // A broken mast, with a rag that still flies.
    s.tube([[0, 0, 0.5], [0.3, 5, 0.3], [0.2, 10.2, 0]], [0.36, 0.3, 0.2], old, { seg: 7 });
    s.box(0.25, 8, 0.1, 6.4, 0.24, 0.24, dark, { bevel: 0.05 });
    s.moving(Motion.sway, [0, 8, 0], () => s.cloth(6, 5, (u, t) => [-2.7 + u * 5.2, 7.9 - t * (3.4 - 1.4 * Math.abs(Math.sin(u * 7))), 0.2 + Math.sin(t * 2.6) * 0.7] as V3, 0x38343c, { back: 0x4b464f }));
  }, { rz: 0.24, rx: -0.05 });
  s.lathe(0, 0, 0, [[7.6, -0.3], [5.4, 0.35], [0, 0.6]], C.sand, { seg: 16 });
  s.grounded(1.4);
}

/** Taller than a house. They glow a little at night. */
export function giantMushroom(s: Sculpt, v: number) {
  const cap = [0xd9483b, 0x8a5bc0, 0x2f9aa0][v % 3], h = 4.4 + v * 0.7, w = 2.7 + (v % 2) * 0.5;
  s.lathe(0, -0.2, 0, [[0.95, 0], [0.62, 0.8], [0.5, h * 0.6], [0.72, h]], 0xf0e4cc, { seg: 10, smooth: true });
  s.lathe(0, h - 0.5, 0, [[0.6, 0.35], [w, 0], [w * 1.02, 0.25], [w * 0.86, 1.1], [w * 0.5, 1.75], [0, 2]], cap, { seg: 16, smooth: true });
  if (s.mid) s.lathe(0, h - 0.46, 0, [[0.7, 0.28], [w * 0.9, -0.02]], lit(lighter(cap, 0.5), Glow.lamp), { seg: 16 });
  const r = rng(v + 6);
  for (let i = 0; i < (s.mid ? 9 : 4); i++) { const a = r() * TAU, q = 0.25 + r() * 0.55; s.ball(Math.sin(a) * w * q, h - 0.5 + 1.95 - q * q * 1.55, Math.cos(a) * w * q, [0.32, 0.13, 0.32], lit(0xfff3dc, Glow.lamp), { seg: 8 }); }
  for (const [x, z, k] of [[1.3, 0.6, 0.24], [-1, 1, 0.18]]) s.at(x, 0, z, () => { s.cyl(0, 0, 0, 0.5, 0.4, h * 0.8, 0xf0e4cc, { seg: 7 }); s.ball(0, h * 0.8, 0, [1.7, 1.1, 1.7], cap, { seg: 9, from: 0 }); }, { s: k * 1.5 });
}

/** A tree of the marsh, on stilts, with moss hanging from it. */
export function mangrove(s: Sculpt, v: number) {
  const r = rng(v * 11 + 2), bark = 0x6b5a48;
  for (let i = 0; i < (s.mid ? 7 : 5); i++) { const a = (i / 7) * TAU + r() * 0.5, q = 1.4 + r() * 0.6; s.tube([[Math.sin(a) * q, -0.4, Math.cos(a) * q], [Math.sin(a) * q * 0.7, 1.1, Math.cos(a) * q * 0.7], [0, 2.1, 0]], [0.12, 0.15, 0.2], bark, { seg: 5, smooth: s.mid ? 6 : 3 }); }
  s.tube([[0, 1.9, 0], [0.3, 3.4, 0.1], [0, 5.2, 0]], [0.38, 0.3, 0.18], bark, { seg: 7 });
  s.moving(Motion.sway, [0, 2, 0], () => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + r(), q = 1.7 + r() * 0.7, y = 4.7 + r() * 1.3;
      s.tube([[0.1, 3.7, 0], [Math.sin(a) * q, y, Math.cos(a) * q]], [0.17, 0.07], bark, { seg: 5 });
      s.blob(Math.sin(a) * q, y + 0.5, Math.cos(a) * q, [1.6, 0.85, 1.6], primary(), { seed: i + v, detail: s.mid ? 2 : 1, shade: [0.55, 1.1] });
      if (s.mid) for (let k = 0; k < 3; k++) { const x = Math.sin(a + k * 0.4) * (q + 0.4), z = Math.cos(a + k * 0.4) * (q + 0.4), l = 1.2 + r() * 1.5; s.sheet([x - 0.16, y + 0.1, z], [x + 0.16, y + 0.1, z], [x + 0.05, y - l, z], [x - 0.05, y - l, z], 0x93a374, { shade: [0.8, 1.05] }); }
    }
    s.blob(0, 6.2, 0, [1.7, 0.95, 1.7], primary(), { seed: v + 9, detail: s.mid ? 2 : 1, shade: [0.6, 1.15] });
  });
}

/** A fir with snow on it, whatever the season. */
export function snowFir(s: Sculpt, v: number) {
  const r = rng(v * 5 + 9), h = 7.4 + v * 1.1, tiers = s.mid ? 5 : 3;
  s.cyl(0, -0.2, 0, 0.3, 0.12, h * 0.7, C.bark, { seg: 7 });
  s.moving(Motion.sway, [0, 1, 0], () => {
    for (let i = 0; i < tiers; i++) {
      const k = i / tiers, y = 1.3 + k * (h - 2.4), w = 2.1 * (1 - k) + 0.45, tall = (h - 1.3) / tiers + 0.9;
      s.at(0, y, 0, () => {
        s.cyl(0, 0, 0, w, 0.08, tall, [0x2f6a55, 0x3a7656, 0x2a5a50][v % 3], { seg: 9 });
        s.cyl(0, tall * 0.34, 0, w * 0.69, 0.05, tall * 0.7, 0xf0f6fa, { seg: 9 });
        boughs(s, r, w * 1.05, tall, [0x3a7a62, 0x478a66, 0x356a5e][v % 3], 1);
        s.at(0, tall * 0.34, 0, () => boughs(s, r, w * 0.86, tall * 0.6, 0xf0f6fa, 2));
      }, { ry: r() * 3, rz: (r() - 0.5) * 0.07 });
    }
  });
}

/** Burnt, and still glowing in places. */
export function burntTree(s: Sculpt, v: number) {
  const r = rng(v * 13 + 4), black = 0x2f2a2d, h = 5 + v * 0.8;
  s.tube([[0, -0.3, 0], [0.2, h * 0.4, 0.1], [-0.15, h * 0.75, 0], [0.2, h, 0.1]], [0.45, 0.3, 0.19, 0.04], black, { seg: 6 });
  for (let i = 0; i < (s.mid ? 6 : 3); i++) { const a = r() * TAU, y = h * (0.35 + i * 0.09), l = 1.9 - i * 0.2; s.tube([[0, y, 0], [Math.sin(a) * l * 0.6, y + 0.5, Math.cos(a) * l * 0.6], [Math.sin(a + 0.4) * l, y + 1.4, Math.cos(a + 0.4) * l]], [0.15, 0.09, 0.025], black, { seg: 5 }); }
  if (s.mid) for (let k = 0; k < 3; k++) s.tube([[Math.sin(k * 2) * 0.42, 0.1, Math.cos(k * 2) * 0.42], [Math.sin(k * 2 + 0.3) * 0.36 + 0.1, h * 0.2, Math.cos(k * 2 + 0.3) * 0.36], [Math.sin(k * 2) * 0.28 + 0.17, h * 0.38, Math.cos(k * 2) * 0.28 + 0.08]], [0.05, 0.07, 0.02], lit(0xff6a1f, Glow.always), { seg: 4 });
}

/** Undergrowth as high as somebody who crouches. */
export function fern(s: Sculpt, v: number) {
  const r = rng(v * 3 + 7), n = s.fine ? 13 : s.mid ? 8 : 5;
  s.moving(Motion.sway, [0, 0, 0], () => {
    for (let i = 0; i < n; i++) {
      const l = 0.85 + r() * 0.35, up = 0.75 + r() * 0.45;
      s.at(0, 0, 0, () => s.cloth(s.mid ? 5 : 3, 2, (u, t) => { const w = Math.sin(Math.min(1, u * 0.92 + 0.08) * Math.PI) * 0.21; return [(t - 0.5) * 2 * w, up * Math.sin(u * 2.3), u * l] as V3; }, primary(0.85), { back: primary(0.6) }), { ry: (i / n) * TAU + r() * 0.4 });
    }
  });
}

/** A cottage without a roof. There is a gap in the front, +z, and one in a side: 2.6 m each. */
export function hollowHouse(s: Sculpt, v: number) {
  const r = rng(v * 9 + 1), wall = [0xe6d7b8, 0xd9b9a0, 0xc4cfc4][v % 3], w = 7, d = 6.4;
  /** A piece of wall from a to b along one side, with a ragged top. */
  const side = (x0: number, z0: number, x1: number, z1: number, tall: number) => {
    const long = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(long / (s.mid ? 1.1 : 2.2))), ry = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, h = tall * (0.62 + r() * 0.45);
      s.at(x0 + (x1 - x0) * u, -0.2, z0 + (z1 - z0) * u, () => { s.box(0, 0, 0, long / n + 0.02, h, 0.42, wall, { bevel: 0.05 }); s.box(0, 0, 0, long / n + 0.03, 0.6, 0.54, C.stone, { bevel: 0.05 }); if (s.mid && r() < 0.4) s.box(0, h, 0, 0.5, 0.25, 0.44, C.brick, { bevel: 0.04 }); }, { ry });
    }
  };
  side(-w / 2, -d / 2, w / 2, -d / 2, 3.9);
  side(-w / 2, -d / 2, -w / 2, d / 2, 3.2);
  side(-w / 2, d / 2, -1.3, d / 2, 2.6);
  side(1.3, d / 2, w / 2, d / 2, 2.1);
  side(w / 2, -d / 2, w / 2, -0.4, 3.1);
  side(w / 2, 2.2, w / 2, d / 2, 1.7);
  // The chimney is what lasts longest. A few beams have come down.
  s.box(-1.9, -0.2, -d / 2 + 0.55, 1.5, 6.3 - v * 0.5, 1, C.brick, { bevel: 0.07, taper: 0.8 });
  s.box(-1.9, 0, -d / 2 + 1.08, 0.9, 1, 0.1, C.ink, { bevel: 0.04 });
  for (const [x, z, a] of [[1.6, -1.4, 0.5], [2.2, -0.9, 0.62]]) s.at(x, 0.2, z, () => s.box(0, 0, 0, 0.22, 4, 0.22, C.woodDark, { bevel: 0.03 }), { rx: -0.9, ry: a });
  if (s.mid) for (let i = 0; i < 6; i++) s.blob(-w / 2 + 0.2 + r() * 0.2, 0.4 + r() * 2, -2.6 + r() * 5, [0.3, 0.6, 0.6], i % 2 ? C.leafDark : C.leaf, { seed: i, detail: 1 });
  s.grounded(1);
}

/** Two tents, a flag and boxes round a fire: somebody left good weapons here. */
export function warCamp(s: Sculpt, v: number) {
  const cloth = [C.red, C.teal, C.purple, C.orange][v % 4];
  for (const [x, z, a] of [[-2.9, -1.4, 0.7], [2.7, -1.9, -0.6]]) s.at(x, 0, z, () => {
    for (const k of [-1, 1]) {
      s.sheet([k * 1.5, 0, -1.7], [k * 1.5, 0, 1.7], [0, 2.3, 1.7], [0, 2.3, -1.7], k > 0 ? cloth : lighter(cloth, 0.12), { shade: [0.75, 1.05] });
      for (const z2 of [-1.7, 1.7]) s.tube([[k * 1.62, -0.1, z2], [-k * 0.14, 2.55, z2]], 0.055, C.woodDark, { seg: 5 });
    }
    s.sheet([-1.5, 0, -1.68], [1.5, 0, -1.68], [0.01, 2.3, -1.68], [-0.01, 2.3, -1.68], darker(cloth, 0.3));
    s.box(0, 0.02, 0, 1.1, 0.16, 2.6, C.cream, { bevel: 0.05 });
  }, { ry: a });
  s.cyl(0, 0, -3, 0.1, 0.07, 6.6, C.wood, { seg: 6 });
  s.moving(Motion.sway, [0, 5, -3], () => s.cloth(6, 3, (u, t) => [u * 2.5, 6.4 - t * 1.4, -3 + Math.sin(u * 5) * 0.18] as V3, cloth, { back: darker(cloth, 0.15) }));
  s.box(-0.6, 0, -3.3, 1, 0.8, 0.8, C.woodLight, { bevel: 0.05 });
  s.box(0.7, 0, -3.5, 0.8, 0.7, 0.9, C.wood, { bevel: 0.05 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; s.blob(Math.sin(a) * 0.75, 0.08, 0.9 + Math.cos(a) * 0.75, 0.22, C.stoneDark, { facet: true, seed: i, detail: 0 }); }
  s.moving(Motion.sway, [0, 0, 0.9], () => { s.cyl(0, 0.1, 0.9, 0.42, 0.02, 1.2, lit(0xff8a2a, Glow.always), { seg: 7 }); s.cyl(0.08, 0.1, 0.95, 0.24, 0.02, 0.8, lit(0xffd560, Glow.always), { seg: 6 }); });
}
