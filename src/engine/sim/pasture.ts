import { makeRng } from './rng';

/** Where the bulls live between two bull runs: a fenced field out west, beyond the running track. */
export const PASTURE = { x: -134, z: -50, w: 20, d: 18 };

/** Seconds that a bull stays in one place, and how long it takes to stroll to the next. */
const STAYS = 34, STROLL = 11;

const spotOf = (bull: number, k: number) => {
  const r = makeRng(bull * 1009 + k * 31 + 5);
  // Each has a patch of its own, so that they never walk through each other.
  const column = bull % 4, row = Math.floor(bull / 4);
  return { x: PASTURE.x + (column - 1.5) * 4.6 + (r() - 0.5) * 1.6, z: PASTURE.z + (row - 1.4) * 4.2 + (r() - 0.5) * 1.2 };
};

/** Where a bull is on an ordinary day. Every page works it out by itself. */
export function grazing(bull: number, time: number): { x: number; z: number; yaw: number; /** Metres per second. */ speed: number; mood: number } {
  const t = time / STAYS + bull * 0.37, k = Math.floor(t), since = (t - k) * STAYS;
  const from = spotOf(bull, k - 1), to = spotOf(bull, k), dx = to.x - from.x, dz = to.z - from.z;
  const go = Math.min(1, since / STROLL), speed = go < 1 ? Math.hypot(dx, dz) / STROLL : 0;
  return { x: from.x + dx * go, z: from.z + dz * go, yaw: Math.atan2(dx, dz), speed, mood: makeRng(bull * 77 + k)() };
}
