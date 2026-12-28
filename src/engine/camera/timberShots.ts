import * as THREE from 'three';
import { MODELS } from '../../models/catalogue';
import { clearView } from '../sim/world';
import { TOPPLES, treeAt, WOODS, type TreePlan } from '../sim/woodland';
import { openAir, type Rig, type Surroundings } from './rigs';

/** How a falling tree is filmed: from low down beside it, so that it comes down across the picture. */

/** How long to stay after it has hit the ground, for the cheering. */
export const AFTER_THE_CRASH = 3.2;

/** Null when other trees are in the way on every side. `at` is the game time that it starts to topple. */
export function timberRig(s: Surroundings, tree: TreePlan, at: number): Rig | null {
  const { model, trunk } = WOODS[tree.wood];
  const tall = MODELS[model].h * tree.scale, giant = tree.wood === 'elder';
  const along = (yaw: number, d: number, y: number) => new THREE.Vector3(tree.x + Math.sin(yaw) * d, tree.y + y, tree.z + Math.cos(yaw) * d);
  /** What there is to see: people at the foot of it, the tree while it stands, and where it comes down. */
  const sights = [[along(tree.yaw, 0, tall * 0.35), 1], [along(tree.yaw, 0, tall * 0.6), 0.6], [along(tree.yaw, tall * 0.35, 1), 1.2], [along(tree.yaw, tall * 0.7, 1), 0.8]] as const;
  // Its own trunk and crown are what the shot is about, so they are never in the way.
  const others = s.blockers.filter((b) => Math.abs((b.x0 + b.x1) / 2 - tree.x) > 0.1 || Math.abs((b.z0 + b.z1) / 2 - tree.z) > 0.1);
  let best: THREE.Vector3 | null = null, bestScore = -Infinity;
  for (let i = 0; i < 22; i++) for (const away of [1.3, 1.05, 0.85]) for (const up of giant ? [2, 4, 8] : [1.4, 2.4, 4.5]) {
    // Not from where it lands, and rather from the side than from behind.
    const off = ((i % 2 ? 1 : -1) * (55 + (i >> 1) * 11) * Math.PI) / 180;
    const eye = along(tree.yaw + off, tall * away, up);
    // Somebody has to be seen at the foot of it.
    if (!openAir(others, eye, 1.2) || !clearView(others, eye, along(tree.yaw + off, trunk + 0.9, 1.3))) continue;
    let score = Math.sin(Math.abs(off)) + away + (Math.sin(tree.yaw + off) * s.sun.x + Math.cos(tree.yaw + off) * s.sun.z) * 0.4 + s.random() * 0.4;
    // One with a face is filmed from the front.
    if (tree.faces !== tree.yaw) score += 2 * Math.cos(tree.yaw + off - tree.faces);
    for (const [at, worth] of sights) if (clearView(others, eye, at)) score += worth;
    if (score > bestScore) [best, bestScore] = [eye, score];
  }
  if (!best) return null;
  const eye = best, look = new THREE.Vector3();
  return {
    move(t, _dt, out) {
      const age = s.time() - at;
      const { tilt } = treeAt(tree.wood, Math.min(age, TOPPLES));
      // Keep the middle of the trunk in the picture all the way down.
      const middle = tall * 0.42;
      look.set(tree.x + Math.sin(tree.yaw) * Math.sin(tilt) * middle, tree.y + Math.max(1, Math.cos(tilt) * middle), tree.z + Math.cos(tree.yaw) * Math.sin(tilt) * middle);
      out.at.copy(look);
      out.eye.copy(eye).lerp(look, Math.min(0.12, t * 0.012));
      const since = age - TOPPLES;
      if (since > 0 && since < 0.7) {
        const shake = (giant ? 0.22 : 0.08) * (1 - since / 0.7) ** 2;
        out.eye.y += Math.sin(since * 70) * shake;
        out.eye.x += Math.sin(since * 53) * shake * 0.6;
      }
      out.fov = 54;
    },
  };
}
