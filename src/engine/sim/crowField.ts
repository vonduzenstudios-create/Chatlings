import type { Vec3 } from '../../shared';

/**
 * Crow Field: a long level field west of the town, off the coast road, with hedges round it and a giant scarecrow at its
 * north end. It is there all year round. Places on it are metres from the starting line towards the scarecrow (`s`), and
 * metres to the right of its middle (`u`) for somebody who looks at the scarecrow.
 */
export const CROW_FIELD = {
  name: 'Crow Field',
  x: -196,
  /** Where the starting line is. */
  z: 13,
  /** From there to the post. */
  length: 58,
  /** From the middle to the hedges. */
  half: 23.5,
  /** How far behind the line people can stand. */
  back: 20,
  /** How far the ground is level behind the post, and beyond the hedges. */
  behind: 7, beside: 6.5,
} as const;

export const POST = { x: CROW_FIELD.x, z: CROW_FIELD.z - CROW_FIELD.length };

export const onField = (s: number, u: number): Vec3 => ({ x: CROW_FIELD.x + u, y: 0, z: CROW_FIELD.z - s });
