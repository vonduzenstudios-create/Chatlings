import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import type { SneakPose } from '../sneak/sneaking';
import { YARD } from '../sneak/yard';
import type { Pose as BodyPose } from '../feed';
import { clearView } from '../sim/world';
import { aboveGround, openAir, Tracker, type Rig, type Surroundings } from './rigs';

/** How somebody at the scrapyard is filmed: together with the dog, because the dog is what it is all about. */

const SNEAKING = new Set<BodyPose>(['sneak', 'freeze', 'box', 'rummage', 'hide', 'run'] satisfies SneakPose[]);
/** Is this person past the line where they have to be quiet? */
export const isSneaking = (p: { x: number; z: number; pose: BodyPose }) => SNEAKING.has(p.pose) && Math.hypot(p.x - YARD.dog.x, p.z - YARD.dog.z) < 20 && YARD.depthOf(p) > 0;

export type SneakShot = 'sneak-shoulder' | 'sneak-dog' | 'sneak-gate';
/** Height of the dog's head when it lies down and when it sits up, more or less. */
const DOG_AT = 1.1;

/** Where the camera is and what it looks at, for someone at `f`. */
const VIEWS: Record<SneakShot, (f: THREE.Vector3, side: number, out: { eye: THREE.Vector3; at: THREE.Vector3; fov: number }) => void> = {
  // Behind them, with the dog beyond.
  'sneak-shoulder': (f, side, out) => {
    const dx = f.x - YARD.dog.x, dz = f.z - YARD.dog.z, d = Math.hypot(dx, dz) || 1;
    const x = dx / d, z = dz / d;
    out.eye.set(f.x + x * 4.2 + z * side * 1.7, f.y + 0.9, f.z + z * 4.2 - x * side * 1.7);
    out.at.set(f.x - x * Math.min(3, d * 0.4), f.y - 0.1, f.z - z * Math.min(3, d * 0.4));
    out.fov = 46;
  },
  // Over the dog's head, at whoever it is about to see.
  'sneak-dog': (f, side, out) => {
    const dx = f.x - YARD.dog.x, dz = f.z - YARD.dog.z, d = Math.hypot(dx, dz) || 1;
    const x = dx / d, z = dz / d;
    out.eye.set(YARD.dog.x - x * 3.4 + z * side * 2.2, f.y + 2.7, YARD.dog.z - z * 3.4 - x * side * 2.2);
    out.at.set(f.x - x * d * 0.25, f.y - 0.3, f.z - z * d * 0.25);
    out.fov = 44;
  },
  // In the gate, where they will come running if it goes wrong.
  'sneak-gate': (f, side, out) => {
    const eye = YARD.toWorld({ x: side * 0.9, z: 14.2 });
    out.eye.set(eye.x, f.y + 1.1, eye.z);
    out.at.set(f.x * 0.7 + YARD.dog.x * 0.3, f.y * 0.8 + DOG_AT * 0.2, f.z * 0.7 + YARD.dog.z * 0.3);
    const d = out.eye.distanceTo(out.at);
    out.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(3.4 / d)), 24, 52);
  },
};

export function sneakRig(kind: SneakShot, s: Surroundings, id: number): Rig | null {
  const track = new Tracker(s, [id], 0.5);
  const first = track.update(0).clone();
  const view = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 };
  const clear = (side: number) => {
    VIEWS[kind](first, side, view);
    return openAir(s.blockers, view.eye, 0.2) && clearView(s.blockers, view.eye, first as Vec3);
  };
  const side = s.random() < 0.5 ? 1 : -1;
  const use = clear(side) ? side : clear(-side) ? -side : 0;
  if (!use) return null;
  return {
    move(t, dt, out) {
      VIEWS[kind](track.update(dt), use, view);
      // Two smooth followers in a row, so that a dash for cover doesn't jerk the picture.
      const k = t < 0.05 ? 1 : 1 - Math.exp(-dt / 0.5);
      out.eye.lerp(view.eye, k);
      out.at.lerp(view.at, k);
      aboveGround(out.eye);
      out.fov += (view.fov - out.fov) * k;
    },
  };
}
