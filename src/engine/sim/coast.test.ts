import { describe, expect, it } from 'vitest';
import { KITCHEN } from '../games/cookoff/kitchen';
import { SEA_LEVEL } from '../sea/charts';
import { inWilds } from '../wilds/land';
import { BUS_ROADS } from '../coach/roads';
import { offCoast, OUTLINE, SHORE_Z, shoreAt } from './coast';
import { groundHeight } from './land';
import { PLOTS } from './plots';
import { RAIL } from './rail';
import { makeWorld } from './world';

describe('the coast', () => {
  it('leaves the water where the town was built for it', () => {
    for (const x of [-200, -170, -150, -110, 0, 60, 120, 170]) expect(Math.abs(shoreAt(x) - SHORE_Z), `at ${x}`).toBeLessThan(0.5);
  });

  it('is all round the mainland, with nothing but deep water behind it', () => {
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2, x = -310 + Math.sin(a) * 990, z = -170 + Math.cos(a) * 380;
      // Not where the other islands are.
      if (inWilds(z) || z > 180 || Math.abs(offCoast(x, z)) < 60) continue;
      expect(offCoast(x, z), `${x}, ${z}`).toBeGreaterThan(0);
      expect(groundHeight(x, z), `${x}, ${z}`).toBeLessThan(-3);
    }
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

  it('has nothing growing in the water', () => {
    const { placements } = makeWorld(), wet = placements.filter((p) => /^(tree_|bush|flowers|cactus)/.test(p.model) && offCoast(p.x, p.z) < 0 && p.y < SEA_LEVEL - 0.2);
    expect(wet.map((p) => `${p.model} ${p.x.toFixed()}, ${p.z.toFixed()}`)).toEqual([]);
  });
});
