import * as THREE from 'three';
import type { PlaceId, Vec3 } from '../../shared';
import { ELDER } from '../sim/places/forest';
import { PLOTS } from '../sim/plots';
import { byMonument as B, DOJO, over } from '../sim/square';
import { glide, type Rig } from './rigs';

/**
 * How each event opens: a swoop out of the sky that lands as the countdown ends, a run along
 * the faces of the people taking part, then a rise to show the whole scene under fireworks.
 */

/** Game seconds before the start that the swoop begins, and how long the two later shots last. */
export const SWOOP = 8;
const FACES = 4.5;
const REVEAL = 4.5;

export type OpeningPart = 'swoop' | 'faces' | 'reveal';

/** Which part should be showing, from the seconds left until the start (negative after it). */
export function openingPart(startsIn: number): OpeningPart | null {
  if (startsIn > SWOOP) return null;
  if (startsIn > 0) return 'swoop';
  if (startsIn > -FACES) return 'faces';
  if (startsIn > -FACES - REVEAL) return 'reveal';
  return null;
}

type End = { eye: Vec3; at: Vec3 };
interface Opening {
  /** Flies from the first to the last, bending towards the middle one. */
  swoop: { from: End; bend: Vec3; to: End };
  faces: [End, End];
  reveal: [End, End];
  /** Where the fireworks and confetti go up. */
  centre: Vec3;
}

const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

/** Measured from the middle of the dojo's hall. */
const D = (x: number, y: number, z: number) => V(DOJO.x + x, y, DOJO.z + z);
/** Measured from the foot of the giant tree in the forest. */
const T = (x: number, y: number, z: number) => V(ELDER.x + x, y, ELDER.z + z);
const M = (x: number, y: number, z: number): Vec3 => V(PLOTS.mine.x + x, PLOTS.mine.y + y, PLOTS.mine.z + z);

const OPENINGS: Partial<Record<PlaceId, Opening>> = {
  pier: {
    swoop: { from: { eye: V(112, 60, 150), at: V(0, 0, 10) }, bend: V(66, 10, 112), to: { eye: V(40.5, 3.4, 80), at: V(30, 1.6, 62) } },
    faces: [{ eye: V(35.4, 1.7, 73), at: V(30.8, 1.4, 69) }, { eye: V(34.8, 1.7, 61), at: V(30.8, 1.4, 56.5) }],
    reveal: [{ eye: V(18, 3, 79), at: V(30, 4, 58) }, { eye: V(8, 16, 97), at: V(30, 7, 54) }],
    centre: V(30, 0.5, 58),
  },
  dojo: {
    swoop: { from: { eye: V(132, 64, 100), at: V(20, 0, -10) }, bend: V(74, 30, 40), to: { eye: D(0, 3.8, 15.6), at: D(0, 2.4, 3) } },
    faces: [{ eye: D(-7, 2.7, 3.8), at: D(-5, 1.2, 8.6) }, { eye: D(5, 2.5, 3.8), at: D(3.5, 1.2, 8.6) }],
    reveal: [{ eye: D(0, 3.8, 15.6), at: D(0, 3, 4) }, { eye: D(0, 24, 33), at: D(0, 6, 2) }],
    centre: D(0, 0, 9),
  },
  forest: {
    swoop: { from: { eye: T(70, 75, 120), at: T(0, 0, 20) }, bend: T(20, 34, 50), to: { eye: T(4.6, 2.6, 8.4), at: T(0, 3.4, 0) } },
    faces: [{ eye: T(-6.2, 1.9, 3.6), at: T(-1.4, 1.3, 2.2) }, { eye: T(3.4, 1.7, 6.2), at: T(0.6, 1.3, 2.2) }],
    reveal: [{ eye: T(3.5, 2.4, 8.4), at: T(0, 4, 0) }, { eye: T(12, 26, 34), at: T(0, 5, 0) }],
    centre: T(0, 0, 0),
  },
  market: {
    swoop: { from: { eye: B(-72, 66, 126), at: B(0, 0, 4) }, bend: B(2, 34, 56), to: { eye: over(25.5, 37.6, 4.2), at: over(45, 37.6, 1.4) } },
    faces: [{ eye: over(31, 38, 2.2), at: over(36, 34.4, 1.4) }, { eye: over(45, 38, 2.2), at: over(50, 34.4, 1.4) }],
    // Out through the south side, until the monument, the town hall and all the stalls are in the picture.
    reveal: [{ eye: B(4, 3.4, 36), at: B(0, 12, 2) }, { eye: B(8, 26, 72), at: B(0, 9, 2) }],
    centre: B(0, 0, 18),
  },
  mine: {
    swoop: { from: { eye: M(-60, 46, 120), at: M(0, 0, 20) }, bend: M(-34, 12, 62), to: { eye: M(0, 4.4, 14), at: M(0, 2.2, -4) } },
    faces: [{ eye: M(5.8, 2.4, -3.6), at: M(9.6, 1.2, 1) }, { eye: M(15.2, 2.4, -3.4), at: M(13, 1.2, 1.2) }],
    reveal: [{ eye: M(2, 4, 13), at: M(0, 3, -4) }, { eye: M(8, 15, 32), at: M(0, 5, -6) }],
    centre: M(0, 0, 2),
  },
};

const openingAt = (place: PlaceId) => OPENINGS[place] ?? OPENINGS.market!;

export const openingCentre = (place: PlaceId): Vec3 => openingAt(place).centre;

export function openingRig(place: PlaceId, part: OpeningPart): Rig {
  const o = openingAt(place);
  if (part === 'faces') return glide(...o.faces, 46, FACES);
  if (part === 'reveal') return rise(...o.reveal);
  const { from, bend, to } = o.swoop;
  const a = toVector(from.eye), b = toVector(bend), c = toVector(to.eye);
  const curve = new THREE.QuadraticBezierCurve3(a, b, c);
  const lookFrom = toVector(from.at), lookTo = toVector(to.at);
  return {
    move(t, _dt, out) {
      const k = Math.min(1, t / SWOOP);
      // Hangs in the sky for a moment, dives, then settles just as the countdown reaches zero.
      const s = k * k * k * (k * (6 * k - 15) + 10);
      curve.getPoint(s, out.eye);
      out.at.lerpVectors(lookFrom, lookTo, Math.min(1, s * 1.15));
      out.fov = 50 - 8 * s;
    },
  };
}

function rise(from: End, to: End): Rig {
  const e0 = toVector(from.eye), e1 = toVector(to.eye), a0 = toVector(from.at), a1 = toVector(to.at);
  return {
    move(t, _dt, out) {
      const k = Math.sin((Math.min(1, t / REVEAL) * Math.PI) / 2);
      out.eye.lerpVectors(e0, e1, k);
      out.at.lerpVectors(a0, a1, k);
      out.fov = 48;
    },
  };
}

const toVector = (v: Vec3) => new THREE.Vector3(v.x, v.y, v.z);
