/**
 * The town square in numbers. It is one large circle with the monument in the middle. The town hall stands in the north, with the
 * tavern and the bank beside it and the guild houses on either side. Arcades close it in the south, and there are wide ways out to the sea,
 * to the east and to the west. The world, the events, the pictures and the cameras all take their measures from here.
 */

type Point = { x: number; z: number };
type Facing = Point & { yaw: number };

/** The monument in the middle, with water round it. `r` is the foot of the step that people sit on. */
export const FOUNTAIN = { x: 0, z: -46, r: 11 };
/** From there to the edge of the paving, all the way round. */
export const RADIUS = 50;
/** The paved part, where no cars drive, as a box round it. */
export const SQUARE = { x0: FOUNTAIN.x - RADIUS, x1: FOUNTAIN.x + RADIUS, z0: FOUNTAIN.z - RADIUS, z1: FOUNTAIN.z + RADIUS, y: 0.1 };

/** Is this on the paving, at least so many metres from its edge? */
export function inSquare(x: number, z: number, margin = 0): boolean {
  const r = RADIUS - margin, dx = x - FOUNTAIN.x, dz = z - FOUNTAIN.z;
  return r > 0 && dx * dx + dz * dz < r * r;
}

/** Somewhere round the monument. Angles are as everywhere: 0 is the south, a quarter turn is the east, and half a turn the north. */
export const around = (angle: number, r: number): Point => ({ x: FOUNTAIN.x + Math.sin(angle) * r, z: FOUNTAIN.z + Math.cos(angle) * r });
/** The same for something that looks at the monument. */
export const facingIn = (angle: number, r: number): Facing => ({ ...around(angle, r), yaw: angle + Math.PI });
export const turn = (degrees: number) => (degrees * Math.PI) / 180;
/** A point measured from the foot of the monument: metres to the east, up, and to the south. */
export const byMonument = (x: number, y: number, z: number) => ({ x: FOUNTAIN.x + x, y, z: FOUNTAIN.z + z });
/** The same by how far round it is from the way to the sea, in degrees. */
export const over = (degrees: number, r: number, y: number) => ({ ...around(turn(degrees), r), y });

/** Two smaller fountains in the north, one on each side. */
export const SIDE_FOUNTAINS = [-1, 1].map((side) => ({ ...around(side * turn(126), 34), r: 4.6 }));
/** The masts with strings of lights, round the monument: how far out, and at which angles. None in front of the town hall, and none on the way to the sea. */
export const MASTS = { r: 25.5, angles: [36, 72, 108, 144].flatMap((a) => [a, -a]).map(turn) };
/** Two columns with a statue on top, on either side of the way to the sea. */
export const COLUMNS = [-1, 1].map((side) => ({ x: side * 11.2, z: 17.4 }));
/** The ways out: half as wide as this, and as far as the street. The one in the south leads to the sea, and keeps clear of the beast. */
export const WAYS = { sea: { half: 8, to: 21.75 }, east: { half: 5, to: 77.5 }, west: { half: 5, to: -61.5 } };
/** Is this on one of them, outside the circle? */
export function onWayOut(x: number, z: number, margin = 0): boolean {
  if (z > FOUNTAIN.z && Math.abs(x - FOUNTAIN.x) < WAYS.sea.half + margin && z < WAYS.sea.to + margin) return !inSquare(x, z);
  return Math.abs(z - FOUNTAIN.z) < WAYS.east.half + margin && x > WAYS.west.to - margin && x < WAYS.east.to + margin && !inSquare(x, z);
}

/** The front of the town hall looks this way, from here. */
export const HALL = { x: 0, z: SQUARE.z0 - 7.2 };
/** The tavern and the bank stand on either side of it, with an alley between that leads to the street in the north. */
export const TAVERN = facingIn(-turn(156.6), RADIUS + 3.4), BANK = facingIn(turn(156.6), RADIUS + 3);
export const ALLEY_X = 15.6;

/** How far from the middle the guild houses stand, how much of the circle one takes up, and where the first one begins, after the tavern or the bank. They go on from there towards the ways in the west and the east. */
export const GUILDS = { r: RADIUS + 3.9, wide: turn(5.96), from: turn(151.4) };
/** One after the other: towers at both ends, and a gate through to the gardens in the middle. They start at the way to the sea. */
export const ARCADES = { r: RADIUS + 3.7, from: turn(11.6), tower: turn(8.9), bay: turn(5.72), bays: 9, gate: 4 };
/** Every piece of the arcades. */
export const arcadePieces = (side: -1 | 1): (Facing & { model: 'arcade_tower' | 'arcade_bay' | 'arcade_gate' })[] => {
  const { r, from, tower, bay, bays, gate } = ARCADES, first = from + tower;
  return [
    { model: 'arcade_tower', ...facingIn(side * (from + tower / 2), r) },
    ...Array.from({ length: bays }, (_, i) => ({ model: i === gate ? ('arcade_gate' as const) : ('arcade_bay' as const), ...facingIn(side * (first + (i + 0.5) * bay), r) })),
    { model: 'arcade_tower', ...facingIn(side * (first + bays * bay + tower / 2), r) },
  ];
};
/** The middle of the gate through the arcades. */
export const GATE_AT = ARCADES.from + ARCADES.tower + (ARCADES.gate + 0.5) * ARCADES.bay;

/** The market stands in two rows that face each other, in front of the arcades on either side of the way to the sea. */
export const MARKET = { aisle: 37.6, row: 3.75, behind: 6.3, stalls: [33, 38.7, 44.4, 50.1, 55.8].map(turn), from: turn(27.4), to: turn(61.4) };

/** The middle of the dojo's hall. Its yard is in front of it, in the south. */
export const DOJO = { x: 64.6, z: -15 };
/** The middle of the library that the town builds. It looks east, at the gardens between the square and the sea. */
export const LIBRARY = { x: -57.6, z: 11.8, yaw: Math.PI / 2 };

/** A place at a building that looks another way: metres to the right of its middle, seen from inside, and in front of it. */
export const beside = ({ x, z, yaw }: Facing, right: number, out: number): Point =>
  ({ x: x + right * Math.cos(yaw) + out * Math.sin(yaw), z: z - right * Math.sin(yaw) + out * Math.cos(yaw) });
