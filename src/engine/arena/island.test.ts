import { describe, expect, it } from 'vitest';
import { battleRadius, Island, islandOf, islandSize, LARGEST } from './island';

describe('the island', () => {
  it('grows with the number of people who fight on it', () => {
    const sizes = [2, 100, 400, 1000, 2500].map(islandSize);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(sizes.length);
    expect(islandSize(10_000)).toBe(LARGEST);
    for (const n of [2, 30, 100, 1000, 10_000]) expect(battleRadius(n), `${n} fighters`).toBeLessThanOrEqual(new Island(islandSize(n), 1).grass);
  });

  it('is the same for everyone who knows its size and seed, and another one next time', () => {
    const a = new Island(120, 5), b = new Island(120, 5), c = new Island(120, 6);
    expect(b.placements).toEqual(a.placements);
    expect(c.placements).not.toEqual(a.placements);
    expect(islandOf({ r: 120, seed: 5 })).toBe(islandOf({ r: 120, seed: 5 }));
  });

  it.each([72, 160, LARGEST])('has dry ground everywhere that people fight, and places to hide (%i m)', (r) => {
    const island = new Island(r, 9);
    for (let a = 0; a < 6.28; a += 0.1) for (let d = 0; d < island.grass * 0.96; d += 4) expect(island.heightAt(island.x + Math.sin(a) * d, island.z + Math.cos(a) * d)).toBeGreaterThan(0.2);
    expect(island.hides.length).toBeGreaterThan(r / 3);
    expect(island.z - r * 1.09).toBeGreaterThan(150);
    // Nothing flies through a boulder.
    const o = island.obstacles.reduce((x, y) => (y.r > x.r ? y : x));
    expect(island.clearLine({ x: o.x - 6, z: o.z }, { x: o.x + 6, z: o.z })).toBe(false);
  });
});
