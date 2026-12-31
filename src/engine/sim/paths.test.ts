import { describe, expect, it } from 'vitest';
import { findPath, waysFrom, waysTo } from './paths';
import { rideBetween } from './transit';
import { theWorld } from './world';

const world = theWorld(), { town, salt } = world.stops;

describe('the way there', () => {
  it('counts the ride there and not the one back, because all trains go round the same way', () => {
    // Out to Saltmere takes nearly the whole round, and home again is short.
    expect(rideBetween('town', 'salt')).toBeGreaterThan(rideBetween('salt', 'town') * 3);
    const out = waysTo(world.nodes, salt).length[town], home = waysTo(world.nodes, town).length[salt];
    expect(out).toBeGreaterThan(home * 2);
    expect(waysFrom(world.nodes, town)[salt]).toBeCloseTo(out, 1);
    expect(waysFrom(world.nodes, salt)[town]).toBeCloseTo(home, 1);
  });

  it('is as long as its parts', () => {
    for (const goal of world.glades.map((g) => g.node!)) {
      const path = findPath(world, [{ node: town, cost: 0 }], goal);
      const long = path.slice(1).reduce((sum, to, i) => sum + Math.min(...world.nodes[path[i]].links.filter((l) => l.to === to).map((l) => l.cost)), 0);
      expect(waysTo(world.nodes, goal).length[town]).toBeCloseTo(long, 0);
    }
  });
});
