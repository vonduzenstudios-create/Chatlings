import { accent, C, darker, Glow, lit, primary, secondary, type Paint } from '../kit/paint';
import type { Sculpt, V2 } from '../kit/sculpt';

/** Pieces that many buildings share. Each one is drawn facing +z from its own centre. */

export const WALL = primary();
export const ROOF = secondary();
export const TRIM = accent();
export const glass = lit(C.glass, Glow.window);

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
    if (s.fine) {
      const [nx, ny] = o.panes ?? [2, 2];
      for (let i = 1; i < nx; i++) s.box(-w / 2 + (w * i) / nx, 0, 0.09, 0.05, h, 0.05, frame, { centre: true, bevel: 0.01 });
      for (let i = 1; i < ny; i++) s.box(0, -h / 2 + (h * i) / ny, 0.09, w, 0.05, 0.05, frame, { centre: true, bevel: 0.01 });
    }
    if (o.sill !== false) s.box(0, -h / 2 - 0.17, 0.09, w + 0.32, 0.1, 0.26, frame, { bevel: 0.025 });
    if (o.hood) s.box(0, h / 2 + 0.1, 0.1, w + 0.34, 0.12, 0.24, frame, { bevel: 0.03 });
    if (o.shutters) for (const k of [-1, 1]) {
      s.box(k * (w / 2 + 0.3), 0, 0.03, 0.34, h + 0.1, 0.08, ROOF, { centre: true, bevel: 0.02 });
      if (s.fine) for (let i = 0; i < 4; i++) s.box(k * (w / 2 + 0.3), -h * 0.36 + (i * h) / 4.2, 0.08, 0.24, 0.07, 0.03, secondary(0.8), { bevel: 0.01 });
    }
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
  s.at(x, y, z, () => {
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
          s.box(lx, h * 0.52, 0.14, lw, h * 0.34, 0.04, o.double ? glass : secondary(0.7), { bevel: 0.02 });
        }
        if (o.double) s.box(0, 0, 0.14, 0.03, h, 0.03, secondary(0.55));
      }
    }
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
  for (const k of [1, -1]) {
    s.at(0, y + rise, 0, () => {
      s.at(0, 0, 0, () => {
        s.box(0, -0.02, len / 2 - 0.02, w + end * 2, t, len, paint, { bevel: 0.05 });
        if (s.mid) {
          const rows = Math.round(len / (s.fine ? 0.42 : 0.8));
          for (let i = 0; i < rows; i++) {
            const z = ((i + 0.72) / rows) * len;
            s.box(0, t - 0.035, z, w + end * 2 + 0.02, 0.055, (len / rows) * 0.5, i % 2 ? secondary(0.9) : ROOF, { bevel: 0.02 });
          }
        }
      }, { rx: slope });
    }, { ry: k === 1 ? 0 : Math.PI });
  }
  s.box(0, y + rise + t * 0.55, 0, w + end * 2 + 0.06, 0.18, 0.34, o.ridge ?? secondary(0.78), { bevel: 0.07 });
}

/** A four-sided roof that slopes in on every side. */
export function hipRoof(s: Sculpt, w: number, d: number, y: number, rise: number, top = 0.3, o: RoofOpts = {}) {
  const over = o.over ?? 0.35;
  const W = w + over * 2, D = d + over * 2;
  s.box(0, y - 0.04, 0, W, 0.16, D, secondary(0.82), { bevel: 0.05 });
  const rows = s.mid ? Math.max(2, Math.round(rise / (s.fine ? 0.32 : 0.6))) : 1;
  for (let i = 0; i < rows; i++) {
    const a = i / rows, b = (i + 1) / rows;
    const ka = 1 - a * (1 - top), kb = 1 - b * (1 - top);
    const lip = s.mid ? 0.07 : 0;
    s.box(0, y + 0.1 + rise * a, 0, W * ka + lip, rise / rows + 0.01, D * ka + lip, i % 2 ? secondary(0.93) : ROOF, { taper: [(W * kb) / (W * ka + lip), (D * kb) / (D * ka + lip)], bevel: 0.03 });
  }
}

export function chimney(s: Sculpt, x: number, y: number, z: number, h: number, paint: Paint = C.brick) {
  s.box(x, y, z, 0.62, h, 0.62, paint, { bevel: 0.04 });
  s.box(x, y + h, z, 0.8, 0.16, 0.8, C.stoneLight, { bevel: 0.04 });
  if (s.mid) s.cyl(x, y + h + 0.14, z, 0.17, 0.14, 0.3, darker(C.brick, 0.2), { seg: 8 });
}

/** Walls with a stone foot and, close up, corner boards. */
export function walls(s: Sculpt, w: number, h: number, d: number, paint: Paint = WALL, o: { foot?: number; corners?: boolean } = {}) {
  s.box(0, 0, 0, w, h, d, paint, { bevel: 0.05, shade: [0.86, 1] });
  const foot = o.foot ?? 0.35;
  if (foot) s.box(0, 0, 0, w + 0.16, foot, d + 0.16, C.stone, { bevel: 0.05 });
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
