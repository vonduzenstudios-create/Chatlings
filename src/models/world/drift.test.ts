import { beforeAll, describe, expect, it } from 'vitest';
import { offCoast } from '../../engine/sim/coast';
import { theWorld } from '../../engine/sim/world';
import { WorldField } from './field';

const KINDS = ['leaves', 'petals', 'fireflies'] as const;
const place = (x: number, z: number, seed = 1) => ({ x, y: 0, z, yaw: 0, scale: 1, seed });

describe('what drifts through the air', () => {
  const field = new WorldField();
  const near = (x: number, z: number) => { field.drift.look(x, z); return KINDS.map((k) => field.drift.at(x, z, k)); };
  beforeAll(() => { for (const p of theWorld().placements) field.add(p.model, p); });

  it('has nothing from plants out at sea', () => {
    for (const [x, z] of [[400, 420], [60, 140], [-300, 200], [0, 5000]]) {
      expect(offCoast(x, z)).toBeGreaterThan(40);
      expect(near(x, z)).toEqual([0, 0, 0]);
      expect(field.drift.any).toEqual([false, false, false]);
    }
  });

  it('has leaves and fireflies beside the trees of the square', () => {
    const [leaves, , fireflies] = near(10, 21);
    expect(leaves).toBeGreaterThan(0.9);
    expect(fireflies).toBeGreaterThan(0.9);
  });

  it('has petals near some oaks', () => {
    const oaks = theWorld().placements.filter((p) => p.model === 'tree_oak').slice(0, 60);
    expect(oaks.some((p) => near(p.x, p.z)[1] > 0.9)).toBe(true);
  });
});

describe('the map of plants', () => {
  it('thins out away from a tree, and forgets one that is gone', () => {
    const field = new WorldField(), { drift } = field, tree = field.add('tree_birch', place(-3, 5));
    drift.look(0, 0);
    expect(drift.at(-3, 5, 'leaves')).toBeGreaterThan(0.95);
    const far = [8, 14, 20, 30].map((d) => drift.at(-3 + d, 5, 'leaves'));
    expect([...far].sort((a, b) => b - a)).toEqual(far);
    expect(far[3]).toBe(0);
    expect(drift.any).toEqual([true, false, true]);
    field.remove(tree);
    drift.look(0, 0);
    expect(drift.any).toEqual([false, false, false]);
  });

  it('gets nothing from palms, cacti and rocks', () => {
    const field = new WorldField();
    for (const id of ['tree_palm', 'cactus', 'rock', 'tree_dead']) field.add(id, place(0, 0));
    field.drift.look(0, 0);
    expect(field.drift.any).toEqual([false, false, false]);
  });
});
