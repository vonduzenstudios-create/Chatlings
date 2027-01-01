import type { Blocker } from '../sim/world';

/** Metres along each side of a square of the map, and how many squares to look at on every side of the one that somebody is in. */
const CELL = 24, AROUND = 3;
const KEEPS = 64;

/** Finds what stands near a place, among all that stands in the world. It knows of everything within 72 metres to each side, which is more than any shot of a person takes. */
export class Nearby {
  private squares = new Map<string, Blocker[]>();
  private known = new Map<string, Blocker[]>();

  constructor(all: readonly Blocker[]) {
    for (const b of all) for (let i = Math.floor(b.x0 / CELL); i <= b.x1 / CELL; i++) for (let j = Math.floor(b.z0 / CELL); j <= b.z1 / CELL; j++) {
      const key = `${i} ${j}`, list = this.squares.get(key);
      if (list) list.push(b); else this.squares.set(key, [b]);
    }
  }

  /** The same list again, as long as somebody stays in the same square. */
  at(x: number, z: number): Blocker[] {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL), key = `${i} ${j}`, known = this.known.get(key);
    if (known) return known;
    const out = new Set<Blocker>();
    for (let a = i - AROUND; a <= i + AROUND; a++) for (let b = j - AROUND; b <= j + AROUND; b++) for (const k of this.squares.get(`${a} ${b}`) ?? []) out.add(k);
    if (this.known.size >= KEEPS) this.known.clear();
    const list = [...out];
    this.known.set(key, list);
    return list;
  }
}

const indexes = new WeakMap<readonly Blocker[], Nearby>();
/** Made once for each list, which must not change any more. */
export function nearbyOf(all: readonly Blocker[]): Nearby {
  let index = indexes.get(all);
  if (!index) indexes.set(all, (index = new Nearby(all)));
  return index;
}
