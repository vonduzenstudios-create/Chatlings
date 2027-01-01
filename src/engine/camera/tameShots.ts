import * as THREE from 'three';
import { ANIMALS } from '../../models/catalogue';
import type { Pose as BodyPose } from '../feed';
import { whereIs, type WildAnimal } from '../taming/taming';
import type { Figure } from './apart';
import { clearView } from '../sim/world';
import { aboveGround, openAir, Tracker, type Rig, type Surroundings } from './rigs';

/** How somebody in wild country is filmed: together with the creature in front of them, low down, because most of them are small. */

const WITH_AN_ANIMAL = new Set<BodyPose>(['stalk', 'hold-still', 'offer']);
/** Out in a glade, face to face with a creature. Nobody else stands like that. */
export const isTaming = (p: { pose: BodyPose }) => WITH_AN_ANIMAL.has(p.pose);

/** Further away than this, it is somebody else's. */
const WITHIN = 4.5;
/** The creature that somebody is face to face with. There may be others round them, or behind them. */
export function creatureWith(p: { x: number; y: number; z: number; yaw: number }, herd: readonly WildAnimal[], time: number): Figure | null {
  let best: Figure | null = null, least = WITHIN;
  for (const b of herd) {
    const { x, z } = whereIs(b, time), far = Math.hypot(x - p.x, z - p.z), { h } = ANIMALS[b.kind];
    // One straight ahead comes before one that is nearer, but to their side.
    const d = far + 2.5 * (1 - Math.cos(Math.atan2(x - p.x, z - p.z) - p.yaw));
    if (d < least) [best, least] = [{ x, y: p.y, z, half: h * 0.42, h }, d];
  }
  return best;
}

export type TameShot = 'tame-side' | 'tame-face' | 'tame-shoulder';

/**
 * Where the camera is, as seen by the person: metres in front of them, to their side and above their feet. Then how far ahead of them it looks, and how high.
 * Always far enough to the side that neither of the two hides the other, however large the creature is.
 */
const VIEWS: Record<TameShot, { ahead: number; beside: number; up: number; at: number; look: number; fov: number }> = {
  'tame-side': { ahead: 1, beside: 5.6, up: 1.4, at: 0.75, look: 0.75, fov: 42 },
  'tame-face': { ahead: 4, beside: 4.4, up: 1.25, at: 0.65, look: 0.8, fov: 42 },
  'tame-shoulder': { ahead: -2.2, beside: 4.4, up: 1.9, at: 0.9, look: 0.65, fov: 44 },
};

/** `creature` is the one in front of them, which may move. Null when there is no clear view of them this way. */
export function tameRig(kind: TameShot, s: Surroundings, id: number, creature: () => Figure | null): Rig | null {
  const track = new Tracker(s, [id], 0.55), p = s.people[id], v = VIEWS[kind];
  // They may still be turning towards it.
  const towards = () => { const c = creature(); return c && Math.hypot(c.x - p.x, c.z - p.z) > 0.3 ? Math.atan2(c.x - p.x, c.z - p.z) : p.yaw; };
  let yaw = towards();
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
      if (WITH_AN_ANIMAL.has(pose)) { const turn = towards() - yaw; yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt / 0.6)); }
      place(track.update(dt), side);
      out.eye.copy(eye);
      aboveGround(out.eye);
      out.at.copy(at);
      out.fov = v.fov;
    },
  };
}
