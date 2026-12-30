import * as THREE from 'three';
import { Glow, lit, metal } from '../../../models/kit/paint';
import { Sculpt, type V3 } from '../../../models/kit/sculpt';
import { duck, leaf } from '../../../models/world/deepEnd';
import { FLAT, FOAM, LIFT, LIP, POOL, profile, SPOUT, STAIRS, TOWER } from '../../skate/pool';

/** What moves in the Deep End, and what is painted: the tiles, the water, the giant tap, the judges and the boards. */

const CREAM = 0xf8ecd2, CORAL = 0xf0705a, TEAL = 0x26a09a, SUN = 0xf9c22e, WHITE = 0xfdfaf2, NAVY = 0x24415f, DARK = 0x18222e;
const CHROME = metal(0xf2f7fa, 0.95), NEON = (c: number) => lit(c, Glow.always);

/** Turns a sculpture into a plain shape with a colour at every corner. */
function shape(build: (s: Sculpt) => void): THREE.BufferGeometry {
  const s = new Sculpt(0);
  build(s);
  const g = s.build(), from = g.getAttribute('aColor'), normal = g.getAttribute('normal'), color = new Float32Array(from.count * 3), flat = new Float32Array(from.count * 3);
  for (let i = 0; i < from.count; i++) {
    color.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3);
    flat.set([normal.getX(i), normal.getY(i), normal.getZ(i)], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(flat, 3));
  g.deleteAttribute('aColor');
  g.deleteAttribute('aMat');
  return g;
}

// --- The tap -----------------------------------------------------------------

/** Where the water comes out, how far from the middle towards the south, and how high. */
export const TAP = { out: 34.5, y: 19.4, base: 48.6, handles: [-5.2, 5.2], high: 17 };

/** Stands on the deck in the south, with its spout over the pool. The origin is in the middle of the pool, at the height of the sea. */
export const tapShape = () => shape((s) => {
  const { out, y, base, high, handles } = TAP, deck = POOL.rim;
  s.lathe(0, deck, base, [[3.1, 0], [3.1, 0.6], [2.5, 1], [2, 1.5]], CHROME, { seg: 26 });
  s.cyl(0, deck + 1, base, 1.75, 1.55, high - deck, CHROME, { seg: 22 });
  // Up, over, and down again.
  s.tube([[0, high, base], [0, high + 4.2, base - 0.4], [0, high + 7, base - 3.4], [0, high + 7.7, base - 7.6], [0, high + 6.4, base - 11.8], [0, y + 2.4, out + 0.4], [0, y + 0.6, out]], [1.5, 1.45, 1.4, 1.35, 1.3, 1.3, 1.35], CHROME, { seg: 20, smooth: 30 });
  s.lathe(0, y - 0.35, out, [[1.25, 0], [1.75, 0.05], [1.75, 1.25], [1.35, 1.4]], CHROME, { seg: 24 });
  s.lathe(0, y - 0.3, out, [[0, 0], [1.3, 0]], DARK, { seg: 20 });
  // The bar that the two handles sit on.
  s.at(0, high, base, () => s.cyl(0, handles[0], 0, 1.15, 1.15, handles[1] - handles[0], CHROME, { seg: 18 }), { rz: Math.PI / 2 });
  for (const x of handles) {
    s.ball(x, high, base, 1.55, CHROME, { seg: 20 });
    s.cyl(x, high, base, 0.7, 0.6, 2.2, CHROME, { seg: 14 });
  }
});
/** What polished metal mirrors: the sky, a dark line where the horizon is, and the warm tiles. */
export function chrome() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!, g = c.createLinearGradient(0, 0, 0, 256);
  for (const [k, color] of [[0, '#7fb4d6'], [0.22, '#f7fcff'], [0.42, '#a9cfe2'], [0.5, '#e9f3f6'], [0.535, '#34505f'], [0.6, '#5d7a84'], [0.75, '#d9d2bd'], [0.9, '#8f9a98'], [1, '#4c5f68']] as const) g.addColorStop(k, color);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  c.filter = 'blur(6px)';
  c.fillStyle = 'rgba(255,255,255,.95)';
  c.beginPath();
  c.ellipse(88, 62, 26, 15, -0.6, 0, 7);
  c.fill();
  const matcap = new THREE.CanvasTexture(canvas);
  matcap.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshMatcapMaterial({ matcap, vertexColors: true });
}

/** Turns round its own middle, which is `TAP.high` + 2.3 up. */
export const handleShape = (hot: boolean) => shape((s) => {
  for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => {
    s.tube([[0, 0.35, 0], [2, 0.35, 0]], [0.42, 0.34], CHROME, { seg: 12 });
    s.ball(2.15, 0.35, 0, 0.62, CHROME, { seg: 14 });
  }, { ry: (i * Math.PI) / 2 });
  s.cyl(0, -0.3, 0, 0.85, 0.85, 1.25, CHROME, { seg: 18 });
  s.ball(0, 0.95, 0, [0.8, 0.3, 0.8], hot ? 0xe8432f : 0x2f7fe0, { seg: 18 });
});

/** The end of the overflow, sticking out of the wall. In the world. */
export const spoutShape = () => shape((s) => {
  const { x, y, z, r, a } = SPOUT;
  s.at(x, y, z, () => {
    s.at(0, 0, -5, () => s.lathe(0, 0, 0, [[r, 0], [r, 5]], TEAL, { seg: 24 }), { rx: Math.PI / 2 });
    s.at(0, 0, -0.7, () => s.lathe(0, 0, 0, [[r + 0.45, 0], [r + 0.45, 0.75], [r - 0.15, 0.75], [r - 0.15, 0]], CORAL, { seg: 24 }), { rx: Math.PI / 2 });
    s.at(0, 0, -0.3, () => s.lathe(0, 0, 0, [[r, 0], [0, 0]].map(([p, q]) => [p, q] as const), DARK, { seg: 20 }), { rx: Math.PI / 2 });
    // Somebody has painted a mouth round it.
    for (const k of [-1, 1]) {
      s.ball(k * 1.35, r + 1, -0.6, [0.75, 0.85, 0.4], WHITE, { seg: 14 });
      s.ball(k * 1.25, r + 0.95, -0.25, [0.3, 0.38, 0.16], DARK, { seg: 10 });
    }
  }, { ry: a });
});

// --- The tower ----------------------------------------------------------------

export const leafShape = () => shape(leaf);
/** The cage of the lift, with its floor at 0. */
export const cageShape = () => shape((s) => {
  const h = LIFT.half;
  s.box(0, -0.25, 0, h * 2, 0.25, h * 2, SUN, { bevel: 0.05 });
  s.box(0, 2.6, 0, h * 2, 0.2, h * 2, SUN, { bevel: 0.05 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * (h - 0.08), 0, z * (h - 0.08), 0.13, 2.6, 0.13, CORAL, { bevel: 0.02 });
  for (const y of [0.5, 1]) for (const z of [-1]) s.tube([[-h, y, z * (h - 0.08)], [h, y, z * (h - 0.08)]], 0.045, WHITE, { seg: 6 });
  s.tube([[-h + 0.1, 2.85, 0], [h - 0.1, 2.85, 0]], 0.09, NEON(0xffc83d), { seg: 6 });
});
/** The rails it runs along, in the world. */
export const shaftShape = () => shape((s) => {
  for (const k of [-1, 1]) s.box(LIFT.x + k * (LIFT.half + 0.25), POOL.rim - 0.2, LIFT.z, 0.3, TOWER.top - POOL.rim + 3.6, 0.4, TEAL, { bevel: 0.05 });
  s.box(LIFT.x, TOWER.top + 3.3, LIFT.z, LIFT.half * 2 + 1.4, 0.5, 1, CORAL, { bevel: 0.08 });
  s.cyl(LIFT.x, POOL.rim, LIFT.z, 0.2, 0.2, 0.05, DARK);
  s.box(LIFT.x, -4.4, LIFT.z - 0.2, LIFT.half * 2 + 2, 4.4 + POOL.rim, LIFT.half * 2 + 1.6, CREAM, { bevel: 0.2 });
});

// --- The judges ---------------------------------------------------------------

export const duckShape = () => shape((s) => duck(s, 0.78));
/** What each of the three wears. The origin is that of the duck. */
export const hatShape = (i: number) => shape((s) => s.at(0, 1.78 * 0.78 + 0.42, 0.3, () => {
  if (i === 0) {
    // A top hat and a monocle.
    s.cyl(0, 0, 0, 0.5, 0.5, 0.07, DARK, { seg: 20 });
    s.cyl(0, 0.05, 0, 0.31, 0.34, 0.6, DARK, { seg: 18 });
    s.cyl(0, 0.08, 0, 0.325, 0.33, 0.12, CORAL, { seg: 18 });
    s.at(0.21, -0.29, 0.5, () => s.lathe(0, 0, 0, [[0.19, 0], [0.19, 0.05], [0.15, 0.05]], SUN, { seg: 16 }), { rx: Math.PI / 2 });
  } else if (i === 1) {
    // A bathing cap with flowers, and pearls.
    s.ball(0, -0.13, 0.02, [0.54, 0.42, 0.55], 0xf08bb0, { seg: 18, from: 0, to: 0.52 });
    for (let k = 0; k < 7; k++) { const a = k * 0.9; s.ball(Math.sin(a) * 0.36, 0.14 + (k % 2) * 0.07, Math.cos(a) * 0.36, 0.12, k % 2 ? WHITE : SUN, { seg: 8 }); }
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; s.ball(Math.sin(a) * 0.44, -0.78 + 0.05 * Math.cos(a), 0.06 + Math.cos(a) * 0.44, 0.075, WHITE, { seg: 8 }); }
  } else {
    // A cap, the wrong way round.
    s.ball(0, -0.13, 0.02, [0.55, 0.42, 0.56], TEAL, { seg: 18, from: 0, to: 0.52 });
    s.ball(0, -0.1, -0.62, [0.3, 0.05, 0.3], TEAL, { seg: 12 });
    s.ball(0, 0.3, 0.02, 0.07, SUN, { seg: 8 });
  }
}));

/** A board without anybody on it. */
export const boardShape = () => shape((s) => {
  s.tube([[0, 0.225, -0.47], [0, 0.145, -0.35], [0, 0.135, 0.35], [0, 0.225, 0.47]], 0.125, WHITE, { seg: 8, smooth: 8, flat: 0.2, caps: 'round' });
  for (const z of [-0.27, 0.27]) s.box(0, 0.01, z, 0.24, 0.1, 0.1, 0xb9b3a4, { bevel: 0.03 });
});

/** Lies on the plughole when there is no use for it: a rubber plug as large as a cart. */
export const plugShape = () => shape((s) => {
  s.cyl(0, 0, 0, POOL.hole + 0.2, POOL.hole + 0.1, 0.06, 0x2b2f3a, { seg: 36 });
  s.lathe(0, 0.062, 0, [[2.2, 0], [2.05, 0]], CORAL, { seg: 32 });
  s.lathe(0, 0.062, 0, [[0.55, 0], [0, 0]], CORAL, { seg: 20 });
});

// --- The tiles ----------------------------------------------------------------

/** The bowl, with metres along the tiles, the angle and the radius at every corner. */
export function bowlShape(): THREE.BufferGeometry {
  const out: number[] = [POOL.hole];
  for (let q = 5; q < FLAT; q += 2.2) out.push(q);
  for (let i = 0; i <= 16; i++) out.push(FLAT + ((LIP - FLAT) * i) / 16);
  const around = 160, at: number[] = [], on: number[] = [], normal: number[] = [], index: number[] = [];
  out.forEach((q, i) => {
    const { r, y } = q >= LIP ? { r: POOL.r, y: POOL.rim } : profile(q), steep = q < FLAT ? 0.04 : (q - FLAT) / POOL.bend;
    for (let k = 0; k <= around; k++) {
      const a = (k / around) * Math.PI * 2, sin = Math.sin(a), cos = Math.cos(a);
      at.push(sin * r, y, cos * r);
      on.push(q, a, r);
      normal.push(-sin * Math.sin(steep), Math.cos(steep), -cos * Math.sin(steep));
      if (!i || !k) continue;
      const here = i * (around + 1) + k, below = here - around - 1;
      index.push(below - 1, here - 1, below, below, here - 1, here);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('on', new THREE.Float32BufferAttribute(on, 3));
  g.setIndex(index);
  return g;
}

/** Painted on the floor by people who can read signs, and don't care. The picture covers the whole pool from above, with north at the top. */
export function graffiti(): THREE.CanvasTexture {
  const size = 2048, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!, m = size / (POOL.r * 2);
  c.translate(size / 2, size / 2);
  c.scale(m, m);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const word = (text: string, x: number, z: number, high: number, turn: number, fill: string, edge: string) => {
    c.save();
    c.translate(x, z);
    c.rotate(turn);
    c.font = `900 ${high}px "Arial Black", Impact, sans-serif`;
    c.lineWidth = high * 0.16;
    c.strokeStyle = edge;
    c.strokeText(text, 0, 0);
    c.fillStyle = fill;
    c.fillText(text, 0, 0);
    c.restore();
  };
  // The old signs, in letters for people who are still in the air.
  word('NO DIVING', 0, -19.5, 5, 0, '#fdfaf2', '#1f6f7d');
  c.strokeStyle = '#f0705a';
  c.lineWidth = 0.75;
  c.beginPath();
  c.moveTo(-15.5, -19);
  c.bezierCurveTo(-9, -21, 4, -17.6, 15.5, -20.4);
  c.stroke();
  word('SKATE', -2, 20.4, 6.4, -0.06, '#f9c22e', '#f0705a');
  // A fish on a skateboard.
  c.save();
  c.translate(21, 3);
  c.rotate(-0.12);
  c.fillStyle = '#ff8a5c';
  c.strokeStyle = '#24415f';
  c.lineWidth = 0.4;
  c.beginPath();
  c.ellipse(0, 0, 5, 3.1, 0, 0, 7);
  c.moveTo(4.6, 0);
  c.lineTo(8, -2.8);
  c.lineTo(7.2, 0);
  c.lineTo(8, 2.8);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#fdfaf2';
  c.beginPath(); c.arc(-2.7, -0.8, 1, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#24415f';
  c.beginPath(); c.arc(-3, -0.8, 0.42, 0, 7); c.fill();
  c.beginPath(); c.arc(-3.6, 0.7, 1.1, 0.2, 1.8); c.stroke();
  c.lineWidth = 0.75;
  c.beginPath(); c.moveTo(-5.4, 3.5); c.lineTo(-4.2, 4.2); c.lineTo(4.4, 4.2); c.lineTo(5.6, 3.5); c.stroke();
  for (const x of [-3, 3]) { c.beginPath(); c.arc(x, 5.2, 0.62, 0, 7); c.fill(); }
  c.restore();
  // Stars, arrows and the marks of thousands of wheels.
  const star = (x: number, z: number, r: number, turn: number, color: string) => {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = turn + (i * Math.PI) / 5, d = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.sin(a) * d, z + Math.cos(a) * d); }
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  star(-24, 9, 3.2, 0.3, '#8f6bff');
  star(-20, 14.5, 1.6, 0.8, '#fdfaf2');
  star(15, -8.5, 1.8, 0.1, '#f9c22e');
  star(-12, -11, 1.5, 0.5, '#f0705a');
  star(16, 14, 2.2, 0.9, '#5fd068');
  c.strokeStyle = 'rgba(30,45,60,.17)';
  let seed = 5;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) {
    const a = dice() * 6.3, r = 7 + dice() * 25, long = 0.15 + dice() * 0.5;
    c.lineWidth = 0.06 + dice() * 0.1;
    c.beginPath();
    c.arc(Math.sin(a) * 4, Math.cos(a) * 4, r, a, a + long);
    c.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export interface Shared { time: { value: number }; night: { value: number }; wet: { value: number }; water: { value: number }; drain: { value: number } }

/** Tiles in a spiral that leads to the plughole. After dark, the old lamps in the wall are on. */
export function tiles(shared: Shared, art: THREE.Texture) {
  const m = new THREE.MeshPhongMaterial({ color: '#ffffff', shininess: 60, specular: '#4d5a5e' });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, { art: { value: art } });
    sh.vertexShader = `attribute vec3 on; varying vec3 vOn; varying vec2 vArt;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n vOn = on; vArt = vec2(.5 + position.x / ${(POOL.r * 2).toFixed(1)}, .5 - position.z / ${(POOL.r * 2).toFixed(1)});`);
    sh.fragmentShader = /* glsl */ `
      uniform float time, night, wet, water, drain; uniform sampler2D art; varying vec3 vOn; varying vec2 vArt;
      float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      ${sh.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float q = vOn.x, a = vOn.y, r = vOn.z;
        // As many tiles round as fit, twice as many again further out.
        float many = 24. * exp2(floor(log2(max(1., r * 6.2832 / (24. * .62)))));
        vec2 on = vec2(a * many / 6.2832, q / .62), cell = floor(on), in_ = fract(on);
        vec2 soft = fwidth(on);
        vec2 edge = smoothstep(vec2(.045) + soft, vec2(.045), min(in_, 1. - in_));
        float grout = max(edge.x, edge.y) * (1. - smoothstep(.25, .7, max(soft.x, soft.y)));
        // Three broad arms that wind round the plughole.
        vec2 mid = (cell + .5) * vec2(6.2832 / many, .62);
        float arm = sin(mid.x * 3. - mid.y * .19), band = smoothstep(-.12, .12, arm), thin = smoothstep(.06, .0, abs(arm + .42) - .07);
        vec3 pale = vec3(.62, .89, .88), blue = vec3(.075, .45, .56), deep = vec3(.03, .23, .36);
        vec3 tile = mix(pale, blue, band);
        tile = mix(tile, deep, thin);
        // Up the wall: a dark line where the water used to be, and a pattern under the rim.
        float up = q - ${LIP.toFixed(3)};
        tile = mix(tile, vec3(.96, .93, .85), smoothstep(-2.7, -2.65, up));
        tile = mix(tile, vec3(.87, .3, .2), step(-1.95, up) * step(up, -1.4) * step(.5, fract(a * 48. / 6.2832)));
        tile = mix(tile, deep, step(-2.68, up) * step(up, -2.1));
        tile *= .93 + .11 * dice(cell);
        vec4 drawn = texture2D(art, vArt);
        tile = mix(tile, drawn.rgb, drawn.a * .93 * (1. - smoothstep(${FLAT.toFixed(1)}, ${(FLAT + 3).toFixed(1)}, q)));
        tile = mix(tile, vec3(.8, .86, .83), grout * .55);
        tile *= .55 + .45 * smoothstep(3., 9., q);
        diffuseColor.rgb = tile * mix(1., .72, wet);`)
      .replace('#include <specularmap_fragment>', 'float specularStrength = .35 + wet * 2.6;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        float each = abs(fract(vOn.y * 12. / 6.2832) - .5) * 2.;
        vec2 to = vec2(each * 3.14159 / 12. * vOn.z, (vOn.x - ${(FLAT + 3.4).toFixed(1)}) * 1.);
        float lamp = smoothstep(.62, .5, length(to)), pool = exp(-dot(to, to) * .018);
        totalEmissiveRadiance += night * (lamp * vec3(1.2, 1.25, 1.) + pool * diffuseColor.rgb * vec3(.5, .95, 1.) * .85 + diffuseColor.rgb * vec3(.1, .2, .25));`);
  };
  return m;
}

// --- The water ----------------------------------------------------------------

/** A disc that is as wide as the pool. It is drawn as wide as the water is, see `water`. */
export function waterShape(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0.012, 1, 96, 22).rotateX(-Math.PI / 2);
  return g;
}
/** Goes round and round, with a hole in the middle that gets deeper as it runs out. `reach` is how wide it is. */
export function waterPaint(shared: Shared, reach: { value: number }) {
  const m = new THREE.MeshPhongMaterial({ color: '#ffffff', transparent: true, opacity: 0.86, shininess: 90, specular: '#9fc4cc' });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, { reach });
    sh.vertexShader = `uniform float time, reach, drain, water; varying vec2 vAt;\n${sh.vertexShader}`.replace('#include <begin_vertex>', /* glsl */ `
      vec3 transformed = vec3(position.x * reach, 0., position.z * reach);
      float out_ = length(transformed.xz), turn = atan(transformed.x, transformed.z);
      vAt = vec2(out_, turn);
      transformed.y = .16 * sin(turn * 5. - time * 2.2 + out_ * .35) + .1 * sin(turn * 9. + time * 1.7 - out_ * .8);
      // Higher at the edge, because it is thrown outwards.
      transformed.y += drain * (.5 * out_ * out_ / 1500. - (water - .9) * exp(-out_ * .22));`);
    sh.fragmentShader = /* glsl */ `
      uniform float time, drain, night; varying vec2 vAt;
      float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y); }
      ${sh.fragmentShader}`.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float out_ = vAt.x, turn = vAt.y;
        float swirl = turn + time * (.55 + 5. / (out_ + 4.)) + out_ * .11;
        // Foam in long curved streaks. Taken from a circle, so that there is no seam in it.
        vec2 round_ = vec2(sin(swirl), cos(swirl)) * 7.;
        float streak = soft(round_ + out_ * vec2(.5, .33)) * .6 + soft(round_ * 2.3 + out_ * .9) * .4;
        float foam = smoothstep(.56, .74, streak) * .75 + smoothstep(7., 1.5, out_) * drain * .8;
        diffuseColor.rgb = mix(mix(vec3(.05, .42, .52), vec3(.16, .66, .7), soft(round_ * .6 + out_ * .2)), vec3(.93, .99, 1.), min(1., foam));
        diffuseColor.a = mix(diffuseColor.a, 1., foam);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (.08 + night * .4);');
  };
  return m;
}

/** What falls out of the tap and shoots out of the overflow. 1 m long and 1 m wide, hanging from 0. */
export const jetShape = () => new THREE.CylinderGeometry(0.5, 0.62, 1, 20, 6, true).translate(0, -0.5, 0);
export function jetPaint(shared: Shared) {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms: { time: shared.time, night: shared.night, reach: { value: 15 } },
    vertexShader: `uniform float time; varying vec2 at; void main() { at = uv; vec3 p = position; p.xz *= 1. + .06 * sin(uv.y * 9. + time * 14.); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: /* glsl */ `uniform float time, night, reach; varying vec2 at;
      float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y); }
      void main() {
        float ring = at.x * 6.2832; vec2 p = vec2(sin(ring), cos(ring)) * 3.;
        float s = soft(p * 1.6 + vec2(0., at.y * reach * .5 + time * 9.)) * .6 + soft(p * 4. + vec2(3., at.y * reach * .9 + time * 13.)) * .4;
        vec3 c = mix(vec3(.18, .62, .72), vec3(.95, 1., 1.), smoothstep(.35, .7, s));
        gl_FragColor = vec4(c * mix(1., .55, night), .8 + .2 * smoothstep(.45, .6, s));
        #include <colorspace_fragment>
      }`,
  });
}

/** One lump of foam. */
export const lumpShape = () => new THREE.IcosahedronGeometry(1, 2);
/** Where the lumps are: beside the middle of the paddling pool, how large, and when it is their turn to bob. */
export const LUMPS: { x: number; z: number; r: number; at: number }[] = Array.from({ length: 190 }, (_, i) => {
  const a = i * 2.39996, d = Math.sqrt((i + 0.5) / 190) * (FOAM.r - 0.7);
  return { x: Math.sin(a) * d, z: Math.cos(a) * d, r: 0.7 + ((i * 0.618) % 1) * 0.65, at: (i * 1.7) % 6.3 };
});

// --- Boards with something on them ---------------------------------------------

/** A picture that can be drawn again. */
export class Board {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private key = '';
  private canvas = document.createElement('canvas');

  constructor(wide: number, high: number, private width: number, private height: number, transparent = false) {
    Object.assign(this.canvas, { width, height });
    const map = new THREE.CanvasTexture(this.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshBasicMaterial({ map, transparent, side: transparent ? THREE.DoubleSide : THREE.FrontSide }));
  }
  /** Draws again, but only when `key` is another one than last time. */
  draw(key: string, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
    if (key === this.key) return;
    this.key = key;
    const c = this.canvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.width, this.height);
    paint(c, this.width, this.height);
    this.mesh.material.map!.needsUpdate = true;
  }
}
export const FONT = '"Arial Black", Impact, "Helvetica Neue", sans-serif';

/** Over the stands in the east, on legs that go down to the sea behind the wall. The origin is in the middle of its foot, on the sea. */
export const SCREEN = { wide: 17, high: 8.4, y: 24, out: 62.5 };
export const screenShape = () => shape((s) => {
  const { wide, high, y } = SCREEN;
  for (const k of [-1, 1]) {
    s.box(k * (wide / 2 - 2), -4.4, -1, 1.3, y + 5, 1.3, CREAM, { bevel: 0.15 });
    s.ball(k * (wide / 2 + 0.2), y + high + 0.9, -0.4, 0.8, lit(0xffd98c), { seg: 14 });
  }
  s.box(0, y - 0.7, -0.6, wide + 1.6, high + 1.4, 1.1, NAVY, { bevel: 0.3 });
  s.box(0, y - 1.3, -0.6, wide + 3, 0.7, 1.5, CORAL, { bevel: 0.15 });
  s.box(0, y + high + 0.5, -0.6, wide + 3, 0.7, 1.5, CORAL, { bevel: 0.15 });
  const w = wide / 2 + 0.4, frame: V3[] = [[-w, y - 0.3, 0], [w, y - 0.3, 0], [w, y + high + 0.3, 0], [-w, y + high + 0.3, 0]];
  s.tube([...frame, frame[0]], 0.13, NEON(0x7ff5e4), { seg: 6 });
});

export const GATE = { x: POOL.x, z: STAIRS.foot - 0.6 };
