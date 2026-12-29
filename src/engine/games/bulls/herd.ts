import { Curve } from '../../sim/curve';
import { RAIL, RAIL_Z } from '../../sim/rail';
import { CORNERS, STREETS, type Corner } from '../../sim/streets';
import { trainNear } from '../../sim/transit';
import { sandHeight } from '../../sim/world';

/**
 * The way through town that the bulls take, and where each of them is at any moment. All of it is planned ahead, so
 * the town, the cameras and the drawing work it out from a few numbers and always agree, although news comes only twice a second.
 */

// --- The way ----------------------------------------------------------------

/** From the station round the west of town, past the town hall, round the north and the east, and down to the sea. */
export const STOPS: Corner[] = ['station', 'west', 'farWest', 'hillWest', 'hallWest', 'hall', 'north', 'bend', 'farEast', 'east', 'dojo'];
/** How much of a street before and after a corner goes into the bend. */
const BEND = 6.5;
const SAND = [{ x: 24, y: 0, z: 34 }, { x: 24, y: 0, z: 42 }, { x: 23.4, y: 0, z: 47 }, { x: 22.6, y: 0, z: 51 }];

function lay() {
  const points: { x: number; y: number; z: number }[] = [];
  STOPS.slice(1).forEach((to, i) => {
    const from = STOPS[i], street = STREETS.find((s) => (s.from === from && s.to === to) || (s.from === to && s.to === from))!;
    const { line } = street, along = (s: number) => line.at(street.to === from ? line.length - s : s);
    for (let s = i ? BEND : 0; s < line.length - BEND; s += 3) points.push(along(s));
    const [x, z] = CORNERS[to], a = along(line.length - BEND);
    const next = STOPS[i + 2], street2 = next && STREETS.find((s) => (s.from === to && s.to === next) || (s.from === next && s.to === to))!;
    const b = street2 ? street2.line.at(street2.from === to ? BEND : street2.line.length - BEND) : { x, z: z + BEND };
    for (let k = 0; k < 6; k++) {
      const t = k / 6, u = (1 - t) ** 2, v = 2 * t * (1 - t), w = t ** 2;
      points.push({ x: a.x * u + x * v + b.x * w, y: 0, z: a.z * u + z * v + b.z * w });
    }
    if (!street2) points.push({ ...b, y: 0 });
  });
  return new Curve([...points, ...SAND].map((p) => ({ x: p.x, y: 0, z: p.z })));
}

export const ROUTE = lay();
/** Metres to the water's edge. */
export const SHORE = ROUTE.length;
/** Where the pen stands, across the corner by the station, the gate that opens, and where the first bull waits behind it. */
export const PEN = { from: -10, gate: 12, nose: 10 };
/** How far from the middle people can run. Beyond that are the lamps and the front gardens. */
export const HALF = 3;
/** Where the way crosses the railway. */
export const RAILS = ROUTE.nearest(24, RAIL_Z, 5)!.s;
const RAILS_ON_LINE = RAIL.nearest(24, RAIL_Z, 5)!.s;
/** Where they stop for the flowers, by the town hall. */
export const FLOWERS = ROUTE.nearest(CORNERS.hall[0], CORNERS.hall[1], 9)!.s + 3;

export function groundAt(z: number) {
  if (z < 42) return 0;
  const down = Math.min(1, (z - 42) / 4);
  return sandHeight(z, -0.3 * down * down * (3 - 2 * down));
}

/** Some metres along the way, and to the right of its middle. It goes on straight past both ends. */
export function onRoute(s: number, u: number) {
  const p = ROUTE.at(s), over = s > SHORE ? s - SHORE : Math.min(0, s), sin = Math.sin(p.heading), cos = Math.cos(p.heading);
  const x = p.x + sin * over - cos * u, z = p.z + cos * over + sin * u;
  return { x, y: groundAt(z), z, heading: p.heading };
}

export function routeAt(x: number, z: number, within = 14): { s: number; u: number; d: number } | null {
  const near = ROUTE.nearest(x, z, within);
  return near && { s: near.s, u: near.d * near.side, d: near.d };
}

// --- The herd ---------------------------------------------------------------

/** Metres per second through the streets, and just after they have been at the flowers. */
export const PACE = 5.3;
const ANGRY = 7.4;
/** How long they stay at the flowers. A train that would be in the way later on makes it longer. */
const STAY = { least: 9, most: 24 };

/** From one place to another, at a speed that changes evenly. */
export interface Leg { at: number; takes: number; s: number; v0: number; v1: number }

/** The whole run, from the moment that the gate opens. */
export function planRun(opens: number): Leg[] {
  const make = (stay: number) => {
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
    legs.push({ at, takes: stay, s, v0: 0, v1: 0 });
    at += stay;
    go(9, 0, ANGRY);
    go(30, ANGRY, ANGRY);
    go(12, ANGRY, PACE);
    go(SHORE - 9 - s, PACE, PACE);
    go(SHORE - 4 - s, PACE, 0);
    legs.push({ at, takes: 1e6, s, v0: 0, v1: 0 });
    return legs;
  };
  // Nobody is on the rails when a train comes: not the first of the people, nor the last of the bulls.
  const clear = (legs: Leg[]) => {
    const at = when(legs, RAILS);
    for (let t = at - 4; t <= at + 5; t += 0.5) if (trainNear(RAILS_ON_LINE, 3, t, 0)) return false;
    return true;
  };
  for (let stay = STAY.least; stay < STAY.most; stay++) { const legs = make(stay); if (clear(legs)) return legs; }
  return make(STAY.most);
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
