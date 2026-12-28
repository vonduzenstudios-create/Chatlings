import { HILL, hillHeight, onHill } from '../../sim/cheeseHill';

/**
 * How the cheese moves. Its way is written down as a few legs, each planned a moment before it begins, from which
 * anybody can work out where it is at any time. That way the page draws it smoothly although it hears from the town twice a second.
 */

export const WHEEL = { radius: 1.1, width: 1 };
/** The circle it runs in on a ledge, and how long once round takes. */
const RING = 2.4;
export const LAP = 2.4;
/** Seconds that it takes to topple over, once it has come to rest. */
export const TOPPLES = 2.6;

export type Leg = { at: number; takes: number } & (
  /** Standing still. */
  | { kind: 'wait'; s: number; u: number }
  /** From one place to another, `v` being its speeds down the hill at both ends and `w` those to the right. */
  | { kind: 'roll'; s: [number, number]; u: [number, number]; v: [number, number]; w: [number, number] }
  /** Round and round like a coin. It starts and ends each lap at the same place, facing downhill. */
  | { kind: 'spin'; s: number; u: number; side: 1 | -1 }
  | { kind: 'topple' | 'flat'; s: number; u: number }
);

export interface WheelAt {
  kind: Leg['kind'];
  s: number; u: number;
  /** Metres that the lowest point is above the ground. */
  air: number;
  /** Metres per second down the hill. */
  speed: number;
  /** Which way it faces, as an angle to the right of straight down the hill. */
  turn: number;
  /** How far it has rolled, as an angle. */
  roll: number;
  /** 0 when upright, a quarter circle when lying flat. To its left if above 0. */
  lean: number;
}

function curve([a, b]: [number, number], [v0, v1]: [number, number], takes: number, k: number): [place: number, speed: number] {
  const k2 = k * k, k3 = k2 * k;
  return [
    (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * takes * v0 + (3 * k2 - 2 * k3) * b + (k3 - k2) * takes * v1,
    ((6 * k2 - 6 * k) * (a - b)) / takes + (3 * k2 - 4 * k + 1) * v0 + (3 * k2 - 2 * k) * v1,
  ];
}

/** One long leap after every hump, and a short one after that. */
export function leap(s: number): number {
  for (const h of HILL.humps) {
    const x = (s - h) / 9, y = (s - h - 9) / 4.5;
    if (x > 0 && x < 1) return 7 * x * (1 - x);
    if (y > 0 && y < 1) return 1.8 * y * (1 - y);
  }
  return 0;
}

export function wheelAt(legs: readonly Leg[], time: number): WheelAt {
  let leg = legs[0];
  for (const l of legs) if (l.at <= time) leg = l;
  const t = Math.max(0, Math.min(leg.takes, time - leg.at)), still = { kind: leg.kind, air: 0, speed: 0, turn: 0, lean: 0 };
  switch (leg.kind) {
    case 'wait': return { ...still, s: leg.s, u: leg.u, roll: leg.s / WHEEL.radius };
    case 'roll': {
      const [s, speed] = curve(leg.s, leg.v, leg.takes, t / leg.takes), [u, across] = curve(leg.u, leg.w, leg.takes, t / leg.takes);
      return { ...still, s, u, speed, air: leap(s), turn: Math.atan2(across, Math.max(1, speed)), roll: s / WHEEL.radius, lean: Math.sin(s * 0.42) * 0.1 - across * 0.06 };
    }
    case 'spin': {
      // It keeps the pace of the circle, so it never seems to skid.
      const a = (t / LAP) * Math.PI * 2, round = (Math.PI * 2 * RING) / LAP;
      return {
        ...still, s: leg.s + Math.sin(a) * RING, u: leg.u + leg.side * RING * (1 - Math.cos(a)), speed: Math.cos(a) * round,
        turn: leg.side * a, roll: (leg.s + t * round) / WHEEL.radius, lean: -leg.side * 0.42 * Math.min(1, t * 2, (leg.takes - t) * 2),
      };
    }
    default: {
      const k = leg.kind === 'flat' ? 1 : t / TOPPLES, down = k * k;
      // Like a coin on a table: the flatter it lies, the faster it rattles round.
      return { ...still, s: leg.s, u: leg.u, lean: (Math.PI / 2) * Math.min(1, down * 1.06), turn: k < 1 ? k * k * 9 : 9, roll: leg.s / WHEEL.radius };
    }
  }
}

/** The middle of the wheel, in the world. */
export function wheelInWorld(w: WheelAt) {
  const { radius, width } = WHEEL, p = onHill(w.s, w.u);
  return { x: p.x, y: hillHeight(w.s, w.u) + w.air + radius * Math.abs(Math.cos(w.lean)) + (width / 2) * Math.abs(Math.sin(w.lean)), z: p.z, yaw: p.heading - w.turn };
}
