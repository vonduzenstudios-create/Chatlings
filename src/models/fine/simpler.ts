import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { points, tidy, type Shape } from './mesh';

/** Only for working out models beforehand. The game itself doesn't need any of this. */
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;

/** Fewer triangles for the same outline and colours. */
export function simpler(s: Shape, share: number, error: number): Shape {
  const n = points(s), extra = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { extra[i * 6 + c] = s.nor[i * 3 + c]; extra[i * 6 + 3 + c] = s.col[i * 4 + c]; }
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(s.idx), new Float32Array(s.pos), 3, extra, 6, [0.25, 0.25, 0.25, 0.4, 0.4, 0.4], null, Math.round((s.idx.length * share) / 3) * 3, error, []);
  return tidy(s, idx);
}

/** This many triangles, for shapes that are only a few pixels tall. Welds points, so give it one colour at a time. */
export function rough(s: Shape, triangles: number): Shape {
  const [idx] = MeshoptSimplifier.simplifySloppy(new Uint32Array(s.idx), new Float32Array(s.pos), 3, null, triangles * 3, 0.3);
  return tidy(s, idx);
}

/** Points and triangles in the order that packs best. */
export function order(idx: Uint32Array): Uint32Array {
  const [remap] = MeshoptEncoder.reorderMesh(idx, true, true), back = new Uint32Array(remap.length);
  remap.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; });
  // The triangles were renumbered along with the points; the shape itself still has the old numbers.
  return idx.map((v) => back[v]);
}
