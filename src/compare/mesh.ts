import * as THREE from 'three';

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

// ---- files -----------------------------------------------------------------------------------

/** Numbers that only take whole steps between two limits, so that a shape takes little room. */
const range = (list: number[], size: number, c: number) => { let lo = Infinity, hi = -Infinity; for (let i = c; i < list.length; i += size) { lo = Math.min(lo, list[i]); hi = Math.max(hi, list[i]); } return [lo, Math.max(1e-6, hi - lo)]; };

export function pack(s: Shape): Uint8Array {
  const n = points(s), t = s.idx.length;
  const head = new Float32Array(12);
  const [px, py, pz] = [0, 1, 2].map((c) => range(s.pos, 3, c)), [lx, ly, lz] = [0, 1, 2].map((c) => range(s.loc, 4, c));
  head.set([...px, ...py, ...pz, ...lx, ...ly, ...lz]);
  const anim = s.anim.some((v, i) => i % 4 === 0 && v !== 0) ? 1 : 0;
  const parts: Uint8Array[] = [new Uint8Array(new Uint32Array([n, t, anim]).buffer), new Uint8Array(head.buffer)];
  const u16 = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    u16[i * 6 + c] = Math.round(((s.pos[i * 3 + c] - head[c * 2]) / head[c * 2 + 1]) * 65535);
    u16[i * 6 + 3 + c] = Math.round(((s.loc[i * 4 + c] - head[6 + c * 2]) / head[7 + c * 2]) * 65535);
  }
  parts.push(new Uint8Array(u16.buffer));
  const small = new Uint8Array(n * 20), s8 = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 127) & 255;
  for (let i = 0; i < n; i++) {
    const o = i * 20;
    for (let c = 0; c < 3; c++) { small[o + c] = s8(s.nor[i * 3 + c]); small[o + 4 + c] = s8(s.locN[i * 4 + c]); }
    small[o + 3] = s.loc[i * 4 + 3];
    small[o + 7] = Math.round(s.locN[i * 4 + 3] * 127);
    for (let c = 0; c < 4; c++) {
      small[o + 8 + c] = Math.round(Math.sqrt(Math.max(0, Math.min(1, s.col[i * 4 + c] / (c < 3 ? 1.5 : 1)))) * 255);
      small[o + 12 + c] = s.mat[i * 4 + c];
      small[o + 16 + c] = s.bone[i * 4 + c];
    }
  }
  parts.push(small);
  if (anim) parts.push(new Uint8Array(new Float32Array(s.anim).buffer));
  parts.push(new Uint8Array(new Uint32Array(s.idx).buffer));
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export function unpack(b: Uint8Array): THREE.BufferGeometry {
  const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  const [n, t, anim] = new Uint32Array(buf, 0, 3), head = new Float32Array(buf, 12, 12);
  let at = 60;
  const u16 = new Uint16Array(buf, at, n * 6); at += n * 12;
  const small = new Uint8Array(buf, at, n * 20); at += n * 20;
  const signed = new Int8Array(small.buffer, small.byteOffset, small.length);
  const pos = new Float32Array(n * 3), loc = new Float32Array(n * 4), nor = new Int8Array(n * 4), locN = new Int8Array(n * 4), col = new Uint16Array(n * 4), mat = new Uint8Array(n * 4), bone = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * 20;
    for (let c = 0; c < 3; c++) {
      pos[i * 3 + c] = head[c * 2] + (u16[i * 6 + c] / 65535) * head[c * 2 + 1];
      loc[i * 4 + c] = head[6 + c * 2] + (u16[i * 6 + 3 + c] / 65535) * head[7 + c * 2];
      nor[i * 4 + c] = signed[o + c];
      locN[i * 4 + c] = signed[o + 4 + c];
    }
    loc[i * 4 + 3] = small[o + 3];
    locN[i * 4 + 3] = small[o + 7];
    for (let c = 0; c < 4; c++) {
      const v = small[o + 8 + c] / 255;
      col[i * 4 + c] = Math.min(65535, Math.round(v * v * (c < 3 ? 1.5 : 1) * 65535));
      mat[i * 4 + c] = small[o + 12 + c];
      bone[i * 4 + c] = small[o + 16 + c];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
  g.setAttribute('aBone', new THREE.BufferAttribute(bone, 4));
  g.setAttribute('aLoc', new THREE.BufferAttribute(loc, 4));
  g.setAttribute('aLocN', new THREE.BufferAttribute(locN, 4, true));
  if (anim) { g.setAttribute('aAnim', new THREE.BufferAttribute(new Float32Array(buf, at, n * 4), 4)); at += n * 16; }
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, at, t), 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
