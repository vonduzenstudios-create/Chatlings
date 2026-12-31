import { describe, expect, it } from 'vitest';
import { MODELS } from '../../models/catalogue';
import { groundHeight } from '../sim/land';
import { ASIDE, HANGS, LINES, type LineId } from './line';

describe.each(Object.keys(LINES) as LineId[])('the cabins of the line to the %s', (id) => {
  const line = LINES[id], { cabins, every, lap, marks, ride, span } = line;

  it('go round smoothly, evenly spaced, and come back to where they were', () => {
    let last = line.cabinAt(0, 0);
    for (let t = 0.1; t < lap + 0.1; t += 0.1) {
      const c = line.cabinAt(0, t), step = Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z);
      expect(step).toBeLessThan(1.8);
      expect(step).toBeGreaterThan(0.1);
      last = c;
    }
    const a = line.cabinAt(3, 100), b = line.cabinAt(3, 100 + lap), next = line.cabinAt(4, 100 + every);
    for (const other of [b, next]) expect(Math.hypot(a.x - other.x, a.y - other.y, a.z - other.z)).toBeLessThan(0.05);
    for (let t = 0; t < lap; t += 0.5) for (let i = 1; i < cabins; i++) {
      const p = line.cabinAt(0, t), o = line.cabinAt(i, t);
      expect(Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z)).toBeGreaterThan(MODELS.cable_cabin.w);
    }
  });

  it('stop for nobody, but one is at the platform when it says so', () => {
    for (const way of ['up', 'down'] as const) for (const from of [0, 33.3, 512.7]) {
      const { cabin, at } = line.nextCabin(way, from);
      expect(at).toBeGreaterThanOrEqual(from);
      expect(at).toBeLessThan(from + every + 0.01);
      const on = line.cabinAt(cabin, at), off = line.cabinAt(cabin, at + ride[way]);
      expect(on.t).toBeCloseTo(way === 'up' ? marks.up.on : span - 3, 0);
      expect(off.t).toBeCloseTo(way === 'up' ? span - 2 : 2, 0);
      expect(Math.abs(on.y - off.y)).toBeGreaterThan(30);
    }
  });

  it('pass over the ground', () => {
    for (let t = 9; t < span - 9; t += 1) for (const side of [-ASIDE, ASIDE]) {
      const { x, y, z } = line.beside(t, side);
      if (t > 14) expect(y - groundHeight(x, z)).toBeGreaterThan(2.6);
    }
    expect(line.beside(20, 0, HANGS).y).toBeGreaterThan(line.beside(20, 0).y);
  });
});
