import { sheet } from '../../sim/atlas';

/**
 * The gauntlet's obstacle course at Wallop Bay, west of town: a string of floats from the beach straight out to sea.
 * It is there all the time and only comes to life for the event. Everything on it that moves is worked out from the time,
 * so the rules, the cameras and the pictures always agree on where a mallet is. Places on it are metres from the start line
 * towards the sea (`s`), metres to the east of its middle (`u`), and height (`y`). No three.js and no other imports in here,
 * because the town plan needs it.
 */

/** The middle of the start line. */
const ON = sheet('wallop'), X = ON.x(-186), Z = ON.z(71);
export const DECK = 0.3;
export const SEA = -0.5;

/** Lanes side by side, with water in between. Each platform runs across all of them, and a bit further. */
export const LANES = 7, PITCH = 6.6, LANE = 2.1, GAP = PITCH - LANE * 2;
/** From the middle to the end of a platform. */
export const HALF = (LANES * PITCH + GAP) / 2;

/** Where each part begins and ends. People who fall climb out again at the platform before it. */
export const START = { from: -16, to: 0 };
export type Stretch = 'mallets' | 'fish' | 'bridges' | 'bouncers' | 'slope';
export const STRETCHES: readonly { id: Stretch; name: string; from: number; to: number; /** Where the platform after it ends. */ rest: number }[] = [
  { id: 'mallets', name: 'the mallets', from: 0, to: 19, rest: 24 },
  { id: 'fish', name: 'the slapping fish', from: 24, to: 35, rest: 40 },
  { id: 'bridges', name: 'the wobbly bridges', from: 40, to: 56, rest: 61 },
  { id: 'bouncers', name: 'the giant bouncers', from: 61, to: 75, rest: 83 },
  { id: 'slope', name: 'the butter slope', from: 83, to: 99, rest: 110 },
];
/** Metres to the bell. Whoever gets this far is home. */
export const FINISH = 100;

/** The lanes in use, in the middle of the course. The others stay shut, so that a few players aren't lost on it. */
export interface Open { lanes: number; first: number; last: number; /** From the middle to the end of the last lane in use, with some room. */ half: number }
export function openFor(players: number): Open {
  const lanes = players <= 40 ? 3 : players <= 240 ? 5 : LANES, first = (LANES - lanes) / 2;
  return { lanes, first, last: first + lanes - 1, half: (lanes * PITCH) / 2 };
}

export const inWorld = (s: number, u: number) => ({ x: X + u, z: Z + s });
export const onCourse = (x: number, z: number) => ({ s: z - Z, u: x - X });
export const laneAt = (lane: number) => (lane - (LANES - 1) / 2) * PITCH;
export const nearestLane = (u: number) => clamp(Math.round(u / PITCH + (LANES - 1) / 2), 0, LANES - 1);
/** The middle of the water between two lanes. 0 is west of all of them. */
export const gapAt = (gap: number) => (gap - LANES / 2) * PITCH;
export const nearestGap = (u: number) => clamp(Math.round(u / PITCH + LANES / 2), 0, LANES);
/** A number from 0 to 1 that is always the same for the same thing. */
const luck = (i: number) => { const v = Math.sin(i * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };

/** The machinery that drives it all. `turn` is seconds at full speed, and `power` is how far things swing, from 0 at rest. */
export interface Clock { turn: number; power: number }
const WAKES = 3;
export const AT_REST: Clock = { turn: 0, power: 0 };
/** `since` is seconds after it was switched on. */
export const clockAt = (since: number): Clock => ({ turn: since <= 0 ? 0 : since < WAKES ? (since * since) / (2 * WAKES) : since - WAKES / 2, power: ease(since / WAKES) });

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

// --- Mallets ----------------------------------------------------------------

/** They swing across the lanes on long handles. */
export const MALLETS = { rows: [4, 9.5, 15], pivot: DECK + 5.7, handle: 4.6, swing: 0.66, round: 0.75, long: 1.7 };
const MALLET_TAKES = [3.5, 3, 2.7];
const malletTurn = (row: number, lane: number, c: Clock) => TAU * (c.turn / MALLET_TAKES[row] + luck(row * 8 + lane));
export const malletAngle = (row: number, lane: number, c: Clock) => MALLETS.swing * c.power * Math.sin(malletTurn(row, lane, c));
/** How far the head is from the middle of its lane, and which way it is going. */
export function malletAt(row: number, lane: number, c: Clock): { off: number; way: 1 | -1 } {
  return { off: MALLETS.handle * Math.sin(malletAngle(row, lane, c)), way: Math.cos(malletTurn(row, lane, c)) >= 0 ? 1 : -1 };
}

// --- Fish -------------------------------------------------------------------

/** Two round floats behind each other in every lane, each with a pole in the middle and two giant fish going round it. */
export const FISH = { floats: [26.9, 32.3], round: 2.65, reach: 2.9, hub: 0.45, speed: 1.55 };
export const fishWay = (float: number, lane: number) => ((float + lane) % 2 ? 1 : -1);
/** Direction of the first fish, as an angle from the way to the sea towards the east. The second is opposite. */
export const fishAngle = (float: number, lane: number, c: Clock) => fishWay(float, lane) * FISH.speed * c.turn + luck(24 + float * 8 + lane) * TAU;

// --- Bridges ----------------------------------------------------------------

export const BRIDGE = { half: 0.85, sag: 0.45, warns: 1.5, turns: 1.05 };
const [, , bridges, , slope] = STRETCHES;
export const bridgeY = (s: number) => DECK - BRIDGE.sag * Math.sin((Math.PI * (s - bridges.from)) / (bridges.to - bridges.from));
/** How far a bridge leans, in radians. `sway` is 0 for an empty one and 1 for a full one. `flipsAt` is when it turns right over. */
export function bridgeRoll(lane: number, time: number, sway: number, flipsAt: number | null): number {
  const lazy = (0.04 + 0.2 * sway) * Math.sin((TAU * time) / 2.1 + luck(40 + lane) * TAU);
  if (flipsAt === null) return lazy;
  const since = time - flipsAt;
  if (since < 0) return lazy + 0.3 * ease(1 + since / BRIDGE.warns) * Math.sin(time * 19);
  return lazy + (luck(48 + lane) < 0.5 ? -1 : 1) * TAU * ease(since / BRIDGE.turns);
}

// --- Bouncers ---------------------------------------------------------------

/** Giant bouncy balls behind each other in every lane, with nothing but water in between. People leap from the top of one to the next. */
export const BOUNCERS = { at: [62.95, 66.3, 69.65, 73], round: 1.5, top: DECK + 0.95 };

// --- The slope --------------------------------------------------------------

export const SLOPE = { high: 8, from: slope.from, to: slope.to };
export const TOP = DECK + SLOPE.high;
export const slopeY = (s: number) => DECK + SLOPE.high * clamp((s - slope.from) / (slope.to - slope.from), 0, 1);
/** Radians that it climbs at. */
export const STEEP = Math.atan(SLOPE.high / (slope.to - slope.from));

/** Height that somebody stands at, or null over open water. The bridges are measured lying still. */
export function floorAt(s: number, u: number): number | null {
  if (s < START.from || s > slope.rest || Math.abs(u) > HALF) return null;
  if (s <= 0) return DECK;
  const part = STRETCHES.find((p) => s <= p.rest)!;
  if (part.id === 'slope') return slopeY(s);
  if (s >= part.to) return DECK;
  const off = Math.abs(u - laneAt(nearestLane(u)));
  switch (part.id) {
    case 'mallets': return off <= LANE ? DECK : null;
    case 'fish': return off < 1.4 || FISH.floats.some((f) => Math.hypot(s - f, off) <= FISH.round) ? DECK : null;
    case 'bridges': return off <= BRIDGE.half ? bridgeY(s) : null;
    default: return BOUNCERS.at.some((b) => Math.hypot(b - s, off) < BOUNCERS.round * 0.5) ? BOUNCERS.top : null;
  }
}

// --- Beach balls ------------------------------------------------------------

/** Let go at the top of the slope. They roll down it, over the platform, and into the sea between two lanes. */
export interface Ball { id: number; at: number; gap: number; bend: number }
export const BALL = { round: 1.05, from: 98.5, over: 75 - 0.4, floats: 4 };
/** Metres it has come, and metres per second. */
function rolled(t: number): [number, number] {
  const first = 1.4, pull = 2.7, most = 8.2, until = (most - first) / pull;
  return t < until ? [first * t + (pull * t * t) / 2, first + pull * t] : [first * until + (pull * until * until) / 2 + most * (t - until), most];
}
export function ballAt(b: Ball, time: number): { s: number; u: number; y: number; speed: number; rolled: number; wet: boolean } | null {
  const t = time - b.at;
  if (t < 0) return null;
  const [far, speed] = rolled(t), s = BALL.from - far;
  const u = gapAt(b.gap) + b.bend * Math.sin(t * 1.4 + b.id) * clamp((s - 79) / 5, 0, 1);
  if (s > BALL.over) return { s, u, y: slopeY(s) + BALL.round, speed, rolled: far / BALL.round, wet: false };
  // Over the edge, a splash, and it bobs about for a while.
  const total = BALL.from - BALL.over, since = (BALL.over - s) / speed;
  const down = Math.max(SEA + BALL.round * 0.55, DECK + BALL.round - 4.9 * since * since), wet = down === SEA + BALL.round * 0.55;
  if (since > BALL.floats) return null;
  const sinks = clamp(since - BALL.floats + 1, 0, 1);
  return { s: BALL.over - Math.min(4.5, since * 3.4), u, y: down + (wet ? 0.08 * Math.sin(time * 3 + b.id) : 0) - sinks * 2, speed: 0, rolled: (total + Math.min(5, since * 3)) / BALL.round, wet };
}

/** What the cameras, the pictures and the sound are told. */
export interface GauntletFacts {
  /** For `openFor`. */
  players: number;
  /** Game times that the machinery is switched on, and that everybody may run. */
  wakesAt: number;
  goAt: number;
  /** For each bridge, how much it sways from 0 to 1, and when it turns over or did so last. */
  sway: number[];
  flips: (number | null)[];
  balls: Ball[];
  /** How much butter is left on the slope, from 1 down. */
  butter: number;
  /** The three who got furthest, best first, and how far that is. */
  front: number[];
  lead: number;
  /** Game time that the bell rang. */
  wonAt: number | null;
  /** The latest people to be knocked off by something. */
  hits: { id: number; at: number; by: 'mallet' | 'fish' | 'ball' }[];
}

