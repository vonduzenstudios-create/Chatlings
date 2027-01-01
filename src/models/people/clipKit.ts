import type { Mood } from './body';
import type { Pose } from './rig';

/**
 * Every animation, written as a pose for each moment. `u` runs from 0 to 1 over the clip and `t` is seconds.
 * Looping clips must end where they start. Hands and feet given as points are in metres from the person's feet.
 */
export interface ClipInfo {
  seconds: number;
  /** Plays once and holds the last frame. */
  once?: boolean;
  mood: Mood;
  /** Shown in the hand when the person has nothing better for the job. */
  tool?: 'hammer' | 'wood-axe' | 'pickaxe' | 'ladle' | 'bowl' | 'tongs' | 'cleaver' | 'dish';
  /** The hands are busy or the item would look wrong, so what they hold is put away. */
  empty?: boolean;
  /**
   * What doesn't move when somebody is shorter or taller than usual, see `settle` in crowd.ts. A number is the height of a seat, of water or of
   * an edge: whoever is on it stays on it, and short legs dangle. 'hands' is a rope or a pole that is where it is: the short are pulled off
   * the ground by it. 'legs' also is, but they have to go on walking. 'bench' is a worktop: short people get a box to stand on.
   * 'ground' is for who sits or lies on it, or on a bed.
   */
  keeps?: number | 'hands' | 'legs' | 'bench' | 'ground';
  /** Seconds until they have got there. */
  reaches?: number;
  /** From when to when, in seconds, they let go of it again. */
  leaves?: [number, number];
  /** The feet go with the ground, so short legs have to hurry. */
  strides?: boolean;
  pose(p: Pose, u: number, t: number): void;
}

export const TAU = Math.PI * 2;
export const sin = (u: number, turns = 1, shift = 0) => Math.sin((u * turns + shift) * TAU);
export const cos = (u: number, turns = 1, shift = 0) => Math.cos((u * turns + shift) * TAU);
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const soft = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };

export type Key = readonly [at: number, value: number, how?: 'fast' | 'slow' | 'line'];
/** Value at u along a list of moments. `fast` arrives with a snap, `slow` starts gently and speeds up. */
export function key(u: number, ks: readonly Key[]): number {
  if (u <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    const [b, vb, how] = ks[i], [a, va] = ks[i - 1];
    if (u > b) continue;
    let x = (u - a) / (b - a);
    x = how === 'fast' ? 1 - (1 - x) ** 3 : how === 'slow' ? x ** 2.4 : how === 'line' ? x : soft(x);
    return va + (vb - va) * x;
  }
  return ks[ks.length - 1][1];
}
