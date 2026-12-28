import * as THREE from 'three';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { BOLT_SPEED, FREEZES_FOR, GIVES_WAY, ICE_DEPTH, ICE_TOP, iceField, SHELF_FROM, type IceFacts, type IceField } from '../../games/ice/field';
import { makeRng } from '../../sim/rng';
import type { Celebration } from '../celebration';
import { SEA_LEVEL } from '../terrain';
import type { GameView } from '.';

/** The frozen bay on screen: floes that turn from white to dark as they weaken, crack, and break into pieces. */

const FROST = ['#ffffff', '#cfeefc'].map((c) => new THREE.Color(c));
const SPRAY = ['#ffffff', '#8fd3ea'].map((c) => new THREE.Color(c));
/** Seconds that the ice takes to melt away once everybody has gone home. */
const MELTS_FOR = 2.2;
const SINKS_FOR = 5;
const RIPPLES = 160;
const RIPPLE_LASTS = 1.8;
/** Bursts a second at most, so that a thousand people falling in don't use up all the sparks. */
const BURSTS = 70;
/** Game time of something that isn't going to happen. */
const NEVER = 1e9;

export class IceView implements GameView {
  readonly object = new THREE.Group();
  private field: IceField | null = null;
  private facts: IceFacts | null = null;
  private ice: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
  private state = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  private uniforms = { state: { value: this.state }, time: { value: 0 } };
  /** Game time that each floe comes up, and that it breaks. */
  private comes = new Float64Array(0);
  private breaks = new Float64Array(0);
  private told = new Uint8Array(0);
  private meltsAt = Infinity;
  private budget = 0;
  private inWater = new Set<number>();
  private hanging = new Set<number>();
  private bolt: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; at: number; long: number; path: { x: number; z: number }[]; sprayed: number; fades: number } | null = null;
  private ripples: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private nextRipple = 0;

  constructor(private celebration: Celebration) {
    const g = new THREE.InstancedBufferGeometry();
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    g.index = flat.index;
    g.setAttribute('position', flat.getAttribute('position'));
    g.setAttribute('uv', flat.getAttribute('uv'));
    // x, z, when it began and how wide it gets.
    g.setAttribute('ring', new THREE.InstancedBufferAttribute(new Float32Array(RIPPLES * 4).fill(-1e6), 4));
    g.instanceCount = RIPPLES;
    this.ripples = new THREE.Mesh(g, rippleMaterial());
    this.ripples.frustumCulled = false;
    this.ripples.renderOrder = 1;
    this.object.add(this.ripples);
    // Never seen. As long as they are here, the shaders are kept for the next game.
    for (const material of [iceMaterial(this.uniforms), boltMaterial()]) {
      const mesh = new THREE.Mesh(flat, material);
      mesh.visible = false;
      this.object.add(mesh);
    }
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[]) {
    this.budget = Math.min(BURSTS / 4, this.budget + dt * BURSTS);
    const facts = game?.stage === 'gathering' ? null : ((game?.facts ?? null) as IceFacts | null);
    if (facts) {
      if (!this.facts || facts.seed !== this.facts.seed || facts.freezesAt !== this.facts.freezesAt) this.freeze(facts);
      this.facts = facts;
      for (const [i, at] of facts.breaks) this.breaks[i] = at;
    } else if (this.field && this.meltsAt === Infinity) this.meltsAt = time;
    this.object.visible = this.field !== null;
    if (!this.field) return;
    if (time - this.meltsAt > MELTS_FOR + SINKS_FOR) return this.clear();
    this.uniforms.time.value = time;
    this.ripples.material.uniforms.time.value = time;
    this.age(dt, time);
    this.split(dt, time, this.meltsAt < Infinity ? null : this.facts!.bolt);
    this.wet(time, people);
  }

  private burst(x: number, y: number, z: number, time: number, colors: THREE.Color[], size: number) {
    if (this.budget < 1) return;
    this.budget--;
    this.celebration.burst({ x, y, z }, time, colors[1], size, colors[0]);
  }

  // --- The floes ----------------------------------------------------------

  private freeze(facts: IceFacts) {
    this.clear();
    const field = (this.field = iceField(facts.seed, facts.players)), { floes } = field;
    const far = field.z + field.r - SHELF_FROM, random = makeRng(facts.seed + 1);
    this.comes = Float64Array.from(floes, (f) => facts.freezesAt + ((f.z - SHELF_FROM) / far) * (FREEZES_FOR - 0.6) + random() * 0.45);
    this.breaks = new Float64Array(floes.length).fill(Infinity);
    this.told = new Uint8Array(floes.length);
    this.state = new THREE.DataTexture(new Float32Array(floes.length * 4), floes.length, 1, THREE.RGBAFormat, THREE.FloatType);
    this.uniforms.state.value = this.state;
    this.ice = new THREE.Mesh(shape(field), iceMaterial(this.uniforms));
    this.ice.frustumCulled = false;
    this.ice.receiveShadow = true;
    this.object.add(this.ice);
  }

  private clear() {
    this.ice?.geometry.dispose();
    this.ice?.material.dispose();
    if (this.ice) this.object.remove(this.ice);
    this.state.dispose();
    this.endBolt();
    this.ice = this.field = this.facts = null;
    this.meltsAt = Infinity;
    this.inWater.clear();
    this.hanging.clear();
  }

  /** What the shader needs to know about each floe: how worn it is, how long ago it broke, and how far it has come up. */
  private age(dt: number, time: number) {
    const { field, facts, breaks, comes, told } = this, data = this.state.image.data as Float32Array;
    const { floes, count } = field!;
    const melting = this.meltsAt < Infinity;
    for (let i = 0; i < floes.length; i++) {
      const f = floes[i];
      if (breaks[i] === Infinity) {
        if (f.shelf && facts!.shelfGoesAt < NEVER) breaks[i] = facts!.shelfGoesAt + (Math.abs(f.x - field!.x) / field!.r) * 0.7 + (i % 7) * 0.05;
        else if (!f.shelf && facts!.health[i] === 'x') breaks[i] = -NEVER;
        else if (melting) breaks[i] = this.meltsAt + ((i * 0.618) % 1) * MELTS_FOR;
      }
      const at = breaks[i], up = Math.min(1, Math.max(0, (time - comes[i]) / 0.45));
      const health = at - time < (f.shelf ? 2.5 : GIVES_WAY) ? 0 : f.shelf ? 0.9 : facts!.health[i] === 'x' || at < Infinity ? 0.05 : (Number(facts!.health[i]) + 1) / 10;
      const k = i * 4;
      data[k] += (1 - health - data[k]) * Math.min(1, dt * 3);
      data[k + 1] = Math.max(-1, Math.min(99, time - at) / 1);
      if (at === Infinity) data[k + 1] = -1;
      else if (time < at) data[k + 1] = -Math.min(1, (at - time) / GIVES_WAY);
      data[k + 2] = up;
      if (up > 0 && told[i] === 0) {
        told[i] = 1;
        if (time - comes[i] < 0.5 && (count < 200 || i % 3 === 0)) this.burst(f.x, 0.1, f.z, time, FROST, 0.17);
      }
      if (told[i] === 1 && time > at - GIVES_WAY && at > 0) {
        told[i] = 2;
        if (time < at) this.burst(f.x, ICE_TOP + 0.1, f.z, time, FROST, 0.1);
      }
      if (told[i] === 2 && time >= at) {
        told[i] = 3;
        if (time - at < 0.5) {
          this.burst(f.x, -0.2, f.z, time, SPRAY, 0.26);
          this.ripple(f.x, f.z, time, 6);
        }
      }
    }
    this.state.needsUpdate = true;
  }

  // --- The bolt -----------------------------------------------------------

  private endBolt() {
    if (!this.bolt) return;
    this.bolt.mesh.geometry.dispose();
    this.bolt.mesh.material.dispose();
    this.object.remove(this.bolt.mesh);
    this.bolt = null;
  }

  /** A jagged crack that shoots across the ice. */
  private split(dt: number, time: number, bolt: IceFacts['bolt']) {
    if (bolt && this.bolt?.at !== bolt.at) {
      this.endBolt();
      const random = makeRng(Math.floor(bolt.at * 10));
      const dx = bolt.x1 - bolt.x0, dz = bolt.z1 - bolt.z0, long = Math.hypot(dx, dz) || 1, steps = Math.max(3, Math.round(long / 1.5));
      const path = Array.from({ length: steps + 1 }, (_, i) => {
        const off = i % steps ? (random() - 0.5) * 1.7 : 0;
        return { x: bolt.x0 + (dx * i) / steps - (dz / long) * off, z: bolt.z0 + (dz * i) / steps + (dx / long) * off };
      });
      const mesh = new THREE.Mesh(ribbon(path, long), boltMaterial());
      mesh.frustumCulled = false;
      this.object.add(mesh);
      this.bolt = { mesh, at: bolt.at, long, path, sprayed: 0, fades: 1 };
    }
    const b = this.bolt;
    if (!b) return;
    const { uniforms } = b.mesh.material;
    uniforms.time.value = time;
    uniforms.run.value = Math.max(0, time - b.at) * BOLT_SPEED;
    if (!bolt) b.fades -= dt / 1.5;
    uniforms.fade.value = Math.max(0, b.fades);
    const reached = Math.min(b.path.length - 1, Math.floor((uniforms.run.value / b.long) * b.path.length));
    for (; b.sprayed < reached; b.sprayed++) {
      const p = b.path[b.sprayed];
      this.celebration.burst({ x: p.x, y: ICE_TOP + 0.15, z: p.z }, time, FROST[1], 0.2, FROST[0]);
    }
    // Where the ice has gone, there is nothing left to be split.
    const there = b.mesh.geometry.getAttribute('there');
    b.path.forEach((p, i) => {
      const f = this.field!.at(p.x, p.z), on = f && this.breaks[f.i] > time ? 1 : 0;
      there.setX(i * 2, on);
      there.setX(i * 2 + 1, on);
    });
    there.needsUpdate = true;
    if (b.fades <= 0) this.endBolt();
  }

  // --- The water ----------------------------------------------------------

  private ripple(x: number, z: number, time: number, wide: number) {
    const ring = this.ripples.geometry.getAttribute('ring');
    ring.setXYZW(this.nextRipple, x, z, time, wide);
    this.nextRipple = (this.nextRipple + 1) % RIPPLES;
    ring.needsUpdate = true;
  }

  /** Splashes when people fall in, and rings round those who swim. */
  private wet(time: number, people: readonly Person[]) {
    for (const p of people) {
      const swims = p.pose === 'swim' && p.y < -0.8, hangs = p.pose === 'cling';
      if (hangs !== this.hanging.has(p.id)) {
        this.hanging[hangs ? 'add' : 'delete'](p.id);
        if (hangs) {
          this.burst(p.x, SEA_LEVEL + 0.2, p.z, time, SPRAY, 0.22);
          this.ripple(p.x, p.z, time, 3);
        }
      }
      if (!swims) { this.inWater.delete(p.id); continue; }
      if (!this.inWater.has(p.id)) {
        this.inWater.add(p.id);
        for (let k = 0; k < 2; k++) this.burst(p.x, SEA_LEVEL + 0.15 + k * 0.5, p.z, time, SPRAY, 0.3);
        this.ripple(p.x, p.z, time, 5);
      } else if (p.y > -2 && Math.floor(time * 1.1 + p.id * 0.37) !== Math.floor((time - 0.017) * 1.1 + p.id * 0.37)) this.ripple(p.x, p.z, time, 1.8);
    }
  }
}

/** Every floe as a ring of wedges, so that it can come apart. */
function shape({ floes }: IceField): THREE.BufferGeometry {
  const position: number[] = [], floe: number[] = [], piece: number[] = [], rim: number[] = [];
  const random = makeRng(11);
  for (const f of floes) {
    const n = f.corners.length;
    for (let k = 0; k < n; k++) {
      const a = f.corners[k], b = f.corners[(k + 1) % n];
      if (Math.hypot(a.x - b.x, a.z - b.z) < 0.02) continue;
      const mx = (a.x + b.x) / 3, mz = (a.z + b.z) / 3, chance = random();
      const corner = (p: { x: number; z: number }, y: number, edge: number) => {
        // Narrower below, like a real floe, which also hides the seams.
        const k = y < 0 ? 0.93 : 1;
        position.push(p.x * k, y, p.z * k);
        floe.push(f.x, f.z, f.i);
        piece.push(mx, mz, chance);
        rim.push(edge);
      };
      const O = { x: 0, z: 0 }, D = -ICE_DEPTH;
      const side = (p: typeof O, q: typeof O, ep: number, eq: number) => {
        corner(p, 0, ep); corner(p, D, ep); corner(q, 0, eq);
        corner(q, 0, eq); corner(p, D, ep); corner(q, D, eq);
      };
      // The corners may go round either way, so both sides are drawn.
      corner(O, 0, 0); corner(a, 0, 1); corner(b, 0, 1);
      side(a, b, 1, 1);
      // Where the wedges meet. Only to be seen once they have come apart, which their rim says by adding 2.
      side(O, a, 2, 3);
      side(b, O, 3, 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('floe', new THREE.Float32BufferAttribute(floe, 3));
  g.setAttribute('piece', new THREE.Float32BufferAttribute(piece, 3));
  g.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 1));
  // Flat shading works the normals out for itself.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

function iceMaterial(uniforms: { state: { value: THREE.Texture }; time: { value: number } }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.42, flatShading: true, side: THREE.DoubleSide, emissive: '#5fa8c8', emissiveIntensity: 0.07 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = /* glsl */ `
      uniform sampler2D state; uniform float time;
      attribute vec3 floe, piece; attribute float rim;
      varying vec2 vAt; varying float vWorn, vRim, vGoing, vSide, vFloe, vCrumb;
      ${sh.vertexShader}`.replace('#include <begin_vertex>', /* glsl */ `
      vec4 now = texelFetch(state, ivec2(int(floe.z + .5), 0), 0);
      float since = now.y, broken = step(0., since);
      vCrumb = broken * step(.72, piece.z);
      vec3 transformed = position;
      vAt = position.xz + floe.xy; vWorn = now.x; vRim = mod(rim, 2.); vSide = step(position.y, -.01); vFloe = floe.z;
      vGoing = clamp(1. + since, 0., 1.) * (1. - broken);
      // Comes up out of the water as it freezes.
      transformed.xz *= mix(.25, 1., now.z);
      transformed.y -= (1. - now.z) * 1.1;
      // Bobs a little, and shakes and sags once it is about to go.
      float lazy = sin(time * 1.1 + floe.z * 1.7);
      transformed.y += lazy * .014 - vGoing * .1 + vGoing * sin(time * 38. + floe.z) * .018;
      transformed.y += vGoing * dot(position.xz, vec2(sin(floe.z), cos(floe.z))) * .05 * sin(time * 9.);
      // Comes apart: every wedge drifts out, tips over and goes down.
      if (broken > .5) {
        vec2 out_ = normalize(piece.xy + .0001);
        vec3 p = position - vec3(piece.x, 0., piece.y);
        float crumb = step(.72, piece.z), k = min(1., since * 1.6);
        p *= mix(mix(1., .8, k), .34, crumb * k);
        // Crumbs lie flat on the water. The rest goes down on its side.
        float tip = mix(.35 + piece.z * .9, .1, crumb) * (1. - exp(-since * 1.4)) * (fract(piece.z * 17.) < .5 ? -1. : 1.);
        float along = dot(p.xz, out_);
        p.y = p.y * cos(tip) - along * sin(tip);
        p.xz += out_ * (along * (cos(tip) - 1.) + p.y * sin(tip) * .5);
        transformed = p + vec3(piece.x, 0., piece.y);
        transformed.xz += out_ * (.55 + piece.z * .6) * (1. - exp(-since * 1.1));
        float bob = sin(time * 1.6 + piece.z * 40.) * .07;
        // Most of it sinks. A few crumbs stay on the water.
        transformed.y += mix(bob * .6 - smoothstep(.5, 3.4, since + piece.z * .6) * 1.9 - .16 * k, -.3 * k + bob, crumb);
        if (since > 90. && crumb < .5) transformed = vec3(0., -9., 0.);
      }
      if (rim > 1.5 && broken < .5) transformed = vec3(0., -9., 0.);
      transformed += vec3(floe.x, ${ICE_TOP.toFixed(2)}, floe.y);`);
    sh.fragmentShader = /* glsl */ `
      uniform float time;
      varying vec2 vAt; varying float vWorn, vRim, vGoing, vSide, vFloe, vCrumb;
      vec2 dice2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float soft(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(dice2(i).x, dice2(i + vec2(1., 0.)).x, f.x), mix(dice2(i + vec2(0., 1.)).x, dice2(i + 1.).x, f.x), f.y);
      }
      /** Distance to the nearest line of a crazed pattern. */
      float craze(vec2 p) {
        vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y)); float d = length(g + dice2(i + g) - f);
          if (d < a) { b = a; a = d; } else b = min(b, d);
        }
        return b - a;
      }
      ${sh.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float worn = smoothstep(.2, 1., vWorn);
        float snow = smoothstep(.42, .6, soft(vAt * .8) * .65 + soft(vAt * 2.7) * .35 + .12 - worn * .45);
        // White is safe. The darker and bluer, the thinner.
        vec3 body = mix(vec3(.62, .83, .92), vec3(.13, .42, .58), worn);
        vec3 ice = mix(body, vec3(.93, .97, 1.), snow * .85);
        // Fine lines from far away would only flicker.
        float near = 1. - smoothstep(.05, .22, fwidth(vAt.x) + fwidth(vAt.y));
        vec2 bend = vec2(soft(vAt * 1.9), soft(vAt * 1.9 + 40.)) * .7;
        float big = craze(vAt * .55 + bend * .5 + vFloe), small = craze(vAt * 1.5 + bend);
        float width = .02 + worn * .075 + vGoing * .06;
        float lines = (1. - smoothstep(width * .5, width, big)) * smoothstep(.32, .5, vWorn);
        lines = max(lines, (1. - smoothstep(width * .5, width, small)) * smoothstep(.62, .8, vWorn));
        ice = mix(ice, vec3(.03, .15, .24), lines * mix(.35, .95, near) * (1. - vSide));
        ice = mix(ice, vec3(1.), smoothstep(.9, .97, vRim) * .55 * (1. - vSide) * (1. - worn * .6));
        ice = mix(ice, vec3(.36, .68, .8), vSide * .75);
        diffuseColor.rgb = mix(ice, vec3(.8, .92, .97), vCrumb * .8);`);
  };
  return m;
}

/** A flat band along a path. `at.x` is metres from its start and `at.y` runs across it. */
function ribbon(path: { x: number; z: number }[], long: number): THREE.BufferGeometry {
  const position: number[] = [], at: number[] = [], index: number[] = [];
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    for (const side of [-1, 1]) {
      position.push(p.x - ((b.z - a.z) / l) * side * 0.75, ICE_TOP + 0.045, p.z + ((b.x - a.x) / l) * side * 0.75);
      at.push((i / (path.length - 1)) * long, side);
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2));
  g.setAttribute('there', new THREE.Float32BufferAttribute(new Float32Array(path.length * 2), 1));
  g.setIndex(index);
  return g;
}

function boltMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, run: { value: 0 }, fade: { value: 1 } },
    vertexShader: 'attribute vec2 at; attribute float there; varying vec2 vAt; varying float vThere; void main() { vAt = at; vThere = there; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      uniform float time, run, fade; varying vec2 vAt; varying float vThere;
      void main() {
        float d = abs(vAt.y), open = smoothstep(0., 5., run - vAt.x);
        // First a hairline that creeps along and flickers, then the crack itself.
        float hair = step(d, .09) * step(run, vAt.x) * (.35 + .3 * sin(time * 30. + vAt.x));
        float gap = step(vAt.x, run) * step(d, .1 + .34 * open), edge = step(vAt.x, run) * step(d, .2 + .5 * open) * (1. - gap);
        vec3 color = mix(vec3(.02, .12, .2), vec3(1.), edge);
        float a = max(hair, max(gap * .95, edge * .8)) * fade * step(.5, vThere);
        if (a < .01) discard;
        gl_FragColor = vec4(color, a);
        #include <colorspace_fragment>
      }`,
  });
}

function rippleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float time; attribute vec4 ring; varying vec2 vAt; varying float vAge;
      void main() {
        vAge = (time - ring.z) / ${RIPPLE_LASTS.toFixed(1)}; vAt = uv * 2. - 1.;
        vec3 p = vec3(ring.x, ${(SEA_LEVEL + 0.13).toFixed(2)}, ring.y) + position * ring.w * (.25 + .75 * sqrt(clamp(vAge, 0., 1.)));
        gl_Position = vAge < 0. || vAge > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt; varying float vAge;
      void main() {
        float d = length(vAt), line = smoothstep(.62, .84, d) * smoothstep(1., .9, d) + .6 * smoothstep(.3, .42, d) * smoothstep(.56, .46, d);
        gl_FragColor = vec4(1., 1., 1., line * (1. - vAge) * .7);
        #include <colorspace_fragment>
      }`,
  });
}
