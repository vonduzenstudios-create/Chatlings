import * as THREE from 'three';
import { C, darker, Glow, lighter } from '../kit/paint';
import type { Sculpt } from '../kit/sculpt';
import { solo } from '../solo';
import type { Clock } from '.';

/** The kraken: a head as large as a house, and arms that are drawn along a line anew in every frame. */

const SKIN = 0x9a4a6a, SPOTS = 0x7a3558, BELLY = 0xf0b9a2;

/** The head, 9 m wide. Its origin is at the water when it has come up as far as it goes, and it looks towards +z. */
function head(s: Sculpt) {
  s.ball(0, 3.2, -1.6, [4.4, 5.2, 5], SKIN, { seg: 26, pow: 2.2, shade: [0.7, 1.1], bend: (x, y, z) => [x * (y > 0 ? 1 - y * 0.03 : 1), y, z - Math.max(0, y) * 0.35] });
  // The mantle, leaning back.
  s.ball(0, 7.6, -4.6, [3.1, 4.4, 3.4], SKIN, { seg: 22, shade: [0.95, 1.15] });
  if (s.mid) for (let i = 0; i < 26; i++) {
    const a = i * 2.4, up = 0.25 + ((i * 7) % 11) / 14, r = Math.sqrt(1 - Math.min(0.95, up * 0.8) ** 2);
    s.ball(Math.sin(a) * 4.35 * r, 3.2 + up * 4.1, -1.9 + Math.cos(a) * 4.8 * r - up * 1.4, 0.25 + ((i * 5) % 4) * 0.12, SPOTS, { seg: 8 });
  }
  s.both(() => {
    // Large yellow eyes under a heavy brow.
    s.ball(2.15, 3.3, 2.1, [1.15, 1.25, 1], 0xf4d35e, { seg: 20 });
    s.ball(2.32, 3.2, 2.86, [0.62, 0.32, 0.36], { c: 0x1a1420, glow: Glow.none }, { seg: 14 });
    s.ball(2.05, 3.62, 3.06, [0.16, 0.16, 0.1], C.white, { seg: 8 });
    s.at(2.1, 4.35, 2.2, () => s.ball(0, 0, 0, [1.55, 0.5, 1.2], darker(SKIN, 0.12), { seg: 14 }), { rz: -0.42, rx: 0.2 });
    // The roots of the arms.
    for (const [x, z, r] of [[1.2, 2.6, 1.1], [3, 1.2, 1.1], [3.6, -1.4, 1]] as const) s.ball(x, -0.2, z, [r, 1.5, r], darker(SKIN, 0.05), { seg: 12, shade: [0.75, 1] });
  });
  // A beak that somebody will be telling their grandchildren about.
  s.at(0, 1.2, 3, () => {
    s.ball(0, 0, 0, [1.5, 1, 0.7], darker(SKIN, 0.35), { seg: 16 });
    s.at(0, 0.22, 0.45, () => s.cyl(0, 0, 0, 0.75, 0.06, 1.15, C.ink, { seg: 12, flat: 0.8 }), { rx: Math.PI / 2 + 0.5 });
    s.at(0, -0.4, 0.35, () => s.cyl(0, 0, 0, 0.6, 0.06, 0.85, lighter(C.ink, 0.1), { seg: 12, flat: 0.8 }), { rx: Math.PI / 2 - 0.35 });
  });
}

export const createKraken = (clock: Clock) => solo('kraken', head, 0, clock);

const RINGS = 22, ROUND = 9;
const color = new THREE.Color();
const paint = (hex: number) => color.setHex(hex, THREE.SRGBColorSpace);

export interface Tentacle {
  readonly object: THREE.Mesh;
  /** Bends it through these points, from the water to the tip. `under` is the side its suckers are on, as a direction. */
  bend(points: readonly THREE.Vector3[], under: THREE.Vector3): void;
  /** 0 to 1: how white it flashes after a blow. */
  flash(k: number): void;
}

const curve = new THREE.CatmullRomCurve3([], false, 'centripetal');
const p = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3();

/** One arm, `thick` metres thick at the water. */
export function createTentacle(thick: number): Tentacle {
  const g = new THREE.BufferGeometry(), count = (RINGS + 1) * (ROUND + 1);
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage), normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new Float32Array(count * 3), index: number[] = [];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= ROUND; j++) {
    const at = i * (ROUND + 1) + j, below = Math.abs(j - ROUND / 2) < 1.3;
    // Pale suckers in a row along the underside.
    paint(below ? (i % 2 ? BELLY : 0xd98f86) : (i * 5 + j * 3) % 11 < 2 ? SPOTS : SKIN);
    colors.set([color.r, color.g, color.b], at * 3);
    if (i < RINGS && j < ROUND) index.push(at, at + ROUND + 1, at + 1, at + 1, at + ROUND + 1, at + ROUND + 2);
  }
  g.setAttribute('position', position);
  g.setAttribute('normal', normal);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(index);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, emissive: '#ffffff', emissiveIntensity: 0, side: THREE.DoubleSide });
  const object = new THREE.Mesh(g, material);
  object.castShadow = object.receiveShadow = true;
  object.frustumCulled = false;
  return {
    object,
    bend(points, under) {
      curve.points = points as THREE.Vector3[];
      for (let i = 0; i <= RINGS; i++) {
        const k = i / RINGS;
        curve.getPoint(k, p);
        curve.getTangent(k, t);
        u.copy(under).addScaledVector(t, -under.dot(t));
        if (u.lengthSq() < 1e-4) u.set(t.y, -t.x, 0.01);
        u.normalize();
        w.crossVectors(t, u);
        const r = i === RINGS ? 0.01 : thick * (1 - k) ** 0.75 * 0.5 + 0.09, bumpy = i % 2 ? 1.06 : 0.97;
        for (let j = 0; j <= ROUND; j++) {
          // The seam is on top, so that the suckers are in the middle.
          const a = (j / ROUND) * Math.PI * 2, c = -Math.cos(a), s = Math.sin(a);
          n.copy(u).multiplyScalar(c).addScaledVector(w, s);
          const at = i * (ROUND + 1) + j, out = r * (Math.abs(j - ROUND / 2) < 1.3 ? bumpy : 1);
          position.setXYZ(at, p.x + n.x * out, p.y + n.y * out, p.z + n.z * out);
          normal.setXYZ(at, n.x, n.y, n.z);
        }
      }
      position.needsUpdate = normal.needsUpdate = true;
    },
    flash(k) { material.emissiveIntensity = k; },
  };
}
