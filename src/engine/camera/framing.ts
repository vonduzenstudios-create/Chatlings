import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import type { Pose } from './rigs';

/** How much wider than high the main picture is. The panel at the side takes the rest of the stream. */
const ACROSS = 1456 / 1008;
const [forward, right, up, to] = [0, 1, 2, 3].map(() => new THREE.Vector3());
const SKY = new THREE.Vector3(0, 1, 0);

/**
 * Turns and zooms a camera that stands at `out.eye` so that all of these points are in the picture, with some room round them,
 * like somebody with a long lens does who films a whole race. `least` and `most` are the limits of its zoom, as `fov`.
 * It has no memory: for a calm picture, give it points that move calmly (see `steady.ts`).
 */
export function frameAll(out: Pose, points: readonly Vec3[], { least, most, room = 1.18 }: { least: number; most: number; room?: number }): void {
  forward.set(0, 0, 0);
  for (const p of points) forward.add(to.set(p.x - out.eye.x, p.y - out.eye.y, p.z - out.eye.z).normalize());
  forward.normalize();
  let wide = 0, high = 0;
  // A few rounds, because what is in the middle of the picture depends on where it looks.
  for (let i = 0; i < 4; i++) {
    right.crossVectors(forward, SKY).normalize();
    up.crossVectors(right, forward);
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of points) {
      to.set(p.x - out.eye.x, p.y - out.eye.y, p.z - out.eye.z);
      const deep = Math.max(1, to.dot(forward)), x = to.dot(right) / deep, y = to.dot(up) / deep;
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
    [wide, high] = [(x1 - x0) / 2, (y1 - y0) / 2];
    forward.addScaledVector(right, (x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2).normalize();
  }
  out.at.copy(out.eye).addScaledVector(forward, 30);
  out.fov = Math.min(most, Math.max(least, (Math.atan(Math.max(high, wide / ACROSS) * room) * 360) / Math.PI));
}
