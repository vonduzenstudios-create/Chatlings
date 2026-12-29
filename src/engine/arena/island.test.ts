import { describe, expect, it } from 'vitest';
import { makeRng } from '../sim/rng';
import { bowlAt, bowlEdge, FLOOR, landAt, LANDS, seatsAt } from './colosseum';
import { fieldFor, Island, ISLAND } from './island';

describe('the island', () => {
  it('has room on the floor of the colosseum for every battle, and gives larger ones more of it', () => {
    const r = makeRng(4);
    let last = 0;
    for (const n of [2, 30, 100, 1000, 10_000]) {
      const field = fieldFor(r, n);
      expect(field.r).toBeGreaterThanOrEqual(last);
      last = field.r;
      expect(Math.hypot(field.x - ISLAND.x, field.z - ISLAND.z) + field.r, `${n} fighters`).toBeLessThan(FLOOR.r);
    }
    expect(last).toBeGreaterThan(90);
  });

  it('sends small battles to every landscape in turn', () => {
    const r = makeRng(5);
    const seen = new Set(Array.from({ length: 40 }, () => fieldFor(r, 16)).map((f) => landAt(f.x - ISLAND.x, f.z - ISLAND.z)));
    expect([...seen].sort()).toEqual([...LANDS].sort());
  });

  it('is always the same', () => {
    expect(new Island().placements).toEqual(ISLAND.placements);
  });

  it('stands level under the ring, with dry ground everywhere, and places to hide in every landscape', () => {
    for (let a = 0; a < 6.28; a += 0.1) for (let d = 0; d < ISLAND.grass * 0.96; d += 4) {
      const y = ISLAND.heightAt(ISLAND.x + Math.sin(a) * d, ISLAND.z + Math.cos(a) * d);
      // Low hills on the floor, and none under the ring.
      if (d < FLOOR.r) expect(y).toBeGreaterThan(FLOOR.y - 0.01);
      else if (d < FLOOR.level - 4) expect(y).toBeCloseTo(FLOOR.y, 1);
      else expect(y).toBeGreaterThan(0.2);
    }
    for (const land of LANDS) {
      const here = (p: { x: number; z: number }) => landAt(p.x - ISLAND.x, p.z - ISLAND.z) === land && Math.hypot(p.x - ISLAND.x, p.z - ISLAND.z) < FLOOR.r;
      expect(ISLAND.hides.filter(here).length, land).toBeGreaterThan(8);
      expect(ISLAND.obstacles.filter(here).length, land).toBeGreaterThan(8);
    }
    // The town's own shore is far away.
    expect(ISLAND.z - ISLAND.r * 1.09).toBeGreaterThan(150);
    // Nothing flies through a boulder.
    const o = ISLAND.obstacles.reduce((x, y) => (y.r > x.r ? y : x));
    expect(ISLAND.clearLine({ x: o.x - o.r - 4, z: o.z }, { x: o.x + o.r + 4, z: o.z })).toBe(false);
  });
});

describe('the stands', () => {
  it('are all behind the wall, and every seat has its own place', () => {
    const stands = seatsAt(ISLAND.x, ISLAND.z);
    expect(stands).toHaveLength(LANDS.length);
    const seats = stands.flat();
    expect(seats.length).toBeGreaterThan(5000);
    for (const s of seats) expect(Math.hypot(s.x - ISLAND.x, s.z - ISLAND.z)).toBeGreaterThan(FLOOR.r + 2);
    expect(new Set(seats.map((s) => `${s.x.toFixed(1)} ${s.z.toFixed(1)}`)).size).toBeGreaterThan(seats.length * 0.98);
  });

  it('leave a camera room in front of them, more the higher it is', () => {
    expect(bowlAt(50)).toBe(0);
    let last = 0;
    for (const up of [1, 6, 12, 20, 100]) {
      const edge = bowlEdge(up);
      expect(edge).toBeGreaterThanOrEqual(last);
      if (edge < Infinity) expect(bowlAt(edge - 0.1)).toBeLessThanOrEqual(up);
      last = edge;
    }
  });
});
