import { PLACE_NAMES, type Vec3 } from '../../shared';
import { beside, cabinAt, nextCabin, SPAN } from '../lift/line';
import { LIFT_TIMING } from '../lift/lift';
import { CROWN, onWay } from '../sim/crown';
import { COUNTDOWN } from './games';
import { aboveGround, glide, type Rig, type Surroundings } from './rigs';

/** How the way up to the Frozen Crown is filmed: the platform, a cabin over the forest, the upper station, and in through the gate. */

export type LiftPart = 'lift-board' | 'lift-ride' | 'lift-top' | 'lift-gate';

/** When each begins, in seconds before the start, and how long it takes. In between, the camera is free for whatever goes on in town. */
const TIMES: Record<LiftPart, [before: number, seconds: number]> = { 'lift-board': [LIFT_TIMING.leaves + 22, 9], 'lift-ride': [LIFT_TIMING.leaves + 6, 12], 'lift-top': [LIFT_TIMING.there - 1, 11], 'lift-gate': [LIFT_TIMING.there - 12, 12] };

export function liftPart(startsAt: number, time: number): LiftPart | null {
  const left = startsAt - time;
  if (left <= COUNTDOWN) return null;
  return (Object.keys(TIMES) as LiftPart[]).find((part) => left <= TIMES[part][0] && left > TIMES[part][0] - TIMES[part][1]) ?? null;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Beside a cabin on its way up, first looking back at it over the town, then on to the mountain. */
function along(s: Surroundings, seconds: number): Rig {
  const now = s.time(), riders = (cabin: number) => { const c = cabinAt(cabin, now); return s.people.filter((p) => p.visible && Math.hypot(p.x - c.x, p.z - c.z) < 1.4 && Math.abs(p.y - c.y) < 2).length; };
  // One that is just leaving, and better one with people in it than an empty one.
  const cabin = [-3, -5, -8, -11].map((ago) => nextCabin('up', now + ago).cabin).reduce((best, c) => (Math.min(3, riders(c)) > Math.min(3, riders(best)) ? c : best));
  return {
    move(t, _dt, out) {
      const c = cabinAt(cabin, s.time()), k = ease(t / seconds), at: Vec3 = beside(c.t + mix(7, -8, k), 2.7 + mix(5.5, 7, k), mix(2.6, 4.2, k));
      out.eye.set(at.x, at.y, at.z);
      aboveGround(out.eye, 2);
      out.at.set(c.x, c.y + mix(1.4, 2.4, k), c.z);
      out.fov = 50;
    },
  };
}

export function liftShot(part: LiftPart, s: Surroundings): { rig: Rig; place: string; caption: string } {
  const [, seconds] = TIMES[part];
  switch (part) {
    // From the way in, over the ones who wait, with the cabins going up the mountain behind them.
    case 'lift-board': return { rig: glide({ eye: beside(-15, 7, 5), at: beside(4, 1, 2.4) }, { eye: beside(-13.5, 0.5, 3), at: beside(4, 1, 2.6) }, 50, seconds + 1), place: PLACE_NAMES.cablecar, caption: 'All aboard for the Frozen Crown' };
    case 'lift-ride': return { rig: along(s, seconds), place: PLACE_NAMES.cablecar, caption: 'Up over the forest' };
    // People pour out of the cabins, with the town and the sea far below.
    case 'lift-top': return { rig: glide({ eye: beside(SPAN + 21, -5, 6), at: beside(SPAN, 0, 2) }, { eye: beside(SPAN + 15, 1.5, 3.4), at: beside(SPAN, 2.4, 1.6) }, 50, seconds + 1), place: PLACE_NAMES.crown, caption: 'Everybody out at the Frozen Crown' };
    // Over their heads, through the gate, and the whole lake opens up.
    case 'lift-gate': return { rig: glide({ eye: onWay(95, 0, CROWN.terrace + 7.5), at: onWay(60, 0, 5) }, { eye: onWay(66, 0, CROWN.terrace + 7), at: onWay(-40, 0, 12) }, 56, seconds + 1), place: PLACE_NAMES.crown, caption: 'Onto the ice' };
  }
}
