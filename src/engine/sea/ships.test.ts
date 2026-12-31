import { describe, expect, it } from 'vitest';
import { HULLS, type ShipType } from '../../models/ships/hulls';
import { courseOf } from './charts';
import { attitudeOf, change, order, postsOf, SPEEDS, travel, whenAt } from './ships';

const TYPES = Object.keys(HULLS) as ShipType[];

describe('ships', () => {
  it('go smoothly from one end of a course to the other', () => {
    const m = order('sail-out', 'brig', 1, 10, SPEEDS.sail), { length } = courseOf('sail-out', 'brig', 1);
    let last = travel(m, 10);
    for (let t = 10; t < 180; t += 0.1) {
      const now = travel(m, t);
      expect(now.s).toBeGreaterThanOrEqual(last.s - 1e-6);
      expect(now.s - last.s).toBeLessThan(SPEEDS.sail * 0.1 + 0.01);
      expect(Math.abs(now.v - last.v)).toBeLessThan(0.07);
      last = now;
    }
    expect(last.s).toBeCloseTo(length);
    expect(last.v).toBeCloseTo(0);
  });

  it('can be told something else on the way without a jump', () => {
    let m = order('sail-out', 'galleon', 0, 0, SPEEDS.sail);
    const before = travel(m, 30);
    m = change(m, 30, { cruise: SPEEDS.drift });
    expect(travel(m, 30)).toEqual(before);
    for (let t = 30; t < 60; t += 0.1) expect(travel(m, t + 0.1).s - travel(m, t).s).toBeLessThan(1.9);
    expect(travel(m, 60).v).toBeCloseTo(SPEEDS.drift);
    m = change(m, 60, { cruise: SPEEDS.sail });
    const there = whenAt(m, m.to, 60);
    expect(there).toBeLessThan(180);
    expect(travel(m, there + 1).v).toBeCloseTo(0);
    // Too late to stop gently.
    const late = change(m, 70, { to: travel(m, 70).s + 3 });
    expect(travel(late, 72).s).toBeLessThanOrEqual(late.to);
    expect(travel(late, 90)).toMatchObject({ s: late.to, v: 0 });
  });

  it('have a place on deck for as many as they should', () => {
    for (const type of TYPES) {
      const posts = postsOf(type);
      expect(posts.length, type).toBe(HULLS[type].onDeck);
      for (const [i, p] of posts.entries()) for (const q of posts.slice(0, i)) expect(Math.hypot(p.x - q.x, p.z - q.z), type).toBeGreaterThan(0.75);
    }
  });

  it('are gone from sight once they have sunk', () => {
    for (const type of TYPES) {
      const a = attitudeOf({ id: 1, type, motion: order('sail-out', type, 0, 0, 0.1), sunkAt: 10 }, 30);
      expect(a.y + HULLS[type].masts[0].h + 1, type).toBeLessThan(0);
    }
  });
});
