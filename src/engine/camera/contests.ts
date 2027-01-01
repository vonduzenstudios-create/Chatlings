import * as THREE from 'three';
import type { PlaceId, Vec3 } from '../../shared';
import { ELDER } from '../sim/places/forest';
import { PLOTS } from '../sim/plots';
import { byMonument as B, DOJO, over } from '../sim/square';
import { clearView } from '../sim/world';
import { aboveGround, focusOf, glide, inFront, openAir, seesAll, Tracker, type Rig, type Surroundings } from './rigs';

/**
 * How contests are filmed. Each has a style of its own, like the games have in `games/`: its own wide shots, and its own way to
 * look at somebody. The fishing derby is filmed from the water, the dojo from low down and straight above, the market rush always
 * on the move, the gold rush from between the rocks with the valley behind, and the timber contest from the roots and the tree tops.
 */

export interface ContestCamera {
  /** All of it in one picture. */
  wide: ((s: Surroundings) => Rig)[];
  /** Ways to film one of the people in it: a name, how likely, and the shot, which is null if something is in the way. */
  person(s: Surroundings, id: number): [kind: string, chance: number, make: () => Rig | null][];
}

/** How long a wide shot of a contest lasts, at most. */
const LASTS = 9;
const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const M = (x: number, y: number, z: number): Vec3 => V(PLOTS.mine.x + x, PLOTS.mine.y + y, PLOTS.mine.z + z);
const D = (x: number, y: number, z: number): Vec3 => V(DOJO.x + x, y, DOJO.z + z);
const T = (x: number, y: number, z: number): Vec3 => V(ELDER.x + x, y, ELDER.z + z);
const pan = (from: [Vec3, Vec3], to: [Vec3, Vec3], fov: number) => () => glide({ eye: from[0], at: from[1] }, { eye: to[0], at: to[1] }, fov, LASTS);

/** Straight down on them, turning slowly. */
const above = (x: number, y: number, z: number, high: number) => ({ random }: Surroundings): Rig => {
  const from = random() * 6.28, turn = random() < 0.5 ? 0.05 : -0.05;
  return {
    move(t, _dt, out) {
      const a = from + turn * t;
      out.eye.set(x + Math.sin(a) * high * 0.2, y + high - t * 0.35, z + Math.cos(a) * high * 0.2);
      out.at.set(x, y, z);
      out.fov = 46;
    },
  };
};

interface Stand {
  /** Sides to try, from where they face: 0 in front, π behind. */
  sides: number[];
  radius: number;
  /** Above their chest. */
  height: number;
  fov: number;
  /** Radians per second round them, and the share of the way that it goes in. */
  turn?: number; push?: number;
  /** Looks this far past them, the way they face, and this far over their heads. */
  ahead?: number; up?: number;
}

/** Beside somebody who is hard at work, on the first of these sides that is open. */
function at(s: Surroundings, id: number, o: Stand): Rig | null {
  const p = s.people[id], f = focusOf(s, [id], new THREE.Vector3()), eye = new THREE.Vector3();
  const near = s.people.filter((q) => q.visible && q.id !== id && Math.hypot(q.x - p.x, q.z - p.z) < o.radius + 1);
  const turn = (o.turn ?? 0) * (s.random() < 0.5 ? -1 : 1);
  const put = (a: number, t: number) => {
    const r = o.radius * (1 - (o.push ?? 0) * Math.min(1, t / 9));
    eye.set(f.x + Math.sin(a + turn * t) * r, f.y + o.height, f.z + Math.cos(a + turn * t) * r);
    eye.y = Math.max(eye.y, 0.35);
    aboveGround(eye, 0.45);
  };
  const angle = o.sides.map((a) => a + p.yaw).find((a) => [0, 4, 8].every((t) => {
    put(a, t);
    return openAir(s.blockers, eye, 0.3) && clearView(s.blockers, eye, f) && seesAll(s, eye, [id]) && inFront(near, f, a + turn * t, o.radius, o.height) < 1 && (o.height > 1 || (s.ground?.inView(p, eye) ?? true));
  }));
  if (angle === undefined) return null;
  const track = new Tracker(s, [id], 0.6);
  return {
    move(t, dt, out) {
      f.copy(track.update(dt));
      put(angle, t);
      out.eye.copy(eye);
      out.at.set(f.x + Math.sin(p.yaw) * (o.ahead ?? 0), f.y + (o.up ?? 0), f.z + Math.cos(p.yaw) * (o.ahead ?? 0));
      out.fov = o.fov;
    },
  };
}

const both = (...sides: number[]) => sides.flatMap((a) => [a, -a]);

/** By the first of the places that a contest is held at. */
export const CONTEST_CAMERAS: Partial<Record<PlaceId, ContestCamera>> = {
  // The fishing derby. Everybody faces the water, so that is where the camera is.
  pier: {
    wide: [
      // From a boat that goes by, and as a gull sees it, coming in over the sea.
      pan([V(56, 2, 80), V(30, 2, 62)], [V(43, 2.2, 89), V(29, 2, 62)], 46),
      pan([V(-14, 2.4, 72), V(26, 1.4, 58)], [V(0, 3, 79), V(28, 1.4, 60)], 46),
      pan([V(70, 34, 118), V(22, 0, 52)], [V(44, 24, 104), V(24, 0, 54)], 46),
    ],
    person: (s, id) => [
      ['derby-water', 4, () => at(s, id, { sides: both(0.25, 0.6, 0.95), radius: 7.68, height: -0.5, fov: 42, push: 0.2, up: 0.15 })],
      ['derby-shoulder', 3, () => at(s, id, { sides: both(2.75, 2.45), radius: 5.63, height: 1.15, fov: 50, ahead: 4.5, up: -0.5 })],
    ],
  },
  // The dojo contest. Rows of people in time with each other, and faces from below, as in a fighting film.
  dojo: {
    wide: [
      above(DOJO.x, 0, DOJO.z + 9.5, 21),
      pan([D(-10, 1.1, 3.2), D(2, 1.4, 9)], [D(9, 1.1, 3.2), D(-2, 1.4, 9)], 50),
      pan([D(16, 15, 24), D(0, 0.5, 7)], [D(6, 19, 27), D(0, 0.5, 7)], 44),
    ],
    person: (s, id) => [
      ['dojo-low', 4, () => at(s, id, { sides: both(0.35, 0.7, 1), radius: 4.61, height: -0.5, fov: 44, push: 0.15, up: 0.25 })],
      ['dojo-spin', 3, () => at(s, id, { sides: both(0.9, 0.5, 1.5), radius: 5.89, height: 1.9, fov: 44, turn: 0.17 })],
    ],
  },
  // The market rush. The camera never stands still: round the counters, along the stalls.
  market: {
    wide: [
      // Down one row of stalls and up the other, and all of the square from its south side.
      pan([over(28, 30, 10), over(43, 38, 1)], [over(59, 30, 8), over(47, 38, 1)], 50),
      pan([over(-28, 30, 9.5), over(-43, 38, 1)], [over(-59, 30, 7.5), over(-47, 38, 1)], 50),
      pan([B(-22, 40, 76), B(0, 0, 10)], [B(18, 36, 74), B(0, 0, 10)], 48),
    ],
    person: (s, id) => [
      ['rush-face', 4, () => at(s, id, { sides: both(0.4, 0.8, 1.2), radius: 4.74, height: 0.2, fov: 46, turn: 0.12 })],
      ['rush-over', 3, () => at(s, id, { sides: both(0.7, 1.3, 2), radius: 7.04, height: 4.6, fov: 44, turn: 0.15 })],
    ],
  },
  // The gold rush. Low between the rocks, and from the mountain above with all the land behind.
  mine: {
    wide: [
      pan([M(-22, 17, -13), M(3, -2, 14)], [M(-13, 14, -16), M(5, -3, 18)], 54),
      pan([M(30, 11, 26), M(0, 1, -4)], [M(16, 7, 24), M(0, 1.4, -5)], 46),
      above(PLOTS.mine.x, PLOTS.mine.y, PLOTS.mine.z - 2, 24),
    ],
    person: (s, id) => [
      ['gold-low', 4, () => at(s, id, { sides: both(0.6, 0.95, 1.3), radius: 4.86, height: -0.5, fov: 42, push: 0.2 })],
      ['gold-over', 2, () => at(s, id, { sides: both(2.2, 2.6, 1.7), radius: 5.89, height: 2.6, fov: 46, ahead: 1.2, up: -0.6 })],
    ],
  },
  // The timber contest. From the roots up, and from the tree tops down.
  forest: {
    wide: [
      pan([T(30, 34, 44), T(4, 0, 6)], [T(8, 30, 40), T(0, 0, 4)], 46),
      pan([T(3, 1, 9), T(0, 15, 0)], [T(6.5, 1.8, 11), T(0, 4, 0)], 54),
      pan([V(4, 27, -120), V(-18, 0, -150)], [V(-34, 25, -118), V(-22, 0, -152)], 46),
    ],
    person: (s, id) => [
      ['timber-roots', 2, () => at(s, id, { sides: both(1.3, 1.7, 0.9, 2.1), radius: 5.63, height: -0.5, fov: 48, up: 0.55 })],
      ['timber-over', 4, () => at(s, id, { sides: both(2.3, 1.8, 2.7), radius: 6.14, height: 2.6, fov: 48, up: -0.3 })],
    ],
  },
};

/** One of the wide shots of a contest, but not the one with this number, which was the last. */
export function contestWide(c: ContestCamera, s: Surroundings, last: number): { rig: Rig; number: number } {
  const others = c.wide.map((_, i) => i).filter((i) => i !== last), number = others[Math.floor(s.random() * others.length)];
  return { rig: c.wide[number](s), number };
}
