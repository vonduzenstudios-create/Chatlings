import * as THREE from 'three';
import { byHill, FALL } from '../../sim/cheeseHill';
import { groundHeight, smooth } from '../../sim/land';
import { makeRng } from '../../sim/rng';

/** The milk on Cheese Mountain: it pours out of a great hole in the crags into a pool, and from there a brook runs off into another hole. */

/** The way it goes, in metres down the hill and to the right of its middle, and how wide it is there. */
const BROOK: [s: number, u: number, wide: number][] = [[FALL.s + 6, 25, 4], [FALL.s + 11, 24.8, 2.6], [147, 24.2, 2.4], [153, 22, 2.6], [159, 21.5, 2.4], [164, 22.5, 2.2]];
const ACROSS = 8;
/** The fall, seen from the side: metres to the right of the run's middle, metres above the pool, and how wide it is there. */
const POURS: [u: number, y: number, wide: number][] = [[37.5, 21.6, 6], [35.2, 21.4, 6.4], [33.4, 20.4, 6.8], [32, 17.4, 7.2], [31, 12.4, 7.8], [30.3, 6.4, 8.6], [29.8, -0.4, 9.6]];
/** The hole that it comes out of, in the same way. */
const SPOUT = { u: 35.6, y: 23.4, wide: 5.2, high: 4.4 };

/** A strip that hugs the ground on its way down, `over` metres above it. Its `uv` are metres across and along. */
function stream(way: typeof BROOK, step: number, over: number): THREE.BufferGeometry {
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

/** The sheet of milk that falls freely, `level` being the height of the pool. It bulges in the middle. */
function fall(level: number): THREE.BufferGeometry {
  const line = new THREE.CatmullRomCurve3(POURS.map(([u, y, wide]) => new THREE.Vector3(u, y, wide)), false, 'centripetal').getPoints(36);
  const positions: number[] = [], uvs: number[] = [], index: number[] = [];
  let run = 0;
  line.forEach((p, i) => {
    if (i) run += Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y);
    for (let k = 0; k <= ACROSS * 2; k++) {
      const side = k / (ACROSS * 2) - 0.5, thick = 1.5 * Math.sqrt(1 - 3.9 * side * side) + 0.22 * Math.sin(k * 2.4);
      const at = byHill(FALL.s + side * p.z, p.x - thick);
      positions.push(at.x, level + p.y + thick * 0.35 * (1 - i / 36), at.z);
      uvs.push(side * p.z, run);
      if (i && k) { const n = i * (ACROSS * 2 + 1) + k, up = n - ACROSS * 2 - 1; index.push(up - 1, n - 1, up, up, n - 1, n); }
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
  private lumps = (() => { const luck = makeRng(12); return Array.from({ length: 48 }, () => ({ side: luck() - 0.5, out: luck() ** 1.6, size: 0.3 + luck() ** 2 * 0.95, beat: luck() * 10 })); })();
  private foot: { x: number; y: number; z: number };

  constructor() {
    const { pool } = FALL, level = pool.y - 0.1;
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.object.add(mesh); };
    add(fall(level), this.flowing(11, 0.55));
    add(stream(BROOK, 0.8, 0.16), this.flowing(2.6, 1.3));
    const disc = new THREE.CircleGeometry(pool.r + 1, 40).rotateX(-Math.PI / 2);
    disc.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from(disc.getAttribute('position').array).filter((_, i) => i % 3 !== 1), 2));
    add(disc.translate(pool.x, level, pool.z), this.flowing(0, 1));
    // The hole that it pours out of, with a thick rim, and the one that it all runs into.
    const dark = new THREE.MeshStandardMaterial({ color: '#7d5418', roughness: 1 }), rind = new THREE.MeshStandardMaterial({ color: '#f0c052', roughness: 0.75 });
    const out = byHill(FALL.s, SPOUT.u), hole = (g: THREE.BufferGeometry) => g.scale(SPOUT.wide, SPOUT.high, 1).rotateY(out.heading - Math.PI / 2).translate(out.x, level + SPOUT.y, out.z);
    add(hole(new THREE.SphereGeometry(1, 28, 16)), dark);
    add(hole(new THREE.TorusGeometry(1.04, 0.13, 10, 36).scale(1, 1, 8)), rind);
    const end = byHill(165, 22.6);
    add(new THREE.SphereGeometry(2.3, 20, 12).scale(1, 0.12, 1).translate(end.x, groundHeight(end.x, end.z) + 0.02, end.z), dark);
    this.foot = { ...byHill(FALL.s, POURS[POURS.length - 1][0] - 1.4), y: level };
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
    const p = this.foot, a = byHill(FALL.s, 30).heading;
    this.lumps.forEach(({ side, out, size, beat }, i) => {
      const t = (time * (0.5 + size * 0.3) + beat) % 1, r = size * Math.sin(t * Math.PI) * 1.15, along = side * (FALL.wide + 1.6), off = out * 4 + t * 1.6 - 0.8;
      // `off` goes to the left of somebody who looks down the hill, towards the run.
      M.makeScale(r + 0.001, r * 0.8 + 0.001, r + 0.001).setPosition(p.x + Math.sin(a) * along + Math.cos(a) * off, p.y + 0.1 + smooth(0, 1, t) * 0.7, p.z + Math.cos(a) * along - Math.sin(a) * off);
      this.foam.setMatrixAt(i, M);
    });
    this.foam.instanceMatrix.needsUpdate = true;
  }
}

const M = new THREE.Matrix4();
