import { describe, expect, it } from 'vitest';
import { KITCHEN } from '../games/cookoff/kitchen';
import { FARHAVEN, laneOf, SEA_LEVEL } from '../sea/charts';
import { inWilds } from '../wilds/land';
import { BUS_ROADS } from '../coach/roads';
import { CELL, CHART, offCoast, OUTLINE, SHORE_Z, shoreAt } from './coast';
import { groundHeight } from './land';
import { PLOTS } from './plots';
import { RAIL } from './rail';
import { makeWorld } from './world';

describe('the coast', () => {
  it('leaves the water where the town was built for it', () => {
    for (const x of [-200, -170, -150, -110, 0, 60, 120, 170]) expect(Math.abs(shoreAt(x) - SHORE_Z), `at ${x}`).toBeLessThan(0.5);
  });

  it('is all round the mainland, with nothing but deep water behind it', () => {
    const { x0, z0, w, d } = CHART, x1 = x0 + (w - 1) * CELL, z1 = z0 + (d - 1) * CELL;
    for (let k = 0; k < 1; k += 0.02) for (const [x, z] of [[x0 + (x1 - x0) * k, z0], [x0 + (x1 - x0) * k, z1], [x0, z0 + (z1 - z0) * k], [x1, z0 + (z1 - z0) * k]]) {
      expect(offCoast(x, z), `${x}, ${z}`).toBeGreaterThan(60);
      // Not where the other islands are.
      if (inWilds(x, z) || z > 180 || Math.hypot(x - FARHAVEN.x, z - FARHAVEN.z) < 160) continue;
      expect(groundHeight(x, z), `${x}, ${z}`).toBeLessThan(-3);
    }
  });

  it('is no rectangle, but has bays, arms and a narrow neck', () => {
    const xs = OUTLINE.map(([x]) => x), zs = OUTLINE.map(([, z]) => z), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    let land = 0, all = 0;
    for (let x = x0; x < x1; x += 20) for (let z = z0; z < z1; z += 20) { all++; if (offCoast(x, z) < 0) land++; }
    expect(land / all).toBeLessThan(0.5);
  });

  it('is no straight line for long, except in front of the town', () => {
    for (let i = 0; i < OUTLINE.length; i += 10) {
      const points = Array.from({ length: 70 }, (_, k) => OUTLINE[(i + k) % OUTLINE.length]), [[ax, az], [bx, bz]] = [points[0], points[69]];
      if (points.some(([x, z]) => z > 40 && x > -260 && x < 200)) continue;
      const l = Math.hypot(bx - ax, bz - az) || 1, bulge = Math.max(...points.map(([x, z]) => Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l));
      expect(bulge, `from ${ax}, ${az}`).toBeGreaterThan(8);
    }
  });

  it('keeps away from what is built on the land', () => {
    for (const p of Object.values(PLOTS)) if (p.z + p.d / 2 < 10) for (const i of [-0.5, 0, 0.5]) for (const j of [-0.5, 0, 0.5]) expect(offCoast(p.x + i * p.w, p.z + j * p.d), p.place).toBeLessThan(-15);
    for (const road of [RAIL, ...BUS_ROADS]) for (let s = 0; s < road.length; s += 4) { const { x, z } = road.at(s); expect(offCoast(x, z), `${x}, ${z}`).toBeLessThan(-6); }
    for (let k = 0; k < 24; k++) expect(offCoast(KITCHEN.x + Math.sin(k) * KITCHEN.wall, KITCHEN.z + Math.cos(k) * KITCHEN.wall)).toBeLessThan(-15);
  });

  it('leaves room for the ships, and for pirates beside them', () => {
    for (let x = 190; x < 640; x += 6) expect(offCoast(x, laneOf(0)), `at ${x}`).toBeGreaterThan(28);
  });

  it('has nothing growing in the water', () => {
    const { placements } = makeWorld(), wet = placements.filter((p) => /^(tree_|bush|flowers|cactus)/.test(p.model) && offCoast(p.x, p.z) < 0 && p.y < SEA_LEVEL - 0.2);
    expect(wet.map((p) => `${p.model} ${p.x.toFixed()}, ${p.z.toFixed()}`)).toEqual([]);
  });
});
