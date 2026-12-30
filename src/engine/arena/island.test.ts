import { describe, expect, it } from 'vitest';
import { makeRng } from '../sim/rng';
import { bowlAt, bowlEdge, FLOOR, seatsAt } from './colosseum';
import { Island, ISLAND } from './island';
import { VENUES } from './venues';

describe('the island', () => {
  it('has weapon stands all along the wall, however many people fight', () => {
    const field = VENUES.colosseum.field();
    for (const n of [2, 30, 100, 1000, 10_000]) {
      const stands = VENUES.colosseum.weapons(makeRng(4), field, n), round = stands.map((s) => Math.atan2(s.x - ISLAND.x, s.z - ISLAND.z)).sort((a, b) => a - b);
      expect(stands.length).toBeGreaterThanOrEqual(30);
      for (const s of stands) {
        const d = Math.hypot(s.x - ISLAND.x, s.z - ISLAND.z);
        expect(d, `${n} fighters`).toBeGreaterThan(FLOOR.r - 9);
        expect(d).toBeLessThan(FLOOR.r);
      }
      // No large gap anywhere.
      for (const [i, a] of round.entries()) expect((i ? a - round[i - 1] : a + Math.PI * 2 - round.at(-1)!) * FLOOR.r).toBeLessThan(45);
    }
  });

  it('is always the same', () => {
    expect(new Island().placements).toEqual(ISLAND.placements);
  });

  it('stands level under the ring, with dry ground everywhere', () => {
    for (let a = 0; a < 6.28; a += 0.1) for (let d = 0; d < ISLAND.shoreAt(a) * 0.77; d += 4) {
      const y = ISLAND.heightAt(ISLAND.x + Math.sin(a) * d, ISLAND.z + Math.cos(a) * d);
      if (d < FLOOR.level - 4) expect(y).toBeCloseTo(FLOOR.y, 1);
      else expect(y).toBeGreaterThan(0.2);
    }
    // Nothing on the dirt but the fires along the wall.
    for (const o of ISLAND.obstacles) { const d = Math.hypot(o.x - ISLAND.x, o.z - ISLAND.z); expect(d < 90 || (d > FLOOR.r && d < 143)).toBe(false); }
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
    expect(stands).toHaveLength(4);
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
