import * as THREE from 'three';
import { DATA_GLSL, DataTable } from '../../models/kit/dataTexture';
import { MOST, PATCH, TUFT, type Patch } from './cover.sow';
import { groundHeight } from '../sim/land';
import type { Mainland } from './mainland';

/**
 * Grass and flowers round every camera out in the country, wherever it is: tufts by the thousand that a worker makes in patches when a
 * camera comes near. Two drawing calls for all of it. They get fewer and lower with the distance, until only the ground is left.
 */

/** How far away the last tuft is, and up to where all of them are shown, in metres through a normal lens. */
const REACH = 92, ALL = 16;
/** A long lens sees further, up to so many times. */
const LONGEST = 2.4;
/** How many patches there is room for. The ones that nobody has looked at for longest make way. */
const ROOM = 420;
/** A tuft grows for this many seconds when it is new, so that nothing pops up. */
const GROWS = 0.45;

interface Bed { key: number; patch: Patch | null; slot: number; seen: number }
const keyOf = (i: number, j: number) => i * 65_536 + j;

/** Seven blades that lean outwards. `kind` is 0 on leaves and stems and 1 on petals. */
function tuft(): THREE.BufferGeometry {
  const at: number[] = [], kind: number[] = [], index: number[] = [];
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4, d = k ? 0.12 + (k % 3) * 0.05 : 0, x = Math.sin(a) * d, z = Math.cos(a) * d, h = 0.3 + ((k * 5) % 7) * 0.022, out = 0.06 + (k % 4) * 0.035, t = a + 1.2, u = Math.cos(t) * 0.032, v = Math.sin(t) * 0.032, n = at.length / 3;
    const ox = Math.sin(a) * out, oz = Math.cos(a) * out;
    at.push(x - u, 0, z - v, x + u, 0, z + v, x + ox * 0.35 - u * 0.8, h * 0.6, z + oz * 0.35 - v * 0.8, x + ox * 0.35 + u * 0.8, h * 0.6, z + oz * 0.35 + v * 0.8, x + ox * 1.2, h, z + oz * 1.2);
    index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4);
    kind.push(0, 0, 0, 0, 0);
  }
  return shape(at, kind, index);
}
/** Four stems with a flower on each: a few petals that lie almost flat, and one that stands. */
function posy(): THREE.BufferGeometry {
  const at: number[] = [], kind: number[] = [], index: number[] = [];
  const face = (points: number[], k: number) => { const n = at.length / 3; at.push(...points); for (let i = 0; i < points.length / 3; i++) kind.push(k); for (let i = 2; i < points.length / 3; i++) index.push(n, n + i - 1, n + i); };
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + 0.4, d = 0.07 + k * 0.05, x = Math.sin(a) * d, z = Math.cos(a) * d, h = 0.3 + ((k * 3) % 4) * 0.045, s = 0.052;
    face([x - 0.012, 0, z, x + 0.012, 0, z, x * 1.25, h, z * 1.25], 0);
    face([x - 0.05, 0, z + 0.03, x + 0.03, 0, z - 0.03, x * 1.9, h * 0.62, z * 1.9], 0);
    const X = x * 1.25, Z = z * 1.25;
    face([0, 1, 2, 3, 4].flatMap((i) => [X + Math.sin(i * 1.2566 + k) * s, h + (i % 2) * 0.012, Z + Math.cos(i * 1.2566 + k) * s]), 1);
    face([X - 0.034, h - 0.035, Z + 0.01, X + 0.034, h - 0.035, Z - 0.01, X, h + 0.06, Z], 1);
  }
  return shape(at, kind, index);
}
function shape(at: number[], kind: number[], index: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
  // They catch the light like the ground that they stand on, or they would look like a dark carpet.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

/** Draws one of the shapes for a list of tufts, which is filled again for every camera. */
class Many {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private list = new Float32Array(MOST * 60);
  private attribute: THREE.InstancedBufferAttribute;
  count = 0;

  constructor(from: THREE.BufferGeometry, material: THREE.Material) {
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(from.index);
    for (const name of Object.keys(from.attributes)) g.setAttribute(name, from.getAttribute(name));
    this.attribute = new THREE.InstancedBufferAttribute(this.list, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('which', this.attribute);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
  }
  push(from: number, many: number) { for (let k = 0; k < many && this.count < this.list.length; k++) this.list[this.count++] = from + k; }
  done() {
    this.mesh.geometry.instanceCount = this.count;
    // One that nobody sees, so that the shader is ready before the first camera gets out of town.
    this.mesh.visible = true;
    if (!this.count) return;
    this.attribute.clearUpdateRanges();
    this.attribute.addUpdateRange(0, this.count);
    this.attribute.needsUpdate = true;
  }
}

export class Cover {
  readonly object = new THREE.Group();
  private readonly table = new DataTable(TUFT / 4, ROOM * MOST);
  private readonly beds = new Map<number, Bed>();
  private readonly free = Array.from({ length: ROOM }, (_, i) => ROOM - 1 - i);
  private readonly many: readonly [Many, Many];
  private readonly own = { tTufts: this.table.uniform, now: { value: 0 }, gust: { value: 0.2 }, lens: { value: 1 }, eye: { value: new THREE.Vector3() } };
  private readonly frustum = new THREE.Frustum();
  private readonly view = new THREE.Matrix4();
  private readonly box = new THREE.Box3();
  /** What the cameras would like to see since the worker was last asked, and how far away it is. */
  private wishes = new Map<number, { i: number; j: number; d: number }>();
  private asked = 0;

  constructor(private land: Mainland, ground: { snow: { value: number }; grass: { value: THREE.Color }; bloom: { value: number } }) {
    this.many = [new Many(tuft(), this.material(ground, false)), new Many(posy(), this.material(ground, true))];
    this.object.add(...this.many.map((m) => m.mesh));
    land.sown = (patch) => this.take(patch);
  }

  wind(k: number) { this.own.gust.value = k; }

  private material({ snow, grass, bloom }: { snow: { value: number }; grass: { value: THREE.Color }; bloom: { value: number } }, petals: boolean) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.own, { snow, grass, bloom });
      sh.vertexShader = /* glsl */ `
        attribute float which, kind;
        uniform highp sampler2D tTufts;
        uniform float now, gust, lens, snow, bloom;
        uniform vec3 eye, grass;
        varying vec3 vTint;
        ${DATA_GLSL}
        ${sh.vertexShader}`
        .replace('#include <begin_vertex>', /* glsl */ `
          vec4 stand = cell(tTufts, which, ${TUFT / 4}, 0), look = cell(tTufts, which, ${TUFT / 4}, 1);
          float rank = floor(stand.w / 8.), yaw = stand.w - rank * 8., away = distance(stand.xyz, eye) / lens;
          rank /= 255.;
          // Those with the highest numbers are the first to go. Each shrinks a little before it does.
          float share = ${petals ? 'mix(1., .3, smoothstep(20., 90., away))' : `pow(clamp((${REACH.toFixed(1)} - away) / ${(REACH - ALL).toFixed(1)}, 0., 1.), 1.6)`} * smoothstep(${REACH.toFixed(1)}, ${(REACH - 16).toFixed(1)}, away);
          float grown = clamp((share - rank) * 9., 0., 1.) * clamp((now - look.w) / ${GROWS.toFixed(2)}, 0., 1.);
          // Under snow only the tips of the grass are left, and nothing of the crops and flowers.
          float high = abs(look.z) * ${petals ? 'bloom * (1. - smoothstep(0., .5, snow))' : '(1. - (look.z < 0. ? smoothstep(0., .5, snow) : .55 * snow))'};
          // Fewer of them have to cover as much, so they get wider.
          vec3 transformed = position * vec3(look.y * (1. + .9 * smoothstep(20., 80., away)), high, look.y * (1. + .9 * smoothstep(20., 80., away))) * grown;
          float c = cos(yaw), s = sin(yaw);
          transformed.xz = mat2(c, -s, s, c) * transformed.xz;
          float up = position.y * high;
          transformed.xz += up * up * gust * vec2(sin(now * 1.7 + stand.x * .35 + stand.z * .2), cos(now * 1.3 + stand.z * .4)) * 1.1 + up * gust * .12;
          transformed += stand.xyz;
          vec3 own = vec3(floor(look.x / 65536.), mod(floor(look.x / 256.), 256.), mod(look.x, 256.)) / 255.;
          own *= own;
          vec3 seasoned = look.z < 0. ? own : own * grass;
          vTint = ${petals ? 'mix(vec3(.17, .3, .07) * grass, own, kind)' : 'seasoned'} * mix(.62, 1.2, clamp(position.y * 2.6, 0., 1.));
          vTint = mix(vTint, vec3(.8, .85, .93), snow * smoothstep(.02, .2, position.y) * .85);`);
      sh.fragmentShader = `varying vec3 vTint;\n${sh.fragmentShader}`
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vTint;')
        // Both sides of a blade are lit from above.
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    };
    return m;
  }

  private take(patch: Patch) {
    const key = keyOf(patch.i, patch.j), old = this.beds.get(key);
    if (old?.patch) return;
    const n = patch.grass + patch.flowers;
    let slot = -1;
    if (n) {
      if (!this.free.length) this.clear();
      slot = this.free.pop() ?? -1;
      if (slot < 0) return;
      const { table } = this, first = slot * MOST;
      for (let k = 0; k < n; k++) {
        const o = table.offset(first + k, 0);
        for (let c = 0; c < TUFT - 1; c++) table.data[o + c] = patch.data[k * TUFT + c];
        table.data[o + TUFT - 1] = this.own.now.value;
        table.touch(first + k);
      }
    }
    this.beds.set(key, { key, patch, slot, seen: this.own.now.value });
  }

  /** Makes room by leaving out what nobody has seen for longest. */
  private clear() {
    const old = [...this.beds.values()].filter((b) => b.slot >= 0).sort((a, b) => a.seen - b.seen).slice(0, 60);
    for (const b of old) if (b.seen < this.own.now.value) { this.free.push(b.slot); this.beds.delete(b.key); }
  }

  /** Once for every picture on the stream, before any camera is drawn. */
  update(dt: number) {
    const now = (this.own.now.value += dt);
    // Every patch without anything on it is remembered too, but not for ever.
    if (this.beds.size > 6000) for (const b of this.beds.values()) if (b.slot < 0) this.beds.delete(b.key);
    if (!this.wishes.size || now - this.asked < 0.12) return;
    this.asked = now;
    this.land.sow([...this.wishes.values()].sort((a, b) => a.d - b.d).slice(0, 160).map(({ i, j }) => [i, j] as const));
    this.wishes.clear();
  }

  /** Before drawing each camera. */
  follow(camera: THREE.Camera) {
    const [grass, flowers] = this.many, { own, frustum, box } = this, eye = own.eye.value.setFromMatrixPosition(camera.matrixWorld);
    const lens = (own.lens.value = Math.min(LONGEST, Math.max(1, camera.projectionMatrix.elements[5] / 2.14))), reach = REACH * lens, up = eye.y - Math.max(0, groundHeight(eye.x, eye.z));
    grass.count = flowers.count = 0;
    if (up < reach) {
      frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const i0 = Math.floor((eye.x - reach) / PATCH), i1 = Math.floor((eye.x + reach) / PATCH), j0 = Math.floor((eye.z - reach) / PATCH), j1 = Math.floor((eye.z + reach) / PATCH);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const dx = Math.max(i * PATCH - eye.x, 0, eye.x - (i + 1) * PATCH), dz = Math.max(j * PATCH - eye.z, 0, eye.z - (j + 1) * PATCH), flat = Math.hypot(dx, dz);
        if (flat > reach) continue;
        const key = keyOf(i, j), bed = this.beds.get(key), y = bed?.patch?.y ?? eye.y - up;
        box.min.set(i * PATCH, y - 7, j * PATCH);
        box.max.set((i + 1) * PATCH, y + 7, (j + 1) * PATCH);
        if (!frustum.intersectsBox(box) && (bed || flat > 34)) continue;
        if (!bed) { const d = this.wishes.get(key)?.d ?? Infinity; if (flat < d) this.wishes.set(key, { i, j, d: flat }); continue; }
        bed.seen = own.now.value;
        if (bed.slot < 0) continue;
        const away = box.distanceToPoint(eye) / lens, share = Math.min(1, Math.max(0, (REACH - away) / (REACH - ALL))) ** 1.6, first = bed.slot * MOST, { patch } = bed;
        // They are in the order of their ranks, but some ranks are missing.
        grass.push(first, upTo(this.table, first, patch!.grass, share));
        flowers.push(first + patch!.grass, upTo(this.table, first + patch!.grass, patch!.flowers, away > REACH ? 0 : 1 - 0.7 * THREE.MathUtils.smoothstep(away, 20, 90)));
      }
    }
    this.table.flush();
    grass.done();
    flowers.done();
  }
}

/** How many of a list in order of rank come before a share. */
function upTo(table: DataTable, first: number, n: number, share: number): number {
  let lo = 0, hi = n;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (Math.floor(table.data[table.offset(first + mid, 0) + 3] / 8) / 255 < share) lo = mid + 1; else hi = mid; }
  return lo;
}
