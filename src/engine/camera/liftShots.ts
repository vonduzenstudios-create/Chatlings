import { PLACE_NAMES, type Vec3 } from '../../shared';
import { LINES, type LineId } from '../lift/line';
import { lastCabin, LIFT_TIMING } from '../lift/lift';
import { byHill, LANDING } from '../sim/cheeseHill';
import { CROWN, onWay } from '../sim/crown';
import { COUNTDOWN } from './games';
import { aboveGround, glide, type Rig, type Surroundings } from './rigs';

/** How the way up by cable car is filmed: the platform, a cabin over the land, the upper station, and the last bit on foot. */

export type LiftPart = 'lift-board' | 'lift-ride' | 'lift-top' | 'lift-gate';

/** When each begins, in seconds before the start, and how long it takes. In between, the camera is free for whatever goes on in town. */
const TIMES = Object.fromEntries((Object.keys(LINES) as LineId[]).map((id) => [id, { 'lift-board': [lastCabin(id) + 22, 9], 'lift-ride': [lastCabin(id) + 6, 12], 'lift-top': [LIFT_TIMING.there - 1, 11], 'lift-gate': [LIFT_TIMING.there - 12, 12] }])) as Record<LineId, Record<LiftPart, [before: number, seconds: number]>>;

export function liftPart(id: LineId, startsAt: number, time: number): LiftPart | null {
  const left = startsAt - time, times = TIMES[id];
  if (left <= COUNTDOWN) return null;
  return (Object.keys(times) as LiftPart[]).find((part) => left <= times[part][0] && left > times[part][0] - times[part][1]) ?? null;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Beside a cabin on its way up, first looking back at it over the town, then on to the mountain. */
function along(id: LineId, s: Surroundings, seconds: number): Rig {
  const line = LINES[id], now = s.time(), riders = (cabin: number) => { const c = line.cabinAt(cabin, now); return s.people.filter((p) => p.visible && Math.hypot(p.x - c.x, p.z - c.z) < 1.4 && Math.abs(p.y - c.y) < 2).length; };
  // One that is just leaving, and better one with people in it than an empty one.
  const cabin = [-3, -5, -8, -11].map((ago) => line.nextCabin('up', now + ago).cabin).reduce((best, c) => (Math.min(3, riders(c)) > Math.min(3, riders(best)) ? c : best));
  return {
    move(t, _dt, out) {
      const c = line.cabinAt(cabin, s.time()), k = ease(t / seconds), at: Vec3 = line.beside(c.t + mix(7, -8, k), 2.7 + mix(5.5, 7, k), mix(2.6, 4.2, k));
      out.eye.set(at.x, at.y, at.z);
      aboveGround(out.eye, 2);
      out.at.set(c.x, c.y + mix(1.4, 2.4, k), c.z);
      out.fov = 50;
    },
  };
}

/** In the yard of the castle on Cheese Mountain, or beside it: metres down the hill from the start, to the right, and up. */
const yard = (s: number, u: number, up: number): Vec3 => ({ ...byHill(s, u), y: LANDING.y + up });

interface Way { place: string; summit: string; captions: Record<LiftPart, string>; /** How the arrival and the last bit on foot are filmed, from one end of a glide to the other. */ top: Glide; gate: Glide }
type Glide = [from: { eye: Vec3; at: Vec3 }, to: { eye: Vec3; at: Vec3 }, fov: number];
const { crown } = LINES;
const WAYS: Record<LineId, Way> = {
  crown: {
    place: PLACE_NAMES.cablecar, summit: PLACE_NAMES.crown,
    captions: { 'lift-board': 'All aboard for the Frozen Crown', 'lift-ride': 'Up into the mountains', 'lift-top': 'Everybody out at the Frozen Crown', 'lift-gate': 'Onto the ice' },
    // People pour out of the cabins, with the town and the sea far below.
    top: [{ eye: crown.beside(crown.span + 21, -5, 6), at: crown.beside(crown.span, 0, 2) }, { eye: crown.beside(crown.span + 15, 1.5, 3.4), at: crown.beside(crown.span, 2.4, 1.6) }, 50],
    // Over their heads, through the gate, and the whole lake opens up.
    gate: [{ eye: onWay(95, 0, CROWN.terrace + 7.5), at: onWay(60, 0, 5) }, { eye: onWay(66, 0, CROWN.terrace + 7), at: onWay(-40, 0, 12) }, 56],
  },
  cheese: {
    place: PLACE_NAMES.cheeselift, summit: PLACE_NAMES.cheese,
    captions: { 'lift-board': 'All aboard for Cheese Mountain', 'lift-ride': 'Up along the north coast', 'lift-top': 'Everybody out at the castle', 'lift-gate': 'Through the castle to the starting line' },
    // Behind the station, where they come out between the tower and the keep.
    top: [{ eye: yard(-42.5, -12, 5), at: yard(-49.5, -24, 1.8) }, { eye: yard(-40, -12.2, 3.3), at: yard(-49, -22, 1.4) }, 56],
    // From those who come running into the yard over to the crowd that waits in the gate.
    gate: [{ eye: yard(-15, 7, 5.6), at: yard(-37, -12, 1.4) }, { eye: yard(-18.5, 9.5, 6.4), at: yard(0, -4.5, 0.6) }, 54],
  },
};

export function liftShot(id: LineId, part: LiftPart, s: Surroundings): { rig: Rig; place: string; caption: string } {
  const [, seconds] = TIMES[id][part], { place, summit, captions, top, gate } = WAYS[id], line = LINES[id], caption = captions[part];
  switch (part) {
    // From the way in, over the ones who wait, with the cabins going up the mountain behind them.
    case 'lift-board': return { rig: glide({ eye: line.beside(-15, 7, 5), at: line.beside(4, 1, 2.4) }, { eye: line.beside(-13.5, 0.5, 3), at: line.beside(4, 1, 2.6) }, 50, seconds + 1), place, caption };
    case 'lift-ride': return { rig: along(id, s, seconds), place, caption };
    case 'lift-top': return { rig: glide(top[0], top[1], top[2], seconds + 1), place: summit, caption };
    case 'lift-gate': return { rig: glide(gate[0], gate[1], gate[2], seconds + 1), place: summit, caption };
  }
}
