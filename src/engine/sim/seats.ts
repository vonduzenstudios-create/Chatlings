/** Rows of seats, for the stands of the event venues. No three.js in here, so the rules may seat people as well. */

export interface Seat {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** How far along the stand, from 0 to 1. The wave travels this way. Round a whole ring, 0 and 1 meet. */
  along?: number;
  /** Which row it is in, 0 for the front one. */
  row?: number;
  /** How much higher the next row is. The edge of it is what people sit on, so in the last row, or a single one, they stand. */
  step?: number;
}

interface Rows {
  /** Where people put their feet in the first row. */
  y: number;
  rows: number;
  /** Metres that each row is higher than the one before, and further back. */
  rise: number;
  deep: number;
  /** Metres between neighbours. */
  apart?: number;
}

/** Curved rows round a middle, everybody looking at it. Angles as everywhere: 0 is +z, a quarter turn is +x. */
export function arcSeats({ x, z, r, y, rows, rise, deep, from, to, apart = 0.75 }: Rows & { x: number; z: number; /** To the first row. */ r: number; from: number; to: number }): Seat[] {
  const out: Seat[] = [];
  for (let row = 0; row < rows; row++) {
    const step = row < rows - 1 && rise ? rise : undefined;
    const far = r + row * deep, n = Math.floor(((to - from) * far) / apart);
    for (let i = 0; i < n; i++) {
      const a = from + ((i + 0.5) / n) * (to - from);
      out.push({ x: x + Math.sin(a) * far, y: y + row * rise, z: z + Math.cos(a) * far, yaw: a + Math.PI, along: a / (Math.PI * 2), row, step });
    }
  }
  return out;
}

/** Straight rows. `x, z` is the middle of the first row, and `yaw` the way that people look. */
export function rowSeats({ x, z, yaw, wide, y, rows, rise, deep, apart = 0.75 }: Rows & { x: number; z: number; yaw: number; wide: number }): Seat[] {
  const out: Seat[] = [], n = Math.floor(wide / apart), s = Math.sin(yaw), c = Math.cos(yaw);
  for (let row = 0; row < rows; row++) for (let i = 0; i < n; i++) {
    const side = ((i + 0.5) / n - 0.5) * wide, back = row * deep;
    out.push({ x: x + c * side - s * back, y: y + row * rise, z: z - s * side - c * back, yaw, along: (i + 0.5) / n, row, step: row < rows - 1 && rise ? rise : undefined });
  }
  return out;
}
