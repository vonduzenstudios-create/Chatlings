import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import { trainAt } from '../sim/transit';
import { RAIL_Z } from '../sim/world';
import { city, type Rig, type Surroundings } from './rigs';

/** Drone flights that show the world rather than one person. All stay well above the rooftops. */

const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

interface Flight {
  kind: string;
  seconds: number;
  fov: number;
  /** Points to fly through, and points to look at on the way. */
  eye: Vec3[];
  at: Vec3[];
}

export const FLIGHTS: Flight[] = [
  // In from the sea, over the pier and the railway, to the monument with the town hall behind it.
  { kind: 'aerial-arrival', seconds: 13, fov: 46, eye: [V(34, 12, 128), V(27, 15, 96), V(10, 19, 62), V(3, 24, 38)], at: [V(22, 5, 40), V(12, 5, 20), V(2, 6, 6), V(0, 5, -4)] },
  // Along the waterline, with the town going by behind the beach.
  { kind: 'aerial-coast', seconds: 13, fov: 44, eye: [V(-68, 13, 84), V(-30, 11, 80), V(8, 11, 82), V(40, 14, 92)], at: [V(-26, 2, 40), V(-2, 2, 34), V(22, 2, 36), V(26, 2, 36)] },
  // Low over the roofs from the end of town, and round the front of the square.
  { kind: 'aerial-roofs', seconds: 13, fov: 50, eye: [V(-74, 24, -8), V(-44, 20, 0), V(-14, 21, 22), V(20, 25, 28)], at: [V(-36, 3, -6), V(-4, 5, 0), V(0, 6, 4), V(4, 4, -2)] },
  // Out of the hills behind the town, until the sea comes into view.
  { kind: 'aerial-hills', seconds: 14, fov: 48, eye: [V(-34, 18, -112), V(-26, 22, -84), V(-14, 29, -58), V(2, 36, -36)], at: [V(-10, 8, -50), V(0, 6, -10), V(2, 4, 12), V(8, 0, 34)] },
  // Straight up from the square, until the whole town fits.
  { kind: 'aerial-rise', seconds: 12, fov: 46, eye: [V(7, 12, 32), V(13, 26, 46), V(18, 42, 62), V(22, 58, 80)], at: [V(0, 7, 8), V(0, 3, 8), V(1, 0, 6), V(2, 0, 2)] },
  // A wide turn round the far side, over the houses at the edge of town.
  { kind: 'aerial-round', seconds: 14, fov: 44, eye: [V(88, 34, 34), V(84, 30, -8), V(62, 30, -48), V(22, 34, -76)], at: [V(22, 0, 8), V(14, 2, 4), V(6, 3, 2), V(0, 3, 4)] },
];

/** `back` flies it the other way round. */
export function fly(f: Flight, back = false): Rig {
  const curve = (points: Vec3[]) => {
    const list = points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    return new THREE.CatmullRomCurve3(back ? list.reverse() : list, false, 'centripetal');
  };
  const eye = curve(f.eye), at = curve(f.at);
  return {
    move(t, _dt, out) {
      const k = Math.min(1, t / f.seconds);
      eye.getPointAt(k, out.eye);
      at.getPointAt(k, out.at);
      out.fov = f.fov;
    },
  };
}

/** Which flights still make sense backwards. */
const EITHER_WAY = new Set(['aerial-coast', 'aerial-round']);

/** Looking almost straight down on the streets, turning slowly. */
function birdsEye(random: () => number): Rig {
  const x = -18 + random() * 36, z = -14 + random() * 26, start = random() * 6.28, turn = random() < 0.5 ? -0.035 : 0.035;
  return {
    move(t, _dt, out) {
      const a = start + turn * t;
      out.eye.set(x + Math.sin(a) * 14, 52 - t * 0.9, z + Math.cos(a) * 14);
      out.at.set(x, 0, z);
      out.fov = 46;
    },
  };
}

/** Flying beside the train. */
function besideTrain(s: Surroundings): Rig {
  return {
    move(t, _dt, out) {
      const x = trainAt(s.time()).x - 14;
      out.eye.set(x - 16 + t * 2.2, 15 - t * 0.3, RAIL_Z + 27);
      out.at.set(x + 4, 1, RAIL_Z - 4);
      out.fov = 46;
    },
  };
}
const TRAIN_FLIGHT = 7;

/** Is the train rolling, with somewhere to go, for long enough to fly beside it? */
export function trainRolls(time: number, seconds = TRAIN_FLIGHT) {
  const now = trainAt(time), soon = trainAt(time + seconds);
  return now.running && now.x > -115 && now.x < 60 && !soon.atStation && soon.running && soon.x < 120;
}

export interface Aerial { kind: string; rig: Rig; seconds: number }

/** Picks a flight, leaving out the ones seen lately. */
export function pickAerial(s: Surroundings, lately: string[]): Aerial {
  const { random } = s;
  if (!lately.includes('aerial-train') && trainRolls(s.time())) return { kind: 'aerial-train', rig: besideTrain(s), seconds: TRAIN_FLIGHT };
  const options: (() => Aerial)[] = [];
  const add = (kind: string, make: () => Omit<Aerial, 'kind'>) => { if (!lately.includes(kind)) options.push(() => ({ kind, ...make() })); };
  for (const f of FLIGHTS) add(f.kind, () => ({ rig: fly(f, EITHER_WAY.has(f.kind) && random() < 0.5), seconds: f.seconds }));
  add('aerial-above', () => ({ rig: birdsEye(random), seconds: 11 }));
  // Drifting round the whole town, mostly from over the sea.
  add('aerial-town', () => ({
    rig: city((random() - 0.5) * 2.4, (random() < 0.5 ? -1 : 1) * (0.012 + random() * 0.012), 78 + random() * 22, 36 + random() * 22),
    seconds: 8 + random() * 3,
  }));
  return options[Math.floor(random() * options.length)]();
}
