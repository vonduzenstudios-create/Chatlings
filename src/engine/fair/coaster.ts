import type { Vec3 } from '../../shared';
import { sheet } from '../sim/atlas';

/**
 * The track of the Sea Serpent, the rollercoaster on the boardwalk, and how a train goes round it.
 * All of it is worked out once from a list of points. After that, where a train is depends on the time alone,
 * so the town, the picture, the cameras and the sound all agree without telling each other. No three.js in here.
 */

/** Metres between two entries of the tables below. */
const STEP = 0.25;
const G = 9.81;

/** The height of the rails in the station, which is that of the boards beside it. */
export const RAIL_Y = 0.5;
const ON = sheet('pier');
/** Trains leave the station towards +x, along this line. `stop` is where the middle of a train stands. */
export const STATION = { z: ON.z(80), stop: ON.x(278), x0: ON.x(265), x1: ON.x(291) };
/** The place in the world that the model of the track is measured from. */
export const COASTER_AT = { x: ON.x(275), z: ON.z(88) };
export const CARS = 6, CAR_GAP = 2.7;
/** From the middle of the first car to the middle of the last. */
const HALF_TRAIN = ((CARS - 1) * CAR_GAP) / 2;

/** Where the loop begins and ends, and its size. It moves over to the side on the way, so that it clears itself. */
const LOOP = { x: 291, y: 1.6, z0: 95, z1: 91.6, r: 5.6 };

/** The loop, drawn as real ones are: wide at the bottom and tight at the top, so that nobody is squashed on the way in. */
function loop(): Vec3[] {
  const out: Vec3[] = [], n = 400, turn = (2 * Math.PI) / n;
  let { x, y } = LOOP;
  for (let i = 0; i <= n; i++) {
    const a = i * turn, r = LOOP.r * (1 + 0.8 * ((1 + Math.cos(a)) / 2) ** 1.5), k = i / n;
    if (i % 20 === 0) out.push({ x, y, z: LOOP.z0 + (LOOP.z1 - LOOP.z0) * k * k * (3 - 2 * k) });
    x -= Math.cos(a + turn / 2) * r * turn;
    y += Math.sin(a + turn / 2) * r * turn;
  }
  return out;
}

const line = (a: Vec3, b: Vec3, n: number): Vec3[] => Array.from({ length: n }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n, z: a.z + ((b.z - a.z) * i) / n }));
const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
/** Round part of a circle, seen from above. Angles are measured from +z towards +x. */
const bend = (x: number, z: number, r: number, from: number, to: number, y0: number, y1: number, n: number): Vec3[] =>
  Array.from({ length: n }, (_, i) => { const k = i / (n - 1), a = from + (to - from) * k; return V(x + Math.sin(a) * r, y0 + (y1 - y0) * k, z + Math.cos(a) * r); });

/** The points that the track is drawn through, softly: it only comes near most of them. They are measured on the sheet of the pier. */
const POINTS: Vec3[] = (() => {
  const z = 80, turned = loop(), out = turned[turned.length - 1];
  return [
    // Out of the station and up the first hill, over the sea.
    ...line(V(246, RAIL_Y, z), V(294, RAIL_Y, z), 12), V(294, RAIL_Y, z), V(297.5, 1.3, z),
    ...line(V(300, 3.4, z), V(318, 21.4, z), 5), V(318, 21.4, z), V(321, 23.6, z + 0.1),
    // Round at the top, where there is time to look down, and over the edge.
    ...bend(322.5, 87.5, 7.5, Math.PI * 0.88, 0.05, 24.2, 23.4, 7), V(318, 22.6, 95), V(314.5, 19.8, 95), V(310.5, 14, 95), V(307, 8, 95), V(303, 3.4, 95), V(298, 1.8, 95), V(294, 1.6, 95),
    ...turned,
    // A hill that lifts them off their seats, and up into the turn over the water in the west.
    ...([[4, 1.7, 91.6], [9, 3, 91.8], [14, 6.2, 92.2], [19, 9.2, 92.8], [24, 10.1, 93.4], [29, 9.2, 94], [34, 6.4, 94.6], [39, 3.8, 95.1], [44, 3.2, 95.6], [48.5, 5, 96]] as const).map(([back, y, side]) => V(out.x - back, y, side)),
    ...bend(228, 88, 8, 0, -Math.PI, 7.6, 8.4, 9),
    V(232, 7.6, z), V(236, 5.4, z), V(240, 2.6, z), V(243, 1, z),
  ].map((p) => ON.at(p.x, p.y, p.z));
})();

/** Goes round all the points in a curve without any corners, and gives places on it at even distances. */
function trace(points: Vec3[]): Vec3[] {
  const n = points.length, fine: Vec3[] = [], K = 30;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [0, 1, 2, 3].map((k) => points[(i + k) % n]);
    for (let j = 0; j < K; j++) {
      const t = j / K, w = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6];
      const at = (k: keyof Vec3) => a[k] * w[0] + b[k] * w[1] + c[k] * w[2] + d[k] * w[3];
      fine.push(V(at('x'), at('y'), at('z')));
    }
  }
  const s = [0];
  for (let i = 1; i <= fine.length; i++) { const p = fine[i % fine.length], q = fine[i - 1]; s.push(s[i - 1] + Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)); }
  const total = s[s.length - 1], count = Math.round(total / STEP), even: Vec3[] = [];
  for (let i = 0, k = 0; i < count; i++) {
    const at = (i * total) / count;
    while (s[k + 1] <= at) k++;
    const t = (at - s[k]) / (s[k + 1] - s[k]), p = fine[k], q = fine[(k + 1) % fine.length];
    even.push(V(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t));
  }
  // Counting begins where the middle of a train stands in the station.
  const start = even.reduce((best, p, i) => { const far = Math.hypot(p.x - STATION.stop, p.y - RAIL_Y, p.z - STATION.z); return far < best.far ? { i, far } : best; }, { i: 0, far: Infinity }).i;
  return [...even.slice(start), ...even.slice(0, start)];
}

const LINE = trace(POINTS);
const N = LINE.length;
/** Metres round. */
export const TRACK_LENGTH = N * STEP;
const wrap = (i: number) => ((i % N) + N) % N;

/** Between two entries of a table that goes round. */
function between(table: readonly Vec3[], s: number): Vec3 {
  const at = s / STEP, i = Math.floor(at), t = at - i, a = table[wrap(i)], b = table[wrap(i + 1)];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}
const unit = ({ x, y, z }: Vec3): Vec3 => { const l = Math.hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l }; };
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

// --- How fast ---------------------------------------------------------------

/** The chain pulls trains up the first hill at this speed. */
const CHAIN = 3, PULL = 1.3, BRAKES = 5;
/** Height lost to the wind and the wheels, for each metre. */
const DRAG = 0.024;

/** The highest point: from there on, trains roll by themselves. */
const CREST = LINE.reduce((best, p, i) => (p.y > LINE[best].y ? i : best), 0) * STEP;
/** How high a whole train is, on average. A long train is already falling while its tail still climbs. */
const heightOf = (s: number) => { let y = 0; for (let k = 0; k < CARS; k++) y += between(LINE, s - HALF_TRAIN + k * CAR_GAP).y; return y / CARS; };
/** Where the chain lets go, just past the top. */
const RELEASED = CREST + 5;

const SPEEDS: number[] = (() => {
  const top = heightOf(RELEASED) + CHAIN ** 2 / (2 * G);
  return Array.from({ length: N + 1 }, (_, i) => {
    const s = i * STEP, left = TRACK_LENGTH - s;
    if (s <= RELEASED) return Math.min(CHAIN, Math.sqrt(2 * PULL * s));
    const free = Math.sqrt(Math.max(CHAIN ** 2, 2 * G * (top - heightOf(s) - DRAG * (s - RELEASED))));
    return Math.min(free, Math.sqrt(2 * BRAKES * left));
  });
})();

/** When a train that left at 0 gets to each entry. */
const TIMES: number[] = (() => {
  const out = [0];
  for (let i = 1; i <= N; i++) out.push(out[i - 1] + (2 * STEP) / (SPEEDS[i] + SPEEDS[i - 1]));
  return out;
})();
/** Seconds from leaving the station until standing in it again. */
export const LAP_TIME = TIMES[N];

/** How far a train is, some seconds after it left, and how fast it goes. */
export function rolled(t: number): { s: number; v: number } {
  if (t <= 0 || t >= LAP_TIME) return { s: 0, v: 0 };
  let lo = 0, hi = N;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (TIMES[mid] <= t) lo = mid; else hi = mid; }
  const span = TIMES[hi] - TIMES[lo], u = t - TIMES[lo], v0 = SPEEDS[lo], v1 = SPEEDS[hi];
  // The speed changes evenly within a step.
  return { s: lo * STEP + v0 * u + ((v1 - v0) * u * u) / (2 * span), v: v0 + (v1 - v0) * (u / span) };
}
/** Seconds after leaving that the middle of a train gets this far. */
export const passes = (s: number) => TIMES[Math.max(0, Math.min(N, Math.round(s / STEP)))];

// --- Which way is up --------------------------------------------------------

const LOOP_TOP = LINE.reduce((best, p, i) => { const inside = p.x < ON.x(LOOP.x + 7) && p.x > ON.x(LOOP.x - 14) && p.z > ON.z(90); return inside && p.y > (LINE[best]?.y ?? 0) ? i : best; }, -1);
/** Where the track is upright again on both sides of the loop, as entries. */
const [LOOP_FROM, LOOP_TO] = [-1, 1].map((way) => { let i = LOOP_TOP; while (LINE[i + way].y < LINE[i].y || LINE[i].y > LOOP.y + 1.5) i += way; return i; });

const UPS: Vec3[] = (() => {
  const raw = LINE.map((p, i): Vec3 => {
    const a = LINE[wrap(i - 8)], b = LINE[wrap(i + 8)], ahead = unit({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
    let up: Vec3 = { x: 0, y: 1, z: 0 };
    if (i > LOOP_FROM && i < LOOP_TO) {
      // The wheels are on the outside, so up is where the track bends to.
      const back = unit({ x: p.x - a.x, y: p.y - a.y, z: 0 }), on = unit({ x: b.x - p.x, y: b.y - p.y, z: 0 });
      up = unit({ x: on.x - back.x, y: on.y - back.y, z: 0 });
    } else {
      // Leaning into the bends, as far as the speed asks for.
      const v = SPEEDS[i], far = 8 * STEP, push = v * v / G * 0.85;
      let x = ((a.x + b.x - 2 * p.x) / far ** 2) * push, z = ((a.z + b.z - 2 * p.z) / far ** 2) * push;
      const most = 1.9 / Math.max(1.9, Math.hypot(x, z));
      up = unit({ x: (x *= most), y: 1, z: (z *= most) });
    }
    const k = dot(up, ahead);
    return unit({ x: up.x - ahead.x * k, y: up.y - ahead.y * k, z: up.z - ahead.z * k });
  });
  // Nobody is thrown from one side to the other.
  const wide = 14;
  return raw.map((_, i) => {
    const sum = { x: 0, y: 0, z: 0 };
    for (let k = -wide; k <= wide; k++) { const u = raw[wrap(i + k)], w = 1 - Math.abs(k) / (wide + 1); sum.x += u.x * w; sum.y += u.y * w; sum.z += u.z * w; }
    return unit(sum);
  });
})();

/** A place on the track: where, which way is on, and which way is up. All directions are one metre long. */
export interface Frame { at: Vec3; ahead: Vec3; up: Vec3 }

/** The track at some metres from the station. `half` is half the length of whatever rests on it. */
export function trackAt(s: number, half = 0.8): Frame {
  const a = between(LINE, s - half), b = between(LINE, s + half), at = half > 0.3 ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 } : between(LINE, s);
  const ahead = unit({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }), u = between(UPS, s), k = dot(u, ahead);
  return { at, ahead, up: unit({ x: u.x - ahead.x * k, y: u.y - ahead.y * k, z: u.z - ahead.z * k }) };
}

/** The parts of the ride, by how far the middle of the train is. */
export type Part = 'station' | 'climb' | 'top' | 'drop' | 'loop' | 'hills' | 'brakes';
const DROPS = CREST + 24;
export const PARTS: [Part, number][] = [['climb', 0], ['top', CREST - 2], ['drop', DROPS], ['loop', LOOP_FROM * STEP], ['hills', LOOP_TO * STEP], ['brakes', TRACK_LENGTH - 34]];
export const partAt = (s: number): Part => (s <= 0 ? 'station' : PARTS.reduce((p, [part, from]) => (s >= from ? part : p), 'climb' as Part));
/** For the cameras and the sound. */
export const MARKS = { crest: CREST, drop: DROPS, loop: LOOP_TOP * STEP, hill: (LOOP_TO * STEP) + 20 };
