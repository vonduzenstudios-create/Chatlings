import * as THREE from 'three';
import { darker, Glow, lighter, lit, metal } from './kit/paint';
import { rng } from './kit/rng';
import { Sculpt, type V3 } from './kit/sculpt';
import { solo } from './solo';

/**
 * The giant octopus of the Sea Fortress. Its body is one model, looking towards +z with the water at 0. The eyes, their lids and
 * the eight arms move by themselves: each arm is drawn along a line of points that somebody else works out.
 */

const SKIN = 0x9b51b8, PALE = 0xe3b4ea, SPOT = 0xc98ae0, CORAL = 0xf0604d, WHITE = 0xfdfaf2, TIMBER = 0xb77b46, INK = 0x2a2034, GOLD = 0xf3b52a;
// Lit from the castle below it at night.
const HIDE = { c: SKIN, glow: Glow.flood };
/** Where the eyes are on the body, and how large. */
export const OCTOPUS_EYE = { x: 6.3, y: 25, z: 9.8, r: 3.5 };

function body(s: Sculpt) {
  // The skirt, where the arms begin, then the face, and a head like a balloon that hangs back a little.
  s.lathe(0, 0, 0, [[13, -3.4], [12.6, 1], [11.4, 6], [10.2, 11], [9.6, 16]], HIDE, { seg: 34, smooth: true, shade: [0.62, 0.94] });
  // Where the arms begin: thick roots that spread out into the water. In front the castle hides them.
  for (let i = 0; i < 9; i++) {
    const a = Math.PI / 2 + ((i + 0.5) / 9) * Math.PI, x = Math.sin(a), z = Math.cos(a), k = i % 2 ? 1 : 0.86;
    s.tube([[x * 8.4, 13.5, z * 8.4], [x * 11.6, 7.5, z * 11.6], [x * 14.4 * k, 2.4, z * 14.4 * k], [x * 19 * k, -1.6, z * 19 * k]], [1.2, 2.9, 3.1, 2.2], HIDE, { seg: 12, smooth: 12 });
  }
  s.ball(0, 19, 1.6, [10.6, 9.4, 9.4], HIDE, { seg: 34 });
  s.ball(0, 32, -3, [12.8, 15, 12.4], HIDE, { seg: 40, pow: 2.25, shade: [0.86, 1.12], bend: (x, y, z) => [x * (1 - Math.max(0, -y) * 0.012), y, z - ((y + 15) / 30) ** 2 * 4.5] });
  for (const k of [-1, 1]) {
    s.ball(k * OCTOPUS_EYE.x, OCTOPUS_EYE.y - 0.2, OCTOPUS_EYE.z - 2.3, [4.5, 4.6, 4], HIDE, { seg: 22 });
    // Brows, one a little higher than the other.
    s.tube([[k * 9.6, 28.9 + k * 0.4, 9.2], [k * 6.4, 30.3 + k * 0.9, 10.2], [k * 3.2, 29.6 + k * 0.5, 9.8]], [0.5, 0.85, 0.5], darker(SKIN, 0.35), { seg: 10, smooth: 10 });
    s.ball(k * 9, 19.4, 6.7, [1.9, 1.3, 1.1], 0xf08fb0, { seg: 14 });
    // The pipe that it blows water from, on one side only.
    if (k > 0) { s.tube([[10, 16, 3], [12.6, 16.6, 5], [14.2, 18.2, 6.2]], [2.1, 1.6, 1.25], HIDE, { seg: 16, smooth: 8, caps: 'flat' }); s.lathe(14.2, 18.2, 6.2, [[1.05, 0.14], [0, 0.16]], INK, { seg: 14 }); s.ball(14.3, 18.3, 6.3, [1.1, 0.6, 1.1], INK, { seg: 12 }); }
  }
  // A grin, with one tooth.
  s.tube([[-4.3, 19.6, 9.9], [-2.4, 18.2, 10.9], [0, 17.7, 11.2], [2.4, 18.2, 10.9], [4.6, 20, 9.7]], [0.22, 0.42, 0.5, 0.42, 0.22], INK, { seg: 10, smooth: 18 });
  s.box(1.5, 17.1, 11.35, 1.25, 1.05, 0.4, WHITE, { bevel: 0.16 });
  // Spots, which shine at night.
  const r = rng(12);
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, up = -0.35 + r() * 1.25, flat = Math.cos(up), k = 0.45 + r() ** 2 * 1.5;
    const n: V3 = [Math.sin(a) * flat, Math.sin(up), Math.cos(a) * flat];
    // Not on the face.
    if (n[2] > 0.45 && n[1] < 0.35) continue;
    const y = 32 + n[1] * 14.75, back = ((y - 17) / 30) ** 2 * 4.5;
    s.at(n[0] * 12.75 * (1 - Math.max(0, 32 - y) * 0.012), y, -3 - back + n[2] * 12.2, () => s.ball(0, 0, 0, [k, k, 0.24], lit(i % 4 ? SPOT : 0x8fd8ff, Glow.lamp), { seg: 12 }), { ry: a, rx: -up });
  }
  // The crown of whoever owns the castle. It is too small, and has slipped.
  s.at(1.8, 46.1, -7.2, () => {
    const gold = metal(GOLD, 0.5);
    s.lathe(0, 0, 0, [[3.6, 0], [3.9, 0.35], [3.75, 0.8], [3.9, 1.9], [3.5, 1.9], [3.4, 0]], gold, { seg: 26 });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; s.at(Math.sin(a) * 3.7, 1.8, Math.cos(a) * 3.7, () => { s.slab(0, 0, 0, [[-1.45, 0], [1.45, 0], [0, 2.7]], 0.42, gold, { bevel: 0.08 }); s.ball(0, 2.8, 0, 0.42, lit(i % 2 ? 0xff6a5c : 0x69e0ff, Glow.lamp), { seg: 10 }); s.ball(0, 0.35, 0.22, [0.42, 0.42, 0.2], lit([0x7fe08a, 0xff6a5c, 0x69c8ff][i % 3], Glow.lamp), { seg: 10 }); }, { ry: a }); }
  }, { rz: -0.24, rx: -0.2 });
}

/** The ball of an eye round its middle, looking towards +z, with the long flat pupil that an octopus has. */
function eye(s: Sculpt) {
  const { r } = OCTOPUS_EYE, on = (k: number) => Math.sqrt(r * r - k * k);
  s.ball(0, 0, 0, r, WHITE, { seg: 30 });
  // Everything stays inside the lids.
  s.at(0, 0, 0, () => s.ball(0, 0, 0, r + 0.05, 0xffc83a, { seg: 30, from: 0, to: 0.215 }), { rx: Math.PI / 2 });
  s.ball(0, 0, on(1.6) + 0.02, [1.7, 1.08, 0.58], INK, { seg: 22, pow: 3 });
  s.ball(0.85, 1, on(1.31) + 0.1, [0.42, 0.42, 0.16], WHITE, { seg: 12 });
}

/** Half a shell over an eye. It turns about its middle: open as it is, and closed after half a turn to the front. */
const lid = (s: Sculpt) => { s.ball(0, 0, 0, OCTOPUS_EYE.r * 1.12, darker(SKIN, 0.12), { seg: 30, from: 0, to: 0.52 }); };

/** Hangs from the middle of its handle, which lies along y. */
function mallet(s: Sculpt) {
  s.cyl(0, -5, 0, 0.55, 0.45, 12, TIMBER, { seg: 14 });
  s.ball(0, -5, 0, 0.85, GOLD, { seg: 14 });
  s.at(0, 8.6, 0, () => {
    s.cyl(0, -3.6, 0, 2.9, 2.9, 7.2, CORAL, { seg: 30, bevel: 0.3 });
    for (const y of [-3.8, 2.8]) s.cyl(0, y, 0, 3.15, 3.15, 1, WHITE, { seg: 30, bevel: 0.25 });
    // The same cross face as on the small ones.
    for (const k of [-1, 1]) {
      s.ball(0.55, k * 1.05, 2.72, [0.72, 0.62, 0.35], WHITE, { seg: 14 });
      s.ball(0.45, k * 0.95, 3, [0.3, 0.3, 0.16], INK, { seg: 10 });
      s.at(1.45, k * 1.1, 2.75, () => s.box(0, 0, 0, 0.36, 1.6, 0.4, INK, { centre: true, bevel: 0.1 }), { rz: k * 0.42 });
    }
    s.box(-1.2, 0, 2.72, 0.34, 1.9, 0.34, INK, { centre: true, bevel: 0.1 });
  }, { rz: Math.PI / 2 });
}

type Clock = { uTime: { value: number }; uNight: { value: number } };
const pair = (name: string, build: (s: Sculpt) => void, clock: Clock) => [solo(name, build, 0, clock), solo(name, build, 0, clock)] as const;
export const createOctopus = (clock: Clock) => ({ body: solo('octopus', body, 0, clock), eyes: pair('octopus eye', eye, clock), lids: pair('octopus eyelid', lid, clock), mallets: pair('octopus mallet', mallet, clock) });

/** How many points there are along an arm. */
export const ARM_POINTS = 64;

/**
 * Any number of tubes, bent on the graphics card along lines of points. The shape is 1 thick: x to its side, y to what is under
 * it, z along it. Its `facts` have the number of the point that a corner belongs to, and whether it shines at night.
 */
export class BentTubes {
  readonly mesh: THREE.InstancedMesh;
  /** For each tube one row of points with the thickness there, and one row with the way that its underside faces. */
  private data: Float32Array<ArrayBuffer>;
  private table: { value: THREE.DataTexture };

  constructor(count: number, clock: Clock, shape: THREE.BufferGeometry, readonly points: number, name: string) {
    this.data = new Float32Array(points * count * 2 * 4);
    this.table = { value: new THREE.DataTexture(this.data, points, count * 2, THREE.RGBAFormat, THREE.FloatType) };
    const bend = (m: THREE.Material) => {
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { arms: this.table, uNight: clock.uNight });
        sh.vertexShader = `uniform highp sampler2D arms; attribute vec2 facts; varying float shines;\n${sh.vertexShader}`
          .replace('void main() {', /* glsl */ `
            vec4 armAt(int i, int row) { return texelFetch(arms, ivec2(clamp(i, 0, ${points - 1}), gl_InstanceID * 2 + row), 0); }
            void main() {
              int i = int(facts.x + .5);
              vec4 here = armAt(i, 0);
              vec3 ahead = normalize(armAt(i + 1, 0).xyz - armAt(i - 1, 0).xyz), down = armAt(i, 1).xyz;
              down = normalize(down - dot(down, ahead) * ahead);
              mat3 frame = mat3(cross(down, ahead), down, ahead);
              shines = facts.y;`)
          .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = frame * normal;')
          .replace('#include <begin_vertex>', 'vec3 transformed = here.xyz + frame * position * here.w;')
          // The points are where they are, whatever the instance says.
          .replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.); gl_Position = projectionMatrix * mvPosition;');
        sh.fragmentShader = `uniform float uNight; varying float shines;\n${sh.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * smoothstep(.3, .45, uNight) * (.12 + shines * 1.5);');
      };
      // The number of points is written into it.
      m.customProgramCacheKey = () => `bent-${points}`;
      return m;
    };
    this.mesh = new THREE.InstancedMesh(shape, bend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })), count);
    this.mesh.customDepthMaterial = bend(new THREE.MeshDepthMaterial());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.name = name;
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, new THREE.Matrix4());
  }

  /** `under` is the way that the suckers face there. */
  set(arm: number, point: number, at: THREE.Vector3, thick: number, under: THREE.Vector3) {
    const o = (arm * 2 * this.points + point) * 4, u = o + this.points * 4;
    this.data[o] = at.x; this.data[o + 1] = at.y; this.data[o + 2] = at.z; this.data[o + 3] = thick;
    this.data[u] = under.x; this.data[u + 1] = under.y; this.data[u + 2] = under.z;
  }
  send() { this.table.value.needsUpdate = true; }
}

export class OctopusArms extends BentTubes {
  constructor(count: number, clock: Clock) { super(count, clock, arm(), ARM_POINTS, 'octopus arms'); }
}

/** An arm, 1 thick: x to its side, y towards its suckers, z along it. `facts` has the number of its point, and whether it shines at night. */
function arm(): THREE.BufferGeometry {
  const around = 14, at: number[] = [], normal: number[] = [], color: number[] = [], facts: number[] = [], index: number[] = [];
  const paint = (hex: number, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
  const top = paint(SKIN), low = paint(PALE, 0.92), stripe = paint(darker(SKIN, 0.16));
  for (let i = 0; i < ARM_POINTS; i++) for (let k = 0; k <= around; k++) {
    const a = (k / around) * Math.PI * 2, x = Math.sin(a), y = Math.cos(a), under = THREE.MathUtils.smoothstep(y, 0.25, 0.6), base = i % 4 === 3 ? stripe : top;
    // Flatter where the suckers are.
    at.push(x, y > 0.55 ? 0.55 + (y - 0.55) * 0.5 : y, 0);
    normal.push(x, y, 0);
    color.push(...base.map((c, j) => c + (low[j] - c) * under));
    facts.push(i, 0);
    if (i && k) { const q = i * (around + 1) + k, p = q - around - 1; index.push(p - 1, q - 1, p, p, q - 1, q); }
  }
  // Two rows of suckers, and spots along the back.
  const disc = (i: number, x: number, r: number, c: number[], shine: number, back: boolean) => {
    const n = 9, first = at.length / 3, a = Math.asin(x), y = back ? -Math.cos(a) : 0.74 - x * x * 0.2, out = back ? -1 : 1;
    const put = (dx: number, dz: number, up: number, side: number) => { at.push(x + dx, y + out * up, dz); normal.push(side ? dx / r : x * 0.6, out * (side ? 0.4 : 1), side ? dz / r : 0); color.push(...c.map((q) => q * (side ? 0.86 : 1))); facts.push(i, shine); };
    put(0, 0, back ? 0.05 : 0.02, 0);
    for (let k = 0; k <= n; k++) { const b = (k / n) * Math.PI * 2; put(Math.sin(b) * r * 0.8, Math.cos(b) * r * 0.8, back ? 0.04 : 0.14, 0); put(Math.sin(b) * r, Math.cos(b) * r, back ? -0.03 : -0.05, 1); }
    for (let k = 0; k < n; k++) {
      const p = first + 1 + k * 2, tri = (q: number, w: number, e: number) => (back ? index.push(q, e, w) : index.push(q, w, e));
      tri(first, p, p + 2);
      tri(p, p + 1, p + 2);
      tri(p + 2, p + 1, p + 3);
    }
  };
  const sucker = paint(lighter(PALE, 0.45)), spot = paint(SPOT);
  for (let i = 1; i < ARM_POINTS - 1; i++) {
    disc(i, i % 2 ? 0.36 : -0.36, 0.31, sucker, 0, false);
    if (i % 3 === 0) disc(i, (i % 2 ? 0.4 : -0.35), 0.24, spot, 1, true);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', at, 3], ['normal', normal, 3], ['color', color, 3], ['facts', facts, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(index);
  return g;
}
