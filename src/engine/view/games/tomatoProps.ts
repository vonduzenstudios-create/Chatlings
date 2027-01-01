import * as THREE from 'three';
import { C, darker } from '../../../models/kit/paint';
import type { Sculpt } from '../../../models/kit/sculpt';
import { solo } from '../../../models/solo';
import { SQUARE } from '../../sim/world';
import { KIND_NUMBER, type FightKind } from '../../games/tomato/kinds';
import { LORRY, YARD } from '../../games/tomato/yard';
import { createCab, type FightLook } from './tomatoLooks';

/** What the tomato fight is made of whatever is thrown in it: heaps of small things, the lorries that bring them, and what they leave on the ground. What they look like is in tomatoLooks.ts. */

const place = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), spot = new THREE.Vector3(), euler = new THREE.Euler();

/** Many small tomatoes, balloons or snowballs. Each frame, or whenever something changes, `put` all of them again between `clear` and `done`. */
export class Tomatoes {
  readonly mesh: THREE.InstancedMesh;
  private tints: THREE.Color[] = [];

  constructor(readonly most: number, look: FightLook, private part: 'shape' | 'leftover', material: THREE.Material, shadows = false) {
    this.mesh = new THREE.InstancedMesh(look[part], material, most);
    this.mesh.count = 0;
    // All kinds have colours for each of them, even if they are all white, so that one shader does for all.
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = true;
  }
  /** Turns them into another kind. */
  wear(look: FightLook) {
    this.mesh.geometry = look[this.part];
    this.tints = look.tints;
    this.mesh.instanceColor!.array.fill(1);
    this.mesh.instanceColor!.needsUpdate = true;
    this.clear();
    this.done();
  }
  clear() { this.mesh.count = 0; }
  /** `tint` is any whole number that is always the same for this one. */
  put(x: number, y: number, z: number, r: number, spin: number, tint: number, flat = 1) {
    if (this.mesh.count >= this.most) return;
    turn.setFromEuler(euler.set(spin * 1.3, spin * 2.1, spin * 0.7));
    if (flat !== 1) turn.setFromEuler(euler.set(0, spin, 0));
    if (this.tints.length) this.mesh.setColorAt(this.mesh.count, this.tints[tint % this.tints.length]);
    this.mesh.setMatrixAt(this.mesh.count++, place.compose(spot.set(x, y, z), turn, size.set(r, r * flat, r)));
  }
  done() {
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.tints.length) this.mesh.instanceColor!.needsUpdate = true;
    this.mesh.visible = this.mesh.count > 0;
  }
}

// --- Lorries -------------------------------------------------------------------------

const CREAM = 0xf7ecd2, WHEEL = 0.44;
/** Where the bed is hinged, behind the lorry's middle. */
export const HINGE = { y: 0.86, z: -2.15 };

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

/** A lorry with a bed that tips. The one thing it carries is up to whoever has it. */
export class Lorry {
  readonly object = new THREE.Group();
  /** Turn this to tip. What it carries goes in here. */
  readonly bed = new THREE.Group();
  private axles = [solo('axle', axle), solo('axle', axle)];
  private rolled = 0;
  private cabs: Record<FightKind, THREE.Object3D> = { tomato: createCab('tomato'), balloon: createCab('balloon'), snowball: createCab('snowball') };

  constructor() {
    this.bed.add(solo('lorry_bed', bed));
    this.bed.position.set(0, HINGE.y, HINGE.z);
    this.axles.forEach((a, i) => a.position.set(0, WHEEL, i ? 1.7 : -1.35));
    this.object.add(...Object.values(this.cabs), this.bed, ...this.axles);
    this.object.scale.setScalar(LORRY);
    this.wear('tomato');
  }
  wear(kind: FightKind) { for (const k of Object.keys(this.cabs) as FightKind[]) this.cabs[k].visible = k === kind; }
  put(x: number, z: number, yaw: number, tilt: number, rolls: number) {
    this.object.position.set(x, 0.06, z);
    this.object.rotation.y = yaw;
    this.bed.rotation.x = -tilt;
    this.rolled += rolls / (WHEEL * LORRY);
    for (const a of this.axles) a.rotation.x = this.rolled;
  }
}

// --- What is left on the ground ---------------------------------------------------------

/** Dots for each metre of the square. */
const FINE = 16;
const W = Math.round((SQUARE.x1 - SQUARE.x0) * FINE), H = Math.round((SQUARE.z1 - SQUARE.z0) * FINE);
const SHAPE = 64, SHAPES = 10;

/** One drawing of the whole square, that every tomato, balloon or snowball leaves its mark on. However many there are, it is drawn once. */
export class Pulp {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private dots = new Uint8Array(W * H);
  private texture = new THREE.DataTexture(this.dots, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  private shapes = Array.from({ length: SHAPES }, (_, i) => splat(i));
  private changed = false;
  private sentAt = -Infinity;
  private clean = true;
  private uniforms = { tPulp: { value: this.texture }, uWash: { value: 0 }, uMoment: { value: 0 }, uKind: { value: 0 } };

  constructor() {
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    const material = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = `varying vec2 vSpot;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xz;');
      sh.fragmentShader = `varying vec2 vSpot;\nuniform sampler2D tPulp;\nuniform float uWash, uMoment, uKind;\n${NOISE}\n${sh.fragmentShader}`
        .replace('#include <map_fragment>', PULP)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uKind > 1.5 ? mix( .95, .3, film ) : uKind > .5 ? .07 : mix( .62, .24, wet );');
    };
    // The plane lies in the town's own metres, measured from the middle of the fight.
    const g = new THREE.PlaneGeometry(SQUARE.x1 - SQUARE.x0, SQUARE.z1 - SQUARE.z0).rotateX(-Math.PI / 2).translate((SQUARE.x0 + SQUARE.x1) / 2 - YARD.x, 0, (SQUARE.z0 + SQUARE.z1) / 2 - YARD.z);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.position.set(YARD.x, SQUARE.y + 0.05, YARD.z);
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

  wear(kind: FightKind) { this.uniforms.uKind.value = KIND_NUMBER[kind]; }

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

/** What a burst tomato leaves, from above: a thick middle, fingers all round, and drops that flew further. */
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
if ( uKind > 1.5 ) {
  // Snow: thrown on top of whatever lies there, bluish where it is thin or trodden down.
  float heap = smoothstep( .2, .95, much + ( rough - .5 ) * .5 + ( wide - .5 ) * .3 );
  diffuseColor = vec4( mix( vec3( .5, .62, .8 ), vec3( .93, .96, 1. ), heap ), cover * .93 );
} else if ( uKind > .5 ) {
  // Water: blue like the fountain's, so that nobody takes it for a shadow, with a bright edge and light that moves on it.
  float rimmed = 1. - smoothstep( .18, .36, much ), glint = smoothstep( .62, .72, cloud( vSpot * 3.1 + vec2( uMoment * .35, uMoment * -.22 ) ) ) * smoothstep( .3, .6, much );
  diffuseColor = vec4( mix( mix( vec3( .07, .36, .56 ), vec3( .02, .2, .4 ), wet ), vec3( .75, .94, 1. ), max( rimmed * .6, glint * .7 ) ), cover * mix( .42, .62, wet ) );
}
float film = 0.;
if ( uWash > 0. ) {
  // White water at the front, and a shine behind it.
  float behind = rim - away, foam = smoothstep( -.25, .1, behind ) * ( 1. - smoothstep( .3, 2.6, behind ) ) * ( .45 + .55 * smoothstep( .35, .6, cloud( vSpot * 5. - uMoment * 1.5 ) ) );
  float sheet = smoothstep( 0., .5, behind ) * ( 1. - smoothstep( 4., 13., behind ) ) * .28;
  diffuseColor = mix( diffuseColor, vec4( .62, .84, .9, 1. ), sheet );
  diffuseColor = mix( diffuseColor, vec4( .93, .98, 1., 1. ), foam );
  film = max( foam, sheet );
  wet = max( wet, film );
}
`;
