import { askew } from '../../run/stadium';
import { arcSeats, type Seat } from '../../sim/seats';
import type { Blocker } from '../../sim/world';

/**
 * The Bullring, behind the sky tower, where the bull run ends: a round floor of sand, a low red fence that people jump over,
 * an alley behind it, and stands under arches all the way round. A giant bull looks over the gate. No three.js in here.
 */

export const RING = {
  x: -80, z: -104,
  /** Which way the gate looks from the middle. Angles as everywhere: 0 is +z, a quarter turn is +x. */
  gate: 0.332,
  /** Metres from the middle: the circle that the herd runs, the fence, the front of the stands, their back, and the outer wall. */
  run: 8.6, fence: 14.2, front: 16.3, back: 23.2, wall: 25.8,
  /** Half the width of the way through the gate. */
  way: 3.6,
};
export const RING_ROWS = { r: 16.95, rows: 7, deep: 0.86, rise: 0.52, y: 1.5 };
/** Up to the top of the arches. */
export const RING_TOP = 12.6;
/** The gatehouse, by its width, and where the bull's horns end. */
export const GATEHOUSE = { half: 7.6, from: 18.4, to: 28, top: 11.5, horns: 32 };
/** Half the angle that the gatehouse takes out of the ring. */
export const GAP = 0.36;

/** Metres into the ring, seen from the gate, and to the right of the middle. */
export function inRing(ahead: number, right: number) {
  const s = Math.sin(RING.gate), c = Math.cos(RING.gate);
  return { x: RING.x - s * ahead + c * right, z: RING.z - c * ahead - s * right };
}

/** Everybody's seat, in quarters, so that the cheering can follow the bulls round. */
export function ringSeats(): Seat[][] {
  const from = RING.gate + GAP, long = Math.PI * 2 - GAP * 2, parts = 4;
  return Array.from({ length: parts }, (_, i) => arcSeats({ x: RING.x, z: RING.z, from: from + (long * i) / parts + 0.02, to: from + (long * (i + 1)) / parts - 0.02, ...RING_ROWS }));
}

const angleFromGate = (x: number, z: number) => { const a = Math.atan2(x - RING.x, z - RING.z) - RING.gate; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };

/** Is there a wall or a stand here? The fence doesn't count, because people jump over it. */
export function inBullring(x: number, z: number, margin = 0): boolean {
  const r = Math.hypot(x - RING.x, z - RING.z);
  if (r < RING.front - margin || r > GATEHOUSE.to + 3 + margin) return false;
  // Seen from the gate: how far to the side of the way in.
  const side = Math.abs((x - RING.x) * Math.cos(RING.gate) - (z - RING.z) * Math.sin(RING.gate)), out = (x - RING.x) * Math.sin(RING.gate) + (z - RING.z) * Math.cos(RING.gate);
  if (out > 0 && side < GATEHOUSE.half + margin) return side > RING.way - margin && out < GATEHOUSE.to + margin;
  return r < RING.wall + 0.4 + margin;
}
export const nearBullring = (x: number, z: number, margin: number) => Math.hypot(x - RING.x, z - RING.z) < GATEHOUSE.to + margin;

/** What a camera can't look through: the stands in two steps with the arches behind them, and the gatehouse on either side of the way in and above it. */
export function ringBlockers(): Blocker[] {
  const out: Blocker[] = [], slices = 18, wide = (Math.PI * 2) / slices;
  for (let i = 0; i < slices; i++) {
    const a = RING.gate + (i + 0.5) * wide;
    if (angleFromGate(RING.x + Math.sin(a), RING.z + Math.cos(a)) < GAP + 0.02) continue;
    out.push(askew(RING.x, RING.z, a, RING.front, 19.8, wide, 3.4), askew(RING.x, RING.z, a, 19.8, RING.back, wide, 5.4), askew(RING.x, RING.z, a, RING.back, RING.wall + 0.4, wide, RING_TOP));
  }
  const { half, from, to, top, horns } = GATEHOUSE, sin = Math.sin(RING.gate), cos = Math.cos(RING.gate);
  const box = (right: number, w: number, r0: number, r1: number, h: number, up?: number): void => {
    const mid = (r0 + r1) / 2, x = RING.x + sin * mid + cos * right, z = RING.z + cos * mid - sin * right, d = r1 - r0;
    const rx = (Math.abs(w * cos) + Math.abs(d * sin)) / 2, rz = (Math.abs(w * sin) + Math.abs(d * cos)) / 2;
    out.push({ x0: x - rx, x1: x + rx, z0: z - rz, z1: z + rz, h, ...(up === undefined ? {} : { from: up }), askew: { x, z, sin, cos, w, d } });
  };
  for (const k of [-1, 1]) box((k * (half + RING.way)) / 2, half - RING.way, from, to, top);
  box(0, half * 2, from, to, 25, 6.4);
  box(0, 9, from + 3, to + 3, horns, 11);
  return out;
}
