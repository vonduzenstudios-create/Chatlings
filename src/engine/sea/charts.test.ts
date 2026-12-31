import { describe, expect, it } from 'vitest';
import { ISLAND } from '../arena/island';
import { HULLS } from '../../models/ships/hulls';
import { berthAt, BERTHS, courseOf, FARHAVEN, farHeight, fromWorld, laneOf, mirrored, onShip, type Leg } from './charts';

const TYPES = ['tub', 'sloop', 'brig', 'galleon'] as const;

describe('courses', () => {
  it('follow on from one another, from berth to berth and back', () => {
    for (const type of TYPES) for (let b = 0; b < BERTHS; b++) {
      const [a, out, c, home, slide, maiden] = (['leave-home', 'sail-out', 'leave-far', 'sail-home', 'slide', 'maiden'] as Leg[]).map((leg) => courseOf(leg, type, b).points);
      for (const [from, to] of [[a, out], [out, c], [c, home], [home, a], [slide, maiden], [maiden, a]]) {
        const [p, q] = [from.at(-1)!, to[0]], where = `${type} in berth ${b}`;
        expect(Math.hypot(p.x - q.x, p.z - q.z), where).toBeLessThan(0.1);
        expect(Math.abs(Math.sin((p.yaw - q.yaw) / 2)), where).toBeLessThan(0.02);
      }
      expect(berthAt('far', b, type).x).toBeCloseTo(mirrored(berthAt('home', b, type).x));
    }
  });
  it('turn without jumps, and stay clear of the arena', () => {
    for (const type of TYPES) for (let b = 0; b < BERTHS; b++) for (const leg of ['leave-home', 'sail-out', 'leave-far', 'sail-home', 'maiden'] as Leg[]) {
      const { points } = courseOf(leg, type, b);
      points.slice(1).forEach((p, i) => {
        const q = points[i], turn = Math.abs(Math.atan2(Math.sin(p.yaw - q.yaw), Math.cos(p.yaw - q.yaw)));
        expect(turn).toBeLessThan(0.2);
        expect(Math.hypot(p.x - ISLAND.x, p.z - ISLAND.z) - HULLS[type].beam / 2).toBeGreaterThan(290);
      });
    }
  });
  it('leave room between the ships in their berths', () => {
    const xs = Array.from({ length: BERTHS }, (_, b) => berthAt('home', b, 'galleon').x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(HULLS.galleon.beam + 1);
    expect(laneOf(1) - laneOf(0)).toBeGreaterThan(HULLS.galleon.beam * 2);
  });
});

it('knows its way about on a ship', () => {
  const ship = { x: 30, y: -0.5, z: 80, yaw: 2.1, pitch: 0, roll: 0 }, p = { x: 1.5, y: 2, z: -4 };
  const back = fromWorld(ship, onShip(ship, p));
  for (const k of ['x', 'y', 'z'] as const) expect(back[k]).toBeCloseTo(p[k]);
});

it('has dry land overseas', () => {
  expect(farHeight(FARHAVEN.x, FARHAVEN.z + 25)).toBeGreaterThan(0);
  expect(farHeight(FARHAVEN.x, FARHAVEN.z + 63)).toBeLessThan(-1.5);
});
