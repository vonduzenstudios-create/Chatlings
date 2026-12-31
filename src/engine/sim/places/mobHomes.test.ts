import { describe, expect, it } from 'vitest';
import { LIVES_IN, MOBS } from '../../../shared';
import { GLADE } from '../../wilds/land';
import { roadAt } from '../countryRoads';
import { groundHeight } from '../land';
import { landscapeAt } from '../landscapes';
import { waysFrom } from '../paths';
import { onPlot } from '../plots';
import { RAIL } from '../rail';
import { makeWorld } from '../world';

const world = makeWorld(), length = waysFrom(world.nodes, world.spots.square[0].node), off = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const mainland = world.glades.filter((g) => !g.isle), found = mainland.filter((g) => !g.place);

describe('the homes of magic creatures', () => {
  it('are in the landscape that suits them, for every landscape that people can walk to from a path', () => {
    for (const g of found) expect(LIVES_IN[g.biome], g.title).toContain(landscapeAt(g.x, g.z));
    // When the land gets snowfields, marshes or anything else within reach of a path or a station, its creatures have to turn up there.
    const near = new Set<string>();
    for (const n of world.nodes) if (length[n.id] < Infinity) for (let k = 0; k < 8; k++) { const land = landscapeAt(n.x + 90 * Math.sin(k * 0.785), n.z + 90 * Math.cos(k * 0.785)); if (land) near.add(land); }
    for (const [biome, lands] of Object.entries(LIVES_IN)) if (lands.some((l) => near.has(l))) expect(mainland.map((g) => g.biome), `Nowhere quiet and level enough near a path for ${biome}: ${lands.join(' or ')}`).toContain(biome);
    expect(found.length).toBeGreaterThan(2);
  });
  it('are on the mainland for every kind of creature, because those on Last Laugh Island are closed during a battle', () => {
    for (const [kind, { biome }] of Object.entries(MOBS)) expect(mainland.filter((g) => g.biome === biome).length, kind).toBeGreaterThan(1);
    world.glades.forEach((g, i) => expect(g.id).toBe(i));
  });
  it('are never in town or next to something built, and far from each other', () => {
    for (const g of found) {
      expect(onPlot(g.x, g.z, 30)).toBe(false);
      expect(roadAt(g.x, g.z, 20)).toBeFalsy();
      expect(RAIL.nearest(g.x, g.z, 20)).toBeFalsy();
      for (const o of mainland) if (o !== g) expect(off(o, g)).toBeGreaterThan(o.biome === g.biome ? 440 : 100);
    }
  });
  it('can be reached from town, with room to stand, and nothing grows in them', () => {
    for (const g of world.glades) {
      expect(length[g.node!], g.title).toBeLessThan(4500);
      const spots = world.spots[g.biome].filter((s) => s.glade === g.id);
      expect(spots.length).toBeGreaterThan(30);
      for (const s of spots) expect(Math.abs(s.y - groundHeight(s.x, s.z))).toBeLessThan(0.1);
      if (!g.isle) for (const p of [...world.placements, ...world.trees]) expect(off(p, g), g.title).toBeGreaterThan(GLADE.edge * g.size - 0.6);
    }
  });
  it('have a path that nobody would have to climb', () => {
    for (const g of found) for (const n of world.nodes) if (off(n, g) < 200) for (const l of n.links) {
      const m = world.nodes[l.to];
      if (!l.rail && off(m, g) < off(n, g) && off(m, g) < 60) expect(Math.abs(m.y - n.y)).toBeLessThan(0.6 * off(m, n) + 0.3);
    }
  });
});
