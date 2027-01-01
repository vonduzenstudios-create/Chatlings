import { HILL, hillHeight, onHill } from '../../sim/cheeseHill';

/**
 * How the cheese moves. Its way is written down as a few legs, each planned a moment before it begins, from which
 * anybody can work out where it is at any time. That way the page draws it smoothly although it hears from the town twice a second.
 *
 * It always rolls downhill, from the castle gate to the field below the finish. There is no leg in which it could wait or turn round on the way.
 */

export const WHEEL = { radius: 1.1, width: 1 };
/** Where it comes to rest, beyond the finish. */
export const REST_AT = HILL.finish + 13;
/** Seconds that it takes to topple over, once it has come to rest. */
export const TOPPLES = 2.6;

export type Leg = {
  at: number; takes: number;
  /** Metres that it has rolled before this leg, however much it swerved. */
  gone: number;
} & (
  /** Standing still: in the gate, before it is let go. */
  | { kind: 'wait'; s: number; u: number }
  /** From one place to another, `v` being its speeds down the hill at both ends. It swerves from side to side between them. */
  | { kind: 'roll'; s: [number, number]; u: [number, number]; v: [number, number] }
  | { kind: 'topple' | 'flat'; s: number; u: number }
);

export interface WheelAt {
  kind: Leg['kind'];
  s: number; u: number;
  /** Metres that the lowest point is above the ground. */
  air: number;
  /** Metres per second down the hill, and to the right. */
  speed: number; across: number;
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

const still: [number, number] = [0, 0];
/** Should the next leg be late, such as on a page that has lost the town for a moment, it simply rolls on for up to this many seconds. */
const ROLLS_ON = 4;

function rollAt(leg: Leg & { kind: 'roll' }, t: number) {
  const k = Math.min(1, t / leg.takes), over = Math.max(0, t - leg.takes);
  const [s, speed] = curve(leg.s, leg.v, leg.takes, k), [u, across] = curve(leg.u, still, leg.takes, k);
  return { s: Math.min(REST_AT, s + over * leg.v[1]), u, speed, across };
}

/** Metres that it rolls in the first `t` seconds of a leg. Swerving makes that more than the way down. */
export function rolled(leg: Leg & { kind: 'roll' }, t: number): number {
  const steps = 8;
  let sum = 0;
  for (let i = 0; i < steps; i++) { const { speed, across } = rollAt(leg, ((i + 0.5) / steps) * t); sum += Math.hypot(speed, across); }
  return (sum / steps) * t;
}

export function wheelAt(legs: readonly Leg[], time: number): WheelAt {
  let leg = legs[0];
  for (const l of legs) if (l.at <= time) leg = l;
  const t = Math.max(0, time - leg.at), rest = { kind: leg.kind, air: 0, speed: 0, across: 0, turn: 0, lean: 0, roll: leg.gone / WHEEL.radius };
  switch (leg.kind) {
    case 'wait': return { ...rest, s: leg.s, u: leg.u };
    case 'roll': {
      const on = Math.min(t, leg.takes + ROLLS_ON), { s, u, speed, across } = rollAt(leg, on);
      // It leans into its bends, like a bicycle.
      const pull = curve(leg.u, still, leg.takes, Math.min(1, on / leg.takes + 0.02))[1] - curve(leg.u, still, leg.takes, Math.max(0, Math.min(1, on / leg.takes) - 0.02))[1];
      return {
        ...rest, s, u, speed, across, air: leap(s), turn: Math.atan2(across, Math.max(1, speed)),
        roll: (leg.gone + rolled(leg, on)) / WHEEL.radius, lean: Math.max(-0.35, Math.min(0.35, -(pull / (0.04 * leg.takes)) * 0.05)) + Math.sin(s * 0.42) * 0.05,
      };
    }
    default: {
      const k = leg.kind === 'flat' ? 1 : Math.min(1, t / TOPPLES), down = k * k;
      // Like a coin on a table: the flatter it lies, the faster it rattles round.
      return { ...rest, s: leg.s, u: leg.u, lean: (Math.PI / 2) * Math.min(1, down * 1.06), turn: k < 1 ? k * k * 9 : 9 };
    }
  }
}

/** The middle of the wheel, in the world. */
export function wheelInWorld(w: WheelAt) {
  const { radius, width } = WHEEL, p = onHill(w.s, w.u);
  return { x: p.x, y: hillHeight(w.s, w.u) + w.air + radius * Math.abs(Math.cos(w.lean)) + (width / 2) * Math.abs(Math.sin(w.lean)), z: p.z, yaw: p.heading - w.turn };
}
