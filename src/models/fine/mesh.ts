/** A shape while it is being made: plain lists, one entry per point unless it says otherwise. */
export interface Shape {
  pos: number[]; nor: number[];
  /** Red, green, blue (linear) and shine. */
  col: number[];
  /** Slot, glow, pattern or window number, shedding. As in the game's own shapes. */
  mat: number[];
  bone: number[];
  anim: number[];
  /** Where the point is on its own piece, in metres, and which tile it is made of. */
  loc: number[];
  /** Which way it faces on its own piece, and how much light gets there (1 is all). */
  locN: number[];
  idx: number[];
}
export const emptyShape = (): Shape => ({ pos: [], nor: [], col: [], mat: [], bone: [], anim: [], loc: [], locN: [], idx: [] });
export const SIZES = { pos: 3, nor: 3, col: 4, mat: 4, bone: 4, anim: 4, loc: 4, locN: 4 } as const;
export type Lists = keyof typeof SIZES;
export const LISTS = Object.keys(SIZES) as Lists[];
export const points = (s: Shape) => s.pos.length / 3;

export function join(...all: Shape[]): Shape {
  const out = emptyShape();
  for (const s of all) {
    const n = points(out);
    for (const k of LISTS) { const from = s[k], to = out[k]; for (let i = 0; i < from.length; i++) to.push(from[i]); }
    for (const i of s.idx) out.idx.push(i + n);
  }
  return out;
}

/** Leaves out the points that no triangle uses. */
export function tidy(s: Shape, idx: ArrayLike<number>): Shape {
  const at = new Map<number, number>(), out = emptyShape();
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i];
    let q = at.get(v);
    if (q === undefined) {
      at.set(v, (q = at.size));
      for (const k of LISTS) for (let c = 0; c < SIZES[k]; c++) out[k].push(s[k][v * SIZES[k] + c]);
    }
    out.idx.push(q);
  }
  return out;
}
