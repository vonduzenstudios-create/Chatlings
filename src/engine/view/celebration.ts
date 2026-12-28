import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import type { Rocket } from '../scene';

/** Fireworks and confetti. Everything is worked out on the graphics card from when each speck was launched. */

const ROOM = 6000;
const COLORS = ['#ff5a4d', '#ffc23d', '#4fd08a', '#4aa8ff', '#ff7ad1', '#fff1c4'].map((c) => new THREE.Color(c));
const MAGIC = ['#b48cff', '#f0e6ff'].map((c) => new THREE.Color(c));
const FUSE = 0.9;

const VERTEX = /* glsl */ `
  uniform float time, zoom;
  attribute vec3 velocity, tint;
  /** Launch time, life in seconds, size in metres, and 1 for confetti or 0 for sparks. */
  attribute vec4 facts;
  varying vec3 color;
  varying float fade, paper, turn;
  void main() {
    float age = time - facts.x;
    paper = facts.w;
    float k = age / facts.y;
    vec3 p = position;
    // Sparks burst and slow down in the air. Paper drifts and sways.
    vec3 spark = velocity * (1. - exp(-2.2 * age)) / 2.2 + vec3(0., -1.6 * age * age, 0.);
    vec3 sheet = velocity * age + vec3(sin(age * 2. + position.x * 9.) * .35, 0., cos(age * 1.7 + position.z * 9.) * .35);
    p += mix(spark, sheet, paper);
    turn = age * 5. + position.x * 40.;
    fade = mix(1. - k * k, 1. - smoothstep(.85, 1., k), paper);
    color = tint;
    vec4 seen = modelViewMatrix * vec4(p, 1.);
    // Sparks right in front of the lens would hide the fight.
    fade *= mix(smoothstep(1.5, 4.5, -seen.z), 1., paper);
    gl_Position = age < 0. || k > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * seen;
    gl_PointSize = facts.z * zoom / max(.1, -seen.z);
  }`;

const FRAGMENT = /* glsl */ `
  varying vec3 color;
  varying float fade, paper, turn;
  void main() {
    vec2 at = gl_PointCoord - .5;
    if (paper > .5) {
      float c = cos(turn * .4), s = sin(turn * .4);
      at = mat2(c, -s, s, c) * at;
      // Flat pieces of paper look thin when they turn edge-on.
      if (abs(at.x) > .34 || abs(at.y) > .34 * (.2 + .8 * abs(cos(turn)))) discard;
      gl_FragColor = vec4(color * (.75 + .25 * cos(turn)), fade);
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

  /** A small burst of sparks, as when someone is knocked out or a bolt of light comes down. */
  burst(at: Vec3, time: number, kind: 'knock' | 'magic' = 'knock') {
    const [main, other] = kind === 'magic' ? MAGIC : [COLORS[5], COLORS[1]];
    for (let k = 0; k < 26; k++) {
      const turn = Math.random() * Math.PI * 2, speed = 2.5 + Math.random() * 3.5;
      this.launch(at, { x: Math.cos(turn) * speed, y: 1 + Math.random() * 4, z: Math.sin(turn) * speed }, k % 3 ? main : other, time, 0.5 + Math.random() * 0.4, 0.2, 0);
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
