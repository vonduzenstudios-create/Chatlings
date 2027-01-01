import type { Appearance } from '../../shared';
import { BODIES, BUILDS, HEIGHTS } from './looks';
import { HEAD_Y, HIP_Y, joint, B } from './rig';

/**
 * How big somebody is, all in all. Everybody has the same skeleton and wears the same clothes. These few numbers say how
 * the graphics card reshapes both: see PEOPLE_PLACE in kit/material.ts. Each is a multiple of the ordinary body.
 */
export interface Physique {
  /** How long the legs are. */
  legs: number;
  /** How large everything from the hips up is, without the head. */
  upper: number;
  head: number;
  /** Hands and arms, legs, and shoes: how thick or large they are. */
  arm: number; leg: number; foot: number;
  /** How wide and deep the trunk is at each height. */
  shoulder: number; waist: number; hip: number;
  /** How far the belly and the behind stick out. */
  belly: number; rear: number;
}

export const ORDINARY: Physique = { legs: 1, upper: 1, head: 1, arm: 1, leg: 1, foot: 1, shoulder: 1, waist: 1, hip: 1, belly: 0, rear: 0 };

/** Leaves a number alone up to `from` and squeezes what is over it, so that it never gets past `most`. */
const soft = (v: number, from: number, most: number) => (v <= from ? v : from + (most - from) * (1 - Math.exp(-(v - from) / (most - from))));

/** Height, build and shape are multiplied, but two extremes together don't add up to a caricature that no longer looks like a body. */
export function physiqueOf({ height, build, body }: Pick<Appearance, 'height' | 'build' | 'body'>): Physique {
  const h = HEIGHTS[height as keyof typeof HEIGHTS] ?? HEIGHTS.average, b = BUILDS[build as keyof typeof BUILDS] ?? BUILDS.medium, s = BODIES[body as keyof typeof BODIES] ?? BODIES.straight;
  const legs = Math.max(0.3, soft(h.legs * (s.legs ?? 1), 1.4, 1.85)), upper = h.upper * (s.upper ?? 1);
  // How wide somebody gets goes by how tall their trunk is.
  const wide = (v: number, from: number, most: number) => upper * soft((h.wide * v) / upper, from, most);
  return {
    legs, upper, head: h.head * (s.head ?? 1),
    arm: h.wide * b.arm * (s.arm ?? 1), leg: h.wide * b.leg * (s.leg ?? 1), foot: h.foot * (s.foot ?? 1) * (0.8 + 0.2 * b.leg),
    shoulder: wide(b.shoulder * (s.shoulder ?? 1), 1.6, 2.3), waist: wide(b.waist * (s.waist ?? 1), 1.4, 2.05), hip: wide(b.hip * (s.hip ?? 1), 1.35, 1.9),
    belly: wide(b.belly + (s.belly ?? 0), 0.5, 0.85), rear: wide(b.rear + (s.rear ?? 0), 0.2, 0.45),
  };
}

/** Where a point of the ordinary body at this height ends up, with the hips of the ordinary body at `hips`. */
export const heightOn = ({ legs, upper }: Pick<Physique, 'legs' | 'upper'>, y: number, hips = HIP_Y) => legs * Math.min(y, hips) + upper * Math.max(0, y - hips);

/** The top of an ordinary head. */
const CROWN = HEAD_Y + 0.3;

/**
 * How much higher than on an ordinary body a point of the head is, in metres, and below 0 for short people. For whatever floats over people
 * and whoever films them. `hips` is how high the hips of the ordinary body are just then, and `up` how far off the ground they are.
 */
export function taller({ legs, upper, head }: Pick<Physique, 'legs' | 'upper' | 'head'>, { at = CROWN, hips = HIP_Y, up = 0 } = {}): number {
  const neck = joint(B.head)[1];
  return up + (legs - 1) * hips + (upper - 1) * (neck - HIP_Y) + (head - 1) * (at - neck);
}
