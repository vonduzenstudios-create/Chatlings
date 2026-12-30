import { describe, expect, it } from 'vitest';
import type { GuardDogClip } from '../../shared';
import { Q, solve } from '../animals/rig';
import { Pelt } from '../animals/pelt';
import type { Lod } from '../kit/sculpt';
import { BARK, blend, dogPose } from './clips';
import { BUBBLE, DOG, guardDog } from './shape';

const CLIPS: GuardDogClip[] = ['asleep', 'stirring', 'awake', 'barking'];
const out = new Float32Array(24 * 12);
const where = (bone: number, [x, y, z]: readonly number[]) => [0, 4, 8].map((r) => out[bone * 12 + r] * x + out[bone * 12 + r + 1] * y + out[bone * 12 + r + 2] * z + out[bone * 12 + r + 3]);

describe('guard dog', () => {
  it('fits its skeleton in the shader, and its shape in the drawing budget', () => {
    expect(BUBBLE).toBeLessThan(24);
    const count = ([0, 1] as Lod[]).map((lod) => { const s = new Pelt(lod); guardDog(s); return s.build().index!.count / 3; });
    expect(count[0]).toBeLessThan(26000);
    expect(count[1]).toBeLessThan(9000);
  });
  it('keeps its paws on or above the ground and moves without jumps', () => {
    for (const clip of CLIPS) for (const look of [-1.3, 0, 1.3]) {
      let before: number[] | null = null;
      for (let t = 0; t < 14; t += 1 / 60) {
        solve(dogPose(clip, t, look), out, 0);
        DOG.legs.forEach(({ bone }) => { const y = where(bone + 2, DOG.joints[bone + 2].at)[1]; expect(y, `${clip} at ${t}`).toBeGreaterThan(0.1); });
        const nose = where(Q.head, [0, 1.8, 1.9]);
        expect(nose[1]).toBeGreaterThan(0.25);
        // The fastest is the chain pulling it back.
        if (before) expect(Math.hypot(...nose.map((v, i) => v - before![i])), `${clip} at ${t}`).toBeLessThan(0.2);
        before = nose;
      }
    }
  });
  it('sits as high as a door and pulls hardest when its mouth is open', () => {
    solve(dogPose('awake', 1, 0), out, 0);
    const top = where(Q.head, [0, 2.3, 1])[1];
    expect(top).toBeGreaterThan(2);
    expect(top).toBeLessThan(2.8);
    const jaw = (t: number) => dogPose('barking', t, 0).t[Q.jaw].x;
    expect(jaw(BARK.at)).toBeGreaterThan(jaw(BARK.every * 0.9));
  });
  it('gives way to another pose completely', () => {
    const a = dogPose('asleep', 1, 0), b = dogPose('barking', 0.2, 0);
    blend(a, b, 1);
    expect(a.t[Q.neck].x).toBeCloseTo(b.t[Q.neck].x);
    expect(a.feet[0]!.z).toBeCloseTo(b.feet[0]!.z);
  });
});
