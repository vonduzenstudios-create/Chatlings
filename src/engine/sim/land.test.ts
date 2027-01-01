import { describe, expect, it } from 'vitest';
import { offCoast } from './coast';
import { Curve } from './curve';
import { groundHeight } from './land';
import { PLOTS } from './plots';
import { PLACES } from './places';
import { MOUNTAIN_RAIL_Z, MOUNTAIN_Y, RAIL, RAIL_Z } from './rail';
import { HALTS } from './transit';
import { Ground } from '../brawl/ground';
import { Lanes } from './lanes';
import { makeWorld } from './world';

describe('the land', () => {
  it('is level on every plot, all the way to its corners', () => {
    for (const { plot } of PLACES) if (!plot.raised) for (let i = -1; i <= 1; i += 0.25) for (let j = -1; j <= 1; j += 0.25) {
      const { w, d } = plot.floor ?? plot, h = groundHeight(plot.x + (i * w) / 2, plot.z + (j * d) / 2);
      // The verge of the running track comes up to the corner of the footbridge, and behind the clinic on the beach the sand begins.
      expect(Math.abs(h - plot.y), `${plot.place} ${i} ${j}`).toBeLessThan(plot.place === 'bridge' ? 0.26 : plot === PLOTS.clinicBeach && (i > 0.5 || j > 0) ? 0.31 : 0.11);
    }
  });

  it('meets the railway everywhere, and the railway is never steep', () => {
    for (let s = 0; s < RAIL.length; s += 3) {
      const p = RAIL.at(s), next = RAIL.at(s + 3);
      // Over a river it is on a bridge.
      if (offCoast(p.x, p.z) < -14) expect(Math.abs(groundHeight(p.x, p.z) - p.y), `${p.x.toFixed()} ${p.z.toFixed()}`).toBeLessThan(0.4);
      else expect(p.y - groundHeight(p.x, p.z)).toBeGreaterThan(-0.4);
      expect(Math.abs(next.y - p.y) / 3).toBeLessThan(0.14);
    }
    expect(RAIL.at(100).z).toBeCloseTo(RAIL_Z);
    const top = RAIL.nearest(HALTS.mountain.x, MOUNTAIN_RAIL_Z, 5)!;
    expect(top.y).toBeCloseTo(MOUNTAIN_Y);
  });
});

describe('places out of town', () => {
  it('can all be reached from the square', () => {
    const world = makeWorld();
    const from = world.spots.square[0].node;
    const lanes = new Lanes(world.nodes, new Ground(world));
    for (const { plot } of PLACES) {
      // At the roost people only wait for a ray, so it has a stop instead of places to stand.
      if (plot.place === 'roost') expect(lanes.path([{ node: from, cost: 0 }], world.stops.roost).length).toBeGreaterThan(1);
      else expect(world.spots[plot.place].length, plot.place).toBeGreaterThan(0);
      for (const s of world.spots[plot.place]) expect(lanes.path([{ node: from, cost: 0 }], s.node).length, plot.place).toBeGreaterThan(1);
    }
    expect(lanes.path([{ node: from, cost: 0 }], world.boardingHouse).length).toBeGreaterThan(1);
  });
});

describe('a curve', () => {
  it('finds the nearest point and knows which side it is on', () => {
    const line = new Curve([{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 20, y: 4, z: 0 }]);
    expect(line.length).toBeCloseTo(20);
    const near = line.nearest(5, 2, 10)!;
    expect(near.d).toBeCloseTo(2);
    expect(near.s).toBeCloseTo(5);
    // Heading east, south is on the right.
    expect(near.side).toBe(1);
    expect(line.nearest(5, 30, 10)).toBeNull();
    expect(line.at(5).heading).toBeCloseTo(Math.PI / 2);
  });
});
