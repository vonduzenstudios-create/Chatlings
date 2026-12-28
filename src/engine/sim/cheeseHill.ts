import type { Vec3 } from '../../shared';
import { Curve } from './curve';

/**
 * Cheese Hill: the long green slope on the mountain that the cheese roll goes down. It is there all year round.
 * Places on it are given as `s`, metres down the hill from the starting line, and `u`, metres to the right of its middle.
 */

const P = (x: number, z: number) => ({ x, y: 0, z });
/** From the back of the summit to the end of the field at the bottom. */
const LINE = new Curve([P(50, -258), P(20, -255), P(-10, -249), P(-45, -236), P(-80, -220), P(-115, -206), P(-150, -197), P(-184, -195)]);
/** Metres along the line that the start is. Behind it is the summit, where everybody gathers. */
const SUMMIT = 30;

export const HILL = {
  name: 'Cheese Hill',
  /** How wide the grass is, on either side of the middle. */
  half: 13,
  /** How far behind the start there is level ground. */
  back: 28,
  finish: 178,
  /** How far from the middle people can go through the gate at the finish. */
  gate: 6.4,
  /** Where the level field below the finish ends. */
  end: 208,
  /** The two level stretches on the way down. */
  ledges: [{ from: 66, to: 82 }, { from: 122, to: 136 }],
  /** Humps that throw whatever comes over them at speed into the air. */
  humps: [24, 48, 100, 152],
} as const;

/** The height of the middle of the slope, at some places along it. */
const PROFILE: [s: number, y: number][] = [
  [-60, 72.3], [-6, 72], [3, 70.8], [30, 57.5], [62, 43.6], [68, 42.3], [80, 41.7], [88, 38.6], [118, 25.6], [124, 24.4], [134, 23.9], [142, 20.8], [164, 9.8], [173, 8.2], [215, 8],
];
const SLOPES = PROFILE.map(([s, y], i) => {
  const [a, b] = [PROFILE[Math.max(0, i - 1)], PROFILE[Math.min(PROFILE.length - 1, i + 1)]];
  const before = (y - a[1]) / (s - a[0] || 1), after = (b[1] - y) / (b[0] - s || 1);
  // The gentler of the two, so that the ground never dips below a ledge and comes up again.
  return Math.max(before || -9, after || -9);
});

function middle(s: number): number {
  const i = Math.max(1, Math.min(PROFILE.length - 1, PROFILE.findIndex(([at]) => at >= s)));
  const [a, b] = [PROFILE[i - 1], PROFILE[i]], w = b[0] - a[0], t = Math.max(0, Math.min(1, (s - a[0]) / w)), t2 = t * t, t3 = t2 * t;
  let y = (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * w * SLOPES[i - 1] + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * w * SLOPES[i];
  for (const h of HILL.humps) y += 0.75 * Math.exp(-(((s - h) / 2.2) ** 2));
  return y;
}

/** What people walk on. The sides curve up a little, which keeps everybody and the cheese on the hill, until it gets level at the finish. */
export const hillHeight = (s: number, u: number) => middle(s) + 0.011 * u * u * Math.max(0, Math.min(1, (HILL.finish - 4 - s) / 14));

/** How steep it is, as metres down for every metre along. */
export const steepness = (s: number) => (middle(s - 2) - middle(s + 2)) / 4;

/** A place on the hill in the world, and the way down from there. */
export function onHill(s: number, u: number): Vec3 & { heading: number } {
  const p = LINE.at(s + SUMMIT), a = p.heading;
  // To the right of somebody who looks down the hill.
  return { x: p.x - Math.cos(a) * u, y: hillHeight(s, u), z: p.z + Math.sin(a) * u, heading: a };
}

/** How far outside the grass the slope takes to meet the mountain. */
const EDGE = 20;
const REACH = HILL.half + EDGE;
const BOX = { x0: -184 - REACH, x1: 50 + REACH, z0: -258 - REACH, z1: -195 + REACH };

/** The hill at a point of the world, or null when that is somewhere else. `d` is the distance to the middle of it, sideways or beyond its ends. */
export function hillAt(x: number, z: number): { s: number; u: number; d: number; y: number } | null {
  if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return null;
  const near = LINE.nearest(x, z, REACH);
  if (!near) return null;
  const s = near.s - SUMMIT, u = near.d * near.side;
  return { s, u, d: near.d, y: hillHeight(s, Math.max(-HILL.half - 2, Math.min(HILL.half + 2, u))) };
}
/** 1 on the slope, 0 where the mountain has its own shape. */
export const hillShare = (d: number) => { const t = Math.max(0, Math.min(1, (d - HILL.half - 1) / (EDGE - 1))); return 1 - t * t * (3 - 2 * t); };
