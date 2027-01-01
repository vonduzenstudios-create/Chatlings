import type { Placement } from '../../shared';
import type { Blocker } from './world';

// On its own, because the battle royale island needs it before the rest of the world is there.
/** A box that is part of a model: the middle of it from the middle of the model, its size, its top and its underside. It turns and grows with the model. */
export function turned(p: Placement, px: number, pz: number, width: number, depth: number, top: number, under?: number): Blocker {
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), k = p.scale, w = width * k, d = depth * k;
  const x = p.x + (px * cos + pz * sin) * k, z = p.z + (pz * cos - px * sin) * k, rx = (Math.abs(w * cos) + Math.abs(d * sin)) / 2, rz = (Math.abs(w * sin) + Math.abs(d * cos)) / 2;
  return { x0: x - rx, x1: x + rx, z0: z - rz, z1: z + rz, h: p.y + top * k, ...(under !== undefined && { from: p.y + under * k }), ...(Math.abs(sin * cos) > 0.02 && { askew: { x, z, sin, cos, w, d } }) };
}
