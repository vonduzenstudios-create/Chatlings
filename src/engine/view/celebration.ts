import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import type { Rocket } from '../scene';

/** Fireworks, confetti, and everything else that flies about in small pieces. Everything is worked out on the graphics card from when each speck was launched. */

const ROOM = 6000;
const COLORS = ['#ff5a4d', '#ffc23d', '#4fd08a', '#4aa8ff', '#ff7ad1', '#fff1c4'].map((c) => new THREE.Color(c));
export const MAGIC = ['#b48cff', '#f0e6ff'].map((c) => new THREE.Color(c));
const LOVE = new THREE.Color('#ff5c84');
const SPARK = new THREE.Color('#ffa63d');
const FUSE = 0.9;

const VERTEX = /* glsl */ `
  uniform float time, zoom;
  attribute vec3 velocity, tint;
  /** Launch time, life in seconds, size in metres, and 0 for sparks, 1 for confetti, 2 for chips of wood, 3 for dust, 4 for sparks off an anvil, 5 for steam or 6 for hearts. */
  attribute vec4 facts;
  varying vec3 color;
  varying float fade, paper, turn, puff, heart;
  void main() {
    float age = time - facts.x;
    paper = facts.w == 1. || facts.w == 2. ? 1. : 0.;
    puff = facts.w == 3. || facts.w == 5. ? 1. : 0.;
    heart = facts.w == 6. ? 1. : 0.;
    float k = age / facts.y;
    vec3 p = position;
    // Sparks burst and slow down in the air. Paper drifts and sways.
    vec3 spark = velocity * (1. - exp(-2.2 * age)) / 2.2 + vec3(0., -1.6 * age * age, 0.);
    vec3 sheet = velocity * age + vec3(sin(age * 2. + position.x * 9.) * .35, 0., cos(age * 1.7 + position.z * 9.) * .35);
    if (facts.w == 2.) p += velocity * age + vec3(0., -4.9 * age * age, 0.);
    else if (heart > .5) p += velocity * (1. - exp(-2. * age)) / 2. + vec3(sin(age * 3. + position.x * 9.) * .08, .35 * age, 0.);
    else if (puff > .5) p += velocity * (1. - exp(-2.5 * age)) / 2.5;
    else p += mix(spark, sheet, paper);
    turn = age * 5. + position.x * 40.;
    fade = mix(1. - k * k, 1. - smoothstep(.85, 1., k), paper);
    if (puff > .5) fade = .45 * smoothstep(0., .08, k) * (1. - k) * (1. - k);
    color = tint;
    vec4 seen = modelViewMatrix * vec4(p, 1.);
    // Sparks right in front of the lens would hide the fight. The ones from an anvil are tiny.
    fade *= mix(facts.w > 3.5 ? smoothstep(.5, 1.2, -seen.z) : smoothstep(1.5, 4.5, -seen.z), 1., paper);
    gl_Position = age < 0. || k > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * seen;
    gl_PointSize = facts.z * (puff > .5 ? .5 + k : heart > .5 ? smoothstep(0., .12, k) : 1.) * zoom / max(.1, -seen.z);
  }`;

const FRAGMENT = /* glsl */ `
  varying vec3 color;
  varying float fade, paper, turn, puff, heart;
  void main() {
    vec2 at = gl_PointCoord - .5;
    if (heart > .5) {
      vec2 h = vec2(abs(at.x), .12 - at.y) * 2.5;
      float r = length(h - vec2(0., .45 * sqrt(h.x)));
      if (r > .78) discard;
      gl_FragColor = vec4(mix(color, vec3(1.), smoothstep(.3, 0., length(at + vec2(.14, .14)) * 2.) * .5), min(1., fade * 1.6));
      #include <colorspace_fragment>
      return;
    }
    if (paper > .5) {
      float c = cos(turn * .4), s = sin(turn * .4);
      at = mat2(c, -s, s, c) * at;
      // Flat pieces of paper look thin when they turn edge-on.
      if (abs(at.x) > .34 || abs(at.y) > .34 * (.2 + .8 * abs(cos(turn)))) discard;
      gl_FragColor = vec4(color * (.75 + .25 * cos(turn)), fade);
    } else if (puff > .5) {
      float d = length(at) * 2.;
      gl_FragColor = vec4(color, fade * smoothstep(1., .1, d));
    } else {
      float d = length(at) * 2.;
      if (d > 1.) discard;
      gl_FragColor = vec4(mix(color, vec3(1.), smoothstep(.45, 0., d) * .35), fade * smoothstep(1., .7, d));
    }
    #include <colorspace_fragment>
  }`;

export class Celebration {
  readonly object: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private next = 0;
  private busyUntil = -Infinity;
  private rockets: Rocket[] = [];

  constructor() {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['velocity', 3], ['tint', 3], ['facts', 4]] as const)
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(ROOM * size), size));
    // Nothing shows until it has been launched.
    g.getAttribute('facts').array.fill(-1e6);
    this.object = new THREE.Points(g, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, zoom: { value: 1 } },
    }));
    this.object.frustumCulled = false;
    this.object.visible = false;
    const view = new THREE.Vector4();
    this.object.onBeforeRender = (renderer, _scene, camera) => {
      // The two cameras draw at different sizes, so a metre is a different number of pixels in each.
      this.object.material.uniforms.zoom.value = renderer.getCurrentViewport(view).w * camera.projectionMatrix.elements[5] * 0.5;
      this.object.material.uniformsNeedUpdate = true;
    };
  }

  update(time: number) {
    this.object.material.uniforms.time.value = time;
    this.object.visible = time < this.busyUntil;
  }

  private launch(at: Vec3, velocity: Vec3, color: THREE.Color, start: number, life: number, size: number, paper: number) {
    const i = this.next;
    this.next = (this.next + 1) % ROOM;
    const g = this.object.geometry;
    g.getAttribute('position').setXYZ(i, at.x, at.y, at.z);
    g.getAttribute('velocity').setXYZ(i, velocity.x, velocity.y, velocity.z);
    g.getAttribute('tint').setXYZ(i, color.r, color.g, color.b);
    g.getAttribute('facts').setXYZW(i, start, life, size, paper);
    this.busyUntil = Math.max(this.busyUntil, start + life);
  }

  private sent() { for (const name of ['position', 'velocity', 'tint', 'facts']) this.object.geometry.getAttribute(name).needsUpdate = true; }

  /** A display over somewhere, starting at game time `time`. */
  fireworks(centre: Vec3, time: number, seconds: number, count: number) {
    for (let n = 0; n < count; n++) {
      const start = time + (n / count) * seconds + Math.random() * 0.3;
      const x = centre.x + (Math.random() - 0.5) * 34, z = centre.z - 4 + (Math.random() - 0.5) * 22;
      const height = 15 + Math.random() * 10;
      const color = COLORS[n % COLORS.length], other = COLORS[(n + 2) % COLORS.length];
      this.rockets.push({ x, y: centre.y + height, z, at: start, burstsAt: start + FUSE });
      // The rocket: a short tail of sparks climbing to where it bursts.
      for (let k = 0; k < 8; k++)
        this.launch({ x, y: centre.y, z }, { x: 0, y: (height + 1.6 * FUSE * FUSE) * 2.2 / (1 - Math.exp(-2.2 * FUSE)), z: 0 }, COLORS[5], start + k * 0.03, FUSE, 0.35 - k * 0.03, 0);
      for (let k = 0; k < 130; k++) {
        const up = Math.random() * 2 - 1, turn = Math.random() * Math.PI * 2, flat = Math.sqrt(1 - up * up);
        const speed = k % 3 ? 15 + Math.random() * 2 : 8 + Math.random() * 2;
        this.launch({ x, y: centre.y + height, z }, { x: Math.cos(turn) * flat * speed, y: up * speed + 2, z: Math.sin(turn) * flat * speed }, k % 3 ? color : other, start + FUSE, 1.5 + Math.random() * 0.7, 0.62, 0);
      }
    }
    this.sent();
  }

  /** Every rocket launched since the last time this was asked. */
  takeRockets(): Rocket[] {
    const { rockets } = this;
    this.rockets = [];
    return rockets;
  }

  /** A small burst of sparks, as when someone is knocked out. */
  burst(at: Vec3, time: number, color = COLORS[1], size = 0.2, main = COLORS[5]) {
    for (let k = 0; k < 26; k++) {
      const turn = Math.random() * Math.PI * 2, speed = 2.5 + Math.random() * 3.5;
      this.launch(at, { x: Math.cos(turn) * speed, y: 1 + Math.random() * 4, z: Math.sin(turn) * speed }, k % 3 ? main : color, time, 0.5 + Math.random() * 0.4, size, 0);
    }
    this.sent();
  }

  /** Hearts that float up from an animal that likes somebody. The rarer it is, the more there are. */
  hearts(at: Vec3, time: number, count: number, color: THREE.Color) {
    for (let k = 0; k < count; k++) {
      const turn = Math.random() * Math.PI * 2, speed = 0.4 + Math.random() * 0.9;
      this.launch(at, { x: Math.cos(turn) * speed, y: 0.8 + Math.random() * 0.8, z: Math.sin(turn) * speed }, k % 4 ? LOVE : color, time + Math.random() * 1.3, 1.5 + Math.random() * 0.6, 0.2 + Math.random() * 0.12, 6);
    }
    this.sent();
  }

  /** Chips of wood from under an axe, flying back at whoever swings it. `ahead` is where they face. */
  chips(at: Vec3, ahead: { x: number; z: number }, time: number, hex: number, night: number) {
    const color = shaded(hex, night);
    for (let k = 0; k < 7; k++) {
      const side = (Math.random() - 0.5) * 3.4, back = 0.4 + Math.random() * 1.2;
      this.launch(at, { x: ahead.z * side - ahead.x * back, y: 1 + Math.random() * 2, z: -ahead.x * side - ahead.z * back }, color, time, 0.55 + Math.random() * 0.2, 0.07 + Math.random() * 0.07, 2);
    }
    this.sent();
  }

  /** From under a hammer on glowing iron: a flat spray to all sides. */
  sparks(at: Vec3, time: number) {
    for (let k = 0; k < 16; k++) {
      const turn = Math.random() * Math.PI * 2, speed = 1.2 + Math.random() * 3;
      this.launch(at, { x: Math.cos(turn) * speed, y: 0.4 + Math.random() * 2.2, z: Math.sin(turn) * speed }, k % 3 ? SPARK : COLORS[5], time, 0.25 + Math.random() * 0.35, 0.03 + Math.random() * 0.035, 4);
    }
    this.sent();
  }

  /** A cloud off something hot in cold water, for a second and a half. */
  steam(at: Vec3, time: number, night: number) {
    const color = shaded(0xf2f6f8, night * 0.7);
    for (let k = 0; k < 34; k++) {
      const turn = Math.random() * Math.PI * 2, out = Math.random() * 0.5;
      this.launch(at, { x: Math.cos(turn) * out, y: 1 + Math.random() * 1.8, z: Math.sin(turn) * out }, color, time + (k / 34) * 1.4, 0.9 + Math.random() * 0.9, 0.4 + Math.random() * 0.5, 5);
    }
    this.sent();
  }

  /** A tree hits the ground: dust along the trunk, and leaves from the crown. */
  crash(foot: Vec3, tree: { yaw: number; length: number; crown: number; wide: number }, time: number, hex: { leaves: number; bark: number; dust: number }, night: number) {
    const [leaves, bark, dust] = [hex.leaves, hex.bark, hex.dust].map((h) => shaded(h, night));
    const dx = Math.sin(tree.yaw), dz = Math.cos(tree.yaw), size = Math.min(3, tree.length / 8);
    const beside = (along: number, off: number, y: number) => ({ x: foot.x + dx * along + dz * off, y: foot.y + y, z: foot.z + dz * along - dx * off });
    for (let k = 0; k < 80 * size; k++) {
      const side = Math.random() < 0.5 ? -1 : 1, out = 1.5 + Math.random() * 3.5;
      this.launch(beside(tree.length * (0.15 + Math.random() * 0.85), side * 0.4, 0.3), { x: dz * side * out, y: 0.6 + Math.random() * 1.4, z: -dx * side * out }, dust, time, 1.3 + Math.random() * 1.3, (1.3 + Math.random() * 1.4) * size, 3);
    }
    for (let k = 0; k < 110 * size; k++) {
      const off = (Math.random() - 0.5) * 2 * tree.wide;
      const at = beside(tree.crown + Math.random() * (tree.length - tree.crown), off, 0.4 + Math.random() * tree.wide);
      // Leaves drift like confetti, bits of bark drop like chips.
      if (k % 5) this.launch(at, { x: (Math.random() - 0.5) * 2.4, y: 0.5 + Math.random() * 0.7, z: (Math.random() - 0.5) * 2.4 }, leaves, time, 1.6 + Math.random() * 1.6, 0.16 + Math.random() * 0.1, 1);
      else this.launch(at, { x: (Math.random() - 0.5) * 6, y: 2 + Math.random() * 3, z: (Math.random() - 0.5) * 6 }, bark, time, 0.8, 0.14, 2);
    }
    this.sent();
  }

  /** Paper falling over an area for a few seconds. */
  confetti(centre: Vec3, time: number, seconds: number, count: number, spread: number) {
    for (let n = 0; n < count; n++) {
      const at = { x: centre.x + (Math.random() - 0.5) * spread, y: centre.y + 6 + Math.random() * 3, z: centre.z + (Math.random() - 0.5) * spread };
      this.launch(at, { x: 0, y: -1.5 - Math.random() * 0.8, z: 0 }, COLORS[n % COLORS.length], time + Math.random() * seconds, 4.4, 0.2, 1);
    }
    this.sent();
  }
}

/** These specks have no light on them, so they have to get darker by themselves at night. */
const shaded = (hex: number, night: number) => new THREE.Color(hex).multiplyScalar(1 - night * 0.72);
