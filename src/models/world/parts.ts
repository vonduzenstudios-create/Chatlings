import { TILE } from '../fine/tiles';
import { accent, C, darker, Glow, lit, mix, primary, secondary, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import type { Sculpt, V2 } from '../kit/sculpt';

/** Pieces that many buildings share. Each one is drawn facing +z from its own centre. */

export const WALL = primary();
export const ROOF = secondary();
export const TRIM = accent();
export const glass = lit(C.glass, Glow.window);
const curtain = lit(0xefe0c4, Glow.window);

const shaded = (p: Paint, k: number): Paint => { const q = typeof p === 'number' ? { c: p } : p; return { ...q, c: mix(q.c, k < 1 ? 0 : 0xffffff, Math.abs(k - 1)) }; };

export interface WindowOpts {
  shutters?: boolean;
  box?: boolean;
  arch?: boolean;
  frame?: Paint;
  panes?: V2;
  sill?: boolean;
  hood?: boolean;
}

/** A window with its middle at (x, y) on a wall whose outside is at z. ry turns it to another wall. */
export function window(s: Sculpt, x: number, y: number, z: number, w: number, h: number, o: WindowOpts = {}, ry = 0) {
  s.at(x, y, z, () => {
    const frame = o.frame ?? TRIM;
    if (!s.mid) {
      s.box(0, -h / 2, 0.02, w, h, 0.08, glass);
      return;
    }
    if (o.arch) {
      const arc = (r: number, base: number): V2[] => {
        const pts: V2[] = [[-r, base], [r, base]];
        for (let i = 0; i <= 8; i++) pts.push([Math.cos((i / 8) * Math.PI) * r, h / 2 - w / 2 + Math.sin((i / 8) * Math.PI) * r]);
        return pts;
      };
      s.slab(0, 0, 0.02, arc(w / 2 + 0.09, -h / 2 - 0.07), 0.12, frame, { bevel: 0.02 });
      s.slab(0, 0, 0.05, arc(w / 2, -h / 2), 0.1, glass, { bevel: 0.01 });
    } else {
      s.box(0, 0, 0.02, w + 0.18, h + 0.18, 0.12, frame, { centre: true, bevel: 0.025 });
      s.box(0, 0, 0.05, w, h, 0.09, glass, { centre: true, bevel: 0.012 });
    }
    const curtains = h > 0.9 && w > 0.7 && !o.arch;
    if (!s.fine) {
      if (curtains) s.behindGlass(() => { for (const k of [-1, 1]) s.box(k * w * 0.39, 0, 0.055, w * 0.2, h - 0.04, 0.09, curtain, { centre: true, bevel: 0 }); });
      s.box(0, 0, 0.09, 0.06, h, 0.05, frame, { centre: true, bevel: 0 });
      s.box(0, 0, 0.09, w, 0.06, 0.05, frame, { centre: true, bevel: 0 });
    }
    if (s.fine) {
      // Curtains, tied back at the sides.
      if (curtains) s.behindGlass(() => { for (const k of [-1, 1]) s.cloth(7, 5, (u, v) => {
        const wide = 0.3 * (1 - Math.exp(-(((v - 0.62) / 0.2) ** 2)) * 0.45) + 0.03;
        return [k * (w / 2 - u * w * wide), h / 2 - v * h * 0.98, 0.103 + 0.009 * Math.sin(u * 14 + v * 2)];
      }, curtain, { centre: [0, 0, -9], shade: [0.82, 1] }); });
      const [nx, ny] = o.panes ?? [2, 2];
      for (let i = 1; i < nx; i++) s.box(-w / 2 + (w * i) / nx, 0, 0.09, 0.05, h, 0.05, frame, { centre: true, bevel: 0.01 });
      for (let i = 1; i < ny; i++) s.box(0, -h / 2 + (h * i) / ny, 0.09, w, 0.05, 0.05, frame, { centre: true, bevel: 0.01 });
    }
    if (o.sill !== false) s.box(0, -h / 2 - 0.17, 0.09, w + 0.32, 0.1, 0.26, frame, { bevel: 0.025 });
    if (o.hood) s.box(0, h / 2 + 0.1, 0.1, w + 0.34, 0.12, 0.24, frame, { bevel: 0.03 });
    if (o.shutters) for (const k of [-1, 1]) s.of(TILE.wood, () => {
      s.box(k * (w / 2 + 0.3), 0, 0.03, 0.34, h + 0.1, 0.08, ROOF, { centre: true, bevel: 0.02 });
      if (s.fine) for (let i = 0; i < 4; i++) s.box(k * (w / 2 + 0.3), -h * 0.36 + (i * h) / 4.2, 0.08, 0.24, 0.07, 0.03, secondary(0.8), { bevel: 0.01 });
    });
    if (o.box) {
      s.box(0, -h / 2 - 0.36, 0.22, w + 0.16, 0.24, 0.3, C.wood, { bevel: 0.03 });
      const colours = [C.red, C.yellow, C.pink, C.white];
      const n = s.fine ? 7 : 3;
      for (let i = 0; i < n; i++) {
        const px = -w / 2 + (w * (i + 0.5)) / n;
        s.blob(px, -h / 2 - 0.08, 0.22 + (i % 2) * 0.06, w / n * 0.62, C.leaf, { detail: 1, seed: i });
        if (s.fine) s.ball(px, -h / 2 + 0.03 + (i % 3) * 0.03, 0.31, 0.055, colours[i % 4], { seg: 6 });
      }
    }
  }, { ry });
}

export interface DoorOpts { w?: number; h?: number; arch?: boolean; paint?: Paint; steps?: number; light?: boolean; double?: boolean }

/** A door standing on (x, y) against a wall whose outside is at z. */
export function door(s: Sculpt, x: number, y: number, z: number, o: DoorOpts = {}, ry = 0) {
  const w = o.w ?? 1, h = o.h ?? 2.1;
  const paint = o.paint ?? secondary(0.85);
  const wooden = (fn: () => void) => s.of(o.paint ? TILE.none : TILE.wood, fn);
  s.at(x, y, z, () => {
    wooden(() => {
    if (o.arch && s.mid) {
      const arc = (r: number): V2[] => {
        const pts: V2[] = [[-r, 0], [r, 0]];
        for (let i = 0; i <= 8; i++) pts.push([Math.cos((i / 8) * Math.PI) * r, h - w / 2 + Math.sin((i / 8) * Math.PI) * r]);
        return pts;
      };
      s.slab(0, 0, 0.03, arc(w / 2 + 0.13), 0.16, TRIM, { bevel: 0.03 });
      s.slab(0, 0, 0.07, arc(w / 2), 0.14, paint, { bevel: 0.02 });
    } else {
      if (s.mid) s.box(0, 0, 0.03, w + 0.26, h + 0.13, 0.16, TRIM, { bevel: 0.03 });
      s.box(0, 0, 0.07, w, h, 0.14, paint, { bevel: 0.02 });
      if (s.fine) {
        const leaves = o.double ? [-w / 4, w / 4] : [0];
        const lw = (o.double ? w / 2 : w) - 0.24;
        for (const lx of leaves) {
          s.box(lx, h * 0.12, 0.14, lw, h * 0.3, 0.04, secondary(0.7), { bevel: 0.02 });
          s.behindGlass(() => s.box(lx, h * 0.52, 0.14, lw, h * 0.34, 0.04, o.double ? glass : secondary(0.7), { bevel: 0.02 }));
        }
        if (o.double) s.box(0, 0, 0.14, 0.03, h, 0.03, secondary(0.55));
      }
    }
    });
    if (s.fine) s.ball(w * (o.double ? 0.08 : 0.34), h * 0.46, 0.2, 0.055, { c: C.brass, shine: 0.8 }, { seg: 8 });
    const steps = o.steps ?? 1;
    for (let i = 0; i < steps; i++) s.box(0, -(i + 1) * 0.16, 0.32 + i * 0.13, w + 0.5 + i * 0.2, 0.16, 0.56 + i * 0.26, C.stoneLight, { bevel: 0.03 });
    if (o.light && s.mid) lantern(s, w / 2 + 0.36, h * 0.82, 0.16);
  }, { ry });
}

/** A small wall lantern. */
export function lantern(s: Sculpt, x: number, y: number, z: number) {
  s.box(x, y + 0.2, z - 0.06, 0.05, 0.05, 0.24, C.ink, { centre: true, bevel: 0.01 });
  s.box(x, y - 0.12, z, 0.15, 0.24, 0.15, lit(C.lampLight), { taper: 1.25, bevel: 0.02 });
  s.box(x, y + 0.12, z, 0.24, 0.06, 0.24, C.ink, { bevel: 0.015, taper: 0.5 });
}

export interface RoofOpts { over?: number; thick?: number; paint?: Paint; gable?: Paint; ridge?: Paint; rows?: number; overEnd?: number }

/**
 * A pitched roof over a w by d block, starting at height y, with its ridge along x.
 * The end walls under the slopes are filled in.
 */
export function gableRoof(s: Sculpt, w: number, d: number, y: number, rise: number, o: RoofOpts = {}) {
  const over = o.over ?? 0.35, end = o.overEnd ?? 0.3, t = o.thick ?? 0.2;
  const paint = o.paint ?? ROOF;
  const slope = Math.atan2(rise, d / 2);
  const len = Math.hypot(rise, d / 2) + over;
  if (o.gable !== null) s.at(0, y, 0, () => s.slab(0, 0, 0, [[-d / 2, -0.01], [d / 2, -0.01], [0, rise - 0.02]], w - 0.02, o.gable ?? WALL, { bevel: 0.01 }), { ry: Math.PI / 2 });
  const wide = w + end * 2, r = rng(Math.round(w * 100 + d * 10 + y));
  for (const k of [1, -1]) s.at(0, y + rise, 0, () => s.at(0, 0, 0, () => {
    if (s.fine) {
      s.box(0, -0.02, len / 2 - 0.02, wide - 0.03, t * 0.8, len, darker(C.wood, 0.25), { bevel: 0.02, round: 1 });
      const rows = Math.max(2, Math.round(len / 0.36));
      for (let i = 0; i < rows; i++) tileRow(s, r, wide, wide, t * 0.8 - 0.03, ((i + 0.5) / rows) * len + 0.01, len / rows, i, paint);
      // Boards down the edges, and the ends of the rafters under the eaves.
      for (const e of [-1, 1]) s.box(e * (wide / 2 - 0.01), -0.05, len / 2, 0.07, t + 0.05, len + 0.02, TRIM, { bevel: 0.015, round: 1 });
      if (over > 0.25) for (let i = 0, n = Math.round(wide / 0.7); i < n; i++) s.box(((i + 0.5) / n - 0.5) * wide, -0.13, len - over / 2 - 0.08, 0.09, 0.11, over, TRIM, { bevel: 0.015, round: 1 });
      return;
    }
    s.box(0, -0.02, len / 2 - 0.02, wide, t, len, paint, { bevel: 0.05 });
    if (s.mid) {
      const rows = Math.round(len / 0.8);
      for (let i = 0; i < rows; i++) s.box(0, t - 0.035, ((i + 0.72) / rows) * len, wide + 0.02, 0.055, (len / rows) * 0.5, i % 2 ? shaded(paint, 0.9) : paint, { bevel: 0.02 });
    }
  }, { rx: slope }), { ry: k === 1 ? 0 : Math.PI });
  if (s.fine) ridge(s, wide + 0.04, y + rise + t * 0.72, o.ridge ?? shaded(paint, 0.82), r);
  else s.box(0, y + rise + t * 0.55, 0, wide + 0.06, 0.18, 0.34, o.ridge ?? shaded(paint, 0.78), { bevel: 0.07 });
}

/** One row of roof tiles across a slope that comes down along +z, from `top` wide at its upper edge to `low` at its lower one. */
function tileRow(s: Sculpt, r: () => number, top: number, low: number, y: number, z: number, deep: number, row: number, paint: Paint) {
  const wide = (top + low) / 2, n = Math.max(1, Math.round(wide / 0.36)), tw = wide / n;
  for (let i = 0; i <= n; i++) {
    const x = -wide / 2 + (i - (row % 2) * 0.5) * tw, a = Math.max(-wide / 2, x), b = Math.min(wide / 2, x + tw);
    if (b - a < 0.06) continue;
    const old = r();
    s.at((a + b) / 2, y + r() * 0.012, z + (r() - 0.5) * 0.03, () => s.box(0, 0, 0, b - a - 0.012, 0.055, deep * 1.24, shaded(paint, old > 0.94 ? 0.78 : 0.84 + old * 0.18), { bevel: 0.018, open: true, round: 1 }), { rx: 0.085, ry: (r() - 0.5) * 0.04 });
  }
}

/** Round caps along the top of a roof, along x. */
function ridge(s: Sculpt, wide: number, y: number, paint: Paint, r: () => number) {
  const n = Math.max(1, Math.round(wide / 0.42)), l = wide / n / 2;
  for (let i = 0; i < n; i++) s.at(-wide / 2 + (i + 0.5) * l * 2, y, 0, () => s.tube([[-l - 0.02, 0, 0], [l, 0, 0]], [0.118, 0.136], shaded(paint, 0.94 + r() * 0.12), { seg: 7, caps: 'flat', flat: 0.95 }));
}

/** A four-sided roof that slopes in on every side. */
export function hipRoof(s: Sculpt, w: number, d: number, y: number, rise: number, top = 0.3, o: RoofOpts = {}) {
  const over = o.over ?? 0.35;
  const W = w + over * 2, D = d + over * 2;
  s.box(0, y - 0.04, 0, W, 0.16, D, secondary(0.82), { bevel: 0.05 });
  if (s.fine && !(rise > (Math.min(W, D) / 2) * (1 - top) * 2.4)) {
    const r = rng(Math.round(w * 100 + d * 10 + y)), paint = o.paint ?? ROOF;
    s.box(0, y + 0.08, 0, W, rise, D, darker(C.wood, 0.25), { taper: top, bevel: 0.01, round: 1 });
    if (top > 0.12) s.box(0, y + rise + 0.05, 0, W * top + 0.1, 0.07, D * top + 0.1, shaded(paint, 0.85), { bevel: 0.03 });
    for (let k = 0; k < 4; k++) s.at(0, y + 0.08 + rise, 0, () => {
      const [a, b] = k % 2 ? [D, W] : [W, D], run = (b / 2) * (1 - top), slope = Math.atan2(rise, run), len = Math.hypot(rise, run);
      s.at(0, 0, (b / 2) * top, () => {
        const rows = Math.max(2, Math.round(len / 0.36)), at = (t: number) => a * (top + (1 - top) * t);
        for (let i = 0; i < rows; i++) tileRow(s, r, at(i / rows), at((i + 1) / rows), 0, ((i + 0.5) / rows) * len + 0.02, len / rows, i, paint);
      }, { rx: slope });
      // Caps down the corner.
      const n = Math.max(1, Math.round(Math.hypot(len, a / 2) / 0.45)), p = (t: number) => { const q = top + (1 - top) * t; return [(a / 2) * q, 0.06 - rise * t, (b / 2) * q] as const; };
      for (let i = 0; i < n; i++) s.tube([[...p(i / n)], [...p((i + 1.04) / n)]], [0.09, 0.11], shaded(paint, 0.76 + r() * 0.1), { seg: 7, caps: 'flat' });
    }, { ry: (k * Math.PI) / 2 });
    return;
  }
  const rows = s.mid ? Math.max(2, Math.round(rise / (s.fine ? 0.32 : 0.6))) : 1;
  for (let i = 0; i < rows; i++) {
    const a = i / rows, b = (i + 1) / rows;
    const ka = 1 - a * (1 - top), kb = 1 - b * (1 - top);
    const lip = s.mid ? 0.07 : 0;
    s.box(0, y + 0.1 + rise * a, 0, W * ka + lip, rise / rows + 0.01, D * ka + lip, i % 2 ? secondary(0.93) : ROOF, { taper: [(W * kb) / (W * ka + lip), (D * kb) / (D * ka + lip)], bevel: 0.03 });
  }
}

export function chimney(s: Sculpt, x: number, y: number, z: number, h: number, paint: Paint = C.brick) {
  if (s.fine && paint === C.brick) {
    s.box(x, y, z, 0.56, h, 0.56, 0xc9b79c, { bevel: 0.01, round: 1 });
    const n = Math.floor(h / 0.15), r = rng(Math.round(h * 100));
    for (let j = 0; j < n; j++) for (let q = 0; q < 4; q++) s.at(x, y + ((j + 0.5) / n) * h, z, () => {
      for (const e of [0, 1]) s.of(TILE.clay, () => s.box((j % 2 ? -0.155 : -0.095) + e * 0.31, 0, 0.245, 0.29, h / n - 0.02, 0.13, mix(0xb0593f, [0xc97a55, 0x8f4636, 0xbd6d50][Math.floor(r() * 3)], r()), { centre: true, bevel: 0.016, round: 1 }));
    }, { ry: (q * Math.PI) / 2 });
  } else s.box(x, y, z, 0.62, h, 0.62, paint, { bevel: 0.04 });
  s.box(x, y + h, z, 0.8, 0.16, 0.8, C.stoneLight, { bevel: 0.04 });
  if (s.mid) s.cyl(x, y + h + 0.14, z, 0.17, 0.14, 0.3, darker(C.brick, 0.2), { seg: 8 });
}

/** Rough stones along the foot of a wall that faces +z. */
function footing(s: Sculpt, w: number, z: number, foot: number, seed: number) {
  const r = rng(seed + Math.round(w * 100));
  for (let x = -w / 2 - 0.06; x < w / 2;) {
    const left = w / 2 + 0.06 - x, long = left < 0.6 ? left : 0.3 + r() * 0.28;
    s.box(x + long / 2, 0, z + (r() - 0.5) * 0.03, long - 0.02, foot * (0.9 + r() * 0.2), 0.2, mix(C.stone, [0x8d8b88, 0xc6bfae, 0x9aa3a6][Math.floor(r() * 3)], r()), { bevel: 0.05, worn: 0.018 });
    x += long;
  }
}

/** Walls with a stone foot and, close up, corner boards. */
export function walls(s: Sculpt, w: number, h: number, d: number, paint: Paint = WALL, o: { foot?: number; corners?: boolean } = {}) {
  s.box(0, 0, 0, w, h, d, paint, { bevel: 0.05, shade: [0.86, 1] });
  const foot = o.foot ?? 0.35;
  if (foot) s.box(0, 0, 0, w + (s.fine ? 0.08 : 0.16), foot, d + (s.fine ? 0.08 : 0.16), C.stone, { bevel: 0.05 });
  if (foot && s.fine) for (let k = 0; k < 4; k++) s.at(0, 0, 0, () => footing(s, k % 2 ? d : w, (k % 2 ? w : d) / 2, foot, k), { ry: (k * Math.PI) / 2 });
  if (o.corners !== false && s.mid) for (const x of [-1, 1]) for (const z of [-1, 1])
    s.box(x * (w / 2 - 0.06), foot, z * (d / 2 - 0.06), 0.22, h - foot, 0.22, TRIM, { bevel: 0.03 });
}

/** A striped cloth awning that hangs out from a wall at height y. */
export function awning(s: Sculpt, x: number, y: number, z: number, w: number, depth: number, a: Paint, b: Paint, ry = 0) {
  s.at(x, y, z, () => {
    const n = s.mid ? Math.max(3, Math.round(w / 0.42)) : 1;
    s.at(0, 0, 0, () => {
      for (let i = 0; i < n; i++) {
        const sw = w / n, px = -w / 2 + sw * (i + 0.5);
        s.box(px, -0.03, depth / 2, sw + 0.005, 0.07, depth, i % 2 ? b : a, { bevel: 0.01 });
        if (s.mid) s.cyl(px, -0.2, depth - 0.03, sw / 2, sw / 2, 0.06, i % 2 ? b : a, { seg: 8, bevel: 0.01 });
      }
    }, { rx: 0.38 });
  }, { ry });
}

/** A low clump of leaves. */
export function bush(s: Sculpt, x: number, y: number, z: number, r: number, seed = 0, c: number = C.leaf) {
  s.blob(x, y + r * 0.62, z, [r, r * 0.8, r], c, { seed, shade: [0.72, 1.08] });
  if (s.mid) s.blob(x + r * 0.62, y + r * 0.42, z + r * 0.25, [r * 0.6, r * 0.52, r * 0.6], c, { seed: seed + 3, detail: 1, shade: [0.72, 1.05] });
}

/** A hanging board on a bracket, sticking out of a wall. */
export function hangingSign(s: Sculpt, x: number, y: number, z: number, board: Paint, icon: () => void) {
  s.box(x, y + 0.5, z + 0.45, 0.06, 0.06, 0.95, C.ink, { centre: true, bevel: 0.01 });
  s.box(x, y, z + 0.5, 0.1, 0.72, 0.8, C.woodDark, { centre: true, bevel: 0.03 });
  s.box(x, y, z + 0.5, 0.13, 0.6, 0.68, board, { centre: true, bevel: 0.03 });
  if (s.mid) for (const k of [1, -1]) s.at(x + k * 0.08, y, z + 0.5, icon, { ry: (k * Math.PI) / 2 });
}
