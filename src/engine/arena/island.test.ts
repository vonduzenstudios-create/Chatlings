import { describe, expect, it } from 'vitest';
import { makeRng } from '../sim/rng';
import { fieldFor, Island, ISLAND } from './island';

describe('the island', () => {
  it('has room for every battle, and gives larger ones a larger part of it', () => {
    const r = makeRng(4);
    let last = 0;
    for (const n of [2, 30, 100, 1000, 10_000]) {
      const field = fieldFor(r, n);
      expect(field.r).toBeGreaterThan(last);
      last = field.r;
      expect(Math.hypot(field.x - ISLAND.x, field.z - ISLAND.z) + field.r, `${n} fighters`).toBeLessThanOrEqual(ISLAND.grass);
    }
  });

  it('is always the same', () => {
    expect(new Island().placements).toEqual(ISLAND.placements);
  });

  it.each([72, 160, 250])('has dry ground everywhere that people fight, and places to hide (%i m)', (r) => {
    const island = new Island(r, 9);
    for (let a = 0; a < 6.28; a += 0.1) for (let d = 0; d < island.grass * 0.96; d += 4) expect(island.heightAt(island.x + Math.sin(a) * d, island.z + Math.cos(a) * d)).toBeGreaterThan(0.2);
    expect(island.hides.length).toBeGreaterThan(r / 3);
    expect(island.z - r * 1.09).toBeGreaterThan(150);
    // Nothing flies through a boulder.
    const o = island.obstacles.reduce((x, y) => (y.r > x.r ? y : x));
    expect(island.clearLine({ x: o.x - 6, z: o.z }, { x: o.x + 6, z: o.z })).toBe(false);
  });
});
