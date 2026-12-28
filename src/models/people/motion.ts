import * as THREE from 'three';
import type { Clip } from '../../shared';
import { CLIPS } from './clips';
import { BONES, Pose, Solver } from './rig';

/** Frames per second that animations are stored at. The shader blends between frames. */
const FPS = 30;
/** Cells reserved per frame: three for each bone. Must be at least BONES * 3. */
const WIDTH = 72;

export interface Track { first: number; frames: number; seconds: number; once: boolean }

export interface Motion { texture: THREE.DataTexture; tracks: Record<Clip, Track> }

let shared: Motion | null = null;

/** Works out every frame of every clip once and stores them in one small texture. */
export function motion(): Motion {
  if (shared) return shared;
  if (BONES * 3 > WIDTH) throw new Error('Too many bones for the animation texture');
  const tracks = {} as Record<Clip, Track>;
  let rows = 0;
  for (const [id, c] of Object.entries(CLIPS) as [Clip, (typeof CLIPS)[Clip]][]) {
    const frames = Math.max(2, Math.round(c.seconds * FPS));
    tracks[id] = { first: rows, frames, seconds: c.seconds, once: !!c.once };
    rows += frames + 2; // the first frame again at the end, and one spare for blending
  }
  const data = new Float32Array(WIDTH * rows * 4);
  const pose = new Pose(), solver = new Solver();
  for (const [id, c] of Object.entries(CLIPS) as [Clip, (typeof CLIPS)[Clip]][]) {
    const k = tracks[id];
    for (let f = 0; f < k.frames + 2; f++) {
      const u = c.once ? Math.min(1, f / k.frames) : (f % k.frames) / k.frames;
      c.pose(pose.reset(), u, u * c.seconds);
      solver.solve(pose, data, (k.first + f) * WIDTH * 4);
    }
  }
  const texture = new THREE.DataTexture(data, WIDTH, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  shared = { texture, tracks };
  return shared;
}
