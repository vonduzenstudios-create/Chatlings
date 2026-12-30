import type { Vec3 } from '../../shared';
import { halfAt, HULLS, type ShipType } from '../../models/ships/hulls';

/**
 * The kraken's arms. Each does one thing after another, and where it is follows from what it does and the time,
 * so whoever is caught in one is where the picture shows them.
 */

export type ArmAct =
  /** Up out of the water, and swaying over the deck. */
  | 'rise' | 'sway'
  /** High up for a blow, down across the deck, and lying there for a moment. */
  | 'raise' | 'slam'
  /** After somebody, up with them, and overboard. */
  | 'reach' | 'lift' | 'toss'
  | 'sink';

/** Seconds that each takes to get there. */
export const TAKES: Record<ArmAct, number> = { rise: 2.2, sway: 0.9, raise: 0.85, slam: 0.2, reach: 0.65, lift: 0.8, toss: 0.35, sink: 1.6 };

/** Metres thick at the water, and how thick from there (0) to the tip (1). */
export const ARM_THICK = 1.25;
export const armRadius = (k: number) => (ARM_THICK / 2) * (1 - k) ** 0.75 + 0.09;

export interface ArmStatus {
  id: number;
  /** Which side of the ship it comes up on, and how far along it, in the ship's own terms. */
  side: 1 | -1;
  z: number;
  /** 0 to 1. */
  health: number;
  act: ArmAct;
  /** What it did before, and the game time that it began this. */
  was: ArmAct;
  at: number;
  /** Where on deck it strikes or grabs. */
  to: { x: number; z: number };
}

const ease = (u: number) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };

/** From the water to the tip, for an arm that has got to where it was going. */
function shape({ side, z, to, id }: ArmStatus, act: ArmAct, type: ShipType, time: number): Vec3[] {
  const hull = HULLS[type], b = hull.beam / 2, { deck, rail } = hull, half = halfAt(hull, z), a = id * 1.9;
  const sway = Math.sin(time * 1.4 + a), slow = Math.sin(time * 0.83 + a * 2);
  const p = (x: number, y: number, dz = 0): Vec3 => ({ x: side * x, y, z: z + dz });
  switch (act) {
    case 'rise': case 'sway':
      return [p(b + 1.6, -1.6), p(b + 1.9, deck * 0.6 + 0.4, slow * 0.2), p(b + 1.5 - sway * 0.2, deck + 2.7, slow * 0.5), p(b + 0.1 - sway * 0.6, deck + 4.5, slow * 0.9), p(b - 1.7 - sway * 0.8, deck + 4.4 + slow * 0.3, slow * 1.2), p(b - 2.5 - sway, deck + 3 + sway * 0.5, slow * 1.5)];
    case 'raise':
      return [p(b + 1.6, -1.6), p(b + 2.1, deck * 0.8 + 0.6), p(b + 2.5, deck + 3.6), p(b + 2.7, deck + 6.6), p(b + 1.8, deck + 9, sway * 0.3), p(b + 0.3, deck + 9.8, sway * 0.5)];
    case 'slam':
      return [p(b + 1.6, -1.6), p(b + 1.7, deck * 0.7 + 0.7), p(half + 0.4, deck + rail + 0.75, (to.z - z) * 0.3), p(half * 0.55, deck + 0.75, (to.z - z) * 0.7), p(-half * 0.1, deck + 0.42, (to.z - z) * 0.9), p(-half * 0.7, deck + 0.3, to.z - z)];
    case 'reach':
      return [p(b + 1.6, -1.6), p(b + 1.9, deck * 0.7 + 0.6), p(b + 1.2, deck + 2.9, (to.z - z) * 0.2), p((b + side * to.x) / 2 + 0.5, deck + 3.7, (to.z - z) * 0.55), { x: to.x + side * 0.5, y: deck + 2.4, z: z + (to.z - z) * 0.9 }, { x: to.x, y: deck + 1.1, z: to.z }];
    case 'lift': {
      const shake = Math.sin(time * 7 + a);
      return [p(b + 1.6, -1.6), p(b + 2, deck * 0.8 + 0.5), p(b + 2.2, deck + 3.4), p(b + 1.6, deck + 6), p(b + 0.4 + shake * 0.5, deck + 7.2, shake * 0.6), p(b - 0.8 + shake * 1.1, deck + 6.7 + shake * 0.4, shake * 1.2)];
    }
    case 'toss':
      return [p(b + 1.6, -1.6), p(b + 1.8, deck * 0.8 + 0.4), p(b + 2.6, deck + 2.8), p(b + 4, deck + 4.6), p(b + 5.8, deck + 5), p(b + 7.4, deck + 4.2)];
    case 'sink':
      return [p(b + 1.6, -9), p(b + 1.9, -7, sway), p(b + 2.6, -5, -sway * 1.5), p(b + 2.8, -3.6, sway * 1.5), p(b + 2.2, -2.6, -sway), p(b + 1.6, -1.9, sway)];
  }
}

const SUNKEN = 12;
/** The line it lies along, from the water to its tip, in the terms of the ship it attacks. */
export function armLine(arm: ArmStatus, type: ShipType, time: number): Vec3[] {
  const u = ease((time - arm.at) / TAKES[arm.act]), now = shape(arm, arm.act, type, time);
  if (arm.act === 'rise') return now.map((p) => ({ ...p, y: p.y - SUNKEN * (1 - u) }));
  if (u >= 1) return now;
  return shape(arm, arm.was, type, time).map((q, i) => ({ x: q.x + (now[i].x - q.x) * u, y: q.y + (now[i].y - q.y) * u + (arm.act === 'sink' && i > 2 ? Math.sin(u * Math.PI) * 2.5 : 0), z: q.z + (now[i].z - q.z) * u }));
}
export const armTip = (arm: ArmStatus, type: ShipType, time: number) => armLine(arm, type, time).at(-1)!;

/** Seconds from the first bubbles until the head is up and the fight begins. */
export const RISING = 11;
/** The head: beside the ship on this side, looking at it. `up` is 0 out of sight and 1 when it is there. */
export function headAt(side: 1 | -1, type: ShipType, phase: 'sighted' | 'fight' | 'over', phaseAt: number, time: number): Vec3 & { yaw: number; up: number } {
  const age = time - phaseAt, up = phase === 'sighted' ? ease((age - 5.5) / 5) : phase === 'fight' ? 1 : 1 - ease((age - 0.6) / 3.2);
  const hurt = phase === 'over' ? Math.sin(time * 16) * 0.35 * Math.max(0, 1 - age) : 0;
  return { x: side * (HULLS[type].beam / 2 + 8.4 + hurt), y: -15.6 * (1 - up) + 0.3 * Math.sin(time * 0.9), z: 1.5 * Math.sin(time * 0.33), yaw: (-side * Math.PI) / 2 + 0.12 * Math.sin(time * 0.7), up };
}
