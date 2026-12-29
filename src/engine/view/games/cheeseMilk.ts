import * as THREE from 'three';
import { byHill, FALL, hillAt } from '../../sim/cheeseHill';
import { groundHeight, smooth } from '../../sim/land';

/** The milk on Cheese Mountain: a spring on the crags, the fall, the pool at its foot, and a brook that runs off into a hole in the cheese. */

/** The way it goes, in metres down the hill and to the right of its middle, and how wide it is there. */
const FALLS: [s: number, u: number, wide: number][] = [[FALL.s - 3, 56, 3.4], [FALL.s - 1, 48, 5], [FALL.s, 42, FALL.wide], [FALL.s, 34, FALL.wide], [FALL.s, 26, FALL.wide + 1.6]];
const BROOK: [s: number, u: number, wide: number][] = [[FALL.s + 6, 25, 4], [FALL.s + 11, 24.8, 2.6], [147, 24.2, 2.4], [153, 22, 2.6], [159, 21.5, 2.4], [164, 22.5, 2.2]];
const ACROSS = 8;

/** A strip that hugs the ground on its way down, `over` metres above it. Its `uv` are metres across and along. */
function stream(way: typeof FALLS, step: number, over: number, level?: number): THREE.BufferGeometry {
  const line = new THREE.CatmullRomCurve3(way.map(([s, u, wide]) => new THREE.Vector3(s, wide, u)), false, 'centripetal');
  const many = Math.ceil(line.getLength() / step), positions: number[] = [], uvs: number[] = [], index: number[] = [];
  const last: number[] = [];
  const spots = line.getPoints(many).map((p) => ({ s: p.x, u: p.z, wide: p.y })), run = Array<number>(ACROSS + 1).fill(0);
  spots.forEach(({ s, u, wide }, i) => {
    const a = spots[Math.max(0, i - 1)], b = spots[Math.min(many, i + 1)], l = Math.hypot(b.s - a.s, b.u - a.u) || 1;
    for (let k = 0; k <= ACROSS; k++) {
      const side = k / ACROSS - 0.5, p = byHill(s + ((b.u - a.u) / l) * side * wide, u - ((b.s - a.s) / l) * side * wide);
      // Thicker in the middle, and never uphill.
      let y = groundHeight(p.x, p.z) + over * (1.35 - 3.4 * side * side);
      if (level !== undefined) y = Math.max(y, level);
      if (i) { y = Math.min(y, last[k]); run[k] += Math.hypot(last[k] - y, l / 2); }
      last[k] = y;
      positions.push(p.x, y, p.z);
      uvs.push(side * wide, run[k]);
      if (i && k) { const n = i * (ACROSS + 1) + k, up = n - ACROSS - 1; index.push(up - 1, n - 1, up, up, n - 1, n); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export class Milk {
  readonly object = new THREE.Group();
  private time = { value: 0 };
  private night = { value: 0 };
  private foam: THREE.InstancedMesh;
  private lumps = Array.from({ length: 34 }, (_, i) => ({ side: ((i * 0.618) % 1) - 0.5, out: ((i * 0.377) % 1), size: 0.5 + ((i * 0.71) % 1) * 0.8, beat: i * 1.7 }));
  private foot: { x: number; y: number; z: number };

  constructor() {
    const { pool } = FALL, level = pool.y - 0.1;
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.object.add(mesh); };
    add(stream(FALLS, 0.6, 0.45, level - 0.2), this.flowing(9, 0.55));
    add(stream(BROOK, 0.8, 0.16), this.flowing(2.6, 1.3));
    const disc = new THREE.CircleGeometry(pool.r + 1, 40).rotateX(-Math.PI / 2);
    disc.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from(disc.getAttribute('position').array).filter((_, i) => i % 3 !== 1), 2));
    add(disc.translate(pool.x, level, pool.z), this.flowing(0, 1));
    // The hole that it all runs into, and the spring that it comes from.
    const dark = new THREE.MeshStandardMaterial({ color: '#8a5f1f', roughness: 1 });
    for (const [s, u, r] of [[165, 22.6, 2.3], [FALL.s - 4, 57.5, 2.6]]) {
      const p = byHill(s, u), g = new THREE.SphereGeometry(r, 20, 12).scale(1, 0.12, 1);
      add(g.translate(p.x, groundHeight(p.x, p.z) + 0.02, p.z), dark);
    }
    // Where the fall meets the pool: the first place on the way down that is as low as that.
    let u: number = 40;
    while (u > 20 && groundHeight(byHill(FALL.s, u).x, byHill(FALL.s, u).z) > level) u -= 0.25;
    this.foot = { ...byHill(FALL.s, u - 0.8), y: level };
    this.foam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: '#fffdf6', roughness: 1, emissive: '#fff6e2', emissiveIntensity: 0.12 }), this.lumps.length);
    this.foam.frustumCulled = false;
    this.object.add(this.foam);
    this.update(0, 0);
  }

  /** Milk that runs along its `uv`, with cream in it. `speed` is in metres per second. */
  private flowing(speed: number, fine: number): THREE.Material {
    const m = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.32, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { time: this.time, dark: this.night });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 flow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nflow = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          uniform float time, dark; varying vec2 flow;
          float curd(vec2 p) { p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
          float cream(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(curd(i), curd(i + vec2(1., 0.)), f.x), mix(curd(i + vec2(0., 1.)), curd(i + 1.), f.x), f.y); }`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          float run = time * ${speed.toFixed(1)};
          ${speed ? /* glsl */ `
          float streak = cream(vec2(flow.x * 2.6 + 70., (flow.y - run) * ${(0.34 * fine).toFixed(2)} + 200.)) * .6 + cream(vec2(flow.x * 6. + 40., (flow.y - run * 1.25) * ${(0.7 * fine).toFixed(2)} + 90.)) * .4;` : /* glsl */ `
          float away = length(flow);
          float streak = .5 + .32 * sin(away * 3.2 - time * 2.6 + cream(flow * .8 + 50.) * 5.) * cream(flow * .5 + 20. + time * .1);`}
          diffuseColor.rgb = mix(vec3(.66, .75, .84), vec3(1., .985, .94), smoothstep(.25, .62, streak));`)
        // It keeps a little light of its own at night, or nobody would see it.
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * (.05 + dark * .34);');
    };
    m.customProgramCacheKey = () => `milk-${speed}-${fine}`;
    return m;
  }

  update(time: number, night: number) {
    this.time.value = time % 1000;
    this.night.value = night;
    // Foam that boils up at the foot of the fall.
    const p = this.foot, a = hillAt(p.x, p.z) ? byHill(FALL.s, 30).heading : 0;
    this.lumps.forEach(({ side, out, size, beat }, i) => {
      const t = (time * (0.5 + size * 0.3) + beat) % 1, r = size * Math.sin(t * Math.PI) * 1.15, along = side * (FALL.wide + 1.6), off = out * 2 + t * 1.6 - 0.6;
      // `off` goes to the left of somebody who looks down the hill, towards the run.
      M.makeScale(r + 0.001, r * 0.8 + 0.001, r + 0.001).setPosition(p.x + Math.sin(a) * along + Math.cos(a) * off, p.y + 0.1 + smooth(0, 1, t) * 0.7, p.z + Math.cos(a) * along - Math.sin(a) * off);
      this.foam.setMatrixAt(i, M);
    });
    this.foam.instanceMatrix.needsUpdate = true;
  }
}

const M = new THREE.Matrix4();
