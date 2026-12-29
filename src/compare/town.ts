import { accent, C, darker, Glow, lighter, lit, metal, mix, primary, secondary, type Paint } from '../models/kit/paint';
import { rng, type Rng } from '../models/kit/rng';
import { Motion, type V3 } from '../models/kit/sculpt';
import type { Fine } from './fine';
import { TILE } from './tiles';

/** One house and a bit of the square at higher quality. Same size, same doors and colours as today's, so they fit the same plots. */

const TRIM = (k = 1) => accent(k);
const soft = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** A piece of timber: rounded, a little crooked, grain along its length. */
const beam = (s: Fine, x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint = TRIM(), o: { rz?: number; rx?: number; ry?: number; worn?: number } = {}) =>
  s.at(x, y, z, () => s.of(TILE.wood, () => s.box(0, 0, 0, w, h, d, paint, { centre: true, bevel: Math.min(w, h, d) * 0.2, cells: 0.5, worn: o.worn ?? 0.008, round: 1 })), o);

// ---- leaves and flowers ------------------------------------------------------------------------

const LEAVES = [0x5ba04f, 0x6cb058, 0x4b8f49, 0x83bd5c];
/** Leaves over the outside of a clump. */
function foliage(s: Fine, r: Rng, x: number, y: number, z: number, size: V3, n: number, long: number, colours: readonly Paint[] = LEAVES, o: { core?: number; low?: number } = {}) {
  const count = s.fine ? n : s.mid ? Math.round(n * 0.3) : Math.round(n * 0.1), big = s.fine ? 1 : s.mid ? 1.75 : 2.9;
  if (o.core !== 0) s.of(TILE.leaf, () => s.blob(x, y, z, [size[0] * 0.8, size[1] * 0.8, size[2] * 0.8], o.core ?? 0x2f6238, { seed: Math.floor(r() * 90), detail: 1, lumps: 0.1 }));
  s.of(TILE.leaf, () => {
    for (let i = 0; i < count; i++) {
      const h = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + r() * 0.5, q = Math.sqrt(Math.max(0, 1 - h * h));
      if (h < (o.low ?? -0.75)) continue;
      const k = r.range(0.74, 1.04), n1: V3 = [Math.cos(a) * q, h, Math.sin(a) * q], lump = 1 + 0.12 * Math.sin(n1[0] * 5 + n1[2] * 4) * Math.cos(n1[1] * 5);
      const at: V3 = [x + n1[0] * size[0] * k * lump, y + n1[1] * size[1] * k * lump, z + n1[2] * size[2] * k * lump];
      // Out and down a little, like roof tiles.
      const out = unit([n1[0] + r.range(-0.7, 0.7), n1[1] * 0.4 - 0.35 + r.range(-0.5, 0.5), n1[2] + r.range(-0.7, 0.7)]);
      const d = n1[0] * out[0] + n1[1] * out[1] + n1[2] * out[2], up = unit([n1[0] - out[0] * d, n1[1] - out[1] * d + 0.05, n1[2] - out[2] * d]);
      s.leaf(at, out, up, unit([n1[0], n1[1] + 0.35, n1[2]]), long * big * r.range(0.8, 1.2), long * big * 0.62, shaded(r.pick(colours), 0.7 + 0.36 * soft(0.74, 1.04, k)));
    }
  });
}
const shaded = (p: Paint, k: number): Paint => { const q = typeof p === 'number' ? { c: p } : p; return { ...q, c: mix(q.c, k < 1 ? 0x12301e : 0xf4ffb0, Math.min(1, Math.abs(k - 1))) }; };

function flower(s: Fine, r: Rng, x: number, y: number, z: number, size: number, c: number) {
  if (!s.mid) return;
  s.at(x, y, z, () => {
    if (!s.fine) { s.ball(0, 0, 0, size, c, { seg: 6 }); return; }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; s.ball(Math.cos(a) * size * 0.55, 0, Math.sin(a) * size * 0.55, [size * 0.52, size * 0.2, size * 0.52], c, { seg: 7 }); }
    s.ball(0, size * 0.12, 0, size * 0.3, 0xf7cf4d, { seg: 6 });
  }, { rx: r.range(0.2, 0.9), ry: r.range(-0.6, 0.6) });
}

function tuft(s: Fine, r: Rng, x: number, z: number, h: number, n = 9) {
  if (!s.mid) return;
  for (let i = 0; i < (s.fine ? n : 4); i++) {
    const a = r() * 6.28, lean = r.range(0.1, 0.5), out = unit([Math.cos(a) * lean, 1, Math.sin(a) * lean]);
    s.leaf([x + Math.cos(a) * 0.04, -0.01, z + Math.sin(a) * 0.04], out, unit([-out[0] * 0.3, out[0] * out[0] + 0.02, -out[2] * 0.3]), [Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3], h * r.range(0.6, 1.15), h * 0.13, r.pick([0x6da24a, 0x83b557, 0x5b9145]));
  }
}

// ---- pieces of a house --------------------------------------------------------------------------

/** A wall of plaster, with bricks showing through here and there. */
function wall(s: Fine, w: number, h: number, d: number) {
  s.of(TILE.plaster, () => s.box(0, 0, 0, w, h, d, primary(), { bevel: 0.05, cells: 0.32, worn: 0.014, shade: [0.9, 1.02], round: 1 }));
}
function bricks(s: Fine, r: Rng, x: number, y: number, z: number, w: number, h: number, ry = 0) {
  if (!s.fine) return;
  s.at(x, y, z, () => s.of(TILE.clay, () => {
    const bw = 0.25, bh = 0.105;
    for (let j = 0; j * bh < h; j++) for (let i = 0; i * bw < w + bw; i++) {
      const px = -w / 2 + (i + (j % 2) * 0.5) * bw, py = -h / 2 + j * bh;
      if (Math.hypot((px / w) * 2, (py / h) * 2) > r.range(0.72, 1)) continue;
      s.box(px, py, 0, bw - 0.018, bh - 0.016, 0.05, mix(0xb9694c, r.pick([0xd08a62, 0x9a4f3c, 0xc4785a]), r()), { centre: true, bevel: 0.014, worn: 0.006, round: 1 });
    }
  }), { ry });
}

/** Rough stones along the foot of a wall that faces +z. */
function footing(s: Fine, r: Rng, x0: number, x1: number, z: number, ry = 0) {
  s.at(0, 0, 0, () => s.of(TILE.stone, () => {
    if (!s.fine) { s.box((x0 + x1) / 2, 0, z, x1 - x0, 0.36, 0.2, C.stone, { bevel: 0.04 }); return; }
    for (let x = x0; x < x1 - 0.05;) {
      const w = Math.min(x1 - x, r.range(0.3, 0.58)), h = r.range(0.3, 0.42);
      s.box(x + w / 2, -0.04, z + r.range(-0.015, 0.02), w - 0.02, h, 0.24, mix(0xa9a79f, r.pick([0x8d8b88, 0xc6bfae, 0x9aa3a6]), r()), { bevel: 0.055, worn: 0.022, cells: 0.2 });
      x += w;
    }
  }), { ry });
}

interface RoofPlan { w: number; d: number; y: number; rise: number; over: number; end: number }
/** A pitched roof with its ridge along x, laid tile by tile. */
function roof(s: Fine, r: Rng, { w, d, y, rise, over, end }: RoofPlan) {
  const slope = Math.atan2(rise, d / 2), long = Math.hypot(rise, d / 2) + over, wide = w + end * 2;
  // The gable walls.
  s.at(0, y - 0.02, 0, () => s.of(TILE.plaster, () => s.slab(0, 0, 0, [[-d / 2 + 0.02, 0], [d / 2 - 0.02, 0], [0, rise - 0.02]], w - 0.02, primary(), { bevel: 0.01 })), { ry: Math.PI / 2 });
  for (const k of [0, Math.PI]) s.at(0, y + rise, 0, () => s.at(0, 0, 0, () => {
    s.of(TILE.wood, () => s.box(0, -0.05, long / 2 - 0.02, wide - 0.04, 0.12, long, darker(C.wood, 0.25), { bevel: 0.02, round: 1, cells: 0.6 }));
    const row = s.lod === 2 ? long / 4 : 0.33, tile = s.lod === 2 ? wide : 0.31, rows = Math.round(long / row), n = Math.round(wide / tile);
    s.of(TILE.clay, () => {
      for (let j = 0; j < rows; j++) for (let i = 0; i < n + (n > 1 ? j % 2 : 0); i++) {
        const tw = wide / n, x0 = -wide / 2 + (i - (n > 1 ? (j % 2) * 0.5 : 0)) * tw, a = Math.max(-wide / 2, x0), b = Math.min(wide / 2, x0 + tw);
        if (b - a < 0.06) continue;
        const old = r(), z = ((j + 0.5) / rows) * long + 0.03;
        s.at((a + b) / 2 + r.range(-0.006, 0.006), 0.1 + r.range(0, 0.012), z + r.range(-0.016, 0.016), () => s.box(0, -0.028, 0, b - a - 0.012, 0.055, row * 1.24, secondary(old > 0.93 ? 0.66 : 0.82 + old * 0.26), { bevel: s.fine ? 0.019 : 0, open: true, round: 1 }), { rx: 0.085, ry: r.range(-0.02, 0.02) });
      }
    });
    if (s.mid) {
      // Boards down the edges, and the ends of the rafters under the eaves.
      for (const e of [-1, 1]) beam(s, e * (wide / 2 - 0.02), 0.03, long / 2 + 0.02, 0.09, 0.25, long + 0.08);
      if (s.fine) for (let i = 0; i < Math.round(wide / 0.62); i++) beam(s, -wide / 2 + 0.35 + i * 0.62, -0.13, long - 0.28, 0.09, 0.11, 0.6, TRIM(0.92));
    }
  }, { rx: slope }), { ry: k });
  // Caps along the ridge.
  s.of(TILE.clay, () => {
    if (!s.mid) { s.box(0, y + rise + 0.1, 0, wide, 0.16, 0.32, secondary(0.8)); return; }
    const n = Math.round(wide / 0.42);
    for (let i = 0; i < n; i++) s.at(-wide / 2 + (i + 0.5) * (wide / n), y + rise + 0.085, 0, () => s.tube([[-0.235, 0, 0], [0.2, 0, 0], [0.235, 0.004, 0]], [0.118, 0.128, 0.136], secondary(0.72 + r() * 0.2), { seg: 12, caps: 'flat', flat: 0.95 }), { rz: 0.02 });
  });
}

const PANE = { c: 0x54859b, glow: Glow.window, shine: 0.85 } as const;
interface WindowPlan { panes?: readonly [number, number]; shutters?: boolean; box?: boolean; curtains?: number | null; arch?: boolean; sill?: boolean }
function casement(s: Fine, r: Rng, x: number, y: number, z: number, w: number, h: number, o: WindowPlan = {}, ry = 0) {
  s.at(x, y, z, () => {
    if (!s.mid) { s.box(0, 0, 0.02, w + 0.16, h + 0.16, 0.08, TRIM(), { centre: true }); s.box(0, 0, 0.05, w, h, 0.06, PANE, { centre: true }); return; }
    s.box(0, 0, 0.0, w, h, 0.05, PANE, { centre: true, bevel: 0.004, round: 1 });
    const [nx, ny] = o.panes ?? [2, 2];
    if (o.curtains !== null && s.fine) s.of(TILE.canvas, () => {
      for (const k of [-1, 1]) s.cloth(12, 8, (u, v) => {
        const tie = Math.exp(-(((v - 0.62) / 0.2) ** 2)), spread = 0.3 * (1 - tie * 0.45) + 0.03;
        return [k * (w / 2 - u * w * spread), h / 2 - v * h * 0.98, 0.034 + 0.011 * Math.sin(u * 19 + v * 2)];
      }, o.curtains ?? 0xf4e6cc, { centre: [0, 0, -9], shade: [0.82, 1] });
      s.cloth(20, 2, (u, v) => [(u - 0.5) * w, h / 2 - v * h * (0.16 + 0.02 * Math.cos(u * 25)), 0.044 + 0.01 * Math.sin(u * 44)], o.curtains ?? 0xf4e6cc, { centre: [0, 0, -9] });
    });
    // The frame, a thinner one inside it, and the bars.
    const f = 0.1;
    for (const k of [-1, 1]) { beam(s, k * (w / 2 + f / 2 - 0.01), 0, 0.055, f, h + f * 2, 0.15); beam(s, 0, k * (h / 2 + f / 2 - 0.01), 0.06, w + f * 2 + 0.03, f, 0.16); }
    for (let i = 1; i < nx; i++) beam(s, -w / 2 + (w * i) / nx, 0, 0.066, 0.045, h, 0.05, TRIM(1.05));
    for (let i = 1; i < ny; i++) beam(s, 0, -h / 2 + (h * i) / ny, 0.066, w, 0.045, 0.045, TRIM(1.05));
    if (o.sill !== false) beam(s, 0, -h / 2 - 0.13, 0.12, w + 0.42, 0.085, 0.3, TRIM(0.95));
    if (o.arch) beam(s, 0, h / 2 + 0.15, 0.09, w + 0.36, 0.08, 0.2, TRIM(0.95));
    if (o.shutters) for (const k of [-1, 1]) s.at(k * (w / 2 + 0.33), 0, 0.055, () => {
      const sw = 0.4, sh = h + 0.12, c = secondary(0.92);
      for (const e of [-1, 1]) { beam(s, e * (sw / 2 - 0.03), 0, 0, 0.065, sh, 0.055, c); beam(s, 0, e * (sh / 2 - 0.035), 0, sw, 0.07, 0.055, c); }
      beam(s, 0, 0, 0, sw, 0.06, 0.05, c);
      if (!s.fine) { s.box(0, 0, -0.01, sw - 0.08, sh - 0.08, 0.02, secondary(0.7), { centre: true, bevel: 0 }); return; }
      const n = Math.round(sh / 0.085);
      for (let i = 0; i < n; i++) { const py = -sh / 2 + 0.1 + (i * (sh - 0.18)) / (n - 1); if (Math.abs(py) > 0.05) beam(s, 0, py, -0.004, sw - 0.12, 0.07, 0.014, secondary(0.84), { rx: 0.5, worn: 0 }); }
      for (const e of [-1, 1]) s.box(-k * 0.13, e * sh * 0.36, 0.034, 0.2, 0.035, 0.012, metal(C.ink, 0.4), { centre: true, bevel: 0.004, round: 1 });
    }, { ry: k * -0.05 });
    if (o.box) {
      const by = -h / 2 - 0.36;
      s.at(0, by, 0.27, () => {
        for (const e of [0, 1]) beam(s, 0, 0.055 + e * 0.115, 0.145, w + 0.2, 0.105, 0.03, C.wood);
        for (const k of [-1, 1]) { beam(s, k * (w / 2 + 0.09), 0.11, 0, 0.03, 0.22, 0.28, C.wood); s.tube([[k * w * 0.36, 0, 0.1], [k * w * 0.36, -0.12, 0.03], [k * w * 0.36, -0.24, -0.14]], 0.014, C.ink, { seg: 6, smooth: 7 }); }
        s.box(0, 0.02, 0, w + 0.16, 0.16, 0.26, 0x4a3324, { bevel: 0.02, round: 1 });
        const n = Math.round(w / 0.17);
        for (let i = 0; i < n; i++) {
          const px = (i / (n - 1) - 0.5) * w;
          foliage(s, r, px, 0.24, r.range(-0.02, 0.05), [0.13, 0.12, 0.13], 26, 0.1, LEAVES, { low: -0.9, core: 0x2f6238 });
          for (let q = 0; q < 2; q++) flower(s, r, px + r.range(-0.07, 0.07), 0.32 + r.range(0, 0.09), 0.06 + r.range(0, 0.1), 0.052, r.pick([0xe2574a, 0xf7cf4d, 0xf08bb0, 0xfdf6ea]));
        }
        // Something that hangs over the edge.
        if (s.fine) s.of(TILE.leaf, () => { for (let i = 0; i < 26; i++) { const px = r.range(-w / 2, w / 2), py = 0.22 - r() * 0.3; s.leaf([px, py, 0.17 + r() * 0.03], unit([r.range(-0.5, 0.5), -1, 0.15]), [0, 0.15, 1], [0, 0.5, 0.86], 0.09, 0.055, r.pick(LEAVES)); } });
      });
    }
  }, { ry });
}

function wallLantern(s: Fine, x: number, y: number, z: number) {
  const iron = metal(C.ink, 0.35);
  s.at(x, y, z, () => {
    s.box(0, 0, -0.02, 0.09, 0.26, 0.03, iron, { centre: true, bevel: 0.01, round: 1 });
    if (s.mid) s.tube([[0, 0.05, 0], [0, 0.17, 0.07], [0, 0.2, 0.17], [0, 0.13, 0.19]], 0.012, iron, { seg: 6, smooth: 10 });
    s.at(0, -0.1, 0.19, () => {
      s.box(0, 0, 0, 0.1, 0.18, 0.1, lit(C.lampLight), { taper: 1.35, bevel: 0.01, round: 1 });
      if (s.mid) for (const a of [-1, 1]) for (const b of [-1, 1]) s.tube([[a * 0.054, 0, b * 0.054], [a * 0.073, 0.18, b * 0.073]], 0.008, iron, { seg: 5 });
      s.box(0, -0.025, 0, 0.12, 0.025, 0.12, iron, { bevel: 0.006, round: 1 });
      s.box(0, 0.18, 0, 0.19, 0.085, 0.19, iron, { taper: 0.25, bevel: 0.01, round: 1 });
      s.ball(0, 0.28, 0, 0.018, iron, { seg: 7 });
    });
  });
}

function frontDoor(s: Fine, x: number, y: number, z: number) {
  const w = 1, h = 2.1;
  s.at(x, y, z, () => {
    for (const k of [-1, 1]) beam(s, k * (w / 2 + 0.065), h / 2, 0.06, 0.14, h, 0.2);
    beam(s, 0, h + 0.075, 0.07, w + 0.36, 0.16, 0.24);
    if (!s.mid) { s.box(0, 0, 0.03, w, h, 0.08, secondary(0.85)); return; }
    for (let i = 0; i < 5; i++) beam(s, -0.4 + i * 0.2, h / 2, 0.035, 0.194, h - 0.02, 0.07, secondary([0.9, 0.82, 0.94, 0.86, 0.9][i]));
    // A little window with a cross in it.
    s.box(0, 1.62, 0.07, 0.42, 0.42, 0.02, PANE, { centre: true, bevel: 0.004, round: 1 });
    for (const k of [-1, 1]) { beam(s, k * 0.225, 1.62, 0.085, 0.05, 0.5, 0.045, secondary(0.7)); beam(s, 0, 1.62 + k * 0.225, 0.085, 0.5, 0.05, 0.045, secondary(0.7)); }
    beam(s, 0, 1.62, 0.085, 0.03, 0.42, 0.03, secondary(0.7)); beam(s, 0, 1.62, 0.085, 0.42, 0.03, 0.03, secondary(0.7));
    const iron = metal(C.ink, 0.45);
    if (s.fine) for (const q of [0.35, 1.18]) {
      s.box(-0.16, q, 0.078, 0.6, 0.055, 0.016, iron, { centre: true, bevel: 0.006, round: 1 });
      s.ball(0.16, q, 0.078, [0.045, 0.045, 0.012], iron, { seg: 9 });
      for (const k of [-0.38, -0.18, 0.02]) s.ball(k, q, 0.09, 0.013, iron, { seg: 6 });
    }
    s.of(TILE.metal, () => {
      s.ball(0.37, 0.98, 0.13, 0.042, metal(C.brass), { seg: 12 });
      s.at(0.37, 0.98, 0.07, () => s.cyl(0, 0, 0, 0.045, 0.045, 0.02, metal(C.brass), { seg: 12 }), { rx: Math.PI / 2 });
      if (s.fine) s.box(0, 0.62, 0.075, 0.3, 0.07, 0.012, metal(C.brass), { centre: true, bevel: 0.006, round: 1 });
    });
  });
}

/** A square column of bricks. */
function stack(s: Fine, r: Rng, x: number, y: number, z: number, h: number) {
  s.at(x, y, z, () => {
    if (!s.fine) s.of(TILE.clay, () => s.box(0, 0, 0, 0.62, h, 0.62, 0xb06149, { bevel: 0.03 }));
    else {
      s.box(0, 0, 0, 0.56, h, 0.56, 0xc9b79c, { bevel: 0.01, round: 1 });
      const bh = 0.128, n = Math.floor(h / bh);
      s.of(TILE.clay, () => { for (let j = 0; j < n; j++) for (let q = 0; q < 4; q++) s.at(0, j * bh + bh / 2, 0, () => { for (const e of [0, 1]) s.box((j % 2 ? -0.155 : -0.095) + e * 0.31, 0, 0.245, 0.29, bh - 0.018, 0.13, mix(0xb0593f, r.pick([0xc97a55, 0x8f4636, 0xbd6d50]), r()), { centre: true, bevel: 0.016, worn: 0.007, round: 1 }); }, { ry: (q * Math.PI) / 2 }); });
    }
    s.of(TILE.stone, () => { s.box(0, h, 0, 0.84, 0.13, 0.84, C.stoneLight, { bevel: 0.035, worn: 0.01 }); s.box(0, h + 0.13, 0, 0.66, 0.08, 0.66, C.stone, { bevel: 0.025, worn: 0.01 }); });
    if (s.mid) s.of(TILE.clay, () => { for (const k of [-0.15, 0.15]) s.lathe(k, h + 0.2, 0, [[0.1, 0], [0.095, 0.05], [0.078, 0.24], [0.1, 0.27], [0.1, 0.31], [0.07, 0.31], [0.06, 0.1]], 0xc07a55, { seg: 14 }); });
  });
}

const spindle = (s: Fine, x: number, y: number, z: number, h: number, r: number, paint: Paint) => s.of(TILE.wood, () => s.lathe(x, y, z, [[r, 0], [r, h * 0.12], [r * 0.6, h * 0.16], [r * 0.95, h * 0.3], [r * 0.75, h * 0.55], [r * 0.55, h * 0.8], [r * 0.95, h * 0.86], [r, h * 0.9], [r, h]], paint, { seg: 12 }));

/** Two storeys, with a front wing whose gable faces the street, and a porch in the corner. Today's `house2`. */
export function house(s: Fine) {
  const r = rng(12), w = 6.2, d = 4, h = 3.9, white = null;
  s.at(0, 0, -0.75, () => {
    wall(s, w, h, d);
    roof(s, r, { w, d, y: h, rise: 2, over: 0.38, end: 0.3 });
    footing(s, r, -w / 2 - 0.08, w / 2 + 0.08, d / 2, Math.PI);
    for (const k of [1, -1]) footing(s, r, -d / 2 - 0.05, d / 2 + 0.05, w / 2, (k * Math.PI) / 2);
    if (s.mid) {
      for (const a of [-1, 1]) for (const b of [-1, 1]) beam(s, a * (w / 2 - 0.05), h / 2 + 0.17, b * (d / 2 - 0.05), 0.26, h - 0.34, 0.26);
      // Timbers between the floors, with a brace at each corner.
      for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) s.at(0, 0, 0, () => {
        const half = ry % Math.PI ? d / 2 : w / 2, out = (ry % Math.PI ? w : d) / 2 + 0.02;
        if (ry) beam(s, 0, 2.02, out, half * 2 - 0.2, 0.2, 0.12);
        beam(s, 0, h - 0.09, out, half * 2 - 0.2, 0.2, 0.13);
        if (ry % Math.PI) for (const k of [-1, 1]) beam(s, k * (half - 0.5), 3.18, out, 0.15, 1.35, 0.09, TRIM(), { rz: k * 0.5 });
      }, { ry });
      for (const k of [-1, 1]) s.at(0, 0, 0, () => { beam(s, 0, h + 0.62, w / 2, 1.5 * 1.35, 0.14, 0.09); beam(s, 0, h + 0.3, w / 2, 0.14, 0.6, 0.08); }, { ry: (k * Math.PI) / 2 });
    }
    for (const x of [-2, 0, 2]) casement(s, r, x, 2.86, -d / 2, 0.8, 1, {}, Math.PI);
    for (const x of [-2, 2]) casement(s, r, x, 1.15, -d / 2, 0.8, 0.9, {}, Math.PI);
    for (const k of [1, -1]) for (const y of [2.92, 1.15]) casement(s, r, (k * w) / 2, y, 0, 0.8, 1, { curtains: y > 2 ? 0xe9b9a4 : undefined }, (k * Math.PI) / 2);
    casement(s, r, 2, 2.95, d / 2, 0.85, 1, { shutters: true, curtains: 0xe9b9a4 });
    bricks(s, r, 2.55, 1.35, d / 2 + 0.0, 0.75, 0.8);
    bricks(s, r, w / 2, 0.75, 1.3, 0.9, 0.65, Math.PI / 2);
    bricks(s, r, w / 2, 3.1, -1.15, 0.7, 0.55, Math.PI / 2);
    stack(s, r, 2.2, h + 1, -0.4, 1.75);
    // Gutter and pipe.
    if (s.fine) s.of(TILE.metal, () => { const c = metal(0xa8745a, 0.45); s.tube([[0.5, h - 0.36, d / 2 + 0.42], [w / 2 + 0.3, h - 0.38, d / 2 + 0.42]], 0.055, c, { seg: 9 }); s.tube([[w / 2 + 0.16, h - 0.38, d / 2 + 0.42], [w / 2 + 0.16, h - 0.62, d / 2 + 0.3], [w / 2 + 0.16, h - 0.85, d / 2 + 0.1], [w / 2 + 0.16, 0.3, d / 2 + 0.1], [w / 2 + 0.2, 0.12, d / 2 + 0.3]], 0.042, c, { seg: 9 }); });
  });
  // Front wing.
  s.at(-1.35, 0, 1.2, () => {
    wall(s, 2.9, h, 2.7);
    s.at(0, 0, 0, () => roof(s, r, { w: 2.7, d: 2.9, y: h, rise: 1.7, over: 0.36, end: 0.3 }), { ry: Math.PI / 2 });
    footing(s, r, -1.53, 1.53, 1.35);
    footing(s, r, -1.35, 0.1, 1.45, Math.PI / 2);
    footing(s, r, -0.1, 1.35, 1.45, -Math.PI / 2);
    if (s.mid) {
      for (const k of [-1, 1]) beam(s, k * 1.4, h / 2 + 0.17, 1.3, 0.26, h - 0.34, 0.26);
      beam(s, 0, 2.02, 1.37, 2.7, 0.2, 0.12);
      beam(s, 0, h - 0.06, 1.38, 2.9, 0.22, 0.16);
      for (const k of [-1, 1]) { beam(s, k * 0.82, h + 0.42, 1.33, 0.13, 1.0, 0.08, TRIM(), { rz: k * 0.62 }); beam(s, k * 1.05, 3.05, 1.36, 0.13, 1.55, 0.08); beam(s, k * 1.38, 2.02, 0.2, 0.12, 0.2, 2.2); }
      // Carved brackets under the gable.
      if (s.fine) for (const k of [-1, 1]) s.of(TILE.wood, () => s.tube([[k * 1.38, h - 0.62, 1.42], [k * 1.38, h - 0.35, 1.5], [k * 1.38, h - 0.14, 1.72]], [0.05, 0.065, 0.05], TRIM(), { seg: 8, smooth: 8 }));
    }
    casement(s, r, 0, 3.02, 1.35, 1, 1.05, { box: true, curtains: 0xe9b9a4 });
    casement(s, r, 0, 1.2, 1.35, 1.5, 1.15, { panes: [3, 2] });
    casement(s, r, 0, h + 0.72, 1.36, 0.46, 0.55, { sill: true, curtains: white });
    casement(s, r, -1.45, 1.2, 0, 0.7, 0.95, {}, -Math.PI / 2);
    bricks(s, r, -1.02, 0.72, 1.35, 0.55, 0.62);
    // Ivy, up the corner by the porch.
    if (s.mid) s.of(TILE.leaf, () => {
      const paths: V3[][] = [[[1.32, 0.1, 1.44], [1.22, 1.0, 1.42], [1.34, 1.9, 1.46], [1.08, 2.7, 1.42], [1.2, 3.6, 1.46]], [[1.32, 0.1, 1.44], [1.49, 0.9, 1.1], [1.48, 1.8, 0.7], [1.48, 2.5, 0.75]], [[1.25, 1.6, 1.43], [0.95, 2.0, 1.44], [0.84, 2.35, 1.42]]];
      for (const p of paths) {
        s.tube(p, 0.016, C.bark, { seg: 5, smooth: 14 });
        const n = Math.round((s.fine ? 120 : 34) * (p.length / 5));
        for (let i = 0; i < n; i++) {
          const f = (i / n) * (p.length - 1), k = Math.floor(f), t = f - k, a = p[k], b = p[Math.min(p.length - 1, k + 1)], side = p === paths[1];
          const spread = 0.26 * (1 - (i / n) * 0.6), q = r.range(-spread, spread), at: V3 = [a[0] + (b[0] - a[0]) * t + (side ? 0.03 + r() * 0.04 : q), a[1] + (b[1] - a[1]) * t + r.range(-0.08, 0.08), a[2] + (b[2] - a[2]) * t + (side ? q : 0.03 + r() * 0.05)];
          const nrm: V3 = side ? [1, 0.25, 0] : [0, 0.25, 1], out = unit(side ? [0.25, -0.8, r.range(-0.8, 0.8)] : [r.range(-0.8, 0.8), -0.8, 0.25]);
          s.leaf(at, out, unit(nrm), unit([nrm[0] + 0.1, 0.5, nrm[2]]), (s.fine ? 0.15 : 0.27) * r.range(0.75, 1.2), s.fine ? 0.13 : 0.24, r.pick([0x4c8a46, 0x5f9d4c, 0x3f7a44, 0x7fae52]));
        }
      }
    });
  });
  // The porch.
  frontDoor(s, 1.1, 0.32, 1.25);
  if (s.mid) wallLantern(s, 1.96, 2.02, 1.3);
  s.of(TILE.stone, () => s.box(1.65, 0, 1.95, 3, 0.2, 1.36, C.stone, { bevel: 0.04, cells: 0.4, worn: 0.012 }));
  if (s.fine) for (let i = 0; i < 9; i++) beam(s, 1.65, 0.255, 1.33 + i * 0.157, 3.04, 0.075, 0.148, mix(C.woodLight, C.wood, r() * 0.6));
  else s.of(TILE.wood, () => s.box(1.65, 0.2, 1.95, 3.04, 0.09, 1.42, C.woodLight, { bevel: 0.03 }));
  s.of(TILE.stone, () => { s.box(1.1, 0, 2.86, 1.35, 0.16, 0.42, C.stoneLight, { bevel: 0.05, worn: 0.014, cells: 0.3 }); });
  if (s.fine) s.of(TILE.knit, () => s.box(1.1, 0.295, 1.62, 0.78, 0.025, 0.44, 0xa5553f, { bevel: 0.01, round: 1 }));
  // Its roof has tiles as well.
  s.at(1.62, 2.84, 1.2, () => {
    s.of(TILE.wood, () => s.box(0, -0.06, 0.75, 3.16, 0.09, 1.6, darker(C.wood, 0.2), { bevel: 0.02, round: 1 }));
    s.of(TILE.clay, () => { const rows = s.mid ? 5 : 1, n = s.mid ? 10 : 1; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) s.at((i + 0.5 - n / 2) * (3.2 / n), 0.06 + r() * 0.01, ((j + 0.5) * 1.62) / rows, () => s.box(0, -0.028, 0, 3.2 / n - 0.012, 0.055, (1.62 / rows) * 1.25, secondary(0.82 + r() * 0.26), { bevel: s.fine ? 0.019 : 0, open: true, round: 1 }), { rx: 0.08 }); });
  }, { rx: 0.24 });
  if (s.mid) {
    beam(s, 1.65, 2.5, 2.56, 3.05, 0.16, 0.14);
    for (const x of [0.36, 2.98]) {
      s.of(TILE.wood, () => s.box(x, 0.29, 2.54, 0.2, 0.2, 0.2, TRIM(), { bevel: 0.025, round: 1 }));
      s.of(TILE.wood, () => s.lathe(x, 0.48, 2.54, [[0.075, 0], [0.09, 0.04], [0.06, 0.1], [0.082, 0.5], [0.068, 1.5], [0.092, 1.62], [0.06, 1.68], [0.095, 1.76], [0.095, 1.96]], TRIM(), { seg: 14, smooth: true }));
      if (s.fine) for (const k of [-1, 1]) if ((x < 1) === (k > 0)) s.of(TILE.wood, () => s.tube([[x + k * 0.06, 2.0, 2.54], [x + k * 0.12, 2.24, 2.54], [x + k * 0.36, 2.42, 2.54]], [0.035, 0.045, 0.035], TRIM(), { seg: 8, smooth: 10 }));
    }
    for (const y of [0.42, 1.06]) beam(s, 2.42, y, 2.54, 1.0, 0.07, 0.09);
    beam(s, 3.03, 1.06, 1.95, 0.09, 0.07, 1.1);
    if (s.fine) { for (let i = 0; i < 6; i++) spindle(s, 2.02 + i * 0.16, 0.45, 2.54, 0.6, 0.03, TRIM()); for (let i = 0; i < 6; i++) spindle(s, 3.03, 0.3, 1.5 + i * 0.17, 0.75, 0.03, TRIM()); }
    // Two pots by the steps.
    for (const [x, z, k] of [[0.12, 2.95, 1], [2.1, 2.95, 0.8]] as const) s.at(x, 0, z, () => {
      s.of(TILE.clay, () => s.lathe(0, 0, 0, [[0, 0], [0.15, 0], [0.21, 0.26], [0.24, 0.27], [0.24, 0.34], [0.19, 0.34], [0.17, 0.28], [0, 0.28]], 0xc97a55, { seg: 18 }));
      foliage(s, r, 0, 0.52, 0, [0.27, 0.27, 0.27], 90, 0.13);
      for (let i = 0; i < 9; i++) { const a = r() * 6.28, q = r.range(0.1, 0.24); flower(s, r, Math.cos(a) * q, 0.62 + r() * 0.15 - q * 0.3, Math.sin(a) * q + 0.05, 0.055, r.pick([0xfdf6ea, 0xf08bb0])); }
    }, { s: k });
    // Bushes and grass along the walls.
    for (const [x, z, k] of [[-2.35, 2.95, 0.46], [-1.55, 3.0, 0.36], [3.5, 0.1, 0.42], [3.45, -1.7, 0.5], [-3.5, 0.2, 0.44]] as const) { foliage(s, r, x, k * 0.72, z, [k, k * 0.82, k], Math.round(420 * k), 0.15); if (k > 0.44) for (let i = 0; i < 10; i++) { const a = r() * 6.28; flower(s, r, x + Math.cos(a) * k * 0.75, k * r.range(0.8, 1.35), z + Math.sin(a) * k * 0.75, 0.05, 0xf7c9d8); } }
    for (let i = 0; i < 46; i++) { const a = r(); tuft(s, r, a < 0.5 ? r.range(-3.1, 0.0) : 3.3 + r() * 0.25, a < 0.5 ? 2.78 + r() * 0.3 : r.range(-2.7, 1.2), r.range(0.14, 0.26)); }
  }
  // Old houses sag a little.
  if (s.mid) s.warp((x, y, z) => [x + 0.025 * Math.sin(y * 0.9) * soft(0.4, 2, y), y - (y > 3.2 ? 0.09 * soft(3.6, 5.6, y) * (1 - Math.min(1, ((x - 0.4) / 3.2) ** 2)) : 0), z + 0.018 * Math.sin(y * 1.1 + x * 0.4) * soft(0.4, 2, y)]);
}

// ---- the square ---------------------------------------------------------------------------------

function fruit(s: Fine, r: Rng, kind: number, x: number, y: number, z: number, k: number) {
  const c = [[0xc9342b, 0xdb4a35, 0xb82a2c], [0xf08c2c, 0xf59a3a, 0xe67e22], [0x8fb83c, 0x7eab38, 0xa4c44a], [0xf5cf3e, 0xf2c531, 0xf8d95a]][kind], paint = { c: r.pick(c), shine: 0.22 };
  s.at(x, y, z, () => s.of(TILE.fruit, () => {
    if (kind === 1) s.ball(0, 0, 0, [k, k * 0.95, k], paint, { seg: 14 });
    else if (kind === 3) s.ball(0, 0, 0, [k * 0.82, k * 1.12, k * 0.82], paint, { seg: 14, bend: (a, b, e) => [a, b + Math.sign(b) * Math.max(0, Math.abs(b) - k * 0.9) * 0.9, e] });
    else {
      s.lathe(0, -k * 0.92, 0, [[0, 0.08 * k], [0.35 * k, 0], [0.82 * k, 0.4 * k], [k, 1.05 * k], [0.86 * k, 1.6 * k], [0.45 * k, 1.84 * k], [0.12 * k, 1.68 * k], [0, 1.62 * k]], paint, { seg: 14, smooth: true });
      if (s.fine) s.tube([[0, k * 0.65, 0], [k * 0.12, k * 1.15, 0]], k * 0.07, 0x5a3d25, { seg: 5 });
    }
  }), { rx: r.range(-0.7, 0.7), rz: r.range(-0.7, 0.7), ry: r() * 6 });
}

function slatCrate(s: Fine, r: Rng, w: number, h: number, d: number) {
  const c = () => mix(C.woodLight, C.wood, r() * 0.7);
  if (!s.fine) { s.of(TILE.wood, () => s.box(0, 0, 0, w, h, d, C.woodLight, { bevel: 0.01 })); return; }
  s.box(0, 0, 0, w - 0.03, h * 0.55, d - 0.03, 0x5a4028, { bevel: 0.005, round: 1 });
  for (let i = 0; i < 2; i++) { const y = h * (0.26 + i * 0.5); for (const k of [-1, 1]) { beam(s, 0, y, (k * d) / 2, w, h * 0.42, 0.018, c(), { worn: 0.003 }); beam(s, (k * w) / 2, y, 0, 0.018, h * 0.42, d, c(), { worn: 0.003 }); } }
  for (const a of [-1, 1]) for (const b of [-1, 1]) beam(s, a * (w / 2 - 0.02), h * 0.53, b * (d / 2 - 0.02), 0.04, h * 1.06, 0.04, c(), { worn: 0 });
}

/** A fruit stall. Its awning takes the colour of whoever owns it. */
export function stall(s: Fine) {
  const r = rng(31), dark = C.woodDark;
  // Counter.
  s.of(TILE.wood, () => s.box(0, 0.05, 0.45, 2.42, 0.78, 0.86, darker(C.wood, 0.4), { bevel: 0.02, round: 1 }));
  if (s.mid) {
    for (let i = 0; i < 11; i++) beam(s, -1.14 + i * 0.228, 0.46 + r.range(-0.008, 0.008), 0.905, 0.212, 0.8, 0.04, mix(0xa86f3e, r.pick([0xc28a50, 0x8f5a31, 0xb87c46]), r()));
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) beam(s, k * 1.225, 0.46, 0.12 + i * 0.22, 0.04, 0.8, 0.206, mix(0xa86f3e, r.pick([0xc28a50, 0x8f5a31]), r()));
    for (const y of [0.2, 0.72]) beam(s, 0, y, 0.94, 2.46, 0.085, 0.03, dark);
    if (s.fine) for (let i = 0; i < 11; i++) for (const y of [0.2, 0.72]) s.ball(-1.14 + i * 0.228, y, 0.957, [0.013, 0.013, 0.007], metal(C.steelDark, 0.6), { seg: 6 });
  }
  for (let i = 0; i < 4; i++) beam(s, 0, 0.9, 0.03 + i * 0.283, 2.76, 0.07, 0.272, mix(C.woodLight, 0xb98a55, r()));
  for (const x of [-1.25, 1.25]) for (const z of [-0.75, 0.96]) {
    const top = z > 0 ? 2.17 : 2.6;
    s.of(TILE.wood, () => s.tube([[x, 0, z], [x + 0.008, top * 0.5, z - 0.006], [x, top, z]], [0.062, 0.055, 0.05], dark, { seg: 10, caps: 'flat', smooth: 5 }));
    if (s.fine) { s.of(TILE.canvas, () => { for (let q = 0; q < 4; q++) s.lathe(x, top - 0.16 + q * 0.026, z, [[0.05, 0], [0.066, 0.013], [0.05, 0.026]], 0xd9c08e, { seg: 10 }); }); }
  }
  if (s.mid) { beam(s, 0, 2.125, 0.96, 2.7, 0.075, 0.075, dark); beam(s, 0, 2.58, -0.75, 2.7, 0.075, 0.075, dark); for (const x of [-1.25, 0, 1.25]) beam(s, x, 2.335, 0.13, 0.06, 0.06, 1.95, dark, { rx: 0.238 }); for (const k of [-1, 1]) beam(s, k * 1.25, 1.95, 0.72, 0.05, 0.05, 0.62, dark, { rx: -0.75 }); }
  // The awning: cloth that sags between its ribs, with a scalloped edge.
  const n = 9, wide = 2.86, sag = (u: number, v: number) => { const x = (u - 0.5) * wide, z = -0.9 + v * 2.12, rib = Math.abs(Math.sin((x / 1.25) * Math.PI)); return [x, 2.68 - v * 0.52 - rib * Math.sin(v * Math.PI) * 0.055 - 0.012 * Math.sin(v * 9 + x * 3), z] as V3; };
  s.of(TILE.canvas, () => {
    for (let i = 0; i < n; i++) {
      const paint = i % 2 ? 0xf7f1e2 : primary(), a = i / n, b = 1 / n;
      s.cloth(6, 18, (u, v) => sag(a + u * b, v), paint);
      s.cloth(8, 5, (u, v) => { const p = sag(a + u * b, 1); return [p[0], p[1] - v * (0.13 + 0.09 * Math.sin(u * Math.PI) ** 0.7), p[2] + 0.012 + v * 0.02 + 0.012 * Math.sin((a + u * b) * 40) * v]; }, paint);
      if (s.fine) s.tube(Array.from({ length: 9 }, (_, q): V3 => { const u = q / 8, p = sag(a + u * b, 1); return [p[0], p[1] - (0.13 + 0.09 * Math.sin(u * Math.PI) ** 0.7), p[2] + 0.032 + 0.012 * Math.sin((a + u * b) * 40)]; }), 0.009, 0xf2bd3e, { seg: 5, caps: 'none' });
    }
  });
  // Four crates, tipped towards the customer and heaped.
  for (let q = 0; q < 4; q++) s.at(-0.97 + q * 0.65, 0.985, 0.44, () => {
    slatCrate(s, r, 0.56, 0.17, 0.72);
    const k = 0.082;
    for (let layer = 0; layer < (s.mid ? 2 : 1); layer++) for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - layer; j++) if (layer < 1 || r.chance(0.85)) fruit(s, r, q, -0.17 + i * 0.168 + (layer ? 0.03 : 0) + r.range(-0.012, 0.012), 0.165 + layer * 0.115 + r.range(0, 0.015), -0.25 + j * 0.166 + layer * 0.08, k * r.range(0.93, 1.06));
    if (s.fine) {
      // A slate with the price.
      s.at(0, 0.13, 0.385, () => { s.of(TILE.wood, () => s.box(0, 0, 0, 0.24, 0.15, 0.014, C.wood, { centre: true, bevel: 0.004, round: 1 })); s.box(0, 0, 0.006, 0.205, 0.115, 0.012, 0x2d3a3c, { centre: true, bevel: 0.002, round: 1 }); for (const [x, w] of [[-0.05, 0.05], [0.03, 0.08]]) s.tube([[x - w / 2, -0.01, 0.014], [x, 0.02, 0.014], [x + w / 2, -0.012, 0.014]], 0.005, 0xf4f1e6, { seg: 4 }); }, { rx: -0.12 });
    }
  }, { rx: 0.17 });
  // Bulbs along the front.
  if (s.mid) {
    s.tube([[-1.25, 2.12, 1.02], [-0.62, 1.98, 1.04], [0, 2.02, 1.04], [0.62, 1.98, 1.04], [1.25, 2.12, 1.02]], 0.009, C.ink, { seg: 5, smooth: 16 });
    for (const [x, y] of [[-0.85, 2.01], [-0.42, 1.98], [0, 2.0], [0.42, 1.98], [0.85, 2.01]]) { s.cyl(x, y - 0.045, 1.04, 0.016, 0.018, 0.04, C.ink, { seg: 7 }); s.ball(x, y - 0.075, 1.04, [0.034, 0.044, 0.034], lit(C.lampLight), { seg: 10 }); }
    // A sack of potatoes and a barrel beside it.
    s.at(-1.62, 0, 0.75, () => {
      s.of(TILE.canvas, () => s.lathe(0, 0, 0, [[0, 0], [0.2, 0.0], [0.255, 0.1], [0.25, 0.3], [0.205, 0.42], [0.235, 0.47], [0.255, 0.45], [0.245, 0.5], [0.19, 0.46], [0.17, 0.4], [0, 0.4]], 0xc9ab74, { seg: 20, smooth: true }));
      s.of(TILE.stone, () => { for (let i = 0; i < 11; i++) { const a = i * 2.4, q = 0.045 * Math.sqrt(i); s.ball(Math.cos(a) * q, 0.45 + (i < 5 ? 0.04 : 0), Math.sin(a) * q, [0.066, 0.05, 0.055], r.pick([0xb98d56, 0xa97c48, 0xc79c66]), { seg: 9 }); } });
    });
    keg(s, r, 1.68, 0, 0.55);
  }
}

function keg(s: Fine, r: Rng, x: number, y: number, z: number) {
  s.at(x, y, z, () => {
    const n = 16, at = (h: number) => 0.235 + 0.075 * Math.sin(Math.min(1, Math.max(0, h / 0.82)) * Math.PI);
    s.of(TILE.wood, () => { for (let i = 0; i < n; i++) s.at(0, 0, 0, () => s.cloth(2, 10, (u, v) => { const h = v * 0.82, q = at(h) + (u === 0 || u === 1 ? -0.006 : 0), a = (u - 0.5) * ((Math.PI * 2) / n); return [Math.sin(a) * q, h, Math.cos(a) * q]; }, mix(C.wood, r.pick([C.woodLight, C.woodDark, 0x9a6638]), r() * 0.6), { centre: [0, 0.4, 0] }), { ry: (i / n) * Math.PI * 2 }); s.cyl(0, 0.7, 0, 0.225, 0.225, 0.06, C.wood, { seg: 18 }); s.lathe(0, 0.77, 0, [[0.215, 0], [0.215, 0.05], [0.238, 0.05], [0.238, 0.03]], C.woodDark, { seg: 20 }); });
    s.of(TILE.metal, () => { for (const h of [0.08, 0.24, 0.55, 0.72]) s.lathe(0, h, 0, [[at(h) - 0.01, 0], [at(h) + 0.009, 0.004], [at(h + 0.045) + 0.009, 0.042], [at(h + 0.045) - 0.01, 0.046]], metal(0x5c6470, 0.6), { seg: 24 }); });
  });
}

/** Cast iron, with a basket of flowers. */
export function lamp(s: Fine) {
  const r = rng(8), iron = { c: 0x2f4a52, shine: 0.4 }, gold = metal(C.gold, 0.8);
  s.of(TILE.stone, () => s.box(0, -0.02, 0, 0.6, 0.12, 0.6, C.stone, { bevel: 0.035, worn: 0.01 }));
  s.of(TILE.metal, () => {
    s.lathe(0, 0.1, 0, [[0.215, 0], [0.22, 0.05], [0.18, 0.08], [0.175, 0.13], [0.2, 0.16], [0.135, 0.26], [0.115, 0.42], [0.128, 0.46], [0.128, 0.5], [0.09, 0.56], [0.075, 0.74], [0.09, 0.77], [0.09, 0.81], [0.06, 0.86]], iron, { seg: 20 });
    // A fluted shaft.
    s.cloth(48, 10, (u, v) => { const a = u * Math.PI * 2, q = (0.056 - v * 0.012) * (1 + 0.09 * Math.cos(a * 8)); return [Math.sin(a) * q, 0.95 + v * 1.75, Math.cos(a) * q]; }, iron, { centre: [0, 1.8, 0], closed: true });
    s.lathe(0, 2.66, 0, [[0.045, 0], [0.075, 0.03], [0.075, 0.06], [0.05, 0.09], [0.05, 0.14], [0.1, 0.2], [0.13, 0.22], [0.13, 0.25], [0, 0.25]], iron, { seg: 16 });
    if (s.mid) {
      s.lathe(0, 0.94, 0, [[0.055, 0], [0.072, 0.01], [0.072, 0.035], [0.055, 0.045]], gold, { seg: 16 });
      s.lathe(0, 2.6, 0, [[0.045, 0], [0.06, 0.01], [0.06, 0.03], [0.045, 0.04]], gold, { seg: 16 });
      for (let i = 0; i < 8; i++) s.at(0, 0.98, 0, () => s.ball(0, 0.05, 0.055, [0.024, 0.075, 0.012], iron, { seg: 8 }), { ry: (i / 8) * Math.PI * 2 });
    }
    // The lantern.
    s.box(0, 2.93, 0, 0.23, 0.42, 0.23, lit(C.lampLight), { taper: 1.42, bevel: 0.012, round: 1 });
    if (s.mid) for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => {
      s.tube([[0.118, 2.92, 0.118], [0.168, 3.35, 0.168]], 0.015, iron, { seg: 6 });
      s.box(0, 2.91, 0.118, 0.25, 0.03, 0.03, iron, { centre: true, bevel: 0.006, round: 1 });
      s.box(0, 3.35, 0.168, 0.35, 0.03, 0.03, iron, { centre: true, bevel: 0.006, round: 1 });
      s.tube([[0, 2.93, 0.117], [0, 3.34, 0.166]], 0.008, iron, { seg: 5 });
      s.ball(0.175, 3.4, 0.175, [0.02, 0.035, 0.02], gold, { seg: 8 });
    }, { ry: (i * Math.PI) / 2 });
    s.lathe(0, 3.36, 0, [[0.27, 0], [0.265, 0.025], [0.17, 0.09], [0.1, 0.19], [0.05, 0.22], [0.065, 0.26], [0.03, 0.29], [0, 0.29]], iron, { seg: 4, from: Math.PI / 4 });
    s.lathe(0, 3.62, 0, [[0.02, 0], [0.045, 0.04], [0.03, 0.08], [0.008, 0.16], [0, 0.17]], gold, { seg: 12, smooth: true });
    // Two arms with a scroll.
    for (const k of [-1, 1]) {
      s.tube([[0, 2.36, 0], [k * 0.22, 2.44, 0], [k * 0.44, 2.4, 0], [k * 0.5, 2.3, 0], [k * 0.44, 2.25, 0], [k * 0.4, 2.3, 0]], [0.018, 0.017, 0.015, 0.013, 0.012, 0.01], iron, { seg: 7, smooth: 26 });
      if (s.mid) s.tube([[0, 2.12, 0], [k * 0.14, 2.18, 0], [k * 0.2, 2.32, 0], [k * 0.13, 2.38, 0], [k * 0.1, 2.31, 0]], 0.012, iron, { seg: 6, smooth: 18 });
    }
  });
  if (s.mid) s.at(0.46, 1.93, 0, () => {
    for (const a of [0, 2.1, 4.2]) s.tube([[0, 0.36, 0], [Math.cos(a) * 0.16, 0.05, Math.sin(a) * 0.16]], 0.005, C.ink, { seg: 4 });
    s.of(TILE.canvas, () => s.ball(0, 0.05, 0, [0.175, 0.15, 0.175], 0x8a6238, { seg: 16, from: 0.5 }));
    foliage(s, r, 0, 0.08, 0, [0.22, 0.14, 0.22], 130, 0.1, LEAVES, { low: -0.95 });
    for (let i = 0; i < 18; i++) { const a = r() * 6.28, q = r.range(0.06, 0.24); flower(s, r, Math.cos(a) * q, 0.22 - q * 0.5 + r() * 0.03, Math.sin(a) * q, 0.05, r.pick([0xe2574a, 0xf08bb0, 0xfdf6ea])); }
  });
}

export function bench(s: Fine) {
  const iron = { c: 0x2a3338, shine: 0.4 }, r = rng(4);
  s.of(TILE.metal, () => {
    for (const x of [-0.68, 0.68]) {
      s.tube([[x, 0.02, 0.25], [x, 0.16, 0.2], [x, 0.36, 0.21], [x, 0.42, 0.1], [x, 0.4, -0.12], [x, 0.44, -0.2], [x, 0.66, -0.24], [x, 0.88, -0.31], [x, 0.93, -0.37], [x, 0.89, -0.4]], [0.028, 0.024, 0.024, 0.024, 0.024, 0.024, 0.022, 0.02, 0.018, 0.014], iron, { seg: 9, smooth: 40 });
      s.tube([[x, 0.02, -0.32], [x, 0.16, -0.26], [x, 0.32, -0.12], [x, 0.4, -0.02]], [0.028, 0.024, 0.022, 0.02], iron, { seg: 9, smooth: 16 });
      if (s.mid) {
        // Arm rest that ends in a curl.
        s.tube([[x, 0.64, -0.24], [x, 0.68, -0.06], [x, 0.66, 0.16], [x, 0.58, 0.24], [x, 0.53, 0.19], [x, 0.56, 0.14]], [0.018, 0.022, 0.022, 0.018, 0.014, 0.011], iron, { seg: 8, smooth: 26 });
        s.tube([[x, 0.4, 0.12], [x, 0.5, 0.17], [x, 0.63, 0.17]], 0.015, iron, { seg: 7, smooth: 8 });
        if (s.fine) s.tube([[x, 0.2, 0.18], [x, 0.24, 0.02], [x, 0.18, -0.06], [x, 0.12, 0.0], [x, 0.17, 0.05]], 0.013, iron, { seg: 6, smooth: 20 });
        for (const z of [0.25, -0.32]) s.ball(x, 0.02, z, [0.045, 0.022, 0.05], iron, { seg: 9 });
      }
    }
  });
  const slat = () => mix(0xb0713c, r.pick([0xc68a4f, 0x9a5f31]), r());
  for (let i = 0; i < 5; i++) beam(s, 0, 0.447 - (i === 0 ? 0.012 : 0), 0.2 - i * 0.092, 1.62, 0.036, 0.08, slat(), { rx: i === 0 ? 0.25 : 0 });
  for (let i = 0; i < 4; i++) beam(s, 0, 0.55 + i * 0.098, -0.222 - i * 0.027, 1.62, 0.082, 0.032, slat(), { rx: -0.27 });
  if (s.fine) for (const x of [-0.68, 0.68]) { for (let i = 1; i < 5; i++) s.ball(x, 0.467, 0.2 - i * 0.092, [0.013, 0.006, 0.013], metal(C.brass), { seg: 7 }); for (let i = 0; i < 4; i++) s.ball(x, 0.55 + i * 0.098, -0.203 - i * 0.027, [0.013, 0.013, 0.007], metal(C.brass), { seg: 7 }); }
}

export function tree(s: Fine) {
  const r = rng(77);
  s.of(TILE.stone, () => {
    if (!s.fine) s.cyl(0, 0, 0, 0.56, 0.56, 0.16, C.stone, { seg: 14 });
    else for (let i = 0; i < 11; i++) s.at(0, 0, 0, () => s.box(0, -0.02, 0.5, 0.29, 0.19 + r() * 0.03, 0.17, mix(C.stone, r.pick([0xc6bfae, 0x8d8b88]), r()), { bevel: 0.04, worn: 0.012 }), { ry: (i / 11) * Math.PI * 2 });
  });
  s.cyl(0, 0, 0, 0.43, 0.43, 0.12, 0x5f4430, { seg: 16 });
  if (s.mid) for (let i = 0; i < 14; i++) { const a = r() * 6.28, q = r.range(0.18, 0.38); s.at(0, 0.11, 0, () => tuft(s, r, Math.cos(a) * q, Math.sin(a) * q, 0.13, 6)); }
  s.moving(Motion.sway, [0, 0.8, 0], () => {
    s.of(TILE.bark, () => {
      s.tube([[0, 0.05, 0], [0.03, 0.6, 0.01], [-0.02, 1.2, 0.02], [0.03, 1.8, 0], [0, 2.6, 0.02]], [0.135, 0.1, 0.09, 0.08, 0.045], 0x8a6548, { seg: 14, smooth: 16 });
      if (s.mid) {
        for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; s.tube([[Math.cos(a) * 0.05, 0.28, Math.sin(a) * 0.05], [Math.cos(a) * 0.14, 0.13, Math.sin(a) * 0.14], [Math.cos(a) * 0.27, 0.08, Math.sin(a) * 0.27]], [0.05, 0.045, 0.012], 0x7d5a40, { seg: 8, smooth: 7 }); }
        for (let i = 0; i < 7; i++) { const a = i * 2.4, y = 1.35 + i * 0.16, l = 0.55 - i * 0.03; s.tube([[0, y, 0], [Math.cos(a) * l * 0.5, y + 0.22, Math.sin(a) * l * 0.5], [Math.cos(a) * l, y + 0.55, Math.sin(a) * l]], [0.045, 0.032, 0.012], 0x8a6548, { seg: 7, smooth: 7 }); }
      }
    });
    const c = [0.92, 1, 1.06, 0.98].map((k) => primary(Math.min(1, k)));
    for (const [x, y, z, a, b, n] of [[0, 2.35, 0, 0.72, 0.66, 520], [0.34, 1.95, 0.26, 0.5, 0.42, 240], [-0.38, 2.05, 0.12, 0.48, 0.42, 230], [0.02, 1.95, -0.42, 0.5, 0.42, 200], [0.12, 2.95, 0.06, 0.55, 0.52, 330], [-0.12, 3.42, -0.02, 0.36, 0.42, 190], [0.36, 2.6, -0.24, 0.42, 0.4, 170], [-0.34, 2.66, -0.1, 0.44, 0.42, 180]] as const)
      foliage(s, r, x, y, z, [a, b, a], n, 0.17, c, { core: 0x35653a });
  });
}

/** Where the fountain would be, seen from the middle of this bit of the square. */
export const FOUNTAIN = { x: -1, z: 13.2 } as const;
export const PLAZA = { x0: -10, x1: 10, z0: -2.6, z1: 10.9 } as const;

/** The paving: slabs outside, and the start of the big speech bubble that is laid out round the monument. */
export function paving(s: Fine) {
  const r = rng(5), { x0, x1, z0, z1 } = PLAZA, stone = [0xd6c59d, 0xcdb98f, 0xdccfac, 0xc7b388], cream = [0xf3ead2, 0xeadfc2, 0xf6efdb], teal = [0x3d8a8c, 0x4a9a98, 0x347a80], coral = [0xe08a6a, 0xd87b5c, 0xe89a78];
  s.of(TILE.stone, () => s.box((x0 + x1) / 2, -0.12, (z0 + z1) / 2, x1 - x0, 0.105, z1 - z0, 0x9d8a66, { bevel: 0, cells: 0.6, round: 1 }));
  const slab = (x: number, z: number, w: number, d: number, c: number, ry = 0) => s.at(x, 0, z, () => s.box(0, -0.06, 0, w, 0.06 + r.range(-0.006, 0.006), d, c, { bevel: s.fine ? 0.018 : 0, worn: 0.004, open: true, round: 1 }), { ry, rx: r.range(-0.004, 0.004), rz: r.range(-0.004, 0.004) });
  s.of(TILE.stone, () => {
    const big = s.fine ? 1 : 2;
    let j = 0;
    for (let z = z0; z < z1 - 0.1; z += 0.5 * big, j++) for (let x = x0 - (j % 2) * 0.36, i = 0; x < x1; i++) {
      const w = [0.72, 0.58, 0.86, 0.66][(i * 3 + j) % 4] * big, a = Math.max(x0, x), b = Math.min(x1, x + w), cx = (a + b) / 2, cz = z + 0.25 * big;
      x += w;
      if (b - a > 0.12 && Math.hypot(cx - FOUNTAIN.x, cz - FOUNTAIN.z) > 12.05) slab(cx, cz, b - a - 0.022, 0.5 * big - 0.022, r.pick(stone));
    }
    // Rings of stones round the fountain.
    const ring = (from: number, to: number, long: number, colours: (k: number) => readonly number[]) => {
      const mid = (from + to) / 2, n = Math.round((mid * Math.PI * 2) / (long * big));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = FOUNTAIN.x + Math.sin(a) * mid, z = FOUNTAIN.z + Math.cos(a) * mid;
        if (x > x0 + 0.1 && x < x1 - 0.1 && z > z0 && z < z1 - 0.1) slab(x, z, (mid * Math.PI * 2) / n - 0.02, to - from - 0.02, r.pick(colours(k / n)), a);
      }
    };
    ring(11.76, 12.1, 0.5, () => stone);
    ring(11.1, 11.43, 0.34, () => teal); ring(11.43, 11.76, 0.34, () => teal);
    ring(10.6, 11.1, 0.62, () => cream);
    for (const q of [0, 1, 2, 3]) ring(8.6 + q * 0.5, 9.1 + q * 0.5, 0.62, (k) => (Math.floor(k * 24) % 2 ? cream : [0xe6d3a4, 0xdfca97, 0xeadab0]));
    ring(8.3, 8.6, 0.5, () => cream); ring(7.9, 8.3, 0.36, () => coral);
    for (let q = -8; q < 4; q++) ring(5.9 + q * 0.5, 6.4 + q * 0.5, 0.62, () => cream);
  });
  // Grass in the cracks, mostly along the edge.
  if (s.fine) for (let i = 0; i < 130; i++) { const edge = r.chance(0.75), x = edge && r.chance(0.5) ? (r.chance(0.5) ? x0 + r() * 0.2 : x1 - r() * 0.2) : r.range(x0, x1), z = edge ? (r.chance(0.6) ? z0 + r() * 0.12 : r.range(z0, z1)) : z0 + Math.round(r() * 8) * 0.5; if (Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) > 12.1) tuft(s, r, x, z, r.range(0.05, 0.13), 6); }
}

/** One square metre of meadow. */
export function meadow(s: Fine) {
  const r = rng(91);
  for (let i = 0; i < (s.fine ? 26 : 12); i++) tuft(s, r, r.range(-0.5, 0.5), r.range(-0.5, 0.5), r.range(0.08, 0.2), 6);
  if (s.fine) for (let i = 0; i < 3; i++) { const x = r.range(-0.5, 0.5), z = r.range(-0.5, 0.5), h = r.range(0.12, 0.2); s.tube([[x, 0, z], [x, h, z]], 0.004, 0x5b9145, { seg: 4 }); flower(s, r, x, h, z, 0.032, r.pick([0xfdf6ea, 0xf7cf4d])); }
}
export { lighter };
