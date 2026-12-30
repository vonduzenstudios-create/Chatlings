import * as THREE from 'three';
import { Pelt } from '../animals/pelt';
import { TILE } from '../fine/tiles';
import { C, darker, Glow, metal } from '../kit/paint';
import { type Clock, solo } from '../solo';

/** The kraken: a head as large as a house, and arms that are drawn along a line anew in every frame. */

const SKIN = 0x9a4a6a, SPOTS = 0x6f3052, PALE = 0xc9738a, BELLY = 0xf0b9a2, SUCKER = 0xf7d3bd;

/** The middle of the mantle, from the forehead up and back. */
const mantle = (n: number) => {
  const line = new THREE.CatmullRomCurve3([[0, 6, -2.4], [0, 8.6, -3.4], [0.25, 10.6, -5.2], [0.8, 11.2, -7.6]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return Array.from({ length: n }, (_, i) => line.getPoint(i / (n - 1)).toArray());
};

/** The head, 9 m wide. Its origin is at the water when it has come up as far as it goes, and it looks towards +z. */
function head(s: Pelt) {
  const deep = darker(SKIN, 0.3);
  s.melt(0.9, 0.24, () => {
    // Cheeks, a heavy forehead, and a mantle that leans back like a night cap.
    s.ball(0, 2.6, -0.6, [4.3, 3.7, 4.1], SKIN, { pow: 2.3 });
    s.ball(0, 5.6, -2.4, [3.6, 3.2, 3.8], SKIN);
    s.tube(mantle(14), Array.from({ length: 14 }, (_, i) => { const t = i / 13; return 3.1 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.85 - t ** 5 * 1.9; }), SKIN);
    s.both(() => {
      s.ball(2.35, 3.5, 2.0, [1.75, 1.7, 1.2], SKIN);
      // The brow that has made many a captain turn round.
      s.tube([[0.35, 4.25, 3.35], [1.7, 4.95, 3.5], [3.3, 5.35, 2.5], [4.1, 5.0, 1.0]], [0.42, 0.62, 0.6, 0.3], darker(SKIN, 0.12), { smooth: 9 });
      s.ball(3.6, 1.4, 1.5, [1.3, 1.5, 1.5], SKIN);
      // Gill flaps.
      s.tube([[3.7, 3.4, -1.6], [4.5, 2.5, -1.7], [4.3, 1.4, -1.5]], [0.3, 0.55, 0.35], PALE, { smooth: 7 });
    });
    // Lips around the beak, and the roots of the arms with skin between them.
    s.tube([[-1.35, 1.5, 3.3], [0, 2.25, 3.75], [1.35, 1.5, 3.3], [0, 0.35, 3.5], [-1.35, 1.5, 3.3]], 0.42, PALE, { smooth: 16 });
    for (const [x, z, r] of [[1.3, 3.4, 0.85], [3.1, 2.4, 1], [4.3, 0.3, 1.05], [3.7, -2.4, 1]] as const) for (const k of [1, -1]) s.tube([[k * x * 0.8, 1.5, z * 0.85], [k * x, 0.2, z], [k * x * 1.22, -1.4, z * 1.25]], [r * 1.1, r, r * 0.8], SKIN, { smooth: 6 });
    s.patch(() => {
      s.ball(0, -0.6, 0, [6, 1.25, 6], darker(BELLY, 0.25));
      for (let i = 0; i < 34; i++) {
        const a = i * 2.4, up = 0.05 + ((i * 7) % 17) / 17, y = 3.6 + up * 8.6, back = -1.6 - Math.max(0, y - 6) * 0.62, wide = 4.05, r = 0.32 + ((i * 5) % 7) * 0.11;
        if (Math.cos(a) > 0.25 && y < 5.2) continue;
        s.ball(Math.sin(a) * wide, y, back + Math.cos(a) * wide, [r, r * 0.85, r], i % 4 ? SPOTS : PALE);
      }
    });
  });
  s.both((side) => {
    // Large yellow eyes, one narrower than the other, with a slit that lies down.
    s.at(2.3, 3.5, 2.85, () => {
      s.ball(0, 0, 0, [1.12, 1.16, 0.72], { c: 0xf6cf4e, glow: Glow.lamp, shine: 0.75 }, { seg: 26 });
      s.ball(0.02, 0, 0.3, [0.92, 0.95, 0.5], { c: 0xe08a2c, shine: 0.8 }, { seg: 24 });
      s.ball(0, -0.04, 0.55, [0.62, 0.24, 0.3], { c: 0x140e1a, shine: 0.8 }, { seg: 18, pow: 2.6 });
      s.ball(-0.34 * side, 0.4, 0.68, [0.17, 0.15, 0.08], C.white, { seg: 9 });
      s.of(TILE.skin, () => {
        s.ball(0, 0.08, -0.05, [1.3, 1.28, 0.95], darker(SKIN, 0.1), { seg: 24, from: 0, to: side > 0 ? 0.36 : 0.42 });
        s.at(0, 0, 0, () => s.ball(0, 0, -0.05, [1.28, 1.26, 0.9], darker(SKIN, 0.18), { seg: 24, from: 0.73, to: 1 }), { rx: -0.1 });
      });
    }, { ry: 0.42, rz: -0.16, s: 1.22 });
  });
  // A beak that somebody will be telling their grandchildren about.
  s.ball(0, 1.35, 3.0, [1.05, 0.8, 0.5], deep, { seg: 16 });
  const horn = { c: 0x2c2730, shine: 0.45 };
  s.tube([[0, 1.85, 2.9], [0, 1.95, 3.85], [0, 1.45, 4.5], [0, 0.8, 4.6]], [0.75, 0.68, 0.36, 0.03], horn, { seg: 16, smooth: 12, flat: 1.2 });
  s.tube([[0, 0.75, 2.9], [0, 0.6, 3.7], [0, 0.85, 4.15]], [0.62, 0.48, 0.04], { c: 0x3b3440, shine: 0.4 }, { seg: 14, smooth: 8, flat: 1.2 });
  if (!s.mid) return;
  // What it has kept from earlier meetings: a harpoon with a bit of rope, a ship's wheel, and a great many barnacles.
  // Each of them stands on the mantle, whose middle is here.
  s.at(0, 8.6, -3.4, () => {
    s.of(TILE.wood, () => s.cyl(0, 3.4, 0, 0.12, 0.1, 3.1, C.wood, { seg: 9 }));
    for (const y of [4.0, 6.35]) s.lathe(0, y, 0, [[0.11, 0], [0.16, 0.05], [0.16, 0.12], [0.11, 0.17]], metal(0x59606b, 0.5), { seg: 9 });
    s.tube([[0, 6.4, 0], [0.35, 6.1, 0.3], [0.3, 5.3, 0.75], [0.75, 4.6, 0.8], [0.6, 4.0, 1.2]], 0.065, 0x8a744f, { seg: 6, smooth: 14 });
  }, { rx: 0.95, ry: -0.75 });
  s.at(0.25, 10.6, -5.2, () => s.at(0, 3.95, 0, () => {
    s.tube(Array.from({ length: 18 }, (_, i) => [Math.cos((i / 18) * Math.PI * 2) * 1.15, 0, Math.sin((i / 18) * Math.PI * 2) * 1.15] as const), 0.14, C.wood, { closed: true, seg: 9 });
    for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => s.at(0, 0, 0, () => s.cyl(0, i === 2 ? -0.5 : -1.65, 0, 0.07, 0.07, i === 2 ? 2.15 : 3.3, C.woodDark, { seg: 7 }), { rz: Math.PI / 2 }), { ry: (i * Math.PI) / 4 });
    s.ball(0, 0, 0, 0.26, metal(C.brass, 0.5), { seg: 12 });
  }, { rx: 0.1, rz: 0.12 }), { rx: 0.75, ry: 0.75 });
  for (let i = 0; i < 30; i++) {
    const size = 0.13 + ((i * 5) % 7) * 0.035, a = i * 2.4, off = Math.sqrt(i / 30) * 0.36;
    s.at(0, 7.4, -3.0, () => s.lathe(0, 3.74, 0, [[size * 1.2, 0], [size * 0.7, size * 1.1], [size * 0.42, size * 1.05], [size * 0.36, size * 0.6], [0, size * 0.5]], i % 3 ? 0xcfc8b8 : 0xa9a294, { seg: 9 }), { rx: 1.2 + Math.sin(a) * off, ry: 1.25 + Math.cos(a) * off * 1.2 });
  }
}

export const createKraken = (clock: Clock) => solo('kraken', head, 0, clock, new Pelt(0, TILE.leather, 9));

const RINGS = 44, ROUND = 14;
/** Suckers in two rows, each a cup of three rings. */
const CUPS = 26, RIM = 9;
const color = new THREE.Color(), other = new THREE.Color();
const paint = (hex: number) => color.setHex(hex, THREE.SRGBColorSpace);

export interface Tentacle {
  readonly object: THREE.Mesh;
  /** Bends it through these points, from the water to the tip. `under` is the side its suckers are on, as a direction. */
  bend(points: readonly THREE.Vector3[], under: THREE.Vector3): void;
  /** 0 to 1: how white it flashes after a blow. */
  flash(k: number): void;
}

const curve = new THREE.CatmullRomCurve3([], false, 'centripetal');
const p = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3(), q = new THREE.Vector3();
const blotch = (a: number, b: number) => Math.sin(a * 2.3 + Math.sin(b * 1.7) * 2) * Math.cos(b * 2.9 - a * 0.8);

/** One arm, `thick` metres thick at the water. */
export function createTentacle(thick: number): Tentacle {
  const skin = (RINGS + 1) * (ROUND + 1), cup = RIM * 3 + 1, count = skin + CUPS * 2 * cup;
  const g = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage), normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new Float32Array(count * 3), index: number[] = [];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= ROUND; j++) {
    const at = i * (ROUND + 1) + j, a = (j / ROUND) * Math.PI * 2, below = -Math.cos(a), spot = blotch(i * 0.55, Math.sin(a) * 2.2 + 3);
    // Pale underneath, with spots along the back and faint rings all the way up.
    paint(SKIN).lerp(other.setHex(SPOTS, THREE.SRGBColorSpace), Math.min(1, Math.max(0, spot * 3 - 0.7)) * 0.9).lerp(other.setHex(BELLY, THREE.SRGBColorSpace), Math.min(1, Math.max(0, (below - 0.45) * 3.2)));
    color.multiplyScalar((i % 2 ? 1.05 : 0.92) * (0.82 + 0.18 * Math.min(1, i / 6)));
    colors.set([color.r, color.g, color.b], at * 3);
    if (i < RINGS && j < ROUND) index.push(at, at + ROUND + 1, at + 1, at + 1, at + ROUND + 1, at + ROUND + 2);
  }
  for (let c = 0; c < CUPS * 2; c++) {
    const first = skin + c * cup;
    for (let r = 0; r < 3; r++) for (let e = 0; e < RIM; e++) {
      paint(r === 2 ? 0xc27a78 : SUCKER).toArray(colors, (first + r * RIM + e) * 3);
      if (r === 2) continue;
      const a = first + r * RIM + e, b = first + r * RIM + ((e + 1) % RIM);
      index.push(a, a + RIM, b, b, a + RIM, b + RIM);
    }
    paint(0x8f4a58).toArray(colors, (first + RIM * 3) * 3);
    for (let e = 0; e < RIM; e++) index.push(first + RIM * 2 + e, first + RIM * 3, first + RIM * 2 + ((e + 1) % RIM));
  }
  g.setAttribute('position', position);
  g.setAttribute('normal', normal);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(index);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, emissive: '#ffffff', emissiveIntensity: 0, side: THREE.DoubleSide });
  const object = new THREE.Mesh(g, material);
  object.castShadow = object.receiveShadow = true;
  object.frustumCulled = false;
  const wide = (k: number) => (k >= 1 ? 0.01 : thick * (1 - k) ** 0.75 * 0.5 + 0.09);
  /** Where the arm is, which way it goes and which way its underside faces, at some point along it. */
  const frame = (k: number, under: THREE.Vector3) => {
    curve.getPoint(k, p);
    curve.getTangent(k, t);
    u.copy(under).addScaledVector(t, -under.dot(t));
    if (u.lengthSq() < 1e-4) u.set(t.y, -t.x, 0.01);
    u.normalize();
    w.crossVectors(t, u);
  };
  return {
    object,
    bend(points, under) {
      curve.points = points as THREE.Vector3[];
      for (let i = 0; i <= RINGS; i++) {
        frame(i / RINGS, under);
        const r = wide(i / RINGS) * (i % 2 ? 1.025 : 0.985);
        for (let j = 0; j <= ROUND; j++) {
          // The seam is on top, so that the suckers are in the middle. It is a little flat underneath.
          const a = (j / ROUND) * Math.PI * 2, c = -Math.cos(a), s = Math.sin(a), at = i * (ROUND + 1) + j, out = r * (c > 0.6 ? 1 - (c - 0.6) * 0.3 : 1);
          n.copy(u).multiplyScalar(c).addScaledVector(w, s);
          position.setXYZ(at, p.x + n.x * out, p.y + n.y * out, p.z + n.z * out);
          normal.setXYZ(at, n.x, n.y, n.z);
        }
      }
      for (let c = 0; c < CUPS * 2; c++) {
        const side = c % 2 ? 1 : -1, k = 0.05 + (((c >> 1) + (c % 2) * 0.5) / CUPS) * 0.92, first = skin + c * cup;
        frame(k, under);
        const r = wide(k), size = r * 0.42;
        // Out through the skin, a little to one side.
        n.copy(u).multiplyScalar(0.88).addScaledVector(w, side * 0.475).normalize();
        m.crossVectors(t, n);
        for (let ring = 0; ring < 3; ring++) {
          const [reach, up] = ring === 0 ? [0.85, 0.8] : ring === 1 ? [1, 1.1] : [0.55, 1.08];
          for (let e = 0; e < RIM; e++) {
            const a = (e / RIM) * Math.PI * 2, at = first + ring * RIM + e;
            q.copy(t).multiplyScalar(Math.cos(a)).addScaledVector(m, Math.sin(a));
            position.setXYZ(at, p.x + n.x * r * up + q.x * size * reach, p.y + n.y * r * up + q.y * size * reach, p.z + n.z * r * up + q.z * size * reach);
            const tilt = ring === 2 ? -0.5 : 0.8;
            normal.setXYZ(at, n.x + q.x * tilt, n.y + q.y * tilt, n.z + q.z * tilt);
          }
        }
        position.setXYZ(first + RIM * 3, p.x + n.x * r * 0.98, p.y + n.y * r * 0.98, p.z + n.z * r * 0.98);
        normal.setXYZ(first + RIM * 3, n.x, n.y, n.z);
      }
      position.needsUpdate = normal.needsUpdate = true;
    },
    flash(k) { material.emissiveIntensity = k; },
  };
}
