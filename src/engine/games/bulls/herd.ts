import { Curve } from '../../sim/curve';
import { CORNERS, STREETS, type Corner } from '../../sim/streets';
import { inRing, RING } from './ring';

/**
 * The way through town that the bulls take, and where each of them is at any moment. All of it is planned ahead, so
 * the town, the cameras and the drawing work it out from a few numbers and always agree, although news comes only twice a second.
 */

// --- The way ----------------------------------------------------------------

/** From the station along the shore, round the east and the north of town, past the town hall, and out in the west. */
export const STOPS: Corner[] = ['station', 'south', 'dojo', 'east', 'farEast', 'bend', 'north', 'hall', 'hallWest', 'hillWest'];
/** How much of a street before and after a corner goes into the bend. */
const BEND = 6.5;
const P = (x: number, z: number, y = 0) => ({ x, y, z });
/** How high the country road to the north lies where it crosses the lane. It comes down for that, see countryRoads.ts. */
export const ROAD_CROSSING = 1;
/** Off the street in the west, between two gardens, over the running track and through the hills behind the sky tower, to the gate of the Bullring.
 * The last number is the height. The land is cut and filled to meet it (land.ts), so it has to stay gentle, and level where the track and the road cross. */
const LANE = [P(-50.6, -31.6), P(-54.6, -33.6), P(-56.6, -38.5), P(-57.8, -45), P(-60.4, -52.5), P(-64.4, -62), P(-69, -73), P(-76, -86, 0.15), P(-88, -99, 1), P(-104, -110, 2.5), P(-122, -120, 4.2), P(-138, -132, 4.7), P(-152, -147, 3.7), P(-166, -160, 1.6), P(-171.5, -164, ROAD_CROSSING), P(-180, -170.5, ROAD_CROSSING), P(inRing(-34, 0).x, inRing(-34, 0).z), P(inRing(-28, 0).x, inRing(-28, 0).z)];
/** Through the gate, and over to the side, where it goes round and round. */
const THROUGH = 13;
const WAY_IN = [-24, -20, -16, -13, -10.4, -7.8, -5.2, -2.6, -1.3, 0].map((a) => { const k = Math.max(0, a + THROUGH) / THROUGH, p = inRing(a, RING.run * k * k * (3 - 2 * k)); return P(p.x, p.z); });

function lay() {
  const points: { x: number; y: number; z: number }[] = [];
  STOPS.slice(1).forEach((to, i) => {
    const from = STOPS[i], street = STREETS.find((s) => (s.from === from && s.to === to) || (s.from === to && s.to === from))!;
    const { line } = street, along = (s: number) => line.at(street.to === from ? line.length - s : s);
    for (let s = i ? BEND : 0; s < line.length - BEND; s += 3) points.push(along(s));
    const [x, z] = CORNERS[to], a = along(line.length - BEND);
    const next = STOPS[i + 2], street2 = STREETS.find((s) => (s.from === to && s.to === (next ?? 'farWest')) || (s.from === (next ?? 'farWest') && s.to === to))!;
    const b = street2.line.at(street2.from === to ? BEND : street2.line.length - BEND);
    for (let k = 0; k < 6; k++) {
      const t = k / 6, u = (1 - t) ** 2, v = 2 * t * (1 - t), w = t ** 2;
      points.push({ x: a.x * u + x * v + b.x * w, y: 0, z: a.z * u + z * v + b.z * w });
    }
    if (!next) points.push({ ...b, y: 0 });
  });
  return new Curve([...points.map((p) => P(p.x, p.z)), ...LANE, ...WAY_IN]);
}

const ROUTE = lay();
/** The part of it that isn't a street, for whoever draws it and keeps it clear. */
export const BULL_LANE = new Curve([...LANE, WAY_IN[0]]);
/** Metres to where the way begins to go round and round in the ring, and how long one round is. */
export const LOOP = ROUTE.length;
export const ROUND = RING.run * Math.PI * 2;
/** Metres to the gate of the ring. */
export const RING_GATE = ROUTE.nearest(inRing(-RING.wall, 0).x, inRing(-RING.wall, 0).z, 3)!.s;
/** Where the pen stands, across the corner by the station, the gate that opens, and where the first bull waits behind it. */
export const PEN = { from: -10, gate: 12, nose: 10 };
/** How far from the middle people can run. Beyond that are the lamps and the front gardens. */
export const HALF = 3;
/** From the middle of the way to the alley behind the fence in the ring, where people are safe. */
export const ALLEY = (RING.fence + RING.front) / 2 - RING.run;
export const FENCE = RING.fence - RING.run;
/** Where they stop for the flowers, by the town hall. */
export const FLOWERS = ROUTE.nearest(CORNERS.hall[0], CORNERS.hall[1], 9)!.s + 3;

/** Some metres along the way, and to the right of its middle, with the height that people stand on there. It goes straight on before the start, and round for ever in the ring. */
export function onRoute(s: number, u: number) {
  if (s > LOOP) {
    const a = (s - LOOP) / RING.run, r = RING.run + u, { x, z } = inRing(Math.sin(a) * r, Math.cos(a) * r);
    return { x, y: 0, z, heading: RING.gate + Math.PI + a };
  }
  const p = ROUTE.at(s), over = Math.min(0, s), sin = Math.sin(p.heading), cos = Math.cos(p.heading);
  return { x: p.x + sin * over - cos * u, y: p.y, z: p.z + cos * over + sin * u, heading: p.heading };
}

/** Where on the way somebody is. In the ring that could be any round, so it is the one that is nearest to `about`. */
export function routeAt(x: number, z: number, within = 14, about = LOOP): { s: number; u: number; d: number } | null {
  const dx = x - RING.x, dz = z - RING.z, r = Math.hypot(dx, dz);
  if (r < RING.front + 0.5 && about > LOOP - RING.fence) {
    const s = Math.sin(RING.gate), c = Math.cos(RING.gate), ahead = -(dx * s + dz * c), right = dx * c - dz * s;
    // Not before the way in has come round to the side, unless they are well into it.
    if (about > LOOP || ahead > 0) {
      const a = LOOP + Math.atan2(ahead, right) * RING.run;
      return { s: Math.max(LOOP, a + Math.round((about - a) / ROUND) * ROUND), u: r - RING.run, d: Math.abs(r - RING.run) };
    }
  }
  const near = ROUTE.nearest(x, z, within);
  return near && { s: near.s, u: near.d * near.side, d: near.d };
}

// --- The herd ---------------------------------------------------------------

/** Metres per second through the streets, and just after they have been at the flowers. */
export const PACE = 5.48;
const ANGRY = 7.4;
/** Round and round in the ring. */
const CIRCLING = 4.4;
/** How long they stay at the flowers. */
const STAY = 9;

/** From one place to another, at a speed that changes evenly. */
export interface Leg { at: number; takes: number; s: number; v0: number; v1: number }

/** The whole run, from the moment that the gate opens. */
export function planRun(opens: number): Leg[] {
  const legs: Leg[] = [];
  let at = opens, s = PEN.nose;
  const go = (metres: number, v0: number, v1: number) => {
    const takes = (2 * metres) / (v0 + v1);
    legs.push({ at, takes, s, v0, v1 });
    at += takes;
    s += metres;
  };
  go(12, 0, PACE);
  go(FLOWERS - 7 - s, PACE, PACE);
  go(FLOWERS - s, PACE, 0);
  legs.push({ at, takes: STAY, s, v0: 0, v1: 0 });
  at += STAY;
  go(9, 0, ANGRY);
  go(30, ANGRY, ANGRY);
  go(12, ANGRY, PACE);
  go(LOOP + 4 - s, PACE, PACE);
  go(8, PACE, CIRCLING);
  legs.push({ at, takes: 1e6, s, v0: CIRCLING, v1: CIRCLING });
  return legs;
}

/** There is nobody left to run after. They slow down, in a moment, and stand still. */
export function comeToRest(legs: Leg[], time: number) {
  const at = time + 0.6, { s, v } = herdAt(legs, at), takes = 2.4;
  while (legs[legs.length - 1].at > at) legs.pop();
  legs.push({ at, takes, s, v0: v, v1: 0 }, { at: at + takes, takes: 1e6, s: s + (v * takes) / 2, v0: 0, v1: 0 });
}

function last(legs: readonly Leg[], is: (l: Leg) => boolean): Leg | undefined {
  for (let i = legs.length - 1; i >= 0; i--) if (is(legs[i])) return legs[i];
}

/** The time that the front of the herd gets somewhere. */
export function when(legs: readonly Leg[], s: number): number {
  const leg = last(legs, (l) => l.s <= s)!;
  const a = (leg.v1 - leg.v0) / leg.takes, far = s - leg.s;
  return leg.at + (Math.abs(a) < 1e-6 ? far / Math.max(leg.v0, 0.1) : (-leg.v0 + Math.sqrt(leg.v0 ** 2 + 2 * a * far)) / a);
}

/** Where the front of the herd is, and how fast it goes. */
export function herdAt(legs: readonly Leg[], time: number): { s: number; v: number } {
  const leg = last(legs, (l) => l.at <= time);
  if (!leg) return { s: PEN.nose, v: 0 };
  const t = Math.min(leg.takes, time - leg.at), a = (leg.v1 - leg.v0) / leg.takes;
  return { s: leg.s + leg.v0 * t + (a * t * t) / 2, v: leg.v0 + a * t };
}

// --- One bull ---------------------------------------------------------------

export const BULLS = ['Buttercup', 'Gerald', 'Duchess', 'Norman', 'Biscuit', 'Colin', 'Petunia', 'Clive', 'Mabel', 'Trevor', 'Pudding', 'Doris', 'Kevin', 'Agnes'];
/** Half as long and half as wide as a bull. */
export const BULL = { long: 1.25, wide: 0.55 };

/** One of them has picked somebody out. It gets there after `takes` seconds, `reach` metres in front of its place in the herd. */
export interface Charge {
  bull: number; at: number; takes: number; reach: number; u: number;
  /** Whom it is after. */
  id: number;
  /** It stops there, instead of dropping back into the herd. */
  stays?: boolean;
}
/** Seconds to drop back again. */
export const BACK = 3.2;

export interface BullAt { s: number; u: number; /** 0 to 1, how much it is charging. */ rage: number }

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Two by two, never quite level, and wider apart when they stand still. */
function placeOf(i: number, v: number, time: number) {
  const row = i >> 1, loose = 1 - Math.min(1, v / 3);
  return {
    s: -row * 2.7 - (i % 2) * 1.2 - ((i * 7) % 5) * 0.15,
    u: (i % 2 ? 1 : -1) * (0.95 + ((i * 3) % 4) * 0.17 + loose * 0.75) + Math.sin(time * 0.8 + i * 2.1) * 0.3 * Math.min(1, v / 3),
  };
}

export function bullAt(legs: readonly Leg[], charges: readonly Charge[], i: number, time: number): BullAt {
  const herd = herdAt(legs, time), place = placeOf(i, herd.v, time);
  let s = herd.s + place.s, { u } = place, rage = 0;
  for (const c of charges) if (c.bull === i && time > c.at) {
    const t = (time - c.at) / c.takes;
    if (c.stays) {
      const k = 1 - (1 - Math.min(1, t)) ** 2;
      s += (c.reach - place.s) * k;
      u += (c.u - u) * smooth(t * 1.4);
      rage = t < 1 ? 1 : 0;
      continue;
    }
    const back = (time - c.at - c.takes) / BACK;
    if (back >= 1) continue;
    const k = back > 0 ? 1 - smooth(back) : t ** 1.7;
    s += (c.reach - place.s) * k;
    u += (c.u - u) * (back > 0 ? 1 - smooth(back * 1.3) : smooth(t * 1.25));
    rage = back > 0 ? Math.max(0, 1 - back * 2) : Math.min(1, t * 3);
  }
  return { s, u, rage };
}

/** How many bulls there are for so many people. */
export const herdOf = (people: number) => Math.round(Math.min(BULLS.length, 5 + people / 70));
