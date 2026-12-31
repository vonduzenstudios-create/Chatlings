import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLAND, ISLAND_SHORE } from '../arena/island';
import { ROYALE, ROYALE_SHORE } from '../arena/royale/land';
import { FAR_SHORE, FARHAVEN, SEA_LEVEL } from '../sea/charts';
import { sheet } from '../sim/atlas';
import { CELL, CHART, DISTANCES } from '../sim/coast';
import { CANYON } from '../canyon/land';
import { WILDS, WILDS_SHORE } from '../wilds/land';
import { freshWater } from '../sim/country';
import { ISLE } from '../sim/isle';
import { SHORE_STEPS, type Shore } from '../sim/shores';

/**
 * The sea. The swell is in the shape of its surface, ripples and foam come from one small picture that repeats,
 * and near a beach the sand shows through. Whatever floats in it, or stands in it, gets foam round it: see `Afloat`.
 */

/** How many things can have foam round them at once. */
export const MOST_AFLOAT = 24;

const RED = sheet('canyon');

const PIXELS = 256;
let picture: THREE.DataTexture | null = null;

/** Red and green: how ripples slope. Blue: the bubbly net that foam forms. Alpha: soft clouds. It repeats without a seam. */
export function seaPicture(): THREE.DataTexture {
  if (picture) return picture;
  const n = PIXELS, height = new Float32Array(n * n), data = new Uint8Array(n * n * 4);
  let seed = 11;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296; };
  // Ripples in all directions, but more of them along the wind. Whole numbers of waves, so that they repeat.
  const ripples = Array.from({ length: 22 }, () => {
    const along = Math.round((random() - 0.5) * 14), across = 1 + Math.round(random() * 11);
    return { along, across, high: 1 / Math.hypot(along, across), from: random() * Math.PI * 2 };
  });
  const clouds = Array.from({ length: 9 }, () => ({ along: Math.round((random() - 0.5) * 6), across: Math.round((random() - 0.5) * 6), from: random() * Math.PI * 2 }));
  // One bubble in every cell of a grid.
  const cells = 9, bubbles = Array.from({ length: cells * cells }, () => [random(), random()]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n, k = j * n + i;
    let h = 0, c = 0;
    for (const r of ripples) h += (1 - Math.abs(Math.sin((r.along * u + r.across * v) * Math.PI + r.from))) * r.high;
    for (const w of clouds) c += Math.sin((w.along * u + w.across * v) * Math.PI * 2 + w.from);
    height[k] = h;
    const x = u * cells + 0.35 * Math.sin(v * Math.PI * 6), y = v * cells + 0.35 * Math.sin(u * Math.PI * 6);
    let near = 9, next = 9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const cx = Math.floor(x) + a, cy = Math.floor(y) + b, [px, py] = bubbles[((cy % cells + cells) % cells) * cells + ((cx % cells + cells) % cells)];
      const d = Math.hypot(cx + px - x, cy + py - y);
      if (d < near) { next = near; near = d; } else if (d < next) next = d;
    }
    data[k * 4 + 2] = 255 * Math.max(0, 1 - (next - near) * 1.5);
    data[k * 4 + 3] = 255 * Math.min(1, Math.max(0, 0.5 + c / 9));
  }
  const at = (i: number, j: number) => height[((j + n) % n) * n + ((i + n) % n)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (j * n + i) * 4;
    data[k] = 127.5 + 127.5 * Math.min(1, Math.max(-1, (at(i + 1, j) - at(i - 1, j)) * 4));
    data[k + 1] = 127.5 + 127.5 * Math.min(1, Math.max(-1, (at(i, j + 1) - at(i, j - 1)) * 4));
  }
  picture = new THREE.DataTexture(data, n, n);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.needsUpdate = true;
  return picture;
}

const g = (n: number) => n.toFixed(1);
/** Up to this many metres from whoever looks at it, the sea has small squares, for the swell. */
const FINE = 200;
/** How far out the ground dips under the water: a little beyond the line that people keep to. */
const DIPS = 2.1;

/** How far each point of the sea is from the mainland, for the shaders. */
function coastPicture(): THREE.DataTexture {
  const t = new THREE.DataTexture(Uint16Array.from(DISTANCES, (d) => THREE.DataUtils.toHalfFloat(d)), CHART.w, CHART.d, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const FRESH = freshWater();
function freshPicture(): THREE.DataTexture {
  const t = new THREE.DataTexture(Uint8Array.from(FRESH.share, (v) => v * 255), FRESH.w, FRESH.d, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
/** The islands whose outlines the shader knows, in this order. */
const SHORES = [ISLAND_SHORE, ROYALE_SHORE, WILDS_SHORE, FAR_SHORE, ISLAND_SHORE];
/** The last row is for the new continent that is in sight. */
const NEW = SHORES.length - 1;
export function drawShore(sea: THREE.ShaderMaterial, { table }: Shore) {
  const t = sea.uniforms.shores.value as THREE.DataTexture;
  (t.image.data as unknown as Uint16Array).set(Uint16Array.from(table, (v) => THREE.DataUtils.toHalfFloat(v)), NEW * SHORE_STEPS * 2);
  t.needsUpdate = true;
}
function shoresPicture(): THREE.DataTexture {
  const t = new THREE.DataTexture(Uint16Array.from(SHORES.flatMap((s) => [...s.table]), (v) => THREE.DataUtils.toHalfFloat(v)), SHORE_STEPS, SHORES.length, THREE.RGFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
const OFF_COAST = /* glsl */ `
  uniform sampler2D coast;
  float offCoast(vec2 p) { return textureLod(coast, ((p - vec2(${g(CHART.x0)}, ${g(CHART.z0)})) / ${g(CELL)} + .5) / vec2(${g(CHART.w)}, ${g(CHART.d)}), 0.).r - ${g(DIPS)}; }`;
/** The swell, in the shape of the surface and in its colours alike. */
const WAVE = /* glsl */ `
  float wave(vec2 p) {
    return sin(p.x * .22 + time * .9) * .09 + sin(p.y * .35 - time * 1.1 + p.x * .08) * .08 + sin((p.x + p.y) * .61 + time * 1.7) * .035;
  }`;

const VERTEX = /* glsl */ `
  uniform float time, swell;
  varying vec3 spot;
  varying float rough;
  #include <common>
  #include <fog_pars_vertex>
  ${OFF_COAST}
  ${WAVE}
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    rough = mix(.35, 1. + swell * .8, smoothstep(-3., 7., offCoast(world.xz)));
    // Further off it is flat, because its squares are too large there, and nobody can tell.
    world.y += wave(world.xz) * rough * smoothstep(${g(FINE)}, ${g(FINE * 0.7)}, length(position.xz));
    spot = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FRAGMENT = /* glsl */ `
  uniform float time, swell, grey;
  /** The middle of the arena island, and how large it is. */
  uniform vec3 isle;
  /** The new continent: its middle and how far it reaches. Far away as long as there is none. Its outline is the last row of shores. */
  uniform vec3 island;
  uniform vec3 light, shallow, deep, sky, zenith, sunColor, sunDirection;
  uniform sampler2D ripples, shores, fresh;
  /** What floats: where, and the cosine and sine of its heading. Then half its length, half its width, its speed, and how much foam it makes. */
  uniform vec4 afloat[${MOST_AFLOAT}], hulls[${MOST_AFLOAT}];
  uniform int floating;
  varying vec3 spot;
  varying float rough;
  #include <common>
  #include <fog_pars_fragment>
  ${OFF_COAST}
  ${WAVE}

  /** How far out from an island. The tables of sim/shores.ts are the rows of a picture. */
  float offIsland(vec2 middle, float most, float row, float further) {
    vec2 off = spot.xz - middle;
    float d = length(off);
    // Out at sea the outline doesn't matter.
    if (d > most + 50.) return d - most;
    vec2 shore = textureLod(shores, vec2(atan(off.x, off.y) / 6.2831853 + ${(0.5 / SHORE_STEPS).toFixed(7)}, (row + .5) / ${g(SHORES.length)}), 0.).rg;
    return (d - shore.r - further) * shore.g;
  }

  /** Foam round one thing in the water, and behind it if it moves. */
  float foamOf(vec4 at, vec4 hull) {
    vec2 off = spot.xz - at.xy;
    float reach = hull.x + 3. + abs(hull.z) * 9.;
    if (dot(off, off) > reach * reach) return 0.;
    float side = abs(off.x * at.z - off.y * at.w), ahead = (off.x * at.w + off.y * at.z) * (hull.z < 0. ? -1. : 1.);
    float v = abs(hull.z), slim = min(hull.x, hull.y);
    float beside = (length(vec2(side / hull.y, ahead / hull.x)) - 1.) * slim;
    float foam = exp(-max(beside, 0.) / (.35 + .07 * slim)) * (.62 + min(.3, v * .05));
    if (v > .6) {
      float behind = -ahead - hull.x * .8, wide = hull.y * .85 + max(0., behind) * .05;
      foam = max(foam, smoothstep(-1., 1., behind) * smoothstep(wide + .6, wide * .5, side) * exp(-max(behind, 0.) / (v * 2.6)) * .8);
      // The two waves that spread from the bow.
      float past = hull.x * .9 - ahead, arm = side - hull.y * .35 - past * .27;
      foam = max(foam, step(0., past) * exp(-abs(arm) / (.3 + past * .02)) * exp(-past / (v * 3.6)) * .72);
    }
    return foam * hull.w;
  }

  void main() {
    float far = distance(cameraPosition, spot);
    // How the swell slopes, from the same sum as its height. From high up, nothing may show how regular it is.
    vec2 p = spot.xz;
    float lift = wave(p) * rough;
    float level = smoothstep(420., 130., far), a = cos(p.x * .22 + time * .9) * .0198, b = cos(p.y * .35 - time * 1.1 + p.x * .08), c = cos((p.x + p.y) * .61 + time * 1.7) * .0214;
    vec2 slope = vec2(a + b * .0064 + c, b * .028 + c) * rough * mix(.3, 1., level);
    // Three layers of ripples that drift across each other.
    vec4 big = texture2D(ripples, p / 23. + vec2(.011, -.016) * time), mid = texture2D(ripples, p.yx / 8.3 + vec2(-.03, .021) * time), small = texture2D(ripples, p / 2.9 + vec2(.05, .064) * time);
    float choppy = (.8 + swell * .8) * mix(.25, 1., level);
    slope += ((big.rg - .5) * .34 + (mid.gr - .5) * .26 + (small.rg - .5) * .2) * choppy;
    vec3 normal = normalize(vec3(-slope.x, 1., -slope.y));
    vec3 toEye = normalize(cameraPosition - spot);

    float out_ = offCoast(p), coastal = out_;
    // Rivers and lakes have no surf, and no swell to speak of.
    float inner = textureLod(fresh, ((p - vec2(${g(FRESH.x0)}, ${g(FRESH.z0)})) / ${g(FRESH.cell)} + .5) / vec2(${g(FRESH.w)}, ${g(FRESH.d)}), 0.).r;
    out_ = min(out_, offIsland(isle.xy, isle.z, 0., 4.));
    // Pools further inland are still water without any surf.
    float inland = offIsland(vec2(${g(ROYALE.x)}, ${g(ROYALE.z)}), ${g(ROYALE_SHORE.most)}, 1., 5.);
    float still = step(inland, -25.);
    out_ = min(out_, mix(inland, 5., still));
    inland = offIsland(vec2(${g(WILDS.x)}, ${g(WILDS.z)}), ${g(WILDS_SHORE.most)}, 2., 4.);
    still = max(still, step(inland, -25.));
    out_ = min(out_, inland < -25. ? 5. : inland);
    inland = offIsland(island.xy, island.z, ${g(NEW)}, 0.);
    still = max(still, step(inland, -30.));
    out_ = min(out_, inland < -30. ? 5. : inland);
    // The river in the canyon, which winds as in bendAt(), and runs out into the waves at both ends.
    if (p.x > ${g(CANYON.x0)} && p.x < ${g(CANYON.x1)} && p.y > ${g(RED.z(-446))} && p.y < ${g(RED.z(64))}) {
      float z = p.y - ${g(CANYON.z)}, bend = 30. * sin((z - 90.) * .017) * smoothstep(95., 170., z) + 34. * sin((z + 60.) * .015) * smoothstep(60., 150., -z);
      if (abs(p.x - ${g(CANYON.x)} - bend) < 24.) { still = max(still, smoothstep(${g(RED.z(-428))}, ${g(RED.z(-404))}, p.y) * smoothstep(${g(RED.z(52))}, ${g(RED.z(34))}, p.y)); out_ = max(out_, 4.); }
    }
    out_ = min(out_, offIsland(vec2(${g(FARHAVEN.x)}, ${g(FARHAVEN.z)}), ${g(FAR_SHORE.most)}, 3., 0.));
    out_ = min(out_, distance(p, vec2(${g(ISLE.x)}, ${g(ISLE.z)})) - ${g(ISLE.r)});

    // Large, slow patches, so that it isn't one flat colour from high up.
    float patches = (texture2D(ripples, p / 523. + time * .0004).a + texture2D(ripples, mat2(.8, .6, -.6, .8) * p / 1290.).a) * .5 - .5;
    // A pool in a wood is dark and green.
    float river = out_ == coastal ? inner : 0.;
    float depth = still > .5 ? .5 : smoothstep(0., mix(30., 17., river), out_ + lift * 6. * level + patches * 14.);
    vec3 color = mix(shallow, deep, depth) * (1. + patches * .16);
    color = mix(color, vec3(.05, .19, .15), still * .55);
    color = mix(color, mix(vec3(.13, .42, .43), vec3(.035, .21, .29), depth), river * .75);
    still = max(still, river);
    // Light shines through the tops of the waves.
    color = mix(color, shallow, clamp(((lift * 1.7 + (big.a - .5) * .5) * smoothstep(260., 70., far) + dot(slope, toEye.xz) * .9) * .55, 0., .4) * depth);
    // Sunlight dances on the sand, in a net of bright lines.
    // What is only near a beach, or only where foam is, is only worked out there.
    vec2 dx = dFdx(p), dy = dFdy(p);
    if (out_ < 16. && far < 60.) {
      float net = min(textureGrad(ripples, p / 5.1 + vec2(.02, .013) * time, dx / 5.1, dy / 5.1).b, textureGrad(ripples, p.yx / 4.3 - vec2(.017, .022) * time, dx.yx / 4.3, dy.yx / 4.3).b);
      color += shallow * smoothstep(.3, .95, net) * smoothstep(16., 2., out_) * smoothstep(60., 15., far) * (1. - grey) * (.45 - .36 * still);
    }
    color *= .9 + .55 * (dot(normal, sunDirection) - sunDirection.y) + .1;
    color = mix(color, vec3(dot(color, vec3(.3, .5, .2))) * vec3(.82, .95, 1.), grey * .6) * light;

    vec3 bounced = reflect(-toEye, normal);
    float mirror = .02 + .98 * pow(1. - max(dot(normal, toEye), 0.), 4.);
    color = mix(color, mix(sky, zenith, clamp(bounced.y * 1.3, 0., .8)), mirror * .7);
    float sparkle = max(dot(bounced, sunDirection), 0.);
    color += sunColor * (pow(sparkle, 260.) * 1.6 + pow(sparkle, 40.) * .1) * (1. - grey * .85);

    // --- Foam: "much" is how much of the surface it covers here ---
    float uneven = texture2D(ripples, p / 47.).a - .5, surf = 1. - still;
    // It runs up the sand in slow, uneven sweeps,
    float edge = out_ + uneven * 3. + sin(time * .7 + uneven * 9.) * .7;
    float much = smoothstep(1.7, .1, edge) * smoothstep(-5., -2., edge) * .95 * surf;
    // and small breakers come in behind each other, sharp in front and torn behind.
    float roll = fract((out_ + time * .62) / 6.5 + uneven * 1.1);
    much = max(much, exp(-roll * 7.) * smoothstep(.0, .035, roll) * smoothstep(12.5, 3., out_ + uneven * 6.) * .78 * surf);
    // White horses in a strong wind.
    much = max(much, smoothstep(.1, .3, lift + (mid.a - .5) * .16) * smoothstep(.15, .8, swell) * .8 * depth);
    for (int i = 0; i < ${MOST_AFLOAT}; i++) {
      if (i >= floating) break;
      much = max(much, foamOf(afloat[i], hulls[i]));
    }
    float foam = 0.;
    if (much > .02) {
      float bubbles = .5;
      // From afar the net is too fine to see. All that is left is how much of it there is.
      if (far < 160.) bubbles = mix(textureGrad(ripples, p / 6.7 + slope * .12 + vec2(.006, -.008) * time, dx / 6.7, dy / 6.7).b * .62 + textureGrad(ripples, p.yx / 2.3 - slope * .1, dx.yx / 2.3, dy.yx / 2.3).b * .38, .5, smoothstep(50., 160., far));
      foam = smoothstep(1. - much, 1.28 - much * .9, bubbles + much * .22) * smoothstep(.02, .2, much);
      color = mix(color, vec3(.97, .985, .97) * light * (.93 + .5 * (normal.z + normal.x) * .3), foam * .9);
    }

    // Near a beach the sand shows through.
    float clear = mix(smoothstep(-.5, 9., out_), 1., smoothstep(60., 200., far) * .6);
    gl_FragColor = vec4(color, max(max(.3 + .7 * clear, foam), mirror));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

const C = (hex: string) => new THREE.Color(hex);

export function seaMaterial(): THREE.ShaderMaterial {
  const none = () => Array.from({ length: MOST_AFLOAT }, () => new THREE.Vector4());
  const sea = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
    transparent: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, swell: { value: 0 }, grey: { value: 0 }, isle: { value: new THREE.Vector3(ISLAND.x, ISLAND.z, ISLAND_SHORE.most) }, island: { value: new THREE.Vector3(0, 9e5, 1) }, light: { value: C('#ffffff') },
      shallow: { value: C('#6cc7c4') }, deep: { value: C('#2f86a8') }, sky: { value: C('#bfe3ee') }, zenith: { value: C('#7fb8e0') },
      sunColor: { value: C('#fff1d2') }, sunDirection: { value: new THREE.Vector3(0, 1, 0) }, floating: { value: 0 },
    }]),
  });
  sea.uniforms.ripples = { value: seaPicture() };
  sea.uniforms.coast = { value: coastPicture() };
  sea.uniforms.fresh = { value: freshPicture() };
  sea.uniforms.shores = { value: shoresPicture() };
  sea.uniforms.afloat = { value: none() };
  sea.uniforms.hulls = { value: none() };
  return sea;
}

/** The sea around whoever looks at it: larger and larger squares up to the horizon. */
const SQUARES: [size: number, to: number][] = [[4, FINE], [20, 800], [200, 3000], [1000, 11000]];

/** One sheet of water that comes along with every camera, so it has no end. */
export function seaSheet(material: THREE.ShaderMaterial): { object: THREE.Mesh; follow(camera: THREE.Camera): void } {
  const at: number[] = [];
  SQUARES.forEach(([size, to], i) => {
    const hole = i ? SQUARES[i - 1][1] : 0;
    for (let x = -to; x < to; x += size) for (let z = -to; z < to; z += size) {
      if (x >= -hole && x < hole && z >= -hole && z < hole) continue;
      at.push(x, 0, z, x, 0, z + size, x + size, 0, z, x + size, 0, z, x, 0, z + size, x + size, 0, z + size);
    }
  });
  const object = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), material);
  object.position.y = SEA_LEVEL;
  object.frustumCulled = false;
  // Under everything else that can be seen through.
  object.renderOrder = -1;
  return {
    object,
    // In steps of whole squares, or the swell would crawl.
    follow({ position: { x, z } }) {
      object.position.set(Math.round(x / 20) * 20, SEA_LEVEL, Math.round(z / 20) * 20);
      object.updateMatrixWorld();
    },
  };
}

interface Floating { x: number; z: number; yaw: number; long: number; wide: number; speed: number; foam: number; far: number }

/** The water in the basins of the fountains, in the light of the sea: `r` metres wide from the middle to the rim. */
export function basinWater({ uniforms }: THREE.ShaderMaterial, basins: readonly { x: number; y: number; z: number; r: number }[]): THREE.Mesh {
  const discs = basins.map(({ x, y, z, r }) => {
    const disc = new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), at = disc.getAttribute('position');
    disc.setAttribute('inward', new THREE.BufferAttribute(Float32Array.from({ length: at.count }, (_, i) => r - Math.hypot(at.getX(i), at.getZ(i))), 1));
    return disc.translate(x, y, z);
  });
  const { time, light, sky, zenith, sunColor, sunDirection, ripples, shallow, deep, grey } = uniforms;
  return new THREE.Mesh(mergeGeometries(discs), new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time, light, sky, zenith, sunColor, sunDirection, ripples, shallow, deep, grey },
    vertexShader: /* glsl */ `
      attribute float inward;
      varying vec3 spot;
      varying float rim;
      #include <fog_pars_vertex>
      void main() {
        spot = position;
        rim = inward;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float time, grey;
      uniform vec3 light, sky, zenith, sunColor, sunDirection, shallow, deep;
      uniform sampler2D ripples;
      varying vec3 spot;
      varying float rim;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = spot.xz;
        vec4 one = texture2D(ripples, p / 2.6 + vec2(.06, -.045) * time), two = texture2D(ripples, p.yx / 1.7 + vec2(-.05, .07) * time);
        vec2 slope = (one.rg - .5) * .5 + (two.gr - .5) * .4;
        vec3 normal = normalize(vec3(-slope.x, 1., -slope.y)), toEye = normalize(cameraPosition - spot), bounced = reflect(-toEye, normal);
        float net = min(texture2D(ripples, p / 2.9 + slope * .1 + vec2(.03, .02) * time).b, texture2D(ripples, p.yx / 2.3 - vec2(.025, .03) * time).b);
        vec3 color = mix(shallow, deep, .35) * (.82 + .5 * smoothstep(.25, .9, net) * (1. - grey * .6)) * light;
        color = mix(color, mix(sky, zenith, clamp(bounced.y, 0., 1.)), (.04 + .96 * pow(1. - max(dot(normal, toEye), 0.), 4.)) * .6);
        color += sunColor * pow(max(dot(bounced, sunDirection), 0.), 160.) * (1. - grey * .85);
        color = mix(color, vec3(.95, .98, .97) * light, smoothstep(.16, .0, rim + (one.a - .5) * .12) * .6);
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
}

/** Everything that floats or stands in the sea, and so has foam round it. Whoever draws such a thing adds it in every frame. */
export class Afloat {
  private list: Floating[] = [];
  private count = 0;

  /** Before anything is added in a new frame. */
  clear() { this.count = 0; }

  /** `long` and `wide` are its size at the waterline in metres. A negative `speed` is backwards. */
  add(x: number, z: number, long: number, wide = long, yaw = 0, speed = 0, foam = 1) {
    Object.assign((this.list[this.count++] ??= {} as Floating), { x, z, yaw, long, wide, speed, foam, far: 0 });
  }

  /** Hands the ones nearest to the camera to the sea. */
  settle({ uniforms }: THREE.ShaderMaterial, eye: { x: number; z: number }) {
    const all = this.list.slice(0, this.count);
    if (all.length > MOST_AFLOAT) {
      for (const f of all) f.far = Math.hypot(f.x - eye.x, f.z - eye.z) - f.long;
      all.sort((a, b) => a.far - b.far);
    }
    const n = Math.min(MOST_AFLOAT, all.length);
    for (let i = 0; i < n; i++) {
      const f = all[i];
      uniforms.afloat.value[i].set(f.x, f.z, Math.cos(f.yaw), Math.sin(f.yaw));
      uniforms.hulls.value[i].set(f.long / 2, f.wide / 2, f.speed, f.foam);
    }
    uniforms.floating.value = n;
  }
}

/** One for the whole town, because everything is drawn in one sea. */
export const afloat = new Afloat();
