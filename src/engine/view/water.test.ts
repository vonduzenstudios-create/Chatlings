import { describe, expect, it } from 'vitest';
import { Afloat, MOST_AFLOAT, seaMaterial, seaPicture } from './water';

describe('the sea', () => {
  it('has a picture that repeats without a seam', () => {
    const { data, width: n } = seaPicture().image as { data: Uint8Array; width: number };
    const jump = (c: number, a: number, b: number) => { let sum = 0; for (let j = 0; j < n; j++) sum += Math.abs(data[(j * n + a) * 4 + c] - data[(j * n + b) * 4 + c]); return sum / n; };
    // From the last column to the first is no bigger a step than between any two others.
    for (let c = 0; c < 4; c++) expect(jump(c, n - 1, 0), `channel ${c}`).toBeLessThan(2.5 * (jump(c, 40, 41) + jump(c, 100, 101) + jump(c, 200, 201)) / 3 + 1);
  });

  it('gives foam to what is nearest to the camera', () => {
    const sea = seaMaterial(), all = new Afloat();
    for (let i = 0; i < MOST_AFLOAT + 10; i++) all.add(1000 - i * 10, 0, 4);
    all.settle(sea, { x: 0, z: 0 });
    expect(sea.uniforms.floating.value).toBe(MOST_AFLOAT);
    expect(sea.uniforms.afloat.value[0].x).toBe(1000 - (MOST_AFLOAT + 9) * 10);
  });

  it('keeps it while nothing moves, and begins again with the next frame', () => {
    const sea = seaMaterial(), all = new Afloat();
    all.add(1, 2, 8, 3, 0, 5);
    all.add(3, 4, 8);
    all.settle(sea, { x: 0, z: 0 });
    all.settle(sea, { x: 0, z: 0 });
    expect(sea.uniforms.floating.value).toBe(2);
    all.clear();
    all.add(9, 9, 2);
    all.settle(sea, { x: 0, z: 0 });
    expect(sea.uniforms.floating.value).toBe(1);
    expect(sea.uniforms.afloat.value[0].x).toBe(9);
    expect(sea.uniforms.hulls.value[0].toArray()).toEqual([1, 1, 0, 1]);
  });
});
