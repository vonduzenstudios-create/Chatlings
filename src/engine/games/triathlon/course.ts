import type { Vec3 } from '../../../shared';
import { LAP, trackAt } from '../../run/track';
import { sheet } from '../../sim/atlas';
import { offCoast, SHORE_Z } from '../../sim/coast';
import { Curve } from '../../sim/curve';
import { WEST_ROAD } from '../../coach/roads';

/**
 * The course of the triathlon: off the deck at Whale Bay and round the giant whale, up the ramp to the bikes, out round Saltmere and
 * back on the same road, over a jump underneath a penny-farthing as tall as a church, and on foot along the running track into
 * the stadium. Bikes keep left, so those on the way out and those on the way back pass each other. No three.js in here.
 */

const line = (...points: (readonly [number, number])[]) => new Curve(points.map(([x, z]) => ({ x, y: 0, z })));
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export const SEA = -0.5;
/** Whoever swims has their feet this high. */
export const SWIMS_AT = SEA - 1.15;

// --- Whale Bay --------------------------------------------------------------

const { x: X } = sheet('whalebay');

/** The deck over the water. Bikes stand on the western part of it, and the start is in the east. */
export const DECK = { x0: X(-96), x1: X(-33.5), z0: 50, z1: 79.6, y: 0.45 };
/** Where people stand before the start. They dive off the southern edge. */
export const APRON = { x: X(-47), half: 12.4, z: 78.9 };
/** Up out of the water, from its foot to the edge of the deck. */
export const RAMP = { x: X(-80.5), half: 5.2, z: 86.4 };
/** Where the bikes leave the deck, and where people come on. */
export const BIKE_GATE = { x: X(-82), half: 5 }, WAY_IN = { x: X(-47), half: 2.2 };
/** How far the ramps on the side of the beach reach. */
export const FOOT_Z = 48.2;

/** Height of the deck and of its ramps, or null next to them. */
export function deckAt(x: number, z: number): number | null {
  if (x > DECK.x0 && x < DECK.x1 && z > DECK.z0 && z < DECK.z1) return DECK.y;
  if (z >= DECK.z1 && z < RAMP.z && Math.abs(x - RAMP.x) < RAMP.half) return mix(DECK.y, SWIMS_AT, (z - DECK.z1) / (RAMP.z - DECK.z1));
  const gate = [BIKE_GATE, WAY_IN].some((g) => Math.abs(x - g.x) < g.half);
  return gate && z <= DECK.z0 && z > FOOT_Z ? mix(DECK.y, -0.3, (DECK.z0 - z) / (DECK.z0 - FOOT_Z)) : null;
}

/** One place in the racks. The bike's front wheel is in the rail at `x + side * …`, and its owner comes along the aisle. */
export interface Rack { x: number; z: number; yaw: number; aisle: number }
/** The rails that the bikes stand in run from north to south. */
export const RAILS = { x: [-92, -88, -84, -80, -76, -72, -68, -64].map(X), z0: 53, z1: 76.4 };
const PITCH = 0.42;
/** Those nearest to the ramp are taken first. */
const RACKS: Rack[] = RAILS.x.flatMap((x) => [-1, 1].flatMap((side) => Array.from({ length: Math.floor((RAILS.z1 - RAILS.z0) / PITCH) + 1 }, (_, i): Rack => (
  { x: x + side * 0.72, z: RAILS.z0 + (i + (side > 0 ? 0.5 : 0)) * PITCH, yaw: (-side * Math.PI) / 2, aisle: x + side * 1.98 }
)))).sort((a, b) => far(a) - far(b));
function far(r: Rack) { return Math.abs(r.aisle - RAMP.x) + Math.abs(r.z - 69) * 0.62; }
export const RACK_ROOM = RACKS.length;
/** In a huge field some bikes share a place. */
export const rackAt = (i: number): Rack => { const r = RACKS[i % RACKS.length]; return i < RACKS.length ? r : { ...r, z: r.z + PITCH / 2 }; };

// --- The swim ---------------------------------------------------------------

/** The whale: its middle, and half its length and width. It looks east. */
export const WHALE = { x: X(-61), z: 107, long: 19, wide: 6.6 };
/** From the edge of the deck round the head of the whale, along its far side, round its tail and to the ramp. */
export const SWIM = line([X(-47), DECK.z1], [X(-46.8), 84], [X(-44.5), 90], [X(-37.5), 98], [X(-34), 107], [X(-37), 116], [X(-47), 121], [X(-61), 122], [X(-75), 120.5], [X(-86), 115], [X(-90.5), 106], [X(-88), 96.5], [X(-82.5), 90.5], [RAMP.x, RAMP.z]);
/** How far to either side of the line people swim. They start all along the edge. */
export const swimHalf = (s: number) => mix(APRON.half, 4, smooth(3, 28, s));

/** The whale's tail comes down on the water again and again, and throws whoever is under it. */
export const TAIL = {
  /** Where the flukes land, and how far round there they throw people. */
  x: X(-89), z: 106.5, r: 6.2,
  /** Seconds from one blow to the next, how long it takes to come down, and how long to rise again. */
  every: 8, falls: 0.42, rises: 3.2,
};
export const TAIL_AT = SWIM.nearest(TAIL.x, TAIL.z, 10)!.s;
/** How high the tail is, from 0 on the water to 1 upright. `blow` counts the blows since the clock began. */
export function tailAt(time: number): { up: number; blow: number; since: number } {
  const blow = Math.floor(time / TAIL.every), since = time - blow * TAIL.every, left = TAIL.every - since;
  const up = left < TAIL.falls ? 1 - (1 - left / TAIL.falls) ** 2 : smooth(0.25, 0.25 + TAIL.rises, since);
  return { up, blow, since };
}

/** A floating stand for the people of the bay, open to the west. */
export const STAND = { x: X(-26.5), z: 100, wide: 33, rows: 6, deep: 0.95, rise: 0.55, y: 0.75 };

// --- The bikes --------------------------------------------------------------

/** The road that they share with everybody else, and points on it from one place to another, on the left of whoever goes that way. */
const ROAD = new Curve(WEST_ROAD.map(([x, z, y = 0]) => ({ x, y, z })));
function along(from: number, to: number): [number, number][] {
  const at = (x: number) => { let s = 0; while (ROAD.at(s).x > x) s += 0.5; return s; }, a = at(from), b = at(to), n = Math.ceil(Math.abs(b - a) / 11), way = Math.sign(b - a);
  return Array.from({ length: n + 1 }, (_, i) => { const { x, z, heading } = ROAD.at(a + ((b - a) * i) / n); return [x + Math.cos(heading) * 1.45 * way, z - Math.sin(heading) * 1.45 * way]; });
}
/** From the gate of the deck out along the road to the west, round Saltmere, back on the same road and into the bike yard. */
export const RIDE = line(
  [X(-80.5), 49], [X(-83.5), 45], [X(-90), 38.4], ...along(-364, -505), [-516, 107], [-523, 102.6], [-528, 95], [-529, 86], [-525.4, 77], [-517, 69.6], [-505, 64.8], [-490, 62.4], [-474, 61.8], [-460, 62.6], [-448, 64], [-438.6, 63.8], ...along(-429, -181),
  [-170, 38.2], [-163, 33.2], [-157, 28.6], [-151, 26.8], [-145, 26.6], [-140, 26.9], [-136.4, 28.4],
);
/** The ramp that they take off from: where it begins and ends, and how high it is there. */
const lipAt = RIDE.nearest(-149.6, 26.75, 3)!.s;
export const KICKER = { from: lipAt - 4.2, to: lipAt, h: 2 };
/** The giant penny-farthing stands across the lane. Its big wheel is to the north and its small one to the south. */
export const PENNY = { x: -144.5, z: 15, r: 9, small: { z: 32.6, r: 2.6 } };
/** How far to the left and to the right of the line people ride. On the road the left is the side of the grass. */
export function rideEdges(s: number): { left: number; right: number } {
  // Everybody closes in for the jump.
  const jump = smooth(KICKER.from - 26, KICKER.from - 5, s);
  return { left: mix(1.6, 1.45, jump), right: mix(1.15, 1.45, jump) };
}
/** Where it is easy to fall: the sharp bend behind Saltmere, the one after it, and the way off the road into the yard. */
export const BENDS = ([[-528, 91, 0.075], [-505, 64.8, 0.03], [-436, 63, 0.03], [-167, 36, 0.045]] as const).map(([x, z, chance]) => ({ s: RIDE.nearest(x, z, 8)!.s, chance }));
/** How sharply the road bends here, in radians over the next ten metres. */
export function bendAt(s: number): number {
  const d = RIDE.at(s + 10).heading - RIDE.at(s).heading;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
}
/** Height of the ground under the wheels. */
export function rideHeight(s: number): number {
  if (s >= KICKER.from && s <= KICKER.to) return ((s - KICKER.from) / (KICKER.to - KICKER.from)) * KICKER.h;
  const { x, z } = RIDE.at(s);
  return deckAt(x, z) ?? mix(-0.02, -0.28, smooth(42, 46, SHORE_Z + offCoast(x, z)));
}

/** Where all the bikes end up, on top of each other. */
export const HEAP = { x: -130, z: 32.2, r: 3.3, h: 4.6 };
/** Where a bike lies in the heap, by how many are in it already. It grows outwards and upwards. */
export function inHeap(i: number): Vec3 & { yaw: number; tilt: number } {
  // A cone that grows with every bike, and new ones land on its skin.
  const size = Math.min(1, 0.3 + Math.cbrt((i + 1) / 420) * 0.7), wild = (k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const out = Math.sqrt(wild(1)) * HEAP.r * size, a = wild(2) * Math.PI * 2;
  return { x: HEAP.x + Math.sin(a) * out, z: HEAP.z + Math.cos(a) * out, y: Math.max(0.05, (1 - out / (HEAP.r * size)) * HEAP.h * size * 0.92), yaw: wild(3) * Math.PI * 2, tilt: 0.95 + wild(4) * 0.55 };
}

// --- On foot ----------------------------------------------------------------

/** Where the runners come onto the track, in metres round it. The railway crosses it just before. */
export const JOINS = trackAt(-111.5, 38.7)!.s;
/** From where they leave their bikes to the track. */
export const LINK = line([-136.4, 28.4], [-135, 32.6], [-131.5, 37], [-124, 38], [-117, 37.8], [-111.5, 38.7]);

/** What the stream calls the parts of the course that aren't a place of their own. */
export const COAST = 'The road to Saltmere', TRACK = 'The running track';

/** Metres from the start to where each part of the course begins. The way to the bike and out of the deck counts as this much. */
const FETCH = 42;
export const FROM = {
  swim: 0, fetch: SWIM.length, ride: SWIM.length + FETCH, link: SWIM.length + FETCH + RIDE.length,
  track: SWIM.length + FETCH + RIDE.length + LINK.length, finish: SWIM.length + FETCH + RIDE.length + LINK.length + LAP - JOINS,
};
export const FETCH_LONG = FETCH;

/** Somewhere on one of the lines, `u` metres to the right of it. */
export function beside(curve: Curve, s: number, u: number) {
  const p = curve.at(s);
  return { x: p.x - Math.cos(p.heading) * u, z: p.z + Math.sin(p.heading) * u, heading: p.heading };
}
/** Any point of the whole course by its distance from the start, for the cameras. */
export function onCourse(d: number): { x: number; z: number; heading: number } | null {
  if (d < FROM.fetch) return beside(SWIM, d, 0);
  if (d >= FROM.ride && d < FROM.link) return beside(RIDE, d - FROM.ride, 0);
  return d >= FROM.link && d < FROM.track ? beside(LINK, d - FROM.link, 0) : null;
}

/** What the cameras, the view and the sound get. */
export interface TriathlonFacts {
  /** Game time of the start. */
  goAt: number;
  /** The three in front, best first, and the metres that the first has done of the whole course. */
  front: number[];
  lead: number;
  /** Game time that the first crossed the line. */
  wonAt: number | null;
  /** Bikes in the heap. */
  heap: number;
  /** The last time that the tail hit somebody, and whom. */
  blow: { at: number; ids: number[] } | null;
}
