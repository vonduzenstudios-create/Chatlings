import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, darker, metal } from '../../../models/kit/paint';
import type { Sculpt, V2 } from '../../../models/kit/sculpt';
import { solo } from '../../../models/solo';
import { SQUARE } from '../../sim/world';
import { YARD } from '../../games/tomato/yard';

/** What the tomato fight is made of: tomatoes, large and small, the lorries that bring them, and what they leave on the ground. */

const RED = 0xe23a22, DEEP = 0xc42a18, LEAF = 0x3f8f3a;

// --- Tomatoes ------------------------------------------------------------------

/** One small tomato of radius 1. There can be thousands of them, so it is as simple as it gets. */
export function tomatoShape(): THREE.BufferGeometry {
  const body = new THREE.IcosahedronGeometry(1, 2), p = body.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.x, v.z), flat = Math.hypot(v.x, v.z);
    // Lobes round the stalk, and a dent where it sits.
    const k = 1 + 0.06 * Math.cos(a * 5) * flat;
    p.setXYZ(i, v.x * k, v.y * 0.84 - (v.y > 0 ? 0.2 * (1 - flat) ** 2 : 0), v.z * k);
  }
  body.computeVertexNormals();
  // Rounded normals, so that it doesn't look like a cut stone.
  const n = body.getAttribute('normal');
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  const star = new THREE.BufferGeometry(), points: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, at = (t: number, r: number, y: number) => points.push(Math.sin(t) * r, y, Math.cos(t) * r);
    at(a - 0.35, 0.1, 0.72); at(a, 0.72, 0.68); at(a + 0.35, 0.1, 0.72);
  }
  star.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  star.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  body.deleteAttribute('uv');
  const paint = (g: THREE.BufferGeometry, hex: number) => {
    const c = new THREE.Color(hex);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  };
  return mergeGeometries([paint(body, RED), paint(star, LEAF)]);
}

const place = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), spot = new THREE.Vector3(), euler = new THREE.Euler();

/** Many small tomatoes. Each frame, or whenever something changes, `put` all of them again between `clear` and `done`. */
export class Tomatoes {
  readonly mesh: THREE.InstancedMesh;

  constructor(readonly most: number, shape: THREE.BufferGeometry, material: THREE.Material, shadows = false) {
    this.mesh = new THREE.InstancedMesh(shape, material, most);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = true;
  }
  clear() { this.mesh.count = 0; }
  put(x: number, y: number, z: number, r: number, spin: number, flat = 1) {
    if (this.mesh.count >= this.most) return;
    turn.setFromEuler(euler.set(spin * 1.3, spin * 2.1, spin * 0.7));
    if (flat !== 1) turn.setFromEuler(euler.set(0, spin, 0));
    this.mesh.setMatrixAt(this.mesh.count++, place.compose(spot.set(x, y, z), turn, size.set(r, r * flat, r)));
  }
  done() {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.mesh.count > 0;
  }
}

/** The one that rolls round the monument. It doesn't look sorry. Its middle is at the origin, and it is 3.5 m across. */
function giant(s: Sculpt) {
  const R = 1.75, lobes = (x: number, y: number, z: number): readonly [number, number, number] => {
    const a = Math.atan2(x, z), flat = Math.hypot(x, z) / R, k = 1 + 0.045 * Math.cos(a * 6) * flat;
    return [x * k, y * 0.9 - (y > 0 ? 0.3 * Math.max(0, 1 - flat) ** 2 : 0), z * k];
  };
  s.ball(0, 0, 0, R, { c: RED, shine: 0.35 }, { seg: 40, bend: lobes });
  for (let i = 0; i < 6; i++) s.at(0, 1.42, 0, () => s.slab(0, 0.02, 0.1, [[-0.17, 0], [0.17, 0], [0.1, 0.75], [0, 1.15], [-0.1, 0.75]] as V2[], 0.05, i % 2 ? LEAF : darker(LEAF, 0.15), { bevel: 0.015 }), { ry: i * (Math.PI / 3), rx: 1.72 });
  s.tube([[0, 1.3, 0], [0.04, 1.68, 0.02], [0.16, 1.92, 0.05]], [0.13, 0.1, 0.12], 0x4f7a35, { seg: 8, smooth: 6 });
  // Eyes and a very pleased mouth.
  s.both((k) => {
    s.ball(k * 0.5, 0.36, 1.57, [0.26, 0.33, 0.12], C.white, { seg: 16 });
    s.ball(k * 0.45, 0.32, 1.67, [0.13, 0.18, 0.06], C.ink, { seg: 12 });
    s.tube([[k * 0.24, 0.72, 1.62], [k * 0.5, 0.86, 1.54], [k * 0.78, 0.84, 1.4]], 0.05, darker(DEEP, 0.55), { seg: 6 });
  });
  s.tube([[-0.62, -0.18, 1.6], [-0.3, -0.42, 1.7], [0, -0.5, 1.72], [0.3, -0.42, 1.7], [0.62, -0.18, 1.6]], 0.065, darker(DEEP, 0.6), { seg: 8, smooth: 12 });
}

// --- Lorries -------------------------------------------------------------------------

const GREEN = 0x3f9a72, CREAM = 0xf7ecd2, WHEEL = 0.44;
/** Where the bed is hinged, behind the lorry's middle. */
export const HINGE = { y: 0.86, z: -2.15 };

/** Everything but the bed and the wheels. It faces +z and is 4.9 m long. */
function lorry(s: Sculpt) {
  const glass = { c: 0x9fd4e6, shine: 0.7 };
  s.box(0, 0.5, -0.1, 0.9, 0.26, 4.6, C.ink, { bevel: 0.04 });
  s.box(0, 0.52, 1.72, 1.86, 0.72, 1.36, GREEN, { bevel: 0.16 });
  s.box(0, 1.16, 1.52, 1.78, 0.98, 0.98, GREEN, { bevel: 0.2, taper: [0.88, 0.76] });
  s.box(0, 1.02, 1.72, 1.9, 0.13, 1.39, CREAM, { bevel: 0.04 });
  s.at(0, 1.62, 1.95, () => s.box(0, 0, 0, 1.4, 0.56, 0.06, glass, { centre: true, bevel: 0.03 }), { rx: -0.13 });
  s.at(0, 1.62, 1.07, () => s.box(0, 0, 0, 1.2, 0.4, 0.06, glass, { centre: true, bevel: 0.03 }), { rx: 0.12 });
  for (const k of [1, -1]) {
    s.at(k * 0.86, 1.62, 1.5, () => s.box(0, 0, 0, 0.62, 0.48, 0.06, glass, { centre: true, bevel: 0.03 }), { ry: (k * Math.PI) / 2, rx: -0.1 });
    s.at(k * 0.62, 0.86, 2.41, () => s.cyl(0, 0, 0, 0.15, 0.14, 0.08, 0xfff3cf, { seg: 12 }), { rx: Math.PI / 2 });
    // A tomato on each door.
    s.ball(k * 0.93, 0.78, 1.5, [0.03, 0.2, 0.23], RED, { seg: 12 });
    s.ball(k * 0.945, 0.96, 1.5, [0.03, 0.05, 0.11], LEAF, { seg: 8 });
    s.box(k * 0.72, 0.62, -2.42, 0.24, 0.16, 0.06, 0xd9402f, { bevel: 0.02 });
  }
  s.box(0, 0.44, 2.42, 1.86, 0.2, 0.16, metal(C.steel), { bevel: 0.05 });
  s.box(0, 0.72, 2.4, 0.74, 0.3, 0.06, C.ink, { bevel: 0.02 });
}

function axle(s: Sculpt) {
  for (const x of [-0.8, 0.8]) s.at(x, 0, 0, () => {
    s.cyl(0, -0.15, 0, WHEEL, WHEEL, 0.3, 0x2b2f36, { seg: 18, bevel: 0.06 });
    for (const k of [1, -1]) {
      s.cyl(0, k > 0 ? 0.13 : -0.17, 0, WHEEL * 0.58, WHEEL * 0.54, 0.04, CREAM, { seg: 14, bevel: 0.01 });
      for (let i = 0; i < 5; i++) s.cyl(Math.sin(i * 1.257) * 0.15, k > 0 ? 0.16 : -0.19, Math.cos(i * 1.257) * 0.15, 0.035, 0.035, 0.03, C.steelDark, { seg: 6, bevel: 0.004 });
    }
  }, { rz: Math.PI / 2 });
}

/** The hinge is at the origin. Open at the back. */
function bed(s: Sculpt) {
  const board = C.woodLight, post = C.woodDark;
  s.box(0, 0, 1.5, 1.98, 0.13, 3.05, post, { bevel: 0.03 });
  for (const k of [1, -1]) {
    for (let i = 0; i < 3; i++) s.box(k * 0.96, 0.15 + i * 0.3, 1.5, 0.07, 0.25, 3, i % 2 ? darker(board, 0.1) : board, { bevel: 0.02 });
    for (const z of [0.05, 1.05, 2, 2.95]) s.box(k * 1.02, 0.02, z, 0.08, 1.08, 0.12, post, { bevel: 0.015 });
  }
  for (let i = 0; i < 3; i++) s.box(0, 0.15 + i * 0.3, 2.97, 1.9, 0.25, 0.07, i % 2 ? darker(board, 0.1) : board, { bevel: 0.02 });
}

/** A lumpy red mound, for under the tomatoes on top. Its foot is at the origin, 1 m in radius and 1 m high. */
function mound(s: Sculpt) { s.blob(0, 0, 0, [1, 1, 1], { c: DEEP, shine: 0.3 }, { lumps: 0.05, detail: 3 }); }

/** The same, but with every tomato to be seen. For the back of a lorry, 1.8 m by 2.8 m. */
function load(s: Sculpt) {
  s.ball(0, 0, 0, [0.84, 0.86, 1.32], DEEP, { seg: 16 });
  for (let i = 0; i < 170; i++) {
    // Evenly over the upper half.
    const y = (i + 0.5) / 170, a = i * 2.39996, flat = Math.sqrt(1 - y * y), r = 0.125 + ((i * 7) % 5) * 0.008;
    s.ball(Math.sin(a) * flat * 0.84, y * 0.86, Math.cos(a) * flat * 1.32, r, i % 6 ? (i % 2 ? RED : 0xd8331e) : 0xee5a2c, { seg: 7 });
    if (i % 4 === 0) s.ball(Math.sin(a) * flat * 0.9, y * 0.86 + r * 0.8, Math.cos(a) * flat * 1.36, [0.06, 0.03, 0.06], LEAF, { seg: 5 });
  }
}

export const createLoad = () => solo('tomato_load', load);
export const createGiant = () => solo('giant_tomato', giant);
export const createMound = () => solo('tomato_mound', mound);

/** A lorry with a bed that tips. The one thing it carries is up to whoever has it. */
export class Lorry {
  readonly object = new THREE.Group();
  /** Turn this to tip. What it carries goes in here. */
  readonly bed = new THREE.Group();
  private axles = [solo('axle', axle), solo('axle', axle)];
  private rolled = 0;

  constructor() {
    this.bed.add(solo('lorry_bed', bed));
    this.bed.position.set(0, HINGE.y, HINGE.z);
    this.axles.forEach((a, i) => a.position.set(0, WHEEL, i ? 1.7 : -1.35));
    this.object.add(solo('lorry', lorry), this.bed, ...this.axles);
  }
  put(x: number, z: number, yaw: number, tilt: number, rolls: number) {
    this.object.position.set(x, 0.06, z);
    this.object.rotation.y = yaw;
    this.bed.rotation.x = -tilt;
    this.rolled += rolls / WHEEL;
    for (const a of this.axles) a.rotation.x = this.rolled;
  }
}

// --- What is left on the ground ---------------------------------------------------------

/** Dots for each metre of the square. */
const FINE = 20;
const W = Math.round((SQUARE.x1 - SQUARE.x0) * FINE), H = Math.round((SQUARE.z1 - SQUARE.z0) * FINE);
const SHAPE = 64, SHAPES = 10;

/** One drawing of the whole square, that every tomato leaves its mark on. However many there are, it is drawn once. */
export class Pulp {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private dots = new Uint8Array(W * H);
  private texture = new THREE.DataTexture(this.dots, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  private shapes = Array.from({ length: SHAPES }, (_, i) => splat(i));
  private changed = false;
  private sentAt = -Infinity;
  private clean = true;
  private uniforms = { tPulp: { value: this.texture }, uWash: { value: 0 }, uMoment: { value: 0 } };

  constructor() {
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    const material = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = `varying vec2 vSpot;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xz;');
      sh.fragmentShader = `varying vec2 vSpot;\nuniform sampler2D tPulp;\nuniform float uWash, uMoment;\n${NOISE}\n${sh.fragmentShader}`
        .replace('#include <map_fragment>', PULP)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( .62, .24, wet );');
    };
    // The plane lies in the town's own metres, measured from the middle of the fight.
    const g = new THREE.PlaneGeometry(SQUARE.x1 - SQUARE.x0, SQUARE.z1 - SQUARE.z0).rotateX(-Math.PI / 2).translate((SQUARE.x0 + SQUARE.x1) / 2 - YARD.x, 0, (SQUARE.z0 + SQUARE.z1) / 2 - YARD.z);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.position.set(YARD.x, SQUARE.y + 0.016, YARD.z);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
  }

  /** `r` is how far it reaches, in metres. */
  splat(x: number, z: number, r: number, thick = 1) {
    const shape = this.shapes[Math.floor(Math.random() * SHAPES)], a = Math.random() * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a);
    const cx = (x - SQUARE.x0) * FINE, cz = (z - SQUARE.z0) * FINE, R = r * FINE, k = SHAPE / 2 / R;
    for (let j = Math.max(0, Math.ceil(cz - R)); j <= Math.min(H - 1, cz + R); j++) for (let i = Math.max(0, Math.ceil(cx - R)); i <= Math.min(W - 1, cx + R); i++) {
      const dx = (i - cx) * k, dz = (j - cz) * k, u = Math.floor(dx * cos - dz * sin + SHAPE / 2), v = Math.floor(dx * sin + dz * cos + SHAPE / 2);
      if (u < 0 || v < 0 || u >= SHAPE || v >= SHAPE) continue;
      const m = shape[v * SHAPE + u] * thick;
      if (!m) continue;
      const o = j * W + i, now = this.dots[o];
      // More on top of what is there already only makes it a little thicker.
      this.dots[o] = Math.min(255, m > now ? m + now * 0.18 : now + m * 0.12);
    }
    this.changed = true;
    this.clean = false;
  }

  wipe() {
    if (this.clean) return;
    this.dots.fill(0);
    this.changed = this.clean = true;
    this.sentAt = -Infinity;
  }

  /** `washed` is how far from the middle the water has come. */
  update(time: number, washed: number) {
    this.uniforms.uWash.value = washed;
    this.uniforms.uMoment.value = time % 1000;
    // Sending it is what costs something, so it isn't sent for every single tomato.
    if (!this.changed || Math.abs(time - this.sentAt) < 0.1) return;
    this.sentAt = time;
    this.changed = false;
    this.texture.needsUpdate = true;
  }
}

/** A burst tomato from above: a thick middle, fingers all round, and drops that flew further. */
function splat(seed: number): Uint8Array {
  const out = new Uint8Array(SHAPE * SHAPE), luck = (n: number) => { const s = Math.sin((seed + 1) * 91.7 + n * 47.3) * 43758.5; return s - Math.floor(s); };
  const fingers = Array.from({ length: 9 + Math.floor(luck(0) * 5) }, (_, i) => ({ a: ((i + luck(i + 1) * 0.8) / 11) * Math.PI * 2, far: 0.5 + luck(i + 20) * 0.45, wide: 0.05 + luck(i + 40) * 0.07 }));
  for (let j = 0; j < SHAPE; j++) for (let i = 0; i < SHAPE; i++) {
    const x = (i + 0.5) / (SHAPE / 2) - 1, y = (j + 0.5) / (SHAPE / 2) - 1, r = Math.hypot(x, y);
    let v = Math.min(1, Math.max(0, (0.5 - r) * 7)) * (1 - r * 0.7);
    for (const f of fingers) {
      const along = x * Math.sin(f.a) + y * Math.cos(f.a), off = Math.abs(x * Math.cos(f.a) - y * Math.sin(f.a));
      if (along > 0 && along < f.far) v = Math.max(v, 0.62 * Math.min(1, Math.max(0, (f.wide * (1.25 - along / f.far) - off) * 26)));
      v = Math.max(v, 0.66 * Math.min(1, Math.max(0, (f.wide * 0.85 - Math.hypot(along - f.far, off)) * 26)));
    }
    out[j * SHAPE + i] = Math.round(v * 215);
  }
  return out;
}

const NOISE = /* glsl */ `
float dotAt( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float cloud( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( dotAt( i ), dotAt( i + vec2( 1., 0. ) ), f.x ), mix( dotAt( i + vec2( 0., 1. ) ), dotAt( i + 1. ), f.x ), f.y ); }
`;

const PULP = /* glsl */ `
vec2 size = vec2( ${W}., ${H}. ) / ${FINE}.;
vec2 at = ( vSpot - vec2( ${(SQUARE.x0 - YARD.x).toFixed(2)}, ${(SQUARE.z0 - YARD.z).toFixed(2)} ) ) / size;
float rough = cloud( vSpot * 9. ), wide = cloud( vSpot * 2.1 + 7. );
float much = texture2D( tPulp, at ).r + ( rough - .5 ) * .12;
float away = length( vSpot ), rim = uWash + ( wide - .5 ) * 2.2 + sin( atan( vSpot.x, vSpot.y ) * 9. + uMoment ) * .35;
float dry = uWash > 0. ? smoothstep( rim - .3, rim + .2, away ) : 1.;
float cover = smoothstep( .16, .24, much ) * dry;
float wet = smoothstep( .3, .8, much + ( wide - .5 ) * .5 );
vec3 tone = mix( vec3( .8, .1, .03 ), vec3( .56, .032, .014 ), smoothstep( .35, 1., much + ( wide - .5 ) * .55 ) );
tone = mix( tone, vec3( .86, .17, .05 ), smoothstep( .62, .8, rough ) * .45 );
// Seeds.
vec2 cell = floor( vSpot * 9. ), in9 = fract( vSpot * 9. ) - .5, off = ( vec2( dotAt( cell ), dotAt( cell + 9. ) ) - .5 ) * .6;
float turn = dotAt( cell + 3. ) * 6.3;
vec2 grain = mat2( cos( turn ), sin( turn ), - sin( turn ), cos( turn ) ) * ( in9 - off );
float seed = step( .68, dotAt( cell + 5. ) ) * ( 1. - smoothstep( .1, .15, length( grain * vec2( 1., 1.9 ) ) ) ) * smoothstep( .3, .5, much );
tone = mix( tone, vec3( .93, .66, .2 ), seed * .8 );
diffuseColor = vec4( tone, cover * mix( .86, .97, wet ) );
if ( uWash > 0. ) {
  // White water at the front, and a shine behind it.
  float behind = rim - away, foam = smoothstep( -.25, .1, behind ) * ( 1. - smoothstep( .3, 2.6, behind ) ) * ( .45 + .55 * smoothstep( .35, .6, cloud( vSpot * 5. - uMoment * 1.5 ) ) );
  float sheet = smoothstep( 0., .5, behind ) * ( 1. - smoothstep( 4., 13., behind ) ) * .28;
  diffuseColor = mix( diffuseColor, vec4( .62, .84, .9, 1. ), sheet );
  diffuseColor = mix( diffuseColor, vec4( .93, .98, 1., 1. ), foam );
  wet = max( wet, max( foam, sheet ) );
}
`;
