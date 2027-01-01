/**
 * The town square in numbers. It is straight on three sides and ends in two large bends in the north, where the guild
 * houses stand in a crescent on either side of the town hall. The world, the events, the pictures and the cameras all take
 * their measures from here.
 */

type Point = { x: number; z: number };

/** The paved part, where no cars drive. */
export const SQUARE = { x0: -54, x1: 54, z0: -42, z1: 21.75, y: 0.1 };
/** The two bends: how wide they are, and where their middles lie, to the left and right of x = 0. */
export const BEND = { r: 32, x: SQUARE.x1 - 32, z: SQUARE.z0 + 32 };

/** Is this on the paving, at least so many metres from its edge? */
export function inSquare(x: number, z: number, margin = 0): boolean {
  if (x <= SQUARE.x0 + margin || x >= SQUARE.x1 - margin || z <= SQUARE.z0 + margin || z >= SQUARE.z1 - margin) return false;
  const dx = Math.abs(x) - BEND.x, dz = BEND.z - z;
  return dx <= 0 || dz <= 0 || Math.hypot(dx, dz) < BEND.r - margin;
}

/** Somewhere along the northern side: `turn` is 0 where a bend begins in the east or west, and a quarter turn where it meets the front of the town hall. */
export function onBend(side: -1 | 1, turn: number, r: number = BEND.r): Point & { /** Towards the middle of the bend. */ yaw: number } {
  return { x: side * (BEND.x + Math.cos(turn) * r), z: BEND.z - Math.sin(turn) * r, yaw: Math.atan2(-side * Math.cos(turn), Math.sin(turn)) };
}

/** Its edge, all the way round. */
export const OUTLINE: Point[] = [
  { x: SQUARE.x0, z: SQUARE.z1 }, { x: SQUARE.x1, z: SQUARE.z1 },
  ...Array.from({ length: 25 }, (_, i) => onBend(1, (i / 24) * (Math.PI / 2))),
  ...Array.from({ length: 25 }, (_, i) => onBend(-1, (1 - i / 24) * (Math.PI / 2))),
].map(({ x, z }) => ({ x, z }));

/** The monument in the middle, with water round it. `r` is the foot of the step that people sit on. */
export const FOUNTAIN = { x: 0, z: -10, r: 11 };
/** Two smaller fountains, one on each side of it. */
export const SIDE_FOUNTAINS = [-1, 1].map((side) => ({ x: side * 41, z: FOUNTAIN.z, r: 4.6 }));
/** The masts with strings of lights, round the monument: how far out, and at which angles. None in front of the town hall, and none on the way to the sea. */
export const MASTS = { r: 25.5, angles: [36, 72, 108, 144].flatMap((a) => [a, -a]).map((a) => (a * Math.PI) / 180) };
/** Two columns with a statue on top, on either side of the way to the sea. */
export const COLUMNS = [-1, 1].map((side) => ({ x: side * 13.5, z: 18.6 }));
/** The front of the town hall looks this way, from here. */
export const HALL = { x: 0, z: -49.2 };

/** The tavern and the bank stand on either side of it, with an alley between that leads to the street in the north. */
export const TAVERN = { x: -20.6, z: -45.6 }, BANK = { x: 20.5, z: -45.2 };
export const ALLEY_X = 15.1;
/** The middle of the dojo's hall. Its yard is in front of it, in the south. */
export const DOJO = { x: 64.6, z: -15 };
/** The middle of the library that the town builds. It looks east, at the square. */
export const LIBRARY = { x: -57.6, z: 11.8, yaw: Math.PI / 2 };

/** A place at a building that looks another way: metres to the right of its middle, seen from inside, and in front of it. */
export const beside = ({ x, z, yaw }: Point & { yaw: number }, right: number, out: number): Point =>
  ({ x: x + right * Math.cos(yaw) + out * Math.sin(yaw), z: z - right * Math.sin(yaw) + out * Math.cos(yaw) });
