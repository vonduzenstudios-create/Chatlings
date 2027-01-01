import * as THREE from 'three';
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

type View = { eye: THREE.Vector3; at: THREE.Vector3; fov: number };

/** Over the dog's shoulder: how far behind it, to its side and up. The first that has room is used. */
const OVER_THE_DOG = [[4, 2.1, 2], [3.2, 1.7, 1.7], [2.6, 2.4, 1.5], [1.6, 3, 1.2]] as const;

/** Where the camera is and what it looks at, for someone whose head is at `f`. Each has a few choices, best first. */
const VIEWS: Record<SneakShot, { choices: number; place(f: THREE.Vector3, side: number, choice: number, out: View): void }> = {
  // Behind them, with the dog beyond.
  'sneak-shoulder': {
    choices: 1,
    place(f, side, _choice, out) {
      // Further to the side when the dog is right in front of them, or they would hide it.
      const { x, z, d } = fromDog(f), beside = side * (2.1 + Math.max(0, 3 - d) * 1.2);
      out.eye.set(f.x + x * 5.6 + z * beside, f.y + 1.4, f.z + z * 5.6 - x * beside);
      out.at.set(f.x - x * Math.min(3, d * 0.4), f.y - 0.1, f.z - z * Math.min(3, d * 0.4));
      out.fov = 49;
    },
  },
  // Past the dog, at whoever it is about to see.
  'sneak-dog': {
    choices: OVER_THE_DOG.length,
    place(f, side, choice, out) {
      const { x, z, d } = fromDog(f), [back, beside, up] = OVER_THE_DOG[choice];
      out.eye.set(YARD.dog.x - x * back + z * side * beside, f.y + up, YARD.dog.z - z * back - x * side * beside);
      out.at.set(f.x - x * Math.min(1.5, d * 0.3), f.y - 0.4, f.z - z * Math.min(1.5, d * 0.3));
      out.fov = 49;
    },
  },
  // In the gate, where they will come running if it goes wrong.
  'sneak-gate': {
    choices: 1,
    place(f, side, _choice, out) {
      const eye = YARD.toWorld({ x: side * 0.9, z: 14.2 });
      out.eye.set(eye.x, f.y + 1.1, eye.z);
      out.at.set(f.x * 0.7 + YARD.dog.x * 0.3, f.y * 0.8 + DOG_AT * 0.2, f.z * 0.7 + YARD.dog.z * 0.3);
      const d = out.eye.distanceTo(out.at);
      out.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(4.6 / d)), 30, 56);
    },
  },
};

/** The direction from the dog to someone, and how far it is. */
function fromDog(f: THREE.Vector3) {
  const dx = f.x - YARD.dog.x, dz = f.z - YARD.dog.z, d = Math.hypot(dx, dz) || 1;
  return { x: dx / d, z: dz / d, d };
}

/** Null when there is no clear view of them this way. */
export function sneakRig(kind: SneakShot, s: Surroundings, id: number): Rig | null {
  const track = new Tracker(s, [id], 0.5);
  const first = track.update(0).clone();
  const view: View = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 };
  const { choices, place } = VIEWS[kind];
  const luck = s.random() < 0.5 ? 1 : -1;
  const use = Array.from({ length: choices }, (_, choice) => [luck, -luck].map((side) => ({ side, choice }))).flat().find(({ side, choice }) => {
    place(first, side, choice, view);
    return openAir(s.blockers, view.eye, 0.2) && clearView(s.blockers, view.eye, first);
  });
  if (!use) return null;
  let cut = true;
  return {
    move(_t, dt, out) {
      place(track.update(dt), use.side, use.choice, view);
      // Two smooth followers in a row, so that a dash for cover doesn't jerk the picture. The further behind it is, the faster it goes.
      const k = cut ? 1 : 1 - Math.exp((-dt * (1 + out.eye.distanceTo(view.eye) * 1.5)) / 0.45), turn = cut ? 1 : 1 - Math.exp(-dt / 0.4);
      cut = false;
      out.eye.lerp(view.eye, k);
      out.at.lerp(view.at, turn);
      aboveGround(out.eye);
      out.fov += (view.fov - out.fov) * k;
    },
  };
}
