/** Stand-in until the weather work brings its own: the same sum as dayTimeAt in view/sky.ts, which needs a browser. */
export const DAY_LENGTH = 16 * 60;

/** Time of day: 0 is midnight, 0.5 is noon. */
export function dayTimeAt(time: number): number {
  const u = (0.36 + time / DAY_LENGTH) % 1;
  const day = 0.72, from = 0.25, to = 20 / 24;
  return u < day ? from + (u / day) * (to - from) : (to + ((u - day) / (1 - day)) * (1 - to + from)) % 1;
}
