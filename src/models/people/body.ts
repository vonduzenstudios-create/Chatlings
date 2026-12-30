import type { Sculpt, V3 } from '../kit/sculpt';
import { B, HEAD_Y } from './rig';

/** The plain skull that hats are modelled on. Nobody has it: fit.ts resizes the hats for the heads that people do have. */
export const HEAD: V3 = [0.262, 0.28, 0.248];
const POW = 2.35;

/** A point on the head: `turn` goes round from the face (0) to its left (+), `down` from the crown (0) to the chin (pi). */
export function headPoint(turn: number, down: number, k = 1): V3 {
  const dx = Math.sin(down) * Math.sin(turn), dy = Math.cos(down), dz = Math.sin(down) * Math.cos(turn);
  const f = k / (Math.abs(dx) ** POW + Math.abs(dy) ** POW + Math.abs(dz) ** POW) ** (1 / POW);
  const [x, y, z] = jaw(dx * f * HEAD[0], dy * f * HEAD[1], dz * f * HEAD[2]);
  return [x, HEAD_Y + y, z];
}
function jaw(x: number, y: number, z: number): V3 {
  const t = Math.max(0, -y / HEAD[1]);
  return [x * (1 - t * t * 0.16), y, z * (1 - t * t * 0.1) + t * 0.012];
}
/** The far-away body: a few blocks in the colours of the clothes. Slots 6 and 7 hold the average colour of each garment. Heads are drawn on top of it. */
export function farBody(s: Sculpt) {
  const top = { c: 0xffffff, slot: 6 as never }, legs = { c: 0xffffff, slot: 7 as never };
  s.bone(B.chest, () => s.box(0, 0.6, 0, 0.35, 0.46, 0.25, top, { taper: [0.9, 0.9] }));
  s.bone(B.armL, () => s.box(0.24, 0.55, 0, 0.11, 0.46, 0.12, top));
  s.bone(B.armR, () => s.box(-0.24, 0.55, 0, 0.11, 0.46, 0.12, top));
  s.bone(B.thighL, () => s.box(0.1, 0, 0, 0.16, 0.62, 0.17, legs));
  s.bone(B.thighR, () => s.box(-0.1, 0, 0, 0.16, 0.62, 0.17, legs));
}

/** What a face can say. The clip that is playing picks one, and every head has a mouth for each. */
export const MOODS = ['calm', 'happy', 'joy', 'sad', 'angry', 'gasp', 'talk', 'wail'] as const;
export type Mood = (typeof MOODS)[number];
