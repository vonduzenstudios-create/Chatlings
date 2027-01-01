import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, darker, metal } from '../../../models/kit/paint';
import type { Sculpt, V2 } from '../../../models/kit/sculpt';
import { solo } from '../../../models/solo';
import type { FightKind } from '../../games/tomato/kinds';

/** What each kind of fight is fought with: tomatoes, water balloons or snowballs. Each comes small, by the heap, by the lorry load, and as a giant with a face. */

const color = (hex: string) => new THREE.Color(hex);
const colors = (...hex: string[]) => hex.map(color);

const RED = 0xe23a22, DEEP = 0xc42a18, LEAF = 0x3f8f3a;
const RUBBER = [0xff3f62, 0xffb21f, 0x1fa4f5, 0x58c83c, 0xa35af0, 0xff6fc0];
const SNOW = 0xf1f6fd, SHADE = 0xc9d8ea, COAL = 0x26282e;
const hexOf = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** What the page needs to know about one kind. */
export interface FightLook {
  /** One of them, of radius 1, and what is left of it on the ground. */
  shape: THREE.BufferGeometry;
  leftover: THREE.BufferGeometry;
  /** Their colours, if they don't all look the same. */
  tints: THREE.Color[];
  /** How dull they are, 0 to 1. */
  rough: number;
  /** What flies about when one lands: soft puffs, and small lumps. */
  juice: THREE.Color[];
  bits: THREE.Color[];
  /** Each call makes another one. */
  load(): THREE.Object3D;
  mound(): THREE.Object3D;
  giant(): THREE.Object3D;
}

// --- Small ones ------------------------------------------------------------------

/** There can be thousands of them, so each is as simple as it gets. `bend` moves a point of a ball of radius 1, and `paint` gives its colour. */
function small(bend: (v: THREE.Vector3) => void, paint: (v: THREE.Vector3) => THREE.Color, ...more: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const body = new THREE.IcosahedronGeometry(1, 2), p = body.getAttribute('position'), n = body.getAttribute('normal');
  const v = new THREE.Vector3(), tones: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // Rounded normals, so that it doesn't look like a cut stone.
    n.setXYZ(i, v.x, v.y, v.z);
    const c = paint(v);
    tones.push(c.r, c.g, c.b);
    bend(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  body.deleteAttribute('uv');
  body.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
  return more.length ? mergeGeometries([body, ...more]) : body;
}

/** Flat triangles that face up, all in one colour. */
function flat(points: number[], hex: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), c = new THREE.Color(hex), count = points.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0, 1, 0]).flat(), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}

function tomato(): THREE.BufferGeometry {
  const points: number[] = [], red = new THREE.Color(RED);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, at = (t: number, r: number, y: number) => points.push(Math.sin(t) * r, y, Math.cos(t) * r);
    at(a - 0.35, 0.1, 0.72); at(a, 0.72, 0.68); at(a + 0.35, 0.1, 0.72);
  }
  // Lobes round the stalk, and a dent where it sits.
  return small((v) => {
    const a = Math.atan2(v.x, v.z), out = Math.hypot(v.x, v.z), k = 1 + 0.06 * Math.cos(a * 5) * out;
    v.set(v.x * k, v.y * 0.84 - (v.y > 0 ? 0.2 * (1 - out) ** 2 : 0), v.z * k);
  }, () => red, flat(points, LEAF));
}

/** Heavy with water, and pulled in at the top where it is tied. The instance gives it its colour. */
function balloon(): THREE.BufferGeometry {
  const knot = new THREE.ConeGeometry(0.24, 0.3, 6).toNonIndexed().translate(0, 1.24, 0);
  knot.deleteAttribute('uv');
  knot.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(knot.getAttribute('position').count * 3).fill(0.75), 3));
  const tone = new THREE.Color();
  return small((v) => {
    const up = Math.max(0, v.y), k = (1 - 0.3 * up ** 3) * 1.04;
    v.set(v.x * k, v.y * (v.y > 0 ? 1.16 : 0.94), v.z * k);
  }, (v) => {
    // A patch of sky in the rubber.
    const shine = Math.max(0, v.x * 0.45 + v.y * 0.75 + v.z * 0.45) ** 9;
    return tone.setScalar(0.8 + 0.2 * Math.max(0, v.y) + shine * 1.6);
  }, knot);
}

function snowball(): THREE.BufferGeometry {
  // Brighter than white, because snow lets light through and a plain ball would be grey on the side away from the sun.
  const low = new THREE.Color(SNOW), high = new THREE.Color(SNOW).multiplyScalar(1.3), tone = new THREE.Color();
  return small((v) => { v.multiplyScalar(1 + 0.05 * Math.sin(v.x * 7 + v.y * 4) * Math.cos(v.z * 6 - v.y * 5)); }, (v) => tone.lerpColors(low, high, Math.min(1, 0.55 + v.y * 0.6)));
}

/** A torn bit of rubber, which the instance gives its colour. */
function scrap(): THREE.BufferGeometry {
  const points: number[] = [], rim = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2, r = [1.1, 0.45, 0.8, 0.35, 1.25, 0.5, 0.7, 0.9, 0.4][i]; return [Math.sin(a) * r, 0.1 + (i % 3) * 0.12, Math.cos(a) * r] as const; });
  rim.forEach((p, i) => points.push(0, 0.08, 0, ...p, ...rim[(i + 1) % rim.length]));
  return flat(points, 0xffffff);
}

// --- Giants -----------------------------------------------------------------------

/** No snow settles on something that rolls. */
const ROLLING = { uTime: { value: 0 }, uNight: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uWind: { value: 0 } };

/** The radius that they are drawn with. They all have their middle at the origin. */
export const GIANT_DRAWN = 1.75;
const R = GIANT_DRAWN;

/** Eyes and a very pleased mouth. None of them looks sorry. */
function face(s: Sculpt, dark: number) {
  s.both((k) => {
    s.ball(k * 0.5, 0.36, 1.57, [0.26, 0.33, 0.12], C.white, { seg: 16 });
    s.ball(k * 0.45, 0.32, 1.67, [0.13, 0.18, 0.06], C.ink, { seg: 12 });
    s.tube([[k * 0.24, 0.72, 1.62], [k * 0.5, 0.86, 1.54], [k * 0.78, 0.84, 1.4]], 0.05, dark, { seg: 6 });
  });
  s.tube([[-0.62, -0.18, 1.6], [-0.3, -0.42, 1.7], [0, -0.5, 1.72], [0.3, -0.42, 1.7], [0.62, -0.18, 1.6]], 0.065, dark, { seg: 8, smooth: 12 });
}

function giantTomato(s: Sculpt) {
  const lobes = (x: number, y: number, z: number): readonly [number, number, number] => {
    const a = Math.atan2(x, z), out = Math.hypot(x, z) / R, k = 1 + 0.045 * Math.cos(a * 6) * out;
    return [x * k, y * 0.9 - (y > 0 ? 0.3 * Math.max(0, 1 - out) ** 2 : 0), z * k];
  };
  s.ball(0, 0, 0, R, { c: RED, shine: 0.35 }, { seg: 40, bend: lobes });
  for (let i = 0; i < 6; i++) s.at(0, 1.42, 0, () => s.slab(0, 0.02, 0.1, [[-0.17, 0], [0.17, 0], [0.1, 0.75], [0, 1.15], [-0.1, 0.75]] as V2[], 0.05, i % 2 ? LEAF : darker(LEAF, 0.15), { bevel: 0.015 }), { ry: i * (Math.PI / 3), rx: 1.72 });
  s.tube([[0, 1.3, 0], [0.04, 1.68, 0.02], [0.16, 1.92, 0.05]], [0.13, 0.1, 0.12], 0x4f7a35, { seg: 8, smooth: 6 });
  face(s, darker(DEEP, 0.55));
}

function giantBalloon(s: Sculpt) {
  const skin = 0x23a7f2;
  s.ball(0, 0, 0, R, { c: skin, shine: 0.75 }, { seg: 40 });
  // Pulled together at the top, and tied.
  s.cyl(0, R - 0.14, 0, 0.42, 0.14, 0.3, { c: skin, shine: 0.6 }, { seg: 16 });
  s.cyl(0, R + 0.14, 0, 0.12, 0.34, 0.24, { c: darker(skin, 0.12), shine: 0.6 }, { seg: 14 });
  // Two bands of dots all round it.
  for (const [high, n, off] of [[0.95, 9, 0.35], [-0.98, 9, 0]] as const) for (let i = 0; i < n; i++) {
    const a = ((i + off) / n) * Math.PI * 2, r = Math.sqrt(R * R - high * high);
    s.at(Math.sin(a) * r, high, Math.cos(a) * r, () => s.ball(0, 0, 0, [0.24, 0.24, 0.05], { c: i % 2 ? 0xffe14d : 0xff6fa8, shine: 0.6 }, { seg: 12 }), { ry: a, rx: -Math.asin(high / R) });
  }
  face(s, 0x0d4f86);
}

/** Everybody knows this face. */
function giantSnowball(s: Sculpt) {
  s.ball(0, 0, 0, R, 0xffffff, { seg: 44, bend: (x, y, z) => { const k = 1 + 0.018 * Math.sin(x * 2.7 + y * 1.9) * Math.cos(z * 2.3 - y * 3.1); return [x * k, y * k, z * k]; } });
  s.both((k) => s.ball(k * 0.52, 0.46, 1.6, [0.2, 0.22, 0.14], { c: COAL, shine: 0.3 }, { seg: 10 }));
  s.at(0, 0.02, 1.62, () => {
    s.cyl(0, 0, 0, 0.2, 0.03, 0.95, 0xf0852d, { seg: 12 });
    for (const [y, r] of [[0.22, 0.165], [0.5, 0.113]]) s.cyl(0, y, 0, r, r, 0.03, 0xd06a1c, { seg: 12 });
  }, { rx: Math.PI / 2 });
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.235, y = -0.74 + 0.045 * i * i;
    s.ball(x, y, Math.sqrt(R * R - x * x - y * y), [0.105, 0.105, 0.08], { c: COAL, shine: 0.3 }, { seg: 8 });
  }
}

// --- By the lorry load --------------------------------------------------------------

/** What lies under the ones on top. Its foot is at the origin, 1 m in radius and 1 m high. */
const mound = (c: number, shine: number) => (s: Sculpt) => s.blob(0, 0, 0, [1, 1, 1], { c, shine }, { lumps: 0.05, detail: 3 });

/** The same, but with every single one to be seen. For the back of a lorry, 1.8 m by 2.8 m. */
const load = (under: number, one: (s: Sculpt, i: number, x: number, y: number, z: number, r: number) => void) => (s: Sculpt) => {
  s.ball(0, 0, 0, [0.84, 0.86, 1.32], under, { seg: 16 });
  for (let i = 0; i < 170; i++) {
    // Evenly over the upper half.
    const y = (i + 0.5) / 170, a = i * 2.39996, out = Math.sqrt(1 - y * y);
    one(s, i, Math.sin(a) * out, y * 0.86, Math.cos(a) * out, 0.125 + ((i * 7) % 5) * 0.008);
  }
};

// --- The three kinds -----------------------------------------------------------------

const MAKE: Record<FightKind, () => FightLook> = {
  tomato: () => {
    const shape = tomato();
    return {
      shape, leftover: shape, tints: [], rough: 0.38,
      juice: colors('#ff6a35', '#ee4322', '#ffa040'), bits: colors('#e8391f', '#c92c17', '#ff7a3c', '#ffd06a'),
      load: () => solo('tomato_load', load(DEEP, (s, i, x, y, z, r) => {
        s.ball(x * 0.84, y, z * 1.32, r, i % 6 ? (i % 2 ? RED : 0xd8331e) : 0xee5a2c, { seg: 7 });
        if (i % 4 === 0) s.ball(x * 0.9, y + r * 0.8, z * 1.36, [0.06, 0.03, 0.06], LEAF, { seg: 5 });
      })),
      mound: () => solo('tomato_mound', mound(DEEP, 0.3)), giant: () => solo('giant_tomato', giantTomato, 0, ROLLING),
    };
  },
  balloon: () => ({
    shape: balloon(), leftover: scrap(), tints: RUBBER.map((c) => new THREE.Color(c)), rough: 0.2,
    juice: colors('#eafaff', '#bfe9fb', '#8fd6f5'), bits: RUBBER.map((c) => color(hexOf(c))),
    load: () => solo('balloon_load', load(0x2a6fa8, (s, i, x, y, z, r) => s.ball(x * 0.84, y, z * 1.32, [r, r * 1.1, r], { c: RUBBER[(i * 5 + (i >> 2)) % RUBBER.length], shine: 0.7 }, { seg: 7 }))),
    mound: () => solo('balloon_mound', mound(0x2a6fa8, 0.5)), giant: () => solo('giant_balloon', giantBalloon, 0, ROLLING),
  }),
  snowball: () => {
    const shape = snowball();
    return {
      shape, leftover: shape, tints: [], rough: 0.95,
      juice: colors('#ffffff', '#eef5ff', '#dbe8f7'), bits: colors('#ffffff', '#f1f6fd', '#dce7f4').map((c) => c.multiplyScalar(1.5)),
      load: () => solo('snowball_load', load(SHADE, (s, i, x, y, z, r) => s.ball(x * 0.84, y, z * 1.32, r, i % 3 ? SNOW : 0xe4edf8, { seg: 7 }))),
      mound: () => solo('snowball_mound', mound(SHADE, 0)), giant: () => solo('giant_snowball', giantSnowball, 0, ROLLING),
    };
  },
};
export const makeLook = (kind: FightKind) => MAKE[kind]();

// --- The lorries' cabs ------------------------------------------------------------------

const CREAM = 0xf7ecd2;
const CABS: Record<FightKind, { body: number; sign: (s: Sculpt, k: number) => void }> = {
  tomato: { body: 0x3f9a72, sign: (s, k) => {
    s.ball(k * 0.93, 0.78, 1.5, [0.03, 0.2, 0.23], RED, { seg: 12 });
    s.ball(k * 0.945, 0.96, 1.5, [0.03, 0.05, 0.11], LEAF, { seg: 8 });
  } },
  balloon: { body: 0x2c9fd6, sign: (s, k) => {
    s.ball(k * 0.93, 0.76, 1.5, [0.03, 0.21, 0.2], RUBBER[0], { seg: 12 });
    s.ball(k * 0.94, 0.99, 1.5, [0.03, 0.04, 0.06], darker(RUBBER[0], 0.15), { seg: 8 });
  } },
  snowball: { body: 0xc43a35, sign: (s, k) => s.ball(k * 0.93, 0.78, 1.5, [0.03, 0.21, 0.21], C.white, { seg: 12 }) },
};

/** Everything of a lorry but the bed and the wheels, with what it carries painted on both doors. It faces +z and is 4.9 m long. */
export function createCab(kind: FightKind) {
  const { body, sign } = CABS[kind], glass = { c: 0x9fd4e6, shine: 0.7 };
  return solo(`${kind}_lorry`, (s) => {
    s.box(0, 0.5, -0.1, 0.9, 0.26, 4.6, C.ink, { bevel: 0.04 });
    s.box(0, 0.52, 1.72, 1.86, 0.72, 1.36, body, { bevel: 0.16 });
    s.box(0, 1.16, 1.52, 1.78, 0.98, 0.98, body, { bevel: 0.2, taper: [0.88, 0.76] });
    s.box(0, 1.02, 1.72, 1.9, 0.13, 1.39, CREAM, { bevel: 0.04 });
    s.at(0, 1.62, 1.95, () => s.box(0, 0, 0, 1.4, 0.56, 0.06, glass, { centre: true, bevel: 0.03 }), { rx: -0.13 });
    s.at(0, 1.62, 1.07, () => s.box(0, 0, 0, 1.2, 0.4, 0.06, glass, { centre: true, bevel: 0.03 }), { rx: 0.12 });
    for (const k of [1, -1]) {
      s.at(k * 0.86, 1.62, 1.5, () => s.box(0, 0, 0, 0.62, 0.48, 0.06, glass, { centre: true, bevel: 0.03 }), { ry: (k * Math.PI) / 2, rx: -0.1 });
      s.at(k * 0.62, 0.86, 2.41, () => s.cyl(0, 0, 0, 0.15, 0.14, 0.08, 0xfff3cf, { seg: 12 }), { rx: Math.PI / 2 });
      sign(s, k);
      s.box(k * 0.72, 0.62, -2.42, 0.24, 0.16, 0.06, 0xd9402f, { bevel: 0.02 });
    }
    s.box(0, 0.44, 2.42, 1.86, 0.2, 0.16, metal(C.steel), { bevel: 0.05 });
    s.box(0, 0.72, 2.4, 0.74, 0.3, 0.06, C.ink, { bevel: 0.02 });
  });
}
