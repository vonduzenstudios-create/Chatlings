import * as THREE from 'three';
import { points, tidy, type Shape } from './mesh';

/**
 * Many shapes in one small file. Numbers take whole steps between two limits, each is stored as the difference from the
 * one before it, and all of a kind lie next to each other, which leaves little for gzip to keep.
 */

interface Entry {
  points: number; triangles: number;
  /** Lowest value and range of x, y and z, and of the place on the tile if that is a different one. */
  box: number[]; loc: number[] | null;
  /** The different motions there are. Points say which one is theirs. */
  anim: number[][] | null;
}
export interface Contents { shapes: Record<string, Entry>; notes: Record<string, unknown> }

const range = (list: ArrayLike<number>, size: number, c: number) => { let lo = Infinity, hi = -Infinity; for (let i = c; i < list.length; i += size) { lo = Math.min(lo, list[i]); hi = Math.max(hi, list[i]); } return [lo, Math.max(1e-6, hi - lo)]; };
const s8 = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 127) & 255;

/** `order` puts points and triangles that belong together next to each other. */
export function write(shapes: [string, Shape][], notes: Record<string, unknown>, order: (idx: Uint32Array) => Uint32Array): Uint8Array {
  const head: Contents = { shapes: {}, notes }, bytes: number[] = [];
  const small = (n: number, f: (i: number) => number) => { let was = 0; for (let i = 0; i < n; i++) { const v = f(i) & 255; bytes.push((v - was) & 255); was = v; } };
  const wide = (n: number, f: (i: number) => number) => {
    const d = new Uint16Array(n);
    let was = 0;
    // Small steps up and down both become small numbers.
    for (let i = 0; i < n; i++) { const v = f(i) & 65535, e = (((v - was) & 65535) << 16) >> 16; d[i] = (e << 1) ^ (e >> 31); was = v; }
    for (const v of d) bytes.push(v & 255);
    for (const v of d) bytes.push(v >> 8);
  };
  for (const [name, raw] of shapes) {
    const s = tidy(raw, order(new Uint32Array(raw.idx))), n = points(s), t = s.idx.length;
    if (n > 65535) throw new Error(`${name} has too many points`);
    const box = [0, 1, 2].flatMap((c) => range(s.pos, 3, c)), tiled = s.loc.some((v, i) => i % 4 === 3 && v !== 0), loc = tiled ? [0, 1, 2].flatMap((c) => range(s.loc, 4, c)) : null;
    const kinds = new Map<string, number>(), which: number[] = [];
    for (let i = 0; i < n; i++) { const a = s.anim[i * 4] ? s.anim.slice(i * 4, i * 4 + 4).map((v) => +v.toFixed(4)) : [0, 0, 0, 0], key = JSON.stringify(a); if (!kinds.has(key)) kinds.set(key, kinds.size); which.push(kinds.get(key)!); }
    const moves = kinds.size > 1 || [...kinds.keys()][0] !== '[0,0,0,0]';
    if (kinds.size > 255) throw new Error(`${name} moves in too many ways`);
    head.shapes[name] = { points: n, triangles: t / 3, box, loc, anim: moves ? [...kinds.keys()].map((k) => JSON.parse(k) as number[]) : null };
    for (let c = 0; c < 3; c++) wide(n, (i) => Math.round(((s.pos[i * 3 + c] - box[c * 2]) / box[c * 2 + 1]) * 65535));
    for (let c = 0; c < 3; c++) small(n, (i) => s8(s.nor[i * 3 + c]));
    small(n, (i) => Math.round(s.locN[i * 4 + 3] * 127));
    for (let c = 0; c < 4; c++) small(n, (i) => Math.round(Math.sqrt(Math.max(0, Math.min(1, s.col[i * 4 + c] / (c < 3 ? 1.5 : 1)))) * 255));
    for (let c = 0; c < 3; c++) small(n, (i) => s.mat[i * 4 + c]);
    for (let c = 0; c < 3; c++) small(n, (i) => s.bone[i * 4 + c]);
    if (loc) {
      for (let c = 0; c < 3; c++) wide(n, (i) => Math.round(((s.loc[i * 4 + c] - loc[c * 2]) / loc[c * 2 + 1]) * 65535));
      small(n, (i) => s.loc[i * 4 + 3]);
      for (let c = 0; c < 3; c++) small(n, (i) => s8(s.locN[i * 4 + c]));
    }
    if (moves) small(n, (i) => which[i]);
    wide(t, (i) => s.idx[i]);
  }
  const text = new TextEncoder().encode(JSON.stringify(head, (_k, v) => (typeof v === 'number' ? +v.toFixed(5) : v))), out = new Uint8Array(4 + text.length + bytes.length);
  new DataView(out.buffer).setUint32(0, text.length, true);
  out.set(text, 4);
  out.set(bytes, 4 + text.length);
  return out;
}

export function read(b: Uint8Array): { shapes: Map<string, THREE.BufferGeometry>; notes: Record<string, unknown> } {
  const length = new DataView(b.buffer, b.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + length))) as Contents, shapes = new Map<string, THREE.BufferGeometry>();
  let at = 4 + length;
  const small = (n: number, put: (i: number, v: number) => void) => { let v = 0; for (let i = 0; i < n; i++) { v = (v + b[at + i]) & 255; put(i, v); } at += n; };
  const wide = (n: number, put: (i: number, v: number) => void) => { let v = 0; for (let i = 0; i < n; i++) { const z = b[at + i] | (b[at + n + i] << 8); v = (v + ((z >> 1) ^ -(z & 1))) & 65535; put(i, v); } at += n * 2; };
  for (const [name, { points: n, triangles, box, loc: tile, anim }] of Object.entries(head.shapes)) {
    const pos = new Float32Array(n * 3), nor = new Uint8Array(n * 4), loc = new Float32Array(n * 4), locN = new Uint8Array(n * 4), col = new Uint16Array(n * 4), mat = new Uint8Array(n * 4), bone = new Uint8Array(n * 4);
    for (let c = 0; c < 3; c++) wide(n, (i, v) => { pos[i * 3 + c] = loc[i * 4 + c] = box[c * 2] + (v / 65535) * box[c * 2 + 1]; });
    for (let c = 0; c < 3; c++) small(n, (i, v) => { nor[i * 4 + c] = locN[i * 4 + c] = v; });
    small(n, (i, v) => { locN[i * 4 + 3] = v; });
    for (let c = 0; c < 4; c++) small(n, (i, v) => { col[i * 4 + c] = Math.min(65535, Math.round((v / 255) ** 2 * (c < 3 ? 1.5 : 1) * 65535)); });
    for (let c = 0; c < 3; c++) small(n, (i, v) => { mat[i * 4 + c] = v; });
    for (let c = 0; c < 3; c++) small(n, (i, v) => { bone[i * 4 + c] = v; });
    if (tile) {
      for (let c = 0; c < 3; c++) wide(n, (i, v) => { loc[i * 4 + c] = tile[c * 2] + (v / 65535) * tile[c * 2 + 1]; });
      small(n, (i, v) => { loc[i * 4 + 3] = v; });
      for (let c = 0; c < 3; c++) small(n, (i, v) => { locN[i * 4 + c] = v; });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor.buffer), 4, true));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
    g.setAttribute('aBone', new THREE.BufferAttribute(bone, 4));
    g.setAttribute('aLoc', new THREE.BufferAttribute(loc, 4));
    g.setAttribute('aLocN', new THREE.BufferAttribute(new Int8Array(locN.buffer), 4, true));
    if (anim) { const a = new Float32Array(n * 4); small(n, (i, v) => a.set(anim[v], i * 4)); g.setAttribute('aAnim', new THREE.BufferAttribute(a, 4)); }
    const idx = new Uint16Array(triangles * 3);
    wide(idx.length, (i, v) => { idx[i] = v; });
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    shapes.set(name, g);
  }
  return { shapes, notes: head.notes };
}
