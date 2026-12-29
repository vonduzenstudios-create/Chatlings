import { rowSeats, type Seat } from '../../sim/seats';
import { DECK, inWorld, SEA, type Clock } from './course';

/**
 * The Sea Fortress, which stands round the obstacle course at Wallop Bay: where its towers, stands and boats are, for the
 * town plan, the pictures and the cameras alike. As on the course, places are metres from the start line towards the sea (`s`)
 * and to the east of its middle (`u`). Heights of models count from the water. No three.js in here.
 */

export const GATE = { s: -18.4, /** From the middle to its two towers. */ apart: 8.8, round: 3.2, high: 21 };
/** At both ends of the wall on the beach, half way out, and on either side of the bell. */
export const CORNER = { s: -16, u: 30 };
export const MIDDLE = { s: 58.5, u: 31.5, scale: 1.15 };
export const TURRET = { round: 3, high: 18.5 };
/** What the beams of the mallets come out of. Its face is towards the course. */
export const ENGINE = { s: 9.5, u: 30.2, long: 15, deep: 6, high: 13 };
export const WHEEL = { u: ENGINE.u - ENGINE.deep / 2 - 0.45, y: 9.3, s: ENGINE.s, round: 2.3, crank: 1.5 };
export const TOWER = { s: 107, u: 31.5, round: 5, high: 41, /** Up to the battlements. */ body: 29 };
/** The wall behind the bell. */
export const KEEP = { s: 115, half: 27, deep: 5, high: 14.6 };
/** The octopus sits behind it. This is the middle of its body, and how high its crown is. */
export const OCTOPUS = { s: 129, high: 51, eyes: { u: 6.3, y: 25, s: 129 - 9.8, round: 3.5 } };

/** Bays of the stands along both sides, in two blocks with the towers in between. */
const BAY = 8.8, ROWS = 6, RISE = 0.7, DEEP = 1;
export const STAND = { u: 34, bay: BAY, deep: 7, high: 8.4, floor: 1.1 };
const BLOCKS = [{ from: 18.6, bays: 4 }, { from: 62.8, bays: 4 }];
export const SIDES = [-1, 1] as const;
export const STANDS = SIDES.flatMap((side) => BLOCKS.map(({ from, bays }) => ({ side, from, to: from + bays * BAY, bays: Array.from({ length: bays }, (_, i) => from + (i + 0.5) * BAY) })));
/** The way that somebody at this side looks when they face the course. */
export const facing = (side: 1 | -1) => (-side * Math.PI) / 2;
export const seatsIn = ({ side, from, to }: (typeof STANDS)[number]): Seat[] => rowSeats({
  ...inWorld((from + to) / 2, side * (STAND.u - STAND.deep / 2 + 0.95)), y: SEA + STAND.floor, yaw: facing(side), wide: to - from - 0.9, rows: ROWS, rise: RISE, deep: DEEP, apart: 0.72,
});

/** Pedal boats in the shape of ducks, with two people in each. The first ones are between the stands and the course. */
export const DUCKS: { s: number; u: number; yaw: number }[] = [
  ...SIDES.flatMap((side) => [23, 35.5, 47, 67, 79.5, 91].map((s, i) => ({ s: s + side * 1.7, u: side * (28.9 + (i % 2) * 0.25), yaw: facing(side) + side * 0.95 + Math.sin(i * 5 + side) * 0.3 }))),
  { s: 44, u: 45, yaw: -1.9 }, { s: 84, u: 47, yaw: -1.2 }, { s: 28, u: -46, yaw: 1.8 }, { s: 90, u: -44.5, yaw: 1.4 }, { s: 71, u: -49, yaw: 1.2 },
];
export const DUCK_SEATS = [-0.34, 0.34].map((x) => ({ x, y: 0.12, z: -0.35 }));
export const ducklings = (): Seat[] => DUCKS.flatMap(({ s, u, yaw }) => DUCK_SEATS.map(({ x, y, z }) => {
  const at = inWorld(s, u);
  return { x: at.x + x * Math.cos(yaw) + z * Math.sin(yaw), y: SEA + y, z: at.z - x * Math.sin(yaw) + z * Math.cos(yaw), yaw, along: 0 };
}));

/** The big wheel on an engine tower, and the small ones on its axles, in radians. */
export const wheelAngle = (c: Clock) => c.turn * 1.5;

/** Everything large, for the cameras: an upright cylinder, or a box when it has `long`. `top` is a height in the world. */
export interface Solid { s: number; u: number; /** Half of its size across. */ r: number; /** Half of its size along the course. */ long?: number; top: number }
export const SOLIDS: Solid[] = [
  ...SIDES.flatMap((side): Solid[] => [
    { s: GATE.s, u: side * GATE.apart, r: GATE.round + 0.8, top: GATE.high },
    { s: CORNER.s, u: side * CORNER.u, r: TURRET.round + 0.8, top: TURRET.high },
    { s: MIDDLE.s, u: side * MIDDLE.u, r: TURRET.round * MIDDLE.scale + 0.8, top: TURRET.high * MIDDLE.scale },
    { s: ENGINE.s, u: side * ENGINE.u, r: ENGINE.deep / 2 + 0.4, long: ENGINE.long / 2 + 0.4, top: ENGINE.high + 0.8 },
    // With the arms of the octopus round them.
    { s: TOWER.s, u: side * TOWER.u, r: TOWER.round + 3, top: TOWER.high },
    // The arms that come out of the water.
    { s: MIDDLE.s + 1, u: side * 42.5, r: 3, top: 18 },
    { s: 13, u: side * 38, r: 3, long: 6, top: 17 },
  ]),
  // The top of the arch over the way in is all that is in the way there, but nobody films through that either.
  { s: GATE.s, u: 0, r: GATE.apart, long: 1.8, top: 17 },
  { s: KEEP.s, u: 0, r: KEEP.half, long: KEEP.deep / 2 + 0.3, top: KEEP.high + 1 },
  { s: OCTOPUS.s, u: 0, r: 14, top: OCTOPUS.high },
  ...STANDS.map(({ side, from, to }): Solid => ({ s: (from + to) / 2, u: side * STAND.u, r: STAND.deep / 2, long: (to - from) / 2, top: 7 })),
];

/** Is this place free, with `room` metres round it? In metres on the course. */
export const isFree = (s: number, u: number, y: number, room = 1) => !SOLIDS.some((b) => y < b.top + room * 0.6 && (b.long === undefined ? Math.hypot(s - b.s, u - b.u) < b.r + room : Math.abs(u - b.u) < b.r + room && Math.abs(s - b.s) < b.long + room));

/** How high the course itself reaches, for shots that go over it. */
export const OVER_ALL = DECK + 12;
