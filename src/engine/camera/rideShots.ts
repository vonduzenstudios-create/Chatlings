import { sheet } from '../sim/atlas';
import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import type { Person } from '../feed';
import { LAP_TIME, MARKS, partAt, passes, type Frame } from '../fair/coaster';
import { cabinAt, carFrame, CAROUSEL, inFrame, RIDES, seatAt, serpentAt, unitOf, visitOf, type Seat } from '../fair/rides';
import type { Rig, Surroundings } from './rigs';

/** On the rides at Whirligig Pier. Two of the cameras are bolted to the train, so they go round the loop with it. */

export type RideShot = 'ride-face' | 'ride-over' | 'ride-chase' | 'ride-planted' | 'ride-cabin' | 'ride-view' | 'ride-horse' | 'ride-turning';

/** Good places to watch the train go by from. All stand clear of the track. */
const TRIPODS: Vec3[] = [{ x: 281, y: 2.6, z: 107 }, { x: 316, y: 7, z: 110 }, { x: 250, y: 4, z: 107 }, { x: 214, y: 6, z: 103 }, { x: 304, y: 3.4, z: 70 }].map(({ x, y, z }) => sheet('pier').at(x, y, z));
const set = (out: THREE.Vector3, { x, y, z }: Vec3) => out.set(x, y, z);
const approach = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);

/** Which shots suit somebody in this seat, and how likely each is. */
export function rideShots({ ride, seat }: Seat): [RideShot, number][] {
  if (ride === 'wheel') return [['ride-cabin', 2], ['ride-view', 1.5]];
  if (ride === 'carousel') return [['ride-horse', 2], ['ride-turning', 1]];
  // From the serpent's head, only the first row can be seen well.
  return seat % RIDES.coaster.seats < 2 ? [['ride-face', 4], ['ride-chase', 1]] : [['ride-over', 1.4], ['ride-chase', 2], ['ride-planted', 1.2]];
}

/** Seconds that such a shot should last. On the rollercoaster, never cut away between the top and the end of the loop. */
export function rideSeconds(seat: Seat, time: number, random: () => number): number {
  if (seat.ride !== 'coaster') return 8 + random() * 4;
  const rolling = visitOf('coaster', unitOf(seat), time).since - RIDES.coaster.stays, past = passes(MARKS.hill) - rolling;
  if (rolling < 0) return Math.max(5, 4 - rolling);
  return past > 0 && past < 22 ? Math.max(5, past + 1.5) : Math.max(5, Math.min(9, LAP_TIME - rolling));
}

/** On a camera arm fixed to a car. The arm bends a little, so that the picture isn't as stiff as the car. */
function bolted(frameNow: () => Frame, eye: Vec3, at: Vec3, fov: number): Rig {
  const up = new THREE.Vector3(), goal = new THREE.Vector3();
  let fresh = true;
  return {
    move(_t, dt, out) {
      const f = frameNow();
      set(out.eye, inFrame(f, eye.x, eye.y, eye.z));
      set(out.at, inFrame(f, at.x, at.y, at.z));
      set(goal, f.up);
      if (fresh) up.copy(goal);
      else up.lerp(goal, approach(dt, 0.12)).normalize();
      fresh = false;
      out.up?.copy(up);
      out.fov = fov;
    },
  };
}

/** A drone that keeps up with a train on the side of the open sea. */
export function chase(s: Surroundings, train: number): Rig {
  const eye = new THREE.Vector3(), at = new THREE.Vector3(), goal = new THREE.Vector3();
  let fresh = true;
  return {
    move(_t, dt, out) {
      const { at: p, ahead } = carFrame(serpentAt(s.time(), train).s, 1.5);
      goal.set(p.x + ahead.x * 3.5, Math.max(3.5, p.y * 0.85 + 2.6), Math.max(p.z, 90) + 13);
      if (fresh) { eye.copy(goal); set(at, p); }
      eye.lerp(goal, approach(dt, 0.5));
      at.lerp(goal.set(p.x + ahead.x, p.y + 0.6 + ahead.y, p.z + ahead.z), approach(dt, 0.09));
      fresh = false;
      out.eye.copy(eye);
      out.at.copy(at);
      out.fov = 44;
    },
  };
}

/** Stands still and pans as the train comes past. */
function planted(s: Surroundings, train: number): Rig {
  const place = (after: number) => carFrame(serpentAt(s.time() + after, train).s, 1.5).at, soon = place(3);
  const from = TRIPODS.reduce((a, b) => (far(a, soon) < far(b, soon) ? a : b)), at = goalOf(place(0)).clone();
  return {
    move(_t, dt, out) {
      at.lerp(goalOf(place(0)), approach(dt, 0.1));
      set(out.eye, from);
      out.at.copy(at);
      out.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(5.5 / out.eye.distanceTo(at))), 20, 58);
    },
  };
}
const goal = new THREE.Vector3();
const goalOf = ({ x, y, z }: Vec3) => goal.set(x, y + 0.7, z);
const far = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The front two with everybody else behind them, from the head of the serpent. */
export const facingRiders = (s: Surroundings, train: number): Rig => bolted(() => carFrame(serpentAt(s.time(), train).s, 0), { x: 0.3, y: 1.95, z: 2.5 }, { x: 0, y: 0.95, z: -0.4 }, 62);

export function rideRig(kind: RideShot, s: Surroundings, p: Person): Rig | null {
  const { seat } = p;
  if (!seat) return null;
  const unit = unitOf(seat), side = s.random() < 0.5 ? 1 : -1, k = seat.seat % RIDES[seat.ride].seats;
  switch (kind) {
    case 'ride-face': return facingRiders(s, unit);
    // Above and behind them, looking on down the track.
    case 'ride-over': return bolted(() => carFrame(serpentAt(s.time(), unit).s, Math.floor(k / 4)), { x: 0.3 * side, y: 3.5, z: -3.9 }, { x: 0, y: 0.9, z: 2.6 }, 58);
    case 'ride-chase': return chase(s, unit);
    case 'ride-planted': return planted(s, unit);
    // Outside the cabin, going round with it.
    case 'ride-cabin': case 'ride-view': return {
      move(t, _dt, out) {
        const { x, y, z } = cabinAt(s.time(), unit), front = k < 2 ? -1 : 1, view = kind === 'ride-view';
        // From the front their faces, and from the other side what they see.
        out.eye.set(x + side * (2.6 - t * 0.12), y + (view ? 1.5 : -0.95), z + front * (view ? -8 : 5));
        out.at.set(x, y - (view ? 1.6 : 1.2), z + (view ? front * 2 : 0));
        out.fov = view ? 52 : 42;
      },
    };
    case 'ride-horse': return {
      move(t, _dt, out) {
        const h = seatAt(seat, s.time()), a = Math.atan2(h.x - CAROUSEL.x, h.z - CAROUSEL.z) + 0.42 - t * 0.02;
        out.eye.set(CAROUSEL.x + Math.sin(a) * 8.6, CAROUSEL.y + 1.7, CAROUSEL.z + Math.cos(a) * 8.6);
        out.at.set(h.x, CAROUSEL.y + 1.35, h.z);
        out.fov = 42;
      },
    };
    case 'ride-turning': {
      const a = (s.random() - 0.5) * 1.2 + (side > 0 ? 1.3 : 0.4);
      return {
        move(t, _dt, out) {
          out.eye.set(CAROUSEL.x + Math.sin(a + t * 0.03) * 13, 3.4, CAROUSEL.z + Math.cos(a + t * 0.03) * 13);
          out.at.set(CAROUSEL.x, 2.7, CAROUSEL.z);
          out.fov = 48;
        },
      };
    }
  }
}

/** A train with people on it that is worth a look from outside, over the next few seconds. */
export function thrill(people: readonly Person[], time: number): number | null {
  for (let train = 0; train < RIDES.coaster.units; train++) {
    const { s } = serpentAt(time, train), part = partAt(s);
    if (part !== 'station' && part !== 'brakes' && s > MARKS.crest - 22 && s < MARKS.hill && people.some((p) => p.seat?.ride === 'coaster' && unitOf(p.seat) === train)) return train;
  }
  return null;
}
