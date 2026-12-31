/** Metres along one side of a square of the grid that things are looked up in. */
const CELL = 64;

/**
 * Makes a quick way to find whichever of many things may matter at a place, for what gets asked about the ground millions of times.
 * `within` is the rectangle that something reaches, and what comes back is everything that touches the square of the grid round a place.
 */
export function nearby<T>(things: readonly T[], within: (thing: T) => readonly [x0: number, x1: number, z0: number, z1: number]): (x: number, z: number) => readonly T[] {
  const boxes = things.map((t) => [t, within(t)] as const), cells = new Map<number, T[]>();
  return (x, z) => {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL), key = i * 65_536 + j;
    let found = cells.get(key);
    if (!found) {
      found = boxes.filter(([, [x0, x1, z0, z1]]) => x1 >= i * CELL && x0 <= (i + 1) * CELL && z1 >= j * CELL && z0 <= (j + 1) * CELL).map(([t]) => t);
      cells.set(key, found);
    }
    return found;
  };
}
