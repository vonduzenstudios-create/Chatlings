import * as THREE from 'three';
import type { Person, Pose } from '../feed';
import { FADE } from '../heal/fallen';

/**
 * The little lights that rise from everybody who dies in an event, and that come down again where they are put back together.
 * The body itself comes apart in the shader of the crowd (`DISSOLVE` in models/kit/material.ts). Everything here is worked out on
 * the graphics card from when it began, so a thousand people who die at once cost no more than one.
 */

/** People at a time, and lights for each. */
const ROOM = 1024, EACH = 110;
/** Seconds that the last of the lights are in the air after a body is gone. */
const LINGERS = 3.8;
/** People who lie on their back, with their feet where they stood. */
const LYING = new Set<Pose>(['down', 'floored', 'out-cold']);

const VERTEX = /* glsl */ `
  uniform float time, zoom;
  /** Four numbers by chance. */
  attribute vec4 grain;
  /** Where they stand, and the game time that it begins. */
  attribute vec4 spot;
  /** Which way they face, whether they lie down, and whether they are coming back. */
  attribute vec4 body;
  attribute vec3 shirt;
  varying vec3 color;
  varying float bright;
  void main() {
    float age = time - spot.w, back = body.w, life = mix(1.8 + 1.9 * grain.y, .9 + .5 * grain.y, back);
    // The lights of a body leave one by one. Those that make one are all there in the end.
    float leaves = grain.x * mix(${(FADE.takes * 0.92).toFixed(2)}, ${(FADE.forms * 0.9).toFixed(2)}, back);
    float t = mix(age - leaves, leaves - age, back), k = t / life;
    bool shows = t >= 0. && k < 1. && age > 0.;
    float side = (fract(grain.w * 17.3) - .5) * mix(.5, .66, body.z), deep = fract(grain.z * 23.7) - .5;
    vec3 p = mix(vec3(side, .08 + 1.62 * grain.w, deep * .3), vec3(side, .1 + .16 * (deep + .5), -1.72 * grain.w), body.z);
    p.y += t * (.55 + .95 * grain.y) + .32 * t * t;
    // Straight up, with a sudden step to the side now and then.
    float hop = floor(age * 5. + grain.x * 9.);
    p.x += .07 * k * (floor(fract(sin(hop * 12.9 + grain.z * 78.2) * 43758.5) * 3.) - 1.) + (grain.z - .5) * k * .7;
    p.z += .07 * k * (floor(fract(sin(hop * 39.3 + grain.w * 11.1) * 43758.5) * 3.) - 1.) + (grain.x - .5) * k * .7;
    p = vec3(p.x * body.y + p.z * body.x, p.y, p.z * body.y - p.x * body.x) + spot.xyz;
    vec4 seen = modelViewMatrix * vec4(p, 1.);
    float flicker = step(.16, fract(age * (2.2 + 3. * grain.z) + grain.x * 7.));
    color = grain.z < .22 ? mix(shirt, vec3(1.), .25) : grain.z < .4 ? vec3(1.) : mix(vec3(.05, .55, 1.), vec3(.22, 1., .95), grain.y);
    bright = (1. - k * k) * smoothstep(0., .06, k + back) * mix(.45, 1., flicker) * smoothstep(.4, 1.4, -seen.z);
    gl_Position = shows ? projectionMatrix * seen : vec4(2., 2., 2., 1.);
    // Half as large again as the square itself, for the glow round it.
    float size = 1.8 * (.032 + .055 * fract(grain.w * 41.7)) * (1. - .5 * k) * zoom / max(.1, -seen.z);
    gl_PointSize = clamp(size, 2., 90.);
    // Far away a light is smaller than a dot can be, so it is fainter instead.
    bright *= min(1., .3 + size / 3.);
  }`;

const FRAGMENT = /* glsl */ `
  varying vec3 color;
  varying float bright;
  void main() {
    vec2 at = abs(gl_PointCoord - .5) * 2.;
    float edge = max(at.x, at.y);
    // A square with a white heart, and a glow round it.
    float inside = 1. - step(.56, edge), glow = 1. - length(at);
    gl_FragColor = vec4(mix(color, vec3(1.), .6 * inside * smoothstep(.56, .05, edge)), bright * max(inside, .42 * max(0., glow)));
    #include <colorspace_fragment>
  }`;

export class Departed {
  readonly object: THREE.Points<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** By id, the last time that somebody's lights were sent off. */
  private seen: number[] = [];
  private next = 0;
  private busyUntil = -Infinity;

  constructor(random: () => number = Math.random) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EACH * 3), 3));
    g.setAttribute('grain', new THREE.BufferAttribute(Float32Array.from({ length: EACH * 4 }, random), 4));
    for (const [name, size] of [['spot', 4], ['body', 4], ['shirt', 3]] as const) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    g.instanceCount = 0;
    this.object = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, zoom: { value: 1 } } }));
    this.object.frustumCulled = false;
    this.object.visible = false;
    const view = new THREE.Vector4();
    this.object.onBeforeRender = (renderer, _scene, camera) => {
      this.object.material.uniforms.zoom.value = renderer.getCurrentViewport(view).w * camera.projectionMatrix.elements[5] * 0.5;
      this.object.material.uniformsNeedUpdate = true;
    };
  }

  /** How many people's lights are in the air. */
  get count() { return this.object.visible ? this.object.geometry.instanceCount : 0; }

  update(time: number, people: readonly Person[]) {
    // Nobody's are left in the air, so begin again at the front and draw no more than there are.
    if (time > this.busyUntil) this.next = this.object.geometry.instanceCount = 0;
    let first = Infinity, last = -1;
    for (const p of people) {
      if (!p.fade || !p.visible || p.fade.at === this.seen[p.id] || time < p.fade.at) continue;
      this.seen[p.id] = p.fade.at;
      // The page has only just been opened.
      if (time > p.fade.at + FADE.takes) continue;
      const i = this.send(p);
      first = Math.min(first, i);
      last = Math.max(last, i);
    }
    if (last >= 0) for (const name of ['spot', 'body', 'shirt']) {
      const a = this.object.geometry.getAttribute(name) as THREE.InstancedBufferAttribute;
      a.addUpdateRange(first * a.itemSize, (last - first + 1) * a.itemSize);
      a.needsUpdate = true;
    }
    this.object.material.uniforms.time.value = time;
    this.object.visible = time < this.busyUntil;
  }

  private send(p: Person): number {
    const g = this.object.geometry, i = this.next, { at, back } = p.fade!;
    this.next = (i + 1) % ROOM;
    g.instanceCount = Math.max(g.instanceCount, i + 1);
    g.getAttribute('spot').setXYZW(i, p.x, p.y, p.z, at);
    g.getAttribute('body').setXYZW(i, Math.sin(p.yaw), Math.cos(p.yaw), LYING.has(p.pose) ? 1 : 0, back ? 1 : 0);
    COLOR.set(p.appearance.topColor);
    g.getAttribute('shirt').setXYZ(i, COLOR.r, COLOR.g, COLOR.b);
    this.busyUntil = Math.max(this.busyUntil, at + (back ? FADE.forms : FADE.takes + LINGERS));
    return i;
  }
}

const COLOR = new THREE.Color();
