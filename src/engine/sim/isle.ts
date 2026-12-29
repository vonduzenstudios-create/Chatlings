/** Gull Island, off the beach in the far west. A footbridge will lead to it one day. No other imports in here: the land itself needs it. */

/** `r` is where its shore meets the sea, and `top` the height that people walk on. */
export const ISLE = { x: -108, z: 102, r: 13.2, top: 1 };

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The beach begins this far from the middle, and dips under the water from here on. */
const SAND = 5, DIPS = 11, DEEP = 27;

/** Height of the ground `d` metres from the middle of the island. */
export const isleHeight = (d: number) => (d < DIPS ? ISLE.top - (ISLE.top + 0.3) * smooth(SAND, DIPS, d) : -0.3 - 3.7 * smooth(DIPS, DEEP, d));

/** Height of the island here, or null for anywhere else. */
export function isleAt(x: number, z: number): number | null {
  const d = Math.hypot(x - ISLE.x, z - ISLE.z);
  return d < DEEP ? isleHeight(d) : null;
}
