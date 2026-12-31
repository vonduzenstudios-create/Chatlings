import * as THREE from 'three';
import { drawShore } from './water';
import type { BiomeId, Field } from '../../shared';
import { CELL, continentOf, CORNERS, type Continent, odd, SIDE } from '../explore/continents';
import type { ExploreStatus } from '../explore/expedition';
import { growthInSteps } from '../explore/growth';
import { SEA_LEVEL } from '../sea/charts';
import { noise, smooth } from '../sim/land';
import { gridGroundInSteps, type Ground } from './gridGround';
import { MADE } from './groundColors';
import { DRESS, type Dress } from './wildsGround';

/**
 * The new continent that explorers are on their way to: its ground, everything on it, and the mist over the regions where
 * nobody has been. Only one is ever drawn. It is made while the ship is still far out, a few milliseconds in each frame.
 */

/** Milliseconds of work in each frame. */
const WORK = 3;
/** Squares in one piece of ground, along each side. */
const PIECE = 47;

const C = (hex: string) => new THREE.Color(hex);
const SAND = C('#ecd9a6'), WET_SAND = C('#cdb684'), BLACK_SAND = C('#5d555a'), PINK_SAND = C('#d9c3e0'), MUD = C('#4f4a30'), LAVA = C('#e2521c'), GLINT = C('#9ff0ff'), SPORES = C('#9fe8c4'), SNOW = C('#f3f7fa');

function painter(land: Continent) {
  // Every continent has its own shade of everything, but snow is snow.
  const dress = Object.fromEntries(Object.entries(DRESS).map(([b, d]) => {
    const k = b === 'brrrlands' ? 0.25 : 1, dyed = (c: THREE.Color) => c.clone().offsetHSL(land.tint.turn * k, land.tint.much * k, 0);
    return [b, { ...d, ground: d.ground.map(dyed), layers: d.layers.map(dyed), glade: d.glade.map(dyed) }];
  })) as Record<BiomeId, Dress>;
  const color = new THREE.Color(), other = new THREE.Color();
  const shade = (to: THREE.Color, [a, b, c]: THREE.Color[], n: number) => to.copy(a).lerp(n > 0 ? b : c, Math.min(1, Math.abs(n) * 1.3));
  return (x: number, y: number, z: number, steep: number, rock: number): Ground => {
    const n = noise(x * 0.83 + z * 0.31, z * 1.07 - x * 0.23), slow = noise(x * 0.14 + 9, z * 0.13), off = land.off(x, z), { biome } = land.siteOf(x + n * 5, z + slow * 5);
    const { ground, layers, glade, lie } = dress[biome];
    let [grass, holds] = lie, stony = smooth(0.42, 0.78, steep + n * 0.08);
    const cliff = steep > 0.6 + n * 0.08;
    if (cliff) {
      const at = (slow + 1) * 2.4 + y / 9 + 40;
      color.copy(layers[Math.floor(at) % layers.length]).lerp(layers[(Math.floor(at) + 1) % layers.length], 0.25 + n * 0.25);
      grass = 0;
      holds *= 0.3;
    } else shade(color, ground, n * 0.7 + slow * 0.5);
    if (biome === 'hollow' && n > 0.78) color.lerp(GLINT, 0.5);
    if (biome === 'mumblewood' && !cliff && n > 0.8) color.lerp(SPORES, 0.6);
    if (biome === 'grumble' && !cliff && n > 0.84) color.lerp(LAVA, 0.55);
    if (y > 34 + n * 4 && steep < 1.7) color.lerp(SNOW, 0.85);
    // The open ground in the middle of a region.
    const site = land.siteOf(x, z), d = Math.hypot(x - site.x, z - site.z);
    if (d < 20) color.lerp(shade(other, glade, n + 0.3 * Math.sin(d * 1.1)), 1 - smooth(11, 18, d + n * 2));
    if (off < -40) { if (y < 0.4 && biome !== 'brrrlands') color.lerp(biome === 'sizzle' ? WET_SAND : MUD, smooth(0.4, -0.3, y) * 0.8); }
    else if (!cliff && rock < 6) {
      const beach = smooth(-34, -24, off + n * 3), sand = biome === 'grumble' ? BLACK_SAND : biome === 'hollow' ? PINK_SAND : SAND;
      if (biome !== 'brrrlands') { color.lerp(sand, beach); grass *= 1 - beach; }
      color.lerp(biome === 'grumble' ? layers[2] : WET_SAND, smooth(-10, -3, off));
      holds *= 1 - smooth(-10, 0, off);
    }
    return { color, grass, holds, stony, made: biome === 'sizzle' ? MADE.strata : biome === 'grumble' ? MADE.ash : MADE.crag };
  };
}

// --- Mist ---------------------------------------------------------------------

/** Metres from one puff to the next, how fast the mist rolls back from a place that somebody has reached, and how far it keeps from people. */
const APART = 19, ROLLS = 13, SHY = 23;
const MOST = 1400;

const MIST = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, light: { value: C('#ffffff') } }]),
  vertexShader: /* glsl */ `
    attribute vec4 puff;
    attribute float size;
    uniform float time;
    varying vec3 facing, eye;
    varying float own;
    #include <common>
    #include <fog_pars_vertex>
    void main() {
      float s = size * puff.w, slow = time * .16 + puff.x * .7;
      vec3 lump = position * (1. + .13 * sin(position.x * 5. + puff.x) * sin(position.z * 4. + puff.z) + .08 * sin(position.y * 7. + puff.z));
      vec3 at = puff.xyz + lump * vec3(s, s * .5, s) + vec3(sin(slow), .35 * sin(slow * 1.7), cos(slow * .8)) * 2.;
      facing = normalize(position * vec3(1., 2., 1.));
      own = fract(puff.x * .37 + puff.z * .71);
      vec4 mvPosition = viewMatrix * vec4(at, 1.);
      eye = cameraPosition - at;
      gl_Position = projectionMatrix * mvPosition;
      if (size < .1) gl_Position = vec4(2., 2., 2., 1.);
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 light;
    varying vec3 facing, eye;
    varying float own;
    #include <common>
    #include <fog_pars_fragment>
    void main() {
      vec3 n = normalize(facing);
      float across = abs(dot(n, normalize(eye)));
      vec3 color = mix(vec3(.62, .7, .84), vec3(.98, .985, 1.), smoothstep(-.35, .75, n.y)) * (.95 + .07 * own) * light;
      // No edges: it thins out to nothing, and nobody bumps into it with the lens.
      gl_FragColor = vec4(color, smoothstep(.02, .7, across) * .86 * smoothstep(2., 22., length(eye)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
});

interface Puff { x: number; z: number; site: number; /** Metres to the middle of its region. */ far: number; k: number }

class Mist {
  readonly object: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private puffs: Puff[] = [];
  private sizes = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1).setUsage(THREE.DynamicDrawUsage);
  private places = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);

  constructor() {
    const ball = new THREE.IcosahedronGeometry(1, 3), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', ball.getAttribute('position'));
    g.setAttribute('puff', this.places);
    g.setAttribute('size', this.sizes);
    g.instanceCount = 0;
    this.object = new THREE.Mesh(g, MIST());
    this.object.frustumCulled = false;
    this.object.renderOrder = 2;
  }

  lay(land: Continent) {
    this.puffs = [];
    const reach = land.shore.most;
    for (let j = 0, z = -reach; z < reach; z += APART * 0.87, j++) for (let x = -reach + (j % 2) * APART * 0.5; x < reach; x += APART) {
      const px = land.x + x + Math.sin(z * 1.7 + x) * 4, pz = land.z + z + Math.cos(x * 1.3 + z) * 4;
      // The peaks look out over it.
      if (land.off(px, pz) > -9 || land.heightAt(px, pz) > 26 || this.puffs.length >= MOST) continue;
      const site = land.siteOf(px, pz), i = this.puffs.length;
      this.puffs.push({ x: px, z: pz, site: site.id, far: Math.hypot(px - site.x, pz - site.z), k: 1 });
      this.places.setXYZW(i, px, Math.max(SEA_LEVEL, land.heightAt(px, pz)) + 3.5, pz, 14.5 + 5 * Math.abs(Math.sin(px * 3.1 + pz)));
    }
    this.places.needsUpdate = true;
    this.object.geometry.instanceCount = this.puffs.length;
  }

  update(dt: number, time: number, opened: ReadonlyMap<number, number>, people: readonly { x: number; z: number }[]) {
    this.object.material.uniforms.time.value = time;
    let moves = false;
    this.puffs.forEach((p, i) => {
      const at = opened.get(p.site), gone = at !== undefined && (time - at) * ROLLS > p.far;
      const goal = gone || people.some((o) => Math.abs(o.x - p.x) < SHY && Math.abs(o.z - p.z) < SHY && Math.hypot(o.x - p.x, o.z - p.z) < SHY) ? 0 : 1;
      if (p.k === goal && this.sizes.getX(i) === goal) return;
      // Long ago: nobody has to see it go.
      p.k = gone && time - at! > 60 ? 0 : goal > p.k ? Math.min(1, p.k + dt * 0.25) : Math.max(0, p.k - dt * 0.45);
      this.sizes.setX(i, p.k * p.k * (3 - 2 * p.k));
      moves = true;
    });
    if (moves) this.sizes.needsUpdate = true;
    this.object.visible = this.puffs.some((p) => p.k > 0);
  }
}

// --- All of it ------------------------------------------------------------------

export class NewLand {
  readonly object = new THREE.Group();
  private land: Continent | null = null;
  private work: Generator<void> | null = null;
  private ground: THREE.Mesh[] = [];
  private things: number[] = [];
  private mist = new Mist();

  constructor(private field: Field, private matte: THREE.Material, private sea: THREE.ShaderMaterial) {
    this.mist.object.material.uniforms.light = sea.uniforms.light;
    this.mist.object.visible = false;
    this.object.add(this.mist.object);
  }

  update(dt: number, time: number, { land }: ExploreStatus, people: readonly { x: number; z: number; visible: boolean }[]) {
    if (land && land.id !== this.land?.id) this.begin(continentOf(land.id));
    if (!this.land || !land) return;
    const until = performance.now() + WORK;
    while (this.work && performance.now() < until) if (this.work.next().done) this.work = null;
    const { x, z, r } = this.land, near = people.filter((p) => p.visible && Math.abs(p.x - x) < r * 1.5 && Math.abs(p.z - z) < r * 1.5);
    this.mist.update(dt, time, new Map(land.opened.map((o) => [o.site, o.at])), near);
  }

  private begin(land: Continent) {
    for (const m of this.ground) { m.geometry.dispose(); this.object.remove(m); }
    for (const handle of this.things) this.field.remove(handle);
    this.ground = [];
    this.things = [];
    this.land = land;
    this.sea.uniforms.island.value.set(land.x, land.z, land.shore.most);
    drawShore(this.sea, land.shore);
    this.work = this.make(land);
  }

  private *make(land: Continent): Generator<void> {
    for (let j = 0; j < CORNERS; j++, yield) for (let i = 0; i < CORNERS; i++) land.corner(i, j);
    this.mist.lay(land);
    yield;
    const pieces = yield* gridGroundInSteps({ SIDE, CORNERS, CELL, heights: land.heights, rocks: land.stones, cornerX: (i) => land.cornerX(i), cornerZ: (j) => land.cornerZ(j), odd }, PIECE, painter(land));
    for (const g of pieces) {
      const m = new THREE.Mesh(g, this.matte);
      m.receiveShadow = true;
      this.ground.push(m);
      this.object.add(m);
      yield;
    }
    const { placements } = yield* growthInSteps(land.id);
    for (const p of placements) { this.things.push(this.field.add(p.model, p)); yield; }
  }
}
