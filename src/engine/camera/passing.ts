import type { Placement } from '../../shared';
import { busesAt, type Trip } from '../coach/trips';
import { RAIL } from '../sim/rail';
import { CAR_SPACING, carAt, TRAIN_LENGTH, TRAINS, trainAt } from '../sim/transit';
import { turned } from '../sim/turned';
import type { Blocker } from '../sim/world';
import { RAY_LINES, rayAt, rayPlace, raysOn } from '../wilds/rays';

/**
 * Everything large that comes past: trains, the express, sky rays, and the bus and the cars in the streets. All but the last two
 * follow from the time, so a shot can be picked that nothing will drive into.
 */

/** Something in the streets, where it is now or will be soon. */
export interface Passer { model: 'bus' | 'car'; x: number; z: number; yaw: number }

export interface Traffic {
  trip: Trip | null;
  /** No rays fly to Last Laugh Island during a battle there. */
  battle: boolean;
  streets(seconds: number): readonly Passer[];
}

interface Size { w: number; d: number; h: number }
const TRAIN: Size = { w: 2.6, d: CAR_SPACING, h: 3.9 }, EXPRESS: Size = { w: 2.8, d: 10.4, h: 4.2 }, RAY: Size = { w: 9, d: 15, h: 3.6 };
const STREET: Record<Passer['model'], Size> = { bus: { w: 2.8, d: 7.2, h: 2.9 }, car: { w: 1.8, d: 3.7, h: 1.6 } };
/** Seconds from one look ahead to the next, for the express and the rays. */
const EVERY = 0.25;

const box = (p: { x: number; y?: number; z: number; yaw: number }, { w, d, h }: Size) => turned({ model: '', scale: 1, seed: 0, y: 0, ...p } as Placement, 0, 0, w, d, h, 0);

/** What is there from now until some seconds later. With 0 it is only what is there now. */
export function passing(time: number, seconds: number, { trip, battle, streets }: Traffic): Blocker[] {
  const out: Blocker[] = [];
  for (let i = 0; i < TRAINS; i++) {
    const { s } = trainAt(time, i), on = (((trainAt(time + seconds, i).s - s) % RAIL.length) + RAIL.length) % RAIL.length;
    // All of the line that it will have been on.
    for (let back = TRAIN_LENGTH - CAR_SPACING; back > -on - CAR_SPACING; back -= CAR_SPACING) out.push(box(carAt(s - Math.max(back, -on), 0), TRAIN));
  }
  const steps = Math.ceil(seconds / EVERY);
  for (let k = 0; k <= steps; k++) {
    const t = time + k * EVERY;
    for (const b of busesAt(trip, t)) if (!k || b.speed) out.push(box(b, EXPRESS));
    for (const line of RAY_LINES) if (line !== 'laugh' || !battle) for (let i = 0; i < raysOn(line); i++) {
      const at = rayAt(t, i, line);
      if (!k || !at.at) out.push(box(rayPlace(at.s, line), RAY));
    }
  }
  for (const p of streets(0)) out.push(box(p, STREET[p.model]));
  if (seconds) for (const p of streets(seconds)) out.push({ ...box(p, STREET[p.model]), brief: true });
  return out;
}
