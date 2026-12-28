import * as THREE from 'three';
import type { Vec3 } from '../../../shared';

/** Dust, spray and foam: soft round puffs that grow and fade. Worked out on the graphics card from when each one began. */

const ROOM = 3000;

export class Puffs {
  readonly object: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private next = 0;
  private busyUntil = -Infinity;
  private changed = false;

  constructor() {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['velocity', 3], ['tint', 4], ['facts', 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(ROOM * size), size));
    g.getAttribute('facts').array.fill(-1e6);
    this.object = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, zoom: { value: 1 }, light: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float time, zoom;
        attribute vec3 velocity;
        attribute vec4 tint;
        /** Start, life in seconds, size in metres, and how fast it falls. */
        attribute vec4 facts;
        varying vec4 color;
        void main() {
          float age = time - facts.x, k = age / facts.y;
          float drag = facts.w > 4. ? .35 : 1.8;
          vec3 p = position + velocity * (1. - exp(-drag * age)) / drag - vec3(0., .5 * facts.w * age * age, 0.);
          color = vec4(tint.rgb, tint.a * smoothstep(0., .08, k) * (1. - k) * (1. - k * .4));
          vec4 seen = modelViewMatrix * vec4(p, 1.);
          // Never a wall of dust in front of the lens.
          color.a *= smoothstep(2., 7., -seen.z);
          gl_Position = age < 0. || k > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * seen;
          gl_PointSize = min(420., facts.z * (.55 + .9 * sqrt(max(0., k))) * zoom / max(.1, -seen.z));
        }`,
      fragmentShader: /* glsl */ `
        uniform float light;
        varying vec4 color;
        void main() {
          vec2 at = gl_PointCoord * 2. - 1.;
          float d = dot(at, at);
          if (d > 1.) discard;
          float round = 1. - d;
          gl_FragColor = vec4(color.rgb * light * (.86 + .2 * -at.y), color.a * round * (1.4 - .4 * round));
          #include <colorspace_fragment>
        }`,
    }));
    this.object.frustumCulled = false;
    this.object.visible = false;
    this.object.renderOrder = 2;
    const view = new THREE.Vector4();
    this.object.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getCurrentViewport(view);
      this.object.material.uniforms.zoom.value = (view.w * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]) / 2;
      this.object.material.uniformsNeedUpdate = true;
    };
  }

  add(at: Vec3, velocity: Vec3, color: THREE.Color, alpha: number, start: number, life: number, size: number, falls = 0) {
    const i = this.next, g = this.object.geometry;
    this.next = (i + 1) % ROOM;
    g.getAttribute('position').setXYZ(i, at.x, at.y, at.z);
    g.getAttribute('velocity').setXYZ(i, velocity.x, velocity.y, velocity.z);
    g.getAttribute('tint').setXYZW(i, color.r, color.g, color.b, alpha);
    g.getAttribute('facts').setXYZW(i, start, life, size, falls);
    this.busyUntil = Math.max(this.busyUntil, start + life);
    this.changed = true;
  }

  update(time: number, night: number) {
    this.object.material.uniforms.time.value = time;
    this.object.material.uniforms.light.value = 1 - 0.72 * night;
    this.object.visible = time < this.busyUntil;
    if (!this.changed) return;
    this.changed = false;
    for (const name of ['position', 'velocity', 'tint', 'facts']) this.object.geometry.getAttribute(name).needsUpdate = true;
  }

  /** Dust thrown outwards from a blow on the ground. */
  dust(x: number, y: number, z: number, time: number, radius: number, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = radius * (0.25 + Math.random() * 0.6), speed = radius * (0.5 + Math.random() * 1.3);
      this.add({ x: x + Math.sin(a) * r, y: y + 0.3, z: z + Math.cos(a) * r }, { x: Math.sin(a) * speed, y: 0.6 + Math.random() * 2.2, z: Math.cos(a) * speed }, DUST[i % DUST.length], 0.5, time + Math.random() * 0.08, 1 + Math.random() * 1.1, 1.1 + Math.random() * radius * 0.28);
    }
  }

  /** Water thrown up, and the drops that come down again. */
  splash(x: number, z: number, time: number, size: number, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, out = Math.random() * size * 1.4, up = size * (2.2 + Math.random() * 4.2) * (1 - (out / (size * 1.4)) * 0.5);
      this.add({ x: x + Math.sin(a) * size * 0.4, y: SEA, z: z + Math.cos(a) * size * 0.4 }, { x: Math.sin(a) * out, y: up, z: Math.cos(a) * out }, SPRAY[i % SPRAY.length], 0.75, time + Math.random() * 0.12, 0.7 + Math.random() * 0.5 + size * 0.12, 0.25 + Math.random() * 0.35 * Math.sqrt(size), 9.8);
    }
    this.foam(x, z, time, size, Math.ceil(count / 4));
  }

  /** White water that spreads and settles. */
  foam(x: number, z: number, time: number, size: number, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * size;
      this.add({ x: x + Math.sin(a) * r, y: SEA + 0.12, z: z + Math.cos(a) * r }, { x: Math.sin(a) * 0.6, y: 0.05, z: Math.cos(a) * 0.6 }, SPRAY[0], 0.4, time, 1.3 + Math.random(), 0.5 + Math.random() * size * 0.3);
    }
  }
}

const SEA = -0.45;
const DUST = ['#d9c49a', '#c9b48c', '#e3d4b2'].map((c) => new THREE.Color(c));
const SPRAY = ['#f4fbff', '#dff1f8', '#bfe2ee'].map((c) => new THREE.Color(c));
