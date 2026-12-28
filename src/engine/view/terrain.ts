import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Island } from '../arena/island';
import type { Vec3 } from '../../shared';
import type { Climate } from '../scene';
import { Curve } from '../sim/curve';
import { groundHeight, islandNow, lerp, noise, placeIsland, smooth } from '../sim/land';
import { PLOTS } from '../sim/plots';
import { PIER, RAIL_Z, ROAD_END_X, ROAD_END_Z, ROAD_WIDTH, ROADS_X, ROADS_Z, SHORE_Z, type Track } from '../sim/world';

export { groundHeight, placeIsland };

/** Ground, roads, square, beach, railway track, hills and sea. Heights here are what people walk on: y = 0. */

export const SEA_LEVEL = -0.5;
export const ROAD = -0.02;
export const KERB = 0.012;
const CROSSINGS = [0, 24];

const C = (hex: string) => new THREE.Color(hex);
const GRASSES = [C('#7fb25f'), C('#93c06c'), C('#6fa557')];
/** How well snow stays on each kind of ground. Anything else in this file holds it like a pavement. */
const HOLDS: Record<string, number> = { grass: 1.35, sand: 1, '#73777d': 0.52, '#efe8d2': 0.45, '#978d7c': 1, '#63493a': 0.5, '#c5cace': 0.1, '#8b6f52': 0.6, '#b08d5f': 0.62 };
const HILL = C('#5f9358');
const FOREST_FLOOR = C('#57834a');
const ROCKS = [C('#8f8d88'), C('#a39c90'), C('#7b7d80')];
const SNOW_CAP = C('#f1f5f8');
const SAND = C('#ecd9a6');
const WET_SAND = C('#cdb684');

/** How much of the ground is grass, and how well snow stays on it. */
const lie = (sand: number, wet: number) => [1 - sand, lerp(HOLDS.grass, HOLDS.sand, sand) * (1 - wet)] as const;

function ground(): THREE.BufferGeometry {
  // Fine squares where people get to see it up close, coarse ones out in the hills.
  const steps = (...stretches: [to: number, step: number][]) => {
    const out = [stretches[0][0]];
    for (const [to, step] of stretches.slice(1)) while (out[out.length - 1] < to) out.push(Math.min(to, out[out.length - 1] + step));
    return out;
  };
  const xs = steps([-380, 0], [-188, 16], [-160, 7], [168, 4], [260, 7], [404, 16]);
  const zs = steps([-380, 0], [-316, 16], [-204, 7], [40, 4], [78, 1.5]);
  const positions: number[] = [];
  const colors: number[] = [];
  const lies: number[] = [];
  const color = new THREE.Color();
  /** Grass, dry sand or wet sand here. */
  const lieAt = (x: number, z: number) => lie(smooth(43, 46, z + noise(x * 5, 0) * 1.2), smooth(SHORE_Z - 2.2, SHORE_Z, z));
  let rock = 0;
  const { forest } = PLOTS;
  /** Colours the ground at one point, `steep` being how much it rises over a metre. */
  const paint = (x: number, z: number, steep: number) => {
    const n = noise(x * 2.1, z * 2.1);
    color.copy(GRASSES[0]).lerp(n > 0 ? GRASSES[1] : GRASSES[2], Math.abs(n));
    const h = groundHeight(x, z);
    color.lerp(HILL, smooth(2, 14, h));
    const wood = Math.hypot(Math.max(0, Math.abs(x - forest.x) - forest.w / 2), Math.max(0, Math.abs(z - forest.z) - forest.d / 2));
    color.lerp(FOREST_FLOOR, (1 - smooth(0, 26, wood + n * 6)) * 0.75);
    rock = z > 30 ? 0 : Math.max(smooth(0.62, 0.95, steep + n * 0.1), smooth(38, 56, h + n * 9));
    color.lerp(this_.copy(ROCKS[0]).lerp(n > 0 ? ROCKS[1] : ROCKS[2], Math.abs(noise(x * 7, z * 7))), rock);
    color.lerp(SNOW_CAP, smooth(56, 64, h + n * 9 - steep * 5));
    color.lerp(SAND, smooth(43, 46, z + noise(x * 5, 0) * 1.2));
    color.lerp(WET_SAND, smooth(SHORE_Z - 2.2, SHORE_Z, z));
  };
  const this_ = new THREE.Color();
  const heights = xs.map((x) => zs.map((z) => groundHeight(x, z)));
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
    const [x0, x1, z0, z1] = [xs[i - 1], xs[i], zs[j - 1], zs[j]];
    // Each corner by its place in the grid.
    const triangles = (i + j) % 2
      ? [[i - 1, j - 1, i - 1, j, i, j - 1], [i, j - 1, i - 1, j, i, j]]
      : [[i - 1, j - 1, i - 1, j, i, j], [i - 1, j - 1, i, j, i, j - 1]];
    const hs = [heights[i - 1][j - 1], heights[i][j - 1], heights[i - 1][j], heights[i][j]];
    const steep = Math.hypot((hs[1] + hs[3] - hs[0] - hs[2]) / 2 / (x1 - x0), (hs[2] + hs[3] - hs[0] - hs[1]) / 2 / (z1 - z0));
    for (const t of triangles) {
      // One colour per triangle gives the ground its cut-paper look.
      paint((xs[t[0]] + xs[t[2]] + xs[t[4]]) / 3, (zs[t[1]] + zs[t[3]] + zs[t[5]]) / 3, steep);
      for (let k = 0; k < 6; k += 2) {
        const x = xs[t[k]], z = zs[t[k + 1]];
        positions.push(x, heights[t[k]][t[k + 1]], z);
        colors.push(color.r, color.g, color.b);
        const [grass, holds] = lieAt(x, z);
        lies.push(grass * (1 - rock), holds * (1 - rock * 0.25));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('lie', new THREE.Float32BufferAttribute(lies, 2));
  g.computeVertexNormals();
  return g;
}

/** The arena island: rings of triangles from the middle out to below the water. */
function islandGround(island: Island): THREE.BufferGeometry {
  // Triangles are about as large on every island, so that nobody's feet sink into the hills.
  const inland = Math.round(island.r / 5.2);
  const RINGS = [...Array.from({ length: inland }, (_, i) => (i / inland) * 0.8), 0.8, 0.84, 0.88, 0.91, 0.95, 0.99, 1.04, 1.12, 1.25];
  const AROUND = Math.round(island.r * 0.85);
  const positions: number[] = [];
  const colors: number[] = [];
  const lies: number[] = [];
  const color = new THREE.Color();
  const point = (i: number, j: number) => {
    // Every other ring is turned by half a step, which makes neater triangles.
    const a = ((j + (i % 2) / 2) / AROUND) * Math.PI * 2, d = RINGS[i] * island.shoreAt(a);
    return [island.x + Math.sin(a) * d, island.z + Math.cos(a) * d] as const;
  };
  const triangle = (...corners: (readonly [number, number])[]) => {
    const x = (corners[0][0] + corners[1][0] + corners[2][0]) / 3, z = (corners[0][1] + corners[1][1] + corners[2][1]) / 3;
    const n = noise(x * 3.1, z * 3.1), k = Math.hypot(x - island.x, z - island.z) / island.shoreAt(Math.atan2(x - island.x, z - island.z));
    color.copy(GRASSES[0]).lerp(n > 0 ? GRASSES[1] : GRASSES[2], Math.abs(n));
    color.lerp(SAND, smooth(0.82, 0.88, k + n * 0.02));
    color.lerp(WET_SAND, smooth(0.95, 1, k));
    for (const [px, pz] of corners) {
      positions.push(px, island.heightAt(px, pz), pz);
      colors.push(color.r, color.g, color.b);
      lies.push(...lie(smooth(0.82, 0.88, k + n * 0.02), smooth(0.95, 1, k)));
    }
  };
  for (let i = 1; i < RINGS.length; i++) for (let j = 0; j < AROUND; j++) {
    const shift = i % 2 ? 0 : 1;
    const inner = point(i - 1, j), innerNext = point(i - 1, j + 1);
    const outer = point(i, j), outerNext = point(i, j + 1);
    if (shift) { triangle(inner, outer, outerNext); if (i > 1) triangle(inner, outerNext, innerNext); }
    else { triangle(outer, outerNext, innerNext); if (i > 1) triangle(inner, outer, innerNext); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('lie', new THREE.Float32BufferAttribute(lies, 2));
  g.computeVertexNormals();
  return g;
}

/** Collects flat-coloured boxes and joins them into one mesh. */
class Paint {
  private parts: THREE.BufferGeometry[] = [];

  private add(g: THREE.BufferGeometry, hex: string) {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.deleteAttribute('uv');
    const c = C(hex);
    const n = flat.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const lie = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) lie[i * 2 + 1] = HOLDS[hex] ?? 0.85;
    flat.setAttribute('lie', new THREE.BufferAttribute(lie, 2));
    this.parts.push(flat);
  }

  /** A box by its middle on the ground, its size, and the height of its top. */
  slab(x: number, z: number, w: number, d: number, top: number, hex: string, thickness = 0.3) {
    this.add(new THREE.BoxGeometry(w, thickness, d).translate(x, top - thickness / 2, z), hex);
  }

  /** A strip along a line, `width` wide. A ragged one looks trodden rather than built. */
  ribbon(points: readonly Vec3[], width: number, top: number, hex: string, ragged = 0) {
    const corners: number[] = [];
    const edge = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, half = width / 2;
      const [l1, l2] = [half + ragged * noise(p.x * 9, p.z * 9), half + ragged * noise(p.z * 9 + 40, p.x * 9)];
      const nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l;
      return [p.x + nx * l1, p.y + top, p.z + nz * l1, p.x - nx * l2, p.y + top, p.z - nz * l2];
    });
    for (let i = 1; i < edge.length; i++) {
      const [a, b] = [edge[i - 1], edge[i]];
      const [al, ar, bl, br] = [a.slice(0, 3), a.slice(3), b.slice(0, 3), b.slice(3)];
      corners.push(...al, ...ar, ...bl, ...ar, ...br, ...bl);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    g.computeVertexNormals();
    this.add(g, hex);
  }

  join() { return mergeGeometries(this.parts); }
}

const DIRT = '#b08d5f';

function trails(tracks: readonly Track[]): THREE.BufferGeometry {
  const p = new Paint();
  for (const { points, width } of tracks) p.ribbon(new Curve(points).points, width, 0.005, DIRT, width * 0.2);
  return p.join();
}

function streets(): THREE.BufferGeometry {
  const p = new Paint();
  const asphalt = '#73777d', pavement = '#c9c1ae', line = '#efe8d2';
  const half = ROAD_WIDTH / 2;
  const kerbWidth = 1.75;
  const x0 = -ROAD_END_X - 1, x1 = ROAD_END_X + 1;
  const roadEnd = (x: number) => (CROSSINGS.includes(x) ? ROAD_END_Z : ROADS_Z[ROADS_Z.length - 1] + half);

  // Road surfaces, then a pavement on every edge between two crossings.
  for (const z of ROADS_Z) p.slab(0, z, x1 - x0, ROAD_WIDTH, ROAD, asphalt);
  for (const x of ROADS_X) {
    const from = ROADS_Z[0] - half, to = roadEnd(x);
    p.slab(x, (from + to) / 2, ROAD_WIDTH, to - from, ROAD + 0.002, asphalt);
  }
  const stopsX = [x0, ...ROADS_X, x1], stopsZ = [...ROADS_Z];
  for (const z of ROADS_Z) for (let i = 1; i < stopsX.length; i++) for (const side of [-1, 1]) {
    const a = stopsX[i - 1] + (i === 1 ? 0 : half), b = stopsX[i] - (i === stopsX.length - 1 ? 0 : half);
    p.slab((a + b) / 2, z + side * (half + kerbWidth / 2), b - a, kerbWidth, KERB, pavement);
  }
  for (const x of ROADS_X) for (const side of [-1, 1]) {
    const px = x + side * (half + kerbWidth / 2);
    for (let i = 1; i < stopsZ.length; i++) {
      const a = stopsZ[i - 1] + half + kerbWidth, b = stopsZ[i] - half - kerbWidth;
      p.slab(px, (a + b) / 2, kerbWidth, b - a, KERB, pavement);
    }
    if (CROSSINGS.includes(x)) {
      p.slab(px, (26 + half + kerbWidth + RAIL_Z - 1.6) / 2, kerbWidth, RAIL_Z - 1.6 - 26 - half - kerbWidth, KERB, pavement);
      p.slab(px, (RAIL_Z + 1.6 + ROAD_END_Z) / 2, kerbWidth, ROAD_END_Z - RAIL_Z - 1.6, KERB, pavement);
    }
  }
  // Centre lines stop short of the crossings; zebra stripes sit on them.
  const clear = (v: number, stops: number[]) => stops.every((s) => Math.abs(v - s) > half + 2.6);
  for (const z of ROADS_Z) for (let x = x0 + 2; x < x1; x += 3.2) if (clear(x, ROADS_X)) p.slab(x, z, 1.5, 0.14, ROAD + 0.012, line, 0.02);
  for (const x of ROADS_X) for (let z = ROADS_Z[0] + 2; z < roadEnd(x); z += 3.2) if (clear(z, [...ROADS_Z, RAIL_Z])) p.slab(x, z, 0.14, 1.5, ROAD + 0.012, line, 0.02);
  for (const x of ROADS_X) for (const z of ROADS_Z) for (let k = -2; k <= 2; k++) {
    for (const side of [-1, 1]) {
      p.slab(x + side * (half + 0.95), z + k * 0.95, 1.5, 0.5, ROAD + 0.012, line, 0.02);
      if (z !== ROADS_Z[0] || side > 0) p.slab(x + k * 0.95, z + side * (half + 0.95), 0.5, 1.5, ROAD + 0.012, line, 0.02);
    }
  }
  return p.join();
}

function places(): THREE.BufferGeometry {
  const p = new Paint();
  // Town square: chequered paving up to the pavements.
  p.slab(12, 13, 15.5, 17.5, 0.1, '#ddd0ae');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 9; j++) if ((i + j) % 2) p.slab(5.2 + i * 1.94, 5.2 + j * 1.94, 1.94, 1.94, 0.108, '#cbbb93', 0.02);
  p.slab(12, 23, 5, 2.6, 0.06, '#ddd0ae');
  // Dojo yard: raked earth with a stone path.
  p.slab(36, 15.5, 19, 13, 0.05, '#d9c08e');
  for (let i = 0; i < 9; i++) p.slab(28 + i * 2, 15.5, 0.05, 12.6, 0.055, '#c4a873', 0.02);
  p.slab(36, 22.6, 2.6, 2.6, 0.06, '#b9b4a6');
  // Path to the platform, and boards over the rails at each crossing.
  p.slab(-12, 30, 2.6, 3.4, 0.02, '#c9c1ae');
  p.slab(0, RAIL_Z, 600, 3, 0.03, '#978d7c');
  for (let x = -298; x < 299; x += 1.15) p.slab(x, RAIL_Z, 0.36, 2.3, 0.09, '#63493a', 0.1);
  for (const side of [-0.72, 0.72]) p.slab(0, RAIL_Z + side, 600, 0.12, 0.2, '#c5cace', 0.12);
  for (const x of CROSSINGS) for (const z of [-1.25, 0, 1.25]) p.slab(x, RAIL_Z + z, 8.4, z ? 0.85 : 1.2, 0.17, '#8b6f52', 0.15);
  // A worn trail over the sand from the end of the street to the pier.
  for (let i = 0; i < 9; i++) p.slab(24 + i * 0.68, 43 + i * 0.36, 1.5, 0.3, -0.16 - Math.min(0.12, i * 0.03), '#b98f5f', 0.05);
  p.slab(PIER.x, 45.4, 4, 1.4, 0.12, '#8b6f52', 0.4);
  return p.join();
}

const SEA_VERTEX = /* glsl */ `
  uniform float time, swell;
  varying vec3 spot;
  varying float lift;
  #include <common>
  #include <fog_pars_vertex>
  float wave(vec2 p) {
    return sin(p.x * .22 + time * .9) * .09 + sin(p.y * .35 - time * 1.1 + p.x * .08) * .08 + sin((p.x + p.y) * .61 + time * 1.7) * .035;
  }
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    float calm = smoothstep(${SHORE_Z.toFixed(1)} - 1., ${SHORE_Z.toFixed(1)} + 9., world.z);
    lift = wave(world.xz) * mix(.35, 1. + swell * .8, calm);
    world.y += lift;
    spot = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const SEA_FRAGMENT = /* glsl */ `
  uniform float time, swell, grey;
  /** The middle of the arena island, and how large it is. */
  uniform vec3 isle;
  uniform vec3 light, shallow, deep, sky, sunColor, sunDirection;
  varying vec3 spot;
  varying float lift;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec3 normal = normalize(cross(dFdx(spot), dFdy(spot)));
    if (normal.y < 0.) normal = -normal;
    normal = normalize(normal + vec3(sin(spot.x * 1.7 + time * 1.3) * .05, 0., sin(spot.z * 2.1 - time * 1.1) * .05));
    vec3 toEye = normalize(cameraPosition - spot);
    float out_ = spot.z - ${SHORE_Z.toFixed(1)};
    vec2 off = spot.xz - isle.xy;
    float way = atan(off.x, off.y);
    // The same outline as shoreAt in src/engine/arena/island.ts.
    out_ = min(out_, length(off) - isle.z * (1. + .05 * sin(3. * way + 1.) + .035 * sin(5. * way)) * .97);
    vec3 color = mix(shallow, deep, smoothstep(0., 26., out_ + lift * 6.));
    color = mix(color, vec3(dot(color, vec3(.3, .5, .2))) * vec3(.82, .95, 1.), grey * .6) * light;
    float mirror = pow(1. - max(dot(normal, toEye), 0.), 4.);
    color = mix(color, sky, mirror * .65);
    // White horses in a strong wind.
    color = mix(color, vec3(.9, .94, .95) * light, smoothstep(.17, .3, lift) * swell * .6);
    float glint = pow(max(dot(reflect(-sunDirection, normal), toEye), 0.), 90.);
    color += sunColor * glint * .9 * (1. - grey * .8);
    // Foam runs up the sand in slow, uneven sweeps.
    float edge = out_ + sin(spot.x * .35 + time * .5) * .55 + sin(spot.x * .9 - time * .33) * .3 + sin(time * .7) * .5;
    float foam = smoothstep(1.1, .5, edge) + smoothstep(.35, .0, abs(edge - 2.6 - sin(spot.x * .2) * .6)) * .5;
    color = mix(color, vec3(.97, .98, .95) * light, clamp(foam, 0., 1.) * .75);
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export interface GroundUniforms {
  snow: { value: number };
  wet: { value: number };
  /** Fallen leaves. */
  litter: { value: number };
  /** Multiplies the colour of grass. */
  grass: { value: THREE.Color };
  /** What puddles mirror. */
  mirror: { value: THREE.Color };
}

export interface Terrain {
  object: THREE.Object3D;
  sea: THREE.ShaderMaterial;
  /** Puts another arena island in the sea. */
  settle(island: Island): void;
  ground: GroundUniforms;
}

/** The colour of grass through the year, as a multiple of its summer colour. */
const GRASS_YEAR: [year: number, color: THREE.Color][] = ([
  [0, [1.3, 1.02, 0.8]], [0.3, [1.02, 1.08, 0.85]], [1, [1, 1, 1]], [2.1, [1, 1, 1]], [2.6, [1.42, 1.02, 0.6]], [3, [1.4, 1, 0.72]], [4, [1.3, 1.02, 0.8]],
] as [number, [number, number, number]][]).map(([year, rgb]) => [year, new THREE.Color(...rgb)]);

export function dressGround({ ground, sea }: Terrain, { year, snowCover, wetness }: Climate) {
  const next = Math.max(1, GRASS_YEAR.findIndex(([at]) => at >= year));
  const [from, a] = GRASS_YEAR[next - 1], [to, b] = GRASS_YEAR[next];
  ground.grass.value.copy(a).lerp(b, (year - from) / (to - from));
  ground.snow.value = snowCover;
  ground.wet.value = wetness;
  ground.litter.value = Math.max(0, Math.min(1, (year - 2.15) / 0.5, (3.08 - year) / 0.08));
  ground.mirror.value.copy(sea.uniforms.sky.value);
}

/** Ordinary matt ground that takes snow, puddles and leaves. `lie` says how much of it is grass, and how well snow stays. */
function groundMaterial(uniforms: GroundUniforms) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = `attribute vec2 lie;\nvarying vec2 vLie;\nvarying vec3 vSpot;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLie = lie;\nvSpot = position;');
    sh.fragmentShader = /* glsl */ `
      uniform float snow, wet, litter;
      uniform vec3 grass, mirror;
      varying vec2 vLie;
      varying vec3 vSpot;
      float dice(vec2 p) { p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float cloudy(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y);
      }
      ${sh.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 place = vSpot.xz + 500.;
        float rough = cloudy(place * .55) * .65 + cloudy(place * 2.1) * .35;
        diffuseColor.rgb *= mix(vec3(1.), grass, vLie.x);
        if (litter > 0.) {
          // One leaf at most in every square of 40 cm. From afar they would only flicker, so they blend into the ground.
          vec2 cell = floor(place * 2.5), in_ = fract(place * 2.5) - .5;
          float one = dice(cell), sharp = clamp(1. - fwidth(place.x) * 9., 0., 1.);
          float leaf = step(one, .3 * litter * (.35 + vLie.x)) * smoothstep(.2, .15, length(in_ - (vec2(dice(cell + 7.), dice(cell + 13.)) - .5) * .6));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.62, .2, .05), vec3(.75, .42, .08), fract(one * 41.)), leaf * sharp * step(.1, vLie.y) * step(-.4, vSpot.y));
        }
        // Where people and cars go, it is trodden into thin grey slush without clear edges.
        float trodden = smoothstep(.8, .5, vLie.y);
        float white = smoothstep(.3 - trodden * .5, .58 + trodden * .35, snow * vLie.y + (rough - .5) * (.5 - trodden * .3)) * step(.01, snow) * (1. - trodden * .25);
        float puddle = smoothstep(.8, .84, cloudy(place * .8 + 90.) * .8 + cloudy(place * 2.3) * .2 + wet * .13 - vLie.x) * smoothstep(.2, .7, wet) * (1. - white) * step(.3, vLie.y);
        diffuseColor.rgb *= 1. - wet * .3 * step(.05, vLie.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .84, .93) * (.95 + rough * .08), white);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .45, wet * .7 * (1. - white));')
      .replace('#include <opaque_fragment>', /* glsl */ `
        float graze = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
        outgoingLight = mix(outgoingLight, mirror, puddle * (.2 + .6 * graze));
        #include <opaque_fragment>`);
  };
  return m;
}

export function makeTerrain(tracks: readonly Track[]): Terrain {
  const object = new THREE.Group();
  const uniforms: GroundUniforms = { snow: { value: 0 }, wet: { value: 0 }, litter: { value: 0 }, grass: { value: new THREE.Color(1, 1, 1) }, mirror: { value: new THREE.Color() } };
  const matte = groundMaterial(uniforms);
  for (const g of [ground(), streets(), places(), trails(tracks)]) {
    const m = new THREE.Mesh(g, matte);
    m.receiveShadow = true;
    object.add(m);
  }
  const sea = new THREE.ShaderMaterial({
    vertexShader: SEA_VERTEX,
    fragmentShader: SEA_FRAGMENT,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, swell: { value: 0 }, grey: { value: 0 }, isle: { value: new THREE.Vector3() }, light: { value: C('#ffffff') },
      shallow: { value: C('#6cc7c4') }, deep: { value: C('#2f86a8') }, sky: { value: C('#bfe3ee') },
      sunColor: { value: C('#fff1d2') }, sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    }]),
  });
  const isle = new THREE.Mesh(new THREE.BufferGeometry(), matte);
  isle.receiveShadow = true;
  object.add(isle);
  const settle = (next: Island) => {
    placeIsland(next);
    isle.geometry.dispose();
    isle.geometry = islandGround(next);
    sea.uniforms.isle.value.set(next.x, next.z, next.r);
  };
  settle(islandNow());
  // Fine waves from the town to past the island, and plain water beyond them out to the horizon.
  const north = SHORE_Z - 4;
  const water = (x: number, z: number, w: number, d: number, step: number, y = SEA_LEVEL) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d, Math.ceil(w / step), Math.ceil(d / step)).rotateX(-Math.PI / 2).translate(x, y, z), sea);
    m.frustumCulled = false;
    object.add(m);
  };
  water(0, north + 360, 640, 720, 4);
  for (const side of [-1, 1]) water(side * 768, north + 360, 900, 720, 20, SEA_LEVEL - 0.12);
  water(0, north + 1018, 2436, 600, 20, SEA_LEVEL - 0.12);
  return { object, sea, ground: uniforms, settle };
}
