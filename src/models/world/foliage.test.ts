import { describe, expect, it } from 'vitest';
import { Sculpt, type Lod } from '../kit/sculpt';
import { bareness, leafColor } from './foliage';
import { RECIPES } from './registry';

const OWN = [0, 0.2, 0.5, 0.8, 0.99];

describe('leaves', () => {
  it('are all there in summer and all gone in the middle of winter', () => {
    for (const own of OWN) {
      for (const year of [0.5, 1, 1.5, 2, 2.5]) expect(bareness(own, year)).toBe(0);
      for (const year of [3.05, 3.5, 3.99, 0]) expect(bareness(own, year)).toBe(1);
    }
  });
  it('change colour in small steps, also from one year into the next', () => {
    const far = (a: number, b: number) => Math.max(...[16, 8, 0].map((s) => Math.abs(((a >> s) & 255) - ((b >> s) & 255))));
    for (const id of ['tree_oak', 'tree_street', 'bush', 'grass_tuft'] as const) for (const own of OWN) for (let i = 0; i < 4000; i++) {
      const year = i / 1000, next = ((i + 1) / 1000) % 4;
      // Nobody sees the leaves of a bare tree.
      if (id.startsWith('tree') && bareness(own, year) === 1 && bareness(own, next) === 1) continue;
      expect(far(leafColor(id, 0x6aa84f, own, year), leafColor(id, 0x6aa84f, own, next)), `${id} at ${year}`).toBeLessThan(8);
    }
  });
  it('leave a tree with branches behind at every distance', () => {
    for (const id of ['tree_oak', 'tree_street', 'tree_birch', 'tree_maple', 'tree_forest_oak'] as const) for (const lod of [0, 1, 2] as Lod[]) {
      const s = new Sculpt(lod);
      RECIPES[id].build(s, 0);
      const g = s.build(), mat = g.getAttribute('aMat'), pos = g.getAttribute('position');
      let top = 0, shed = 0;
      for (let i = 0; i < pos.count; i++) if (mat.getW(i)) shed++; else top = Math.max(top, pos.getY(i));
      // From afar a street tree is a single clump of twelve points.
      expect(shed).toBeGreaterThanOrEqual(12);
      expect(top).toBeGreaterThan(2.8);
    }
  });
});
