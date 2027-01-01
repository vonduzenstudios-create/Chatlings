import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { MODELS, type ModelId } from '../src/models/catalogue';
import type { ModelInfo } from '../src/shared';
import { buildModel } from '../src/models/world/field';
import { RECIPES } from '../src/models/world/registry';
import { isSeeThrough } from '../src/models/seeThrough';

/**
 * Writes src/models/solids.ts: what a camera can't look through of every large model that isn't simply a box. Each model is cut into
 * small cubes. Those that are mostly covered from some side count, so a railing or a rope doesn't, and neighbours are put together into boxes.
 * Run it with `npx tsx scripts/solids.ts` after adding or changing a large model.
 */

/** Metres along each side of a cube, from fine to coarse, and how many boxes a model may have. */
const SIZES = [0.5, 0.75, 1, 1.5, 2], MOST = 28, MOST_LARGE = 70;
/** How much of a side of a cube has to be covered. */
const COVERED = 0.62;
/** Lower than this nothing hides anybody. */
const LOW = 0.9;

type Box = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];

function boxesOf(g: THREE.BufferGeometry, size: number, limit: number): Box[] {
  const pos = g.getAttribute('position'), index = g.index!, high = size > 1 ? 1 : 0.5;
  const cover = new Map<string, [number, number, number]>(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(pos, index.getX(i)); b.fromBufferAttribute(pos, index.getX(i + 1)); c.fromBufferAttribute(pos, index.getX(i + 2));
    n.subVectors(b, a).cross(p.subVectors(c, a)).multiplyScalar(0.5);
    const area = n.length();
    if (area < 1e-7) continue;
    // Evenly over the triangle, several to a cube.
    const k = Math.min(400, Math.max(1, Math.ceil(Math.sqrt(area) / (high / 4))));
    for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) {
      let s = (u + 0.5) / k, t = (v + 0.5) / k;
      if (s + t > 1) { s = 1 - s; t = 1 - t; }
      p.copy(a).multiplyScalar(1 - s - t).addScaledVector(b, s).addScaledVector(c, t);
      const key = `${Math.floor(p.x / size)} ${Math.floor(p.y / high)} ${Math.floor(p.z / size)}`, at = cover.get(key) ?? cover.set(key, [0, 0, 0]).get(key)!;
      at[0] += Math.abs(n.x) / (k * k) / (size * high); at[1] += Math.abs(n.y) / (k * k) / (size * size); at[2] += Math.abs(n.z) / (k * k) / (size * high);
    }
  }
  const full = new Set([...cover].filter(([, at]) => Math.max(...at) > COVERED).map(([key]) => key)), has = (x: number, y: number, z: number) => full.has(`${x} ${y} ${z}`);
  const out: Box[] = [];
  // The largest first: from every cube as far as it goes along each axis, in all three orders.
  while (full.size) {
    let best: [number, number, number, number, number, number] | null = null, most = 0;
    for (const key of full) {
      const from = key.split(' ').map(Number);
      for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
        const to = [...from];
        for (const axis of order) for (;;) {
          const next = to[axis] + 1, lo = [...from], hi = [...to];
          lo[axis] = hi[axis] = next;
          let all = true;
          for (let x = lo[0]; all && x <= hi[0]; x++) for (let y = lo[1]; all && y <= hi[1]; y++) for (let z = lo[2]; all && z <= hi[2]; z++) all = has(x, y, z);
          if (!all) break;
          to[axis] = next;
        }
        const many = (to[0] - from[0] + 1) * (to[1] - from[1] + 1) * (to[2] - from[2] + 1);
        if (many > most) { most = many; best = [from[0], to[0], from[1], to[1], from[2], to[2]]; }
      }
    }
    const [x0, x1, y0, y1, z0, z1] = best!;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) full.delete(`${x} ${y} ${z}`);
    // Crumbs hide nobody.
    if (most * size * size * high < 0.3) continue;
    out.push([x0 * size, (x1 + 1) * size, y0 * high, (y1 + 1) * high, z0 * size, (z1 + 1) * size]);
    if (out.length > limit) return out;
  }
  return out;
}

const lines: string[] = [], log: string[] = [];
for (const id of Object.keys(RECIPES) as ModelId[]) {
  if (isSeeThrough(id, MODELS[id] as ModelInfo)) continue;
  const g = buildModel(id, 0, 2);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, size = Math.max(max.x - min.x, max.z - min.z);
  const limit = size > 13 ? MOST_LARGE : MOST;
  let boxes: Box[] = [], used = 0;
  for (const s of SIZES.filter((s) => size < 90 || s > 1)) { used = s; boxes = boxesOf(g, s, limit); if (boxes.length <= limit) break; }
  // No larger than the model itself, and nothing that lies on the ground.
  const fit = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)) * 100) / 100;
  const kept = boxes.slice(0, limit).map(([x0, x1, y0, y1, z0, z1]): Box => [fit(x0, min.x, max.x), fit(x1, min.x, max.x), fit(y0, min.y, max.y), fit(y1, min.y, max.y), fit(z0, min.z, max.z), fit(z1, min.z, max.z)]).filter(([, , , y1]) => y1 > LOW);
  log.push(`${id} ${kept.length}${boxes.length > limit ? '+' : ''} (${used})`);
  if (kept.length) lines.push(`  ${id}: ${JSON.stringify(kept)},`);
}
writeFileSync(new URL('../src/models/solids.ts', import.meta.url), `import type { ModelId } from './catalogue';

/** Written by scripts/solids.ts. What a camera can't look through of each model: from x0 to x1, y0 to y1 and z0 to z1. */
export const SOLIDS: Partial<Record<ModelId, readonly (readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number])[]>> = {
${lines.join('\n')}
};
`);
console.log(log.join(', '));
