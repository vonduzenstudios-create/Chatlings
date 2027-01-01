export type Rng = () => number;

/** Small seeded random generator (mulberry32), so a world or a test can be replayed. */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (r: Rng, lo: number, hi: number) => lo + r() * (hi - lo);
export function shuffled<T>(xs: readonly T[], r: Rng): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(r() * (i + 1));
    [out[i], out[k]] = [out[k], out[i]];
  }
  return out;
}
export const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

export function pickWeighted<T>(r: Rng, xs: readonly (readonly [T, number])[]): T {
  let roll = r() * xs.reduce((sum, [, w]) => sum + Math.max(0, w), 0);
  for (const [x, w] of xs) {
    roll -= Math.max(0, w);
    if (roll < 0) return x;
  }
  return xs[xs.length - 1][0];
}
