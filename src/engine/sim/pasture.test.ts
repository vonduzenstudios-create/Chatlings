import { expect, it } from 'vitest';
import { BULLS } from '../games/bulls/herd';
import { grazing, PASTURE } from './pasture';

it('keeps the bulls inside their fence and out of each other', () => {
  for (let t = 0; t < 1200; t += 3) {
    const herd = BULLS.map((_, i) => grazing(i, t));
    herd.forEach((a, i) => {
      expect(Math.abs(a.x - PASTURE.x)).toBeLessThan(PASTURE.w / 2 - 1);
      expect(Math.abs(a.z - PASTURE.z)).toBeLessThan(PASTURE.d / 2 - 1);
      for (const b of herd.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.7);
    });
  }
});
