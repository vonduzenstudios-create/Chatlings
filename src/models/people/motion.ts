import * as THREE from 'three';
import { CLIPS, type AnyClip } from './clips';
import { BONE_CELLS as WIDTH, boneTexture, PIVOTS } from '../kit/boneTexture';
import { B, BONES, HEAD_Y, joint, Pose, Solver } from './rig';

/** Frames per second that animations are stored at. The shader blends between frames. */
const FPS = 30;

export interface Track {
  first: number; frames: number; seconds: number; once: boolean;
  /** How high the hips and the hands are, on average. */
  hips: number; hands: number;
}

export interface Motion { texture: THREE.DataTexture; tracks: Record<AnyClip, Track> }

let shared: Motion | null = null;

/** Works out every frame of every clip once and stores them in one small texture. */
export function motion(): Motion {
  if (shared) return shared;
  if (BONES * 3 > PIVOTS.hips) throw new Error('Too many bones for the animation texture');
  const tracks = {} as Record<AnyClip, Track>;
  let rows = 0;
  for (const [id, c] of Object.entries(CLIPS) as [AnyClip, (typeof CLIPS)[AnyClip]][]) {
    const frames = Math.max(2, Math.round(c.seconds * FPS));
    tracks[id] = { first: rows, frames, seconds: c.seconds, once: !!c.once, hips: 0, hands: 0 };
    rows += frames + 2; // the first frame again at the end, and one spare for blending
  }
  const data = new Float32Array(WIDTH * rows * 4);
  const pose = new Pose(), solver = new Solver(), middle = new THREE.Vector3();
  for (const [id, c] of Object.entries(CLIPS) as [AnyClip, (typeof CLIPS)[AnyClip]][]) {
    const k = tracks[id];
    for (let f = 0; f < k.frames + 2; f++) {
      const u = c.once ? Math.min(1, f / k.frames) : (f % k.frames) / k.frames;
      c.pose(pose.reset(), u, u * c.seconds);
      const at = (k.first + f) * WIDTH * 4;
      solver.solve(pose, data, at);
      const hips = solver.pos[B.hips], neck = solver.pos[B.head];
      middle.set(0, HEAD_Y - joint(B.head)[1], 0).applyQuaternion(solver.rot[B.head]).add(neck);
      for (const [cell, p] of [[PIVOTS.hips, hips], [PIVOTS.neck, neck], [PIVOTS.head, middle]] as const) p.toArray(data, at + cell * 4);
      if (f < k.frames) { k.hips += hips.y / k.frames; k.hands += (solver.pos[B.handL].y + solver.pos[B.handR].y) / 2 / k.frames; }
    }
  }
  shared = { texture: boneTexture(data), tracks };
  return shared;
}
