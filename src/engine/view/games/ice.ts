import * as THREE from 'three';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { BOLT_SPEED, CRACKS_FOR, GIVES_WAY, holeAt, ICE_DEPTH, ICE_TOP, iceField, type IceFacts, type IceField } from '../../games/ice/field';
import { CROWN, round, ROWS, STANDS } from '../../sim/crown';
import { makeRng } from '../../sim/rng';
import { arcSeats } from '../../sim/seats';
import type { Audience } from '../audience';
import type { Celebration } from '../celebration';
import type { GameView } from '.';

/**
 * The lake of the Frozen Crown on screen. All year it is one sheet of ice. For a game a hole opens in it, full of floes that turn
 * from white to dark as they weaken, crack, and break into pieces. Afterwards it freezes over again. Its stands are full by then.
 */

const WATER = CROWN.water;

const FROST = ['#ffffff', '#cfeefc'].map((c) => new THREE.Color(c));
const SPRAY = ['#ffffff', '#8fd3ea'].map((c) => new THREE.Color(c));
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
  private sheet: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** What is under it: dark water, and the wall of ice round the hole. */
  private under = new THREE.Group();
  private wall: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private hole = { value: 0 };
  private lights = { value: 0 };
  private aurora: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private stands: number[];
  private left = 0;
  private excited = 0;
  private budget = 0;
  private inWater = new Set<number>();
  private hanging = new Set<number>();
  private bolt: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; at: number; long: number; path: { x: number; z: number }[]; sprayed: number; fades: number } | null = null;
  private ripples: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private nextRipple = 0;

  constructor(private celebration: Celebration, private audience: Audience) {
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
    // Never seen. As long as they are here, the shaders are kept for the next game.
    for (const material of [iceMaterial(this.uniforms), boltMaterial()]) {
      const mesh = new THREE.Mesh(flat, material);
      mesh.visible = false;
      this.object.add(mesh);
    }
    this.sheet = new THREE.Mesh(disc(CROWN.lake, 26, 96), sheetMaterial(this.hole, this.lights));
    this.sheet.position.set(CROWN.x, ICE_TOP + 0.01, CROWN.z);
    this.sheet.receiveShadow = true;
    const water = new THREE.Mesh(disc(CROWN.lake, 1, 64), waterMaterial(this.uniforms.time, this.lights));
    water.position.set(CROWN.x, WATER, CROWN.z);
    water.receiveShadow = true;
    this.wall = new THREE.Mesh(rim(), wallMaterial(this.hole, this.lights));
    this.wall.position.set(CROWN.x, ICE_TOP, CROWN.z);
    this.wall.frustumCulled = false;
    this.under.add(water, this.wall, this.ripples);
    this.aurora = new THREE.Mesh(curtain(), auroraMaterial());
    this.object.add(this.sheet, this.under, this.aurora);
    this.stands = STANDS.map(({ from, to }, i) => audience.add(arcSeats({ x: CROWN.x, z: CROWN.z, r: ROWS.r + 0.45, y: CROWN.y + ROWS.y, rows: ROWS.rows, rise: ROWS.rise, deep: ROWS.deep, from, to, apart: 0.8 }), { full: 0.86, seed: 31 + i }));
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    this.budget = Math.min(BURSTS / 4, this.budget + dt * BURSTS);
    this.lights.value = night;
    this.uniforms.time.value = time;
    this.aurora.material.uniforms.time.value = time;
    this.aurora.material.uniforms.strength.value = Math.max(0, night - 0.6) / 0.4;
    this.aurora.visible = night > 0.6;
    this.crowd(dt, game);
    const facts = game?.stage === 'gathering' ? null : ((game?.facts ?? null) as IceFacts | null);
    if (facts) {
      if (!this.facts || facts.seed !== this.facts.seed || facts.cracksAt !== this.facts.cracksAt) this.open(facts);
      this.facts = facts;
      for (const [i, at] of facts.breaks) this.breaks[i] = at;
    } else if (this.field) this.clear();
    this.hole.value = this.field ? holeAt(this.facts!, this.field.hole, time) : 0;
    // Before the ring breaks up, the sheet reaches over it, and only the cracks show how far it goes.
    this.under.visible = this.hole.value > 0;
    if (!this.field) return;
    this.wall.scale.set(this.hole.value, 1, this.hole.value);
    this.ripples.material.uniforms.time.value = time;
    this.crackle(time);
    this.age(dt, time);
    this.split(dt, time, this.facts!.bolt);
    this.wet(time, people);
  }

  /** They come as soon as people can enter, and go wild whenever somebody falls in. */
  private crowd(dt: number, game: GameStatus | null) {
    this.excited = Math.max(0, this.excited - dt * 0.35);
    if (game) {
      if (game.stage === 'playing' && game.left < this.left) this.excited = Math.min(1.2, this.excited + 0.25 + (this.left - game.left) * 0.1);
      this.left = game.left;
    }
    const mood = !game ? 0.05 : game.stage === 'gathering' ? 0.2 : game.stage === 'won' ? 1 : Math.min(1, 0.25 + this.excited * 0.7 + (game.part === 'bolt' ? 0.4 : 0));
    for (const stand of this.stands) {
      this.audience.fill(stand, game ? 1 : 0);
      this.audience.cheer(stand, mood);
    }
  }

  private burst(x: number, y: number, z: number, time: number, colors: THREE.Color[], size: number) {
    if (this.budget < 1) return;
    this.budget--;
    this.celebration.burst({ x, y, z }, time, colors[1], size, colors[0]);
  }

  // --- The floes ----------------------------------------------------------

  private open(facts: IceFacts) {
    this.clear();
    const field = (this.field = iceField(facts.seed, facts.players)), { floes } = field;
    this.comes = Float64Array.from(floes, (f) => facts.cracksAt + (Math.hypot(f.x - field.x, f.z - field.z) / field.hole) * CRACKS_FOR);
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
    this.sprayed = 0;
    this.inWater.clear();
    this.hanging.clear();
  }

  /** Splinters fly where the edge of the hole is, as it opens and as it freezes over. */
  private sprayed = 0;
  private crackle(time: number) {
    const { cracksAt, closesAt } = this.facts!, r = this.hole.value;
    if (r < 0.5 || (time - cracksAt > CRACKS_FOR && time < closesAt) || time < this.sprayed) return;
    this.sprayed = time + 0.05;
    const a = Math.random() * Math.PI * 2, p = round(a, r, 0.12);
    this.burst(p.x, p.y, p.z, time, FROST, 0.16);
  }

  /** What the shader needs to know about each floe: how worn it is, how long ago it broke, and how far it has come up. */
  private age(dt: number, time: number) {
    const { field, facts, breaks, comes, told } = this, data = this.state.image.data as Float32Array;
    const { floes, count } = field!;
    for (let i = 0; i < floes.length; i++) {
      const f = floes[i];
      if (breaks[i] === Infinity) {
        if (f.shelf && facts!.shelfGoesAt < NEVER) breaks[i] = facts!.shelfGoesAt + ((i * 0.618) % 1) * 0.9;
        else if (!f.shelf && facts!.health[i] === 'x') breaks[i] = -NEVER;
      }
      const at = breaks[i], up = 1;
      const health = at - time < (f.shelf ? 2.5 : GIVES_WAY) ? 0 : f.shelf ? 0.9 : facts!.health[i] === 'x' || at < Infinity ? 0.05 : (Number(facts!.health[i]) + 1) / 10;
      const k = i * 4;
      data[k] += (1 - health - data[k]) * Math.min(1, dt * 3);
      data[k + 1] = Math.max(-1, Math.min(99, time - at) / 1);
      if (at === Infinity) data[k + 1] = -1;
      else if (time < at) data[k + 1] = -Math.min(1, (at - time) / GIVES_WAY);
      data[k + 2] = up;
      if (time > comes[i] && told[i] === 0) {
        told[i] = 1;
        if (time - comes[i] < 0.5 && (count < 200 || i % 3 === 0)) this.burst(f.x, ICE_TOP + 0.15, f.z, time, FROST, 0.17);
      }
      if (told[i] === 1 && time > at - GIVES_WAY && at > 0) {
        told[i] = 2;
        if (time < at) this.burst(f.x, ICE_TOP + 0.1, f.z, time, FROST, 0.1);
      }
      if (told[i] === 2 && time >= at) {
        told[i] = 3;
        if (time - at < 0.5) {
          this.burst(f.x, ICE_TOP - 0.1, f.z, time, SPRAY, 0.26);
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
      const swims = p.pose === 'swim' && p.y < ICE_TOP - 0.7, hangs = p.pose === 'cling';
      if (hangs !== this.hanging.has(p.id)) {
        this.hanging[hangs ? 'add' : 'delete'](p.id);
        if (hangs) {
          this.burst(p.x, WATER + 0.2, p.z, time, SPRAY, 0.22);
          this.ripple(p.x, p.z, time, 3);
        }
      }
      if (!swims) { this.inWater.delete(p.id); continue; }
      if (!this.inWater.has(p.id)) {
        this.inWater.add(p.id);
        for (let k = 0; k < 2; k++) this.burst(p.x, WATER + 0.15 + k * 0.5, p.z, time, SPRAY, 0.3);
        this.ripple(p.x, p.z, time, 5);
      } else if (p.y > ICE_TOP - 1.9 && Math.floor(time * 1.1 + p.id * 0.37) !== Math.floor((time - 0.017) * 1.1 + p.id * 0.37)) this.ripple(p.x, p.z, time, 1.8);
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
  // The same as what it was tried out on, or its shader would be made all over again in the middle of the game.
  g.computeVertexNormals();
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
        vec3 p = vec3(ring.x, ${(WATER + 0.13).toFixed(2)}, ring.y) + position * ring.w * (.25 + .75 * sqrt(clamp(vAge, 0., 1.)));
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

/** A flat round shape in rings, so that light and shadow fall on it evenly. */
function disc(r: number, rings: number, around: number): THREE.BufferGeometry {
  return new THREE.RingGeometry(0.01, r, around, rings).rotateX(-Math.PI / 2);
}

/** The wall of ice round the hole, one metre in radius and made larger for each game. */
function rim(): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(1, 1, 1.5, 180, 1, true).translate(0, -0.75, 0);
}

/** Where the edge of the hole is at some angle. The same for the sheet and the wall. */
const RAGGED = /* glsl */ `float ragged(vec2 way) { float a = atan(way.x, way.y); return .22 * sin(a * 31.) + .16 * sin(a * 53. + 2.) + .12 * sin(a * 17. + 1.); }`;
const NOISE = /* glsl */ `
  vec2 dice2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(dice2(i).x, dice2(i + vec2(1., 0.)).x, f.x), mix(dice2(i + vec2(0., 1.)).x, dice2(i + 1.).x, f.x), f.y);
  }`;

/** The frozen lake: clear blue ice, white cracks deep inside it, and snow blown over it in streaks. At night it is lit from below. */
function sheetMaterial(hole: { value: number }, night: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { hole, night });
    sh.vertexShader = `varying vec2 vAt;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
    sh.fragmentShader = /* glsl */ `
      uniform float hole, night; varying vec2 vAt; vec3 deepLight;
      ${NOISE} ${RAGGED}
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
        float far = length(vAt), gone = hole + ragged(vAt) * min(1., hole * .2);
        if (hole > 0. && far < gone) discard;
        float swirl = soft(vAt * .06) * 6.;
        float snow = smoothstep(.5, .72, soft(vec2(vAt.x * .05 + swirl * .2, vAt.y * .19 + swirl * .3)) * .6 + soft(vAt * .6) * .28 + soft(vAt * 2.4) * .14);
        snow = max(snow, smoothstep(57., 64.5, far + soft(vAt * .5) * 5.));
        float depth = soft(vAt * .11 + 9.);
        vec3 ice = mix(vec3(.07, .34, .55), vec3(.26, .6, .78), depth);
        vec2 bend = vec2(soft(vAt * .35), soft(vAt * .35 + 40.)) * 1.6;
        float close = 1. - smoothstep(.06, .4, fwidth(vAt.x) + fwidth(vAt.y));
        float big = 1. - smoothstep(.015, .05, craze(vAt * .075 + bend * .12)), small = 1. - smoothstep(.02, .06, craze(vAt * .32 + bend * .4));
        ice = mix(ice, vec3(.86, .96, 1.), max(big * .75, small * .4 * close));
        ice = mix(ice, vec3(.95, .975, 1.), snow * .92);
        // A white lip where it broke off, and rings of light round the middle that somebody has skated into it.
        ice = mix(ice, vec3(1.), hole > 0. ? 1. - smoothstep(.0, .5, far - gone) : 0.);
        diffuseColor.rgb = ice;
        deepLight = vec3(.05, .34, .78) * (1. - snow * .8) * (.35 + .65 * depth) * night * .8 + vec3(.3, .75, 1.) * big * night * .35 * (1. - snow);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += deepLight;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .9, snow);');
  };
  return m;
}

/** Dark blue water, darker towards the middle, with a slow swell that catches the light. */
function waterMaterial(time: { value: number }, night: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { time, night });
    sh.vertexShader = `varying vec2 vAt;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
    sh.fragmentShader = /* glsl */ `
      uniform float time, night; varying vec2 vAt;
      ${NOISE}
      ${sh.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float a = soft(vAt * .5 + time * .16), b = soft(vAt * 1.3 - time * .22 + 7.);
        float glint = smoothstep(.62, .78, a * .6 + b * .4);
        diffuseColor.rgb = mix(vec3(.012, .075, .19), vec3(.03, .2, .36), a) + vec3(.1, .22, .28) * glint * .5;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.01, .1, .28) * night * (.4 + a * .6);');
  };
  return m;
}

/** The side of the ice, seen across the water. It follows the ragged edge. */
function wallMaterial(hole: { value: number }, night: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { hole, night });
    sh.vertexShader = `uniform float hole; varying float vDown; ${RAGGED}\n${sh.vertexShader}`.replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      vDown = -position.y;
      transformed.xz *= 1. + ragged(position.xz) * min(1., hole * .2) / max(hole, .01);`);
    sh.fragmentShader = `uniform float night; varying float vDown;\n${sh.fragmentShader}`
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(.72, .9, .97), vec3(.1, .4, .62), smoothstep(.0, .6, vDown));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.08, .38, .75) * night * .5;');
  };
  return m;
}

/** A band of light in the sky, hung in folds over the palace. `uv.x` runs along it and `uv.y` up. */
function curtain(): THREE.BufferGeometry {
  const position: number[] = [], uv: number[] = [], index: number[] = [], N = 90;
  for (const [k, far, low, high, turn] of [[0, 150, 78, 74, 0], [1, 205, 96, 92, 0.35]]) {
    const first = position.length / 3;
    for (let i = 0; i <= N; i++) {
      const u = i / N, a = CROWN.palace + turn + (u - 0.5) * 2.5, d = far + 22 * Math.sin(u * 13 + k * 2) + 10 * Math.sin(u * 31), p = round(a, d);
      for (const v of [0, 1]) { position.push(p.x, CROWN.y + low + v * high + 14 * Math.sin(u * 7 + k), p.z); uv.push(u + k * 3, v); }
      if (i) { const n = first + i * 2; index.push(n - 2, n - 1, n, n, n - 1, n + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  // Without these, the shader that is made at the start would not be the one it needs.
  g.computeVertexNormals();
  return g;
}

function auroraMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, strength: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      uniform float time, strength; varying vec2 vUv;
      void main() {
        float u = fract(vUv.x), t = time * .12;
        float folds = .5 + .5 * sin(u * 34. + sin(u * 11. + t) * 3. + t * 2.);
        float rays = .6 + .4 * sin(u * 190. + sin(u * 23. - t * 3.) * 6.);
        float up = smoothstep(0., .1, vUv.y) * pow(1. - vUv.y, 1.7);
        float ends = smoothstep(0., .4, u) * smoothstep(1., .6, u);
        vec3 color = mix(vec3(.1, .95, .62), vec3(.32, .42, 1.), smoothstep(.12, .75, vUv.y + folds * .2));
        gl_FragColor = vec4(color * up * ends * rays * (.25 + .75 * folds) * strength * .42, 1.);
        #include <colorspace_fragment>
      }`,
  });
}
