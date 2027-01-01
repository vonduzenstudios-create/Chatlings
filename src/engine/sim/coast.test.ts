import { describe, expect, it } from 'vitest';
import type { PlaceId } from '../../shared';
import { KITCHEN } from '../games/cookoff/kitchen';
import { BERTHS, courseOf, FARHAVEN, laneOf, SEA_LEVEL } from '../sea/charts';
import { CELL, CHART, offCoast, OUTLINE, SHORE_Z, shoreAt } from './coast';
import { ROADS } from './countryRoads';
import { groundHeight } from './land';
import { PLOTS } from './plots';
import { RAIL } from './rail';
import { makeWorld } from './world';

/** These stand in the water, or right beside it. */
const AFLOAT = new Set<PlaceId>(['pier', 'beach', 'depot', 'harbour', 'shipyard', 'park', 'whalebay', 'gauntlet', 'deepend', 'bridge', 'island', 'saltmere', 'barleywick']);

describe('the coast', () => {
  it('leaves the water where the town was built for it', () => {
    for (const x of [-100, -60, -20, 0, 20]) expect(Math.abs(shoreAt(x) - SHORE_Z), `at ${x}`).toBeLessThan(0.5);
  });

  it('is all round the mainland, with nothing but deep water behind it', () => {
    const { x0, z0, w, d } = CHART, x1 = x0 + (w - 1) * CELL, z1 = z0 + (d - 1) * CELL;
    for (let k = 0; k < 1; k += 0.02) for (const [x, z] of [[x0 + (x1 - x0) * k, z0], [x0 + (x1 - x0) * k, z1], [x0, z0 + (z1 - z0) * k], [x1, z0 + (z1 - z0) * k]]) {
      expect(offCoast(x, z), `${x}, ${z}`).toBeGreaterThan(60);
      // Not where the other islands are.
      if ((z > 180 && x > -2300 && x < 1500) || Math.hypot(x - FARHAVEN.x, z - FARHAVEN.z) < 160) continue;
      expect(groundHeight(x, z), `${x}, ${z}`).toBeLessThan(-3);
    }
  });

  it('is no rectangle, but has bays, arms and a narrow neck', () => {
    const xs = OUTLINE.map(([x]) => x), zs = OUTLINE.map(([, z]) => z), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    let land = 0, all = 0;
    for (let x = x0; x < x1; x += 20) for (let z = z0; z < z1; z += 20) { all++; if (offCoast(x, z) < 0) land++; }
    expect(land / all).toBeLessThan(0.6);
  });

  it('is never a straight line for long', () => {
    // 210 metres of it, and a little more on the beach in front of the town.
    for (let i = 0; i < OUTLINE.length; i += 10) {
      const town = Math.abs(OUTLINE[i][0]) < 130 && OUTLINE[i][1] > 0, n = town ? 100 : 70;
      const points = Array.from({ length: n }, (_, k) => OUTLINE[(i + k) % OUTLINE.length]), [[ax, az], [bx, bz]] = [points[0], points[n - 1]];
      const l = Math.hypot(bx - ax, bz - az) || 1, bulge = Math.max(...points.map(([x, z]) => Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l));
      expect(bulge, `from ${ax}, ${az}`).toBeGreaterThan(4);
    }
  });

  it('winds in and out in the south, too', () => {
    const south = Array.from({ length: 230 }, (_, i) => Math.max(...OUTLINE.filter(([x]) => Math.abs(x + 1200 - i * 10) < 6).map(([, z]) => z))), turns = south.filter((z, i) => i > 4 && i < 225 && z === Math.max(...south.slice(i - 5, i + 6)));
    expect(Math.max(...south) - Math.min(...south)).toBeGreaterThan(250);
    // Capes.
    expect(turns.length).toBeGreaterThanOrEqual(7);
  });

  it('keeps away from what is built on the land', () => {
    // One of the clinics is on the beach.
    for (const p of Object.values(PLOTS)) if (!AFLOAT.has(p.place) && p !== PLOTS.clinicBeach) for (const i of [-0.5, 0, 0.5]) for (const j of [-0.5, 0, 0.5]) expect(offCoast(p.x + i * p.w, p.z + j * p.d), p.place).toBeLessThan(-15);
    // Apart from the bridges over the rivers, which are short.
    for (const road of [RAIL, ...ROADS.map((r) => r.line)]) {
      let over = 0;
      for (let s = 0; s < road.length; s += 4) { const { x, z } = road.at(s); over = offCoast(x, z) > -6 ? over + 4 : 0; expect(over, `${x}, ${z}`).toBeLessThan(90); }
    }
    for (let k = 0; k < 24; k++) expect(offCoast(KITCHEN.x + Math.sin(k) * KITCHEN.wall, KITCHEN.z + Math.cos(k) * KITCHEN.wall)).toBeLessThan(-15);
  });

  it('leaves room for the ships, and for pirates beside them', () => {
    for (let b = 0; b < BERTHS; b++) for (const leg of ['sail-out', 'sail-home'] as const) for (const { x, z } of courseOf(leg, 'galleon', b).points) if (z > laneOf(0)) expect(offCoast(x, z), `at ${x}, ${z}`).toBeGreaterThan(28);
  });

  it('has nothing growing in the water', () => {
    const { placements } = makeWorld(), wet = placements.filter((p) => /^(tree_|bush|flowers|cactus)/.test(p.model) && offCoast(p.x, p.z) < 0 && p.y < SEA_LEVEL - 0.2);
    expect(wet.map((p) => `${p.model} ${p.x.toFixed()}, ${p.z.toFixed()}`)).toEqual([]);
  });
});
