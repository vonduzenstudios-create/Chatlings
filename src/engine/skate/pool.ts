import { sheet } from '../sim/atlas';

/**
 * The Deep End: a giant drained seaside pool that skaters have taken over, in the sea south of Saltmere. It is one round
 * bowl with a plughole in the middle, a deck round its rim, and a diving tower in the west with a ramp down into the pool.
 *
 * Places in the bowl are given as the angle `a` round its middle (0 is +z, a quarter turn is +x) and `q`: metres from the
 * middle along the tiles, over the floor and up the wall. Past `LIP` it goes on straight up into the air. That way skaters
 * can be moved as if the bowl were flat. No three.js and no other imports in here but the atlas, because the town plan needs it.
 */

const ON = sheet('deepend');

export const POOL = {
  x: ON.x(-312), z: ON.z(114),
  /** Height of the rim and the deck round it. */
  rim: 10,
  /** From the middle to the rim, and the round bend between floor and rim, which ends upright. */
  r: 42, bend: 7.5,
  /** The plughole. */
  hole: 3.2,
  /** Where the deck ends, and where the wall behind the stands does. */
  deck: 50.6, wall: 57.5,
};
/** Where the wall begins, and how high the floor is there. It slopes down to the hole from there. */
export const FLAT = POOL.r - POOL.bend;
const FLAT_Y = POOL.rim - POOL.bend, SLOPE = 0.04;
/** Metres along the tiles to the rim. */
export const LIP = FLAT + (POOL.bend * Math.PI) / 2;
/** Somebody in the air over the wall is this far in from the rim. */
const CLEAR = 0.12;

export interface At { x: number; y: number; z: number }
const TAU = Math.PI * 2;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
/** The short way round from one angle to another. */
export const turnBetween = (from: number, to: number) => { const d = (((to - from) % TAU) + TAU) % TAU; return d > Math.PI ? d - TAU : d; };

/** Flat round the middle: `r` metres out at an angle. */
export const round = (a: number, r: number, y = POOL.rim): At => ({ x: POOL.x + Math.sin(a) * r, y, z: POOL.z + Math.cos(a) * r });
export const angleOf = (x: number, z: number) => Math.atan2(x - POOL.x, z - POOL.z);
export const outOf = (x: number, z: number) => Math.hypot(x - POOL.x, z - POOL.z);

export const floorY = (r: number) => FLAT_Y - (FLAT - Math.min(FLAT, r)) * SLOPE;
/** How far out and how high a place on the tiles is. */
export function profile(q: number): { r: number; y: number } {
  if (q <= FLAT) return { r: q, y: floorY(q) };
  if (q >= LIP) return { r: POOL.r - CLEAR, y: POOL.rim + q - LIP };
  const bend = (q - FLAT) / POOL.bend;
  return { r: FLAT + POOL.bend * Math.sin(bend), y: FLAT_Y + POOL.bend * (1 - Math.cos(bend)) };
}
export function inPool(q: number, a: number): At { const { r, y } = profile(q); return round(a, r, y); }
/** Metres along the tiles to where the wall is this high. */
export const qAt = (y: number) => FLAT + POOL.bend * Math.acos(clamp(1 - (y - FLAT_Y) / POOL.bend, 0, 1));
/** How steep the wall is there, from 0 to a quarter turn. */
export const steepAt = (q: number) => clamp((q - FLAT) / POOL.bend, 0, Math.PI / 2);

/**
 * How somebody on a board leans: at right angles to the tiles under them, and in the air a little more upright the higher
 * they are. `toward` is the direction that their head leans.
 */
export function leanAt(x: number, y: number, z: number): { tilt: number; toward: number } | null {
  const r = outOf(x, z), west = POOL.x - x;
  if (r > POOL.r + 60 || y < 0) return null;
  // On the ramp down from the tower.
  if (west > TOWER.ends && west <= TOWER.edge && Math.abs(z - LINE_Z) < 0.4 && y > profile(Math.min(west, FLAT)).y + 0.5) {
    const i = RAMP.findIndex((p) => p.x <= west), a = RAMP[Math.max(0, i - 1)], b = RAMP[Math.max(1, i)];
    if (Math.abs(a.y + ((b.y - a.y) * (a.x - west)) / (a.x - b.x || 1) - y) < 1.2) return { tilt: Math.atan2(a.y - b.y, a.x - b.x), toward: Math.PI / 2 };
  }
  if (r > POOL.r + OVER || r < FLAT - 0.2) return null;
  const up = y - POOL.rim;
  // Whoever steps over the edge tips forwards on the last bit.
  const tilt = up > 0 ? Math.PI / 2 - 0.62 * ease(up / 7) : Math.acos(clamp(1 - (y - FLAT_Y) / POOL.bend, 0, 1)) * clamp((POOL.r + OVER - r) / OVER, 0, 1);
  return tilt > 0.02 ? { tilt, toward: angleOf(x, z) + Math.PI } : null;
}
/** Metres before the edge where somebody starts to tip over it. */
const OVER = 0.7;

// --- Round the rim ----------------------------------------------------------

/** The stairs go up from the road in the north. */
export const STAIRS = { half: 7, foot: ON.z(48), top: POOL.z - POOL.deck + 1.4 };
/** The tower stands in the west, and the giant tap in the south. People keep clear of both. */
export const TOWER_A = -Math.PI / 2, TAP_A = 0;
const FREE: [middle: number, half: number][] = [[TOWER_A, 0.2], [TAP_A, 0.13]];

/** Height of whatever people walk on outside the bowl: the forecourt, the stairs, and the deck. */
export function deckY(x: number, z: number): number {
  if (outOf(x, z) < POOL.wall || z > STAIRS.top) return POOL.rim;
  return FORECOURT.y + (POOL.rim - FORECOURT.y) * clamp((z - STAIRS.foot) / (STAIRS.top - STAIRS.foot), 0, 1) * Number(Math.abs(x - POOL.x) < STAIRS.half + 1);
}

/** The paved part between the road and the pool. */
export const FORECOURT = { x0: ON.x(-366), x1: ON.x(-254), z0: ON.z(46.4), z1: ON.z(74), y: 0.3 };

/** Places for everybody round the rim, looking into the bowl. The first are in the north-east, in a small group, and later ones fill the rest. */
const ROWS = 4, APART = 0.92, FIRST = POOL.r + 1.15, DEEP = 0.95;
/** The middle of where a small crowd stands. */
export const HOME_A = 2.45;
export const SLOTS: { a: number; r: number }[] = [];
for (let row = 0; row < ROWS; row++) {
  const r = FIRST + row * DEEP, n = Math.floor((TAU * r) / APART);
  for (let i = 0; i < n; i++) {
    const a = ((i + (row % 2) * 0.5) / n) * TAU;
    if (!FREE.some(([middle, half]) => Math.abs(turnBetween(middle, a)) < half)) SLOTS.push({ a, r });
  }
}
// A few people form one row, and hundreds of them three or four.
SLOTS.sort((p, q) => Math.abs(turnBetween(HOME_A, p.a)) + (p.r - FIRST) * 0.42 - Math.abs(turnBetween(HOME_A, q.a)) - (q.r - FIRST) * 0.42);
export const slotOf = (i: number) => SLOTS[i % SLOTS.length];

/** The way from the foot of the stairs to somewhere on the deck, behind everybody's backs, or down into the bowl. */
const WALK = 48.4;
export function upTo(a: number, inside = false): At[] {
  // Down the wall opposite the stairs' top, and up it again. It takes good shoes.
  if (inside) return [...upTo(Math.PI), round(Math.PI, WALK), ...[LIP, LIP - 2, LIP - 4, LIP - 6.5, LIP - 9, FLAT].map((q) => inPool(q, Math.PI))];
  const top = Math.PI, turn = turnBetween(top, a), steps = Math.floor(Math.abs(turn) / 0.3);
  return [
    { x: POOL.x, y: FORECOURT.y, z: STAIRS.foot },
    { x: POOL.x, y: POOL.rim, z: STAIRS.top },
    ...Array.from({ length: steps }, (_, i) => round(top + (turn * (i + 1)) / (steps + 1), WALK)),
  ];
}

// --- Down the plughole ------------------------------------------------------

/** Whoever goes down the plughole comes out of the overflow in the north-east, and lands in the paddling pool, which is full of foam. */
export const FOAM = { x: ON.x(-268.5), z: ON.z(60.5), r: 10.5, y: 0.9 };
const OUT_A = angleOf(FOAM.x, FOAM.z);
/** The mouth of the pipe. */
export const SPOUT = { a: OUT_A, ...round(OUT_A, POOL.wall + 2.2, 7.2), r: 2.1 };
/** Seconds inside the pipes, and in the air after them. */
export const PIPES = 2.2, SPAT = 1.35;
/** Where they climb out of the foam, on the way to the stairs. */
export const LANDS = { x: FOAM.x - FOAM.r - 1.6, y: FORECOURT.y, z: ON.z(53) };

// --- The flood --------------------------------------------------------------

/** Times after the tap starts to creak: when the water comes, when it is at its highest, when it begins to run out, and when it is gone. */
export const FLOOD = { comes: 3.6, full: 6.2, sinks: 11.2, gone: 15.5, top: 5.6 };
const FLOOR_Y = floorY(POOL.hole);
/** Height of the water, or null when there is none. */
export function waterY(since: number): number | null {
  if (since < FLOOD.comes || since > FLOOD.gone) return null;
  const up = ease((since - FLOOD.comes) / (FLOOD.full - FLOOD.comes)), down = ease((since - FLOOD.sinks) / (FLOOD.gone - FLOOD.sinks));
  return FLOOR_Y - 0.15 + (FLOOD.top - FLOOR_Y) * up * (1 - down);
}
/** How far out the water reaches, in metres along the tiles. */
export const waterQ = (y: number) => (y < FLAT_Y ? Math.max(0, FLAT - (FLAT_Y - y) / SLOPE) : qAt(y));

// --- The final --------------------------------------------------------------

/** How many get to go off the tower. */
export const FINALISTS = 4;
/** The platform at the top, the edge of its ramp, and the hinge of the ramp's last piece, which is up when it isn't needed. Metres west of the middle, and height. */
export const TOWER = { x: 54.5, half: 3.6, top: 36, edge: 49.5, hinge: { x: 29.4, y: 12.1 }, ends: 9.6 };
/** All of the final is in this vertical plane, a little north of the plughole. */
export const LINE_Z = POOL.z;
const FALL = 9.8;
/** Points of the ramp from the edge down to the floor: metres west of the middle, and height. */
export const RAMP: { x: number; y: number }[] = (() => {
  const steep = 0.92, points: { x: number; y: number }[] = [];
  // Rolls over the edge, goes straight down, and bends into the floor.
  const over = 5.5, into = 25, floor = floorY(TOWER.ends);
  for (let i = 0; i <= 8; i++) { const t = (i / 8) * steep; points.push({ x: TOWER.edge - over * Math.sin(t), y: TOWER.top - over * (1 - Math.cos(t)) }); }
  const from = points[points.length - 1], bends = floor + into * (1 - Math.cos(steep)), down = (from.y - bends) / Math.tan(steep);
  for (let i = 1; i <= 10; i++) points.push({ x: from.x - (down * i) / 10, y: from.y - ((from.y - bends) * i) / 10 });
  const at = points[points.length - 1];
  for (let i = 1; i <= 16; i++) { const t = steep * (1 - i / 16); points.push({ x: at.x - into * (Math.sin(steep) - Math.sin(t)), y: floor + into * (1 - Math.cos(t)) }); }
  return points;
})();
/** The number of the point where the part that folds away begins. */
export const HINGE = RAMP.findIndex((p) => p.y <= TOWER.hinge.y);

/** A run off the tower: where the board is, a list of moments. `u` is metres east of the middle, `steep` how the ground slopes, up being above 0. */
interface Moment { t: number; u: number; y: number; steep: number; q: number | null }
const RUN: Moment[] = [];
/** Seconds after setting off that they leave the rim on the far side, if they fly at all. */
export const TAKES_OFF: number = (() => {
  const path: { u: number; y: number; q: number | null }[] = RAMP.map(({ x, y }) => ({ u: -x, y, q: null }));
  const end = path[path.length - 1].u;
  // Round the plughole is no way at that speed: the plug is in, and they ride right over it.
  for (let u = end + 1; u < FLAT; u += 1) path.push({ u, y: floorY(Math.abs(u)), q: Math.abs(u) });
  for (let q = FLAT; q <= LIP; q += 0.6) { const p = profile(q); path.push({ u: p.r, y: p.y, q }); }
  path.push({ u: POOL.r - CLEAR, y: POOL.rim, q: LIP });
  let t = 0;
  path.forEach((p, i) => {
    const before = path[i - 1];
    // As fast as from that height, less what the wind takes.
    const v = Math.sqrt(18 + 2 * FALL * 0.8 * (TOWER.top - p.y));
    if (before) t += Math.hypot(p.u - before.u, p.y - before.y) / v;
    const next = path[i + 1] ?? p, last = before ?? p;
    RUN.push({ t, u: p.u, y: p.y, q: p.q, steep: Math.atan2(next.y - last.y, next.u - last.u) });
  });
  return t;
})();
/** Seconds in the air for a flight this high above the rim. It is a little slower than real, for the tricks to be seen. */
export const airTime = (high: number) => 2 * Math.sqrt((2 * high) / 7.6);

export interface Ride extends At {
  /** How the board is tilted, and which way their head leans. Null is upright. */
  lean: { tilt: number; toward: number } | null;
  heading: number;
  /** Where they are on it. */
  on: 'ramp' | 'floor' | 'wall' | 'air' | 'back';
  /** 0 to 1 through the flight. */
  k: number;
}
const EAST = Math.PI / 2, WEST = -Math.PI / 2;
/** Where somebody is, `t` seconds after they set off down the ramp, for a flight of so many metres above the rim. */
export function rideAt(t: number, high: number): Ride {
  if (t < TAKES_OFF) {
    let i = 1;
    while (i < RUN.length - 1 && RUN[i].t < t) i++;
    const a = RUN[i - 1], b = RUN[i], k = clamp((t - a.t) / (b.t - a.t || 1), 0, 1), mix = (p: number, q: number) => p + (q - p) * k;
    const u = mix(a.u, b.u), y = mix(a.y, b.y), steep = mix(a.steep, b.steep), z = LINE_Z;
    // Down the ramp they lean forwards, up the wall backwards.
    return { x: POOL.x + u, y, z, heading: EAST, k: 0, on: a.q === null ? 'ramp' : u < FLAT ? 'floor' : 'wall', lean: Math.abs(steep) > 0.02 ? { tilt: Math.abs(steep), toward: steep < 0 ? EAST : WEST } : null };
  }
  const flies = airTime(high), since = t - TAKES_OFF;
  if (since < flies) {
    const k = since / flies, y = POOL.rim + 4 * high * k * (1 - k), x = POOL.x + POOL.r - CLEAR - 1.6 * Math.sin(Math.PI * k);
    return { x, y, z: LINE_Z, heading: EAST, on: 'air', k, lean: leanAt(x, y, LINE_Z) };
  }
  // Back down the wall and out over the floor, slower and slower.
  const s = since - flies, gone = LIP - FLAT, wall = 1.05, q = s < wall ? LIP - gone * (0.55 * (s / wall) + 0.45 * (s / wall) ** 2) : FLAT - 17 * (1 - Math.exp(-(s - wall) * 0.72));
  const p = inPool(q, EAST);
  return { ...p, heading: WEST, on: 'back', k: clamp(s / 3, 0, 1), lean: leanAt(p.x, p.y, p.z) };
}
/** The judges: three rubber ducks on lifeguards' chairs, on the deck in the east. */
export const JUDGES = [-0.22, 0, 0.22].map((off) => ({ a: EAST + off, r: 48.6, y: POOL.rim + 4.2 }));
/** Whoever has had their run waits for the others here, on the floor beside where the next one comes past, with the tower behind them. The first place is for whoever leads. */
export const waitsAt = (i: number) => {
  const x = POOL.x + 5 - (i ? 1.4 : 0), z = POOL.z + 10 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2.3;
  return { x, y: floorY(outOf(x, z)), z, heading: EAST };
};
/** Finalists on the platform, the next one at the edge. */
export const onTower = (i: number): At => ({ x: POOL.x - TOWER.edge - 0.7 - Math.min(i, 1) * 1.7 - Math.max(0, i - 1) * 1.15, y: TOWER.top, z: LINE_Z + (i ? (i % 2 ? 1.5 : -1.5) : 0) });
/** How far the platform at the top sticks out to the north and south, which is further than anything else on the tower. */
export const EAVES = TOWER.half + 1.8;
/** The lift up the north side of the tower, a hand's breadth clear of the platform. `k` is how far up. */
export const LIFT = { x: POOL.x - TOWER.x, z: LINE_Z - EAVES - 1.85, half: 1.7 };
export const liftY = (k: number) => POOL.rim + 0.15 + (TOWER.top - POOL.rim - 0.15) * ease(k);
/** Seconds from when the finalists are in it until it sets off, and on the way up. */
export const GOES_UP = { waits: 0.6, takes: 5.8 };
/** The floor of the lift, for the rules, the picture and everybody in it. `liftAt` is when they got in, or null before that. */
export const cageY = (liftAt: number | null, time: number) => liftY(liftAt === null ? 0 : clamp((time - liftAt - GOES_UP.waits) / GOES_UP.takes, 0, 1));
