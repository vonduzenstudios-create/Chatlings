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

export function physiqueOf({ height, build, body }: Pick<Appearance, 'height' | 'build' | 'body'>): Physique {
  const h = HEIGHTS[height as keyof typeof HEIGHTS] ?? HEIGHTS.average, b = BUILDS[build as keyof typeof BUILDS] ?? BUILDS.medium, s = BODIES[body as keyof typeof BODIES] ?? BODIES.straight;
  const legs = h.legs * (s.legs ?? 1), upper = h.upper * (s.upper ?? 1);
  return {
    legs, upper, head: h.head * (s.head ?? 1),
    arm: h.wide * b.arm * (s.arm ?? 1), leg: h.wide * b.leg * (s.leg ?? 1), foot: h.foot * (s.foot ?? 1) * (0.8 + 0.2 * b.leg),
    shoulder: h.wide * b.shoulder * (s.shoulder ?? 1), waist: h.wide * b.waist * (s.waist ?? 1), hip: h.wide * b.hip * (s.hip ?? 1),
    belly: h.wide * (b.belly + (s.belly ?? 0)), rear: h.wide * (b.rear + (s.rear ?? 0)),
  };
}

/** Where a point of the ordinary body at this height ends up, with the hips of the ordinary body at `hips`. */
export const heightOn = ({ legs, upper }: Pick<Physique, 'legs' | 'upper'>, y: number, hips = HIP_Y) => legs * Math.min(y, hips) + upper * Math.max(0, y - hips);

/** How much higher than usual the top of their head is, in metres. Below 0 for short people. For whatever floats over people and whoever films them. */
export function extraHeight(a: Pick<Appearance, 'height' | 'build' | 'body'>): number {
  const p = physiqueOf(a), neck = joint(B.head)[1], crown = HEAD_Y + 0.3;
  return heightOn(p, neck) + p.head * (crown - neck) - crown;
}
