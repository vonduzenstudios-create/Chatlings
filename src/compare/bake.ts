/// <reference types="node" />
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier } from 'meshoptimizer';
import { join, pack, points, tidy, type Shape } from './mesh';
import { FrontSide, BufferAttribute, BufferGeometry, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { Fine } from './fine';
import * as Town from './town';
import { buildHead, CUTS, FACES } from './heads';
import { PERSON } from './person';

/** Works out the better models and writes them to files: node --import tsx src/compare/bake.ts [name...] [--draft] [--redo=sweater] */

const args = process.argv.slice(2), draft = args.includes('--draft') ? 1.8 : 1, only = args.filter((a) => !a.startsWith('--'));
const dir = new URL('./baked/', import.meta.url);
mkdirSync(dir, { recursive: true });
await MeshoptSimplifier.ready;

/** Fewer triangles for the same outline and colours. */
function simpler(s: Shape, share: number, error: number): Shape {
  const n = points(s), extra = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { extra[i * 6 + c] = s.nor[i * 3 + c]; extra[i * 6 + 3 + c] = s.col[i * 4 + c]; }
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(s.idx), new Float32Array(s.pos), 3, extra, 6, [0.25, 0.25, 0.25, 0.4, 0.4, 0.4], null, Math.round((s.idx.length * share) / 3) * 3, error, []);
  return tidy(s, idx);
}
const save = (name: string, s: Shape) => {
  writeFileSync(new URL(`${name}.bin`, dir), gzipSync(pack(s), { level: 9 }));
  console.log(name, Math.round(s.idx.length / 3), 'triangles', points(s), 'points');
};

/** Works out how much sky each point sees, and writes that down with it. */
function shadeCorners(s: Shape, rays: number, ground: boolean) {
  const g = new BufferGeometry(), n = points(s), pos = ground ? [...s.pos, -60, 0, -60, -60, 0, 60, 60, 0, 60, 60, 0, -60] : s.pos;
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(ground ? [...s.idx, n, n + 1, n + 2, n, n + 2, n + 3] : [...s.idx]);
  const bvh = new MeshBVH(g, { maxLeafSize: 6 } as never), ray = new Ray(), a = new Vector3(), b = new Vector3(), c = new Vector3(), REACH = 1.3;
  const dirs = Array.from({ length: rays }, (_, i) => { const u = (i + 0.5) / rays, t = i * 2.39996, q = Math.sqrt(u); return [Math.cos(t) * q, Math.sin(t) * q, Math.sqrt(1 - u)]; });
  for (let i = 0; i < n; i++) {
    c.set(s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]).normalize();
    a.set(Math.abs(c.x) > 0.9 ? 0 : 1, Math.abs(c.x) > 0.9 ? 1 : 0, 0).cross(c).normalize();
    b.crossVectors(c, a);
    let dark = 0;
    for (const [x, y, z] of dirs) {
      ray.direction.set(a.x * x + b.x * y + c.x * z, a.y * x + b.y * y + c.y * z, a.z * x + b.z * y + c.z * z);
      ray.origin.set(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]).addScaledVector(c, 0.006).addScaledVector(ray.direction, 0.004);
      const hit = bvh.raycastFirst(ray, FrontSide, 0, REACH);
      if (hit) dark += 1 - (hit.distance / REACH) ** 1.2;
    }
    s.locN[i * 4 + 3] = Math.max(0.16, 1 - (dark / rays) * 0.95);
  }
}
function model(name: string, build: (s: Fine) => void, ground = true) {
  return () => { for (const lod of [0, 1, 2] as const) { const f = new Fine(lod); build(f); const s = f.shape(); shadeCorners(s, lod ? 16 : 28, ground); save(`${name}_${lod}`, s); } };
}

const jobs: Record<string, () => void | Promise<void>> = {
  async body() {
    // Every piece on a processor of its own. Pieces that didn't change are kept from last time.
    const keep = process.env.PIECES ?? '/tmp/pieces', redo = args.find((a) => a.startsWith('--redo='))?.slice(7).split(','), names = Object.keys(PERSON);
    mkdirSync(keep, { recursive: true });
    const todo = names.filter((n) => !redo || redo.includes(n) || !existsSync(`${keep}/${n}.json`));
    const work = async () => { for (let n = todo.shift(); n; n = todo.shift()) await new Promise<void>((done, fail) => spawn(process.execPath, ['--import', 'tsx', process.argv[1], `--piece=${n}`, `--to=${keep}/${n}.json`, ...(draft > 1 ? ['--draft'] : [])], { stdio: 'inherit' }).on('exit', (c) => (c ? fail(new Error(n)) : done()))); };
    await Promise.all([work(), work(), work(), work()]);
    const all = names.map((n) => JSON.parse(readFileSync(`${keep}/${n}.json`, 'utf8')) as Shape);
    for (const [lod, share, error] of [[0, 0.13, 0.004], [1, 0.04, 0.01], [2, 0.012, 0.04], [3, 0.003, 0.3]] as const) save(`body_${lod}`, join(...all.map((s, i) => simpler(s, names[i] === 'details' ? share * 3 : share, error))));
  },
  house: model('house', Town.house), stall: model('stall', Town.stall), lamp: model('lamp', Town.lamp), bench: model('bench', Town.bench),
  tree: model('tree', Town.tree), paving: model('paving', Town.paving, false), meadow: model('meadow', Town.meadow),
};
// Every head by itself: face_quiff, its hair in three cuts, and how hats fit it. The body goes with all of them.
for (const [who, face] of Object.entries(FACES)) jobs[`head_${who}`] = () => {
  const { face: parts, hair, fit } = buildHead(face, draft);
  // From afar the eyes and the smile matter most.
  [[0.1, 0.0025, 0.7, 0.0008], [0.03, 0.012, 0.3, 0.003], [0.006, 0.05, 0.07, 0.012]].forEach(([share, error, eyes, fine], lod) => {
    save(`face_${who}_${lod}`, join(...parts.map((s, i) => (i === 1 ? simpler(s, eyes, fine) : simpler(s, share, error)))));
    for (const cut of CUTS) save(`hair_${who}_${cut}_${lod}`, simpler(hair[cut], share * 1.2, error * 0.5));
  });
  writeFileSync(new URL(`fit_${who}.json`, dir), `${JSON.stringify(fit, (_k, v) => (typeof v === 'number' ? +v.toFixed(4) : v))}\n`);
};
const flag = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
if (flag('piece')) writeFileSync(flag('to')!, JSON.stringify(PERSON[flag('piece')!](draft)));
else for (const [name, job] of Object.entries(jobs)) if (!only.length || only.includes(name)) await job();
