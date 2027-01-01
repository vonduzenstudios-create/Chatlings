import * as THREE from 'three';
import type { Pose as BodyPose } from '../feed';
import { clearView } from '../sim/world';
import { aboveGround, openAir, Tracker, type Rig, type Surroundings } from './rigs';

/** How somebody in wild country is filmed: together with the creature in front of them, low down, because most of them are small. */

const WITH_AN_ANIMAL = new Set<BodyPose>(['stalk', 'hold-still', 'offer']);
/** Out in a glade, face to face with a creature. Nobody else stands like that. */
export const isTaming = (p: { pose: BodyPose }) => WITH_AN_ANIMAL.has(p.pose);

export type TameShot = 'tame-side' | 'tame-face' | 'tame-shoulder';

/** Where the camera is, as seen by the person: metres in front of them, to their side and above their feet. Then how far ahead of them it looks, and how high. */
const VIEWS: Record<TameShot, { ahead: number; beside: number; up: number; at: number; look: number; fov: number }> = {
  'tame-side': { ahead: 1, beside: 5.6, up: 1.4, at: 0.75, look: 0.75, fov: 42 },
  'tame-face': { ahead: 5.8, beside: 2.2, up: 1.25, at: 0.4, look: 0.85, fov: 42 },
  'tame-shoulder': { ahead: -4.2, beside: 1.7, up: 2.4, at: 1.6, look: 0.6, fov: 47 },
};

/** Null when there is no clear view of them this way. */
export function tameRig(kind: TameShot, s: Surroundings, id: number): Rig | null {
  const track = new Tracker(s, [id], 0.55), p = s.people[id], v = VIEWS[kind];
  let yaw = p.yaw;
  const eye = new THREE.Vector3(), at = new THREE.Vector3();
  const place = (f: THREE.Vector3, side: number) => {
    const sin = Math.sin(yaw), cos = Math.cos(yaw), y = s.people[id].y;
    eye.set(f.x + sin * v.ahead + cos * side * v.beside, y + v.up, f.z + cos * v.ahead - sin * side * v.beside);
    at.set(f.x + sin * v.at, y + v.look, f.z + cos * v.at);
  };
  const first = track.update(0).clone(), luck = s.random() < 0.5 ? 1 : -1;
  const side = [luck, -luck].find((k) => {
    place(first, k);
    return openAir(s.blockers, eye, 0.2) && clearView(s.blockers, eye, first) && (!s.ground || s.ground.inView(first, eye, false));
  });
  if (!side) return null;
  return {
    move(_t, dt, out) {
      // They may be thrown about, or run off. The camera only turns with them slowly.
      const { pose } = s.people[id];
      if (WITH_AN_ANIMAL.has(pose)) yaw += Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)) * (1 - Math.exp(-dt / 0.9));
      place(track.update(dt), side);
      out.eye.copy(eye);
      aboveGround(out.eye);
      out.at.copy(at);
      out.fov = v.fov;
    },
  };
}
