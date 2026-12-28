import { describe, expect, it } from 'vitest';
import type { Field } from '../../shared';
import { Ground } from '../brawl/ground';
import { findSite } from '../brawl/site';
import { Traffic } from '../view/traffic';
import { Lanes } from './lanes';
import { PLOTS } from './plots';
import { Sim } from './sim';
import { FOUNTAIN, inSquare, makeWorld, onStreet, ROAD_END_X, ROAD_END_Z, ROADS_Z } from './world';

const world = makeWorld();

it('keeps the number of every front door, because homes are saved by it', () => {
  // The doors of the town when saving began. More may follow, but these must never change or disappear.
  const doors = [
    21, 23, 25, 27, 29, 31, 33, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64, 66, 68, 70, 72, 74,
    76, 78, 80, 84, 86, 88, 89, 92, 94, 96, 98, 100, 102, 104, 106, 108, 110, 112, 114, 116, 118, 120, 122, 124, 126, 128, 130, 132,
  ];
  expect(world.homes.slice(0, doors.length)).toEqual(doors);
  // A few houses have stayed where they were from the start, one from each side of town.
  const at = (door: number) => [Math.round(world.nodes[door].x), Math.round(world.nodes[door].z)];
  expect([21, 62, 86, 104, 132].map(at)).toEqual([[-66, -30], [-32, 22], [7, -30], [30, -4], [64, 22]]);
  // No two homes share a door.
  expect(new Set(world.homes.map((h) => at(h).join())).size).toBe(world.homes.length);
});

it('has a way from every home to every place', () => {
  const lanes = new Lanes(world.nodes, new Ground(world));
  const reaches = (from: number, to: number) => lanes.path([{ node: from, cost: 0 }], to).at(-1) === to;
  for (const spots of Object.values(world.spots)) for (const node of new Set(spots.map((s) => s.node)))
    expect(reaches(world.homes[0], node)).toBe(true);
  for (const home of world.homes) expect(reaches(home, world.spots.square[0].node)).toBe(true);
});

describe('the square', () => {
  const { square, market } = world.spots;

  it('has room for a crowd, spread out over all of it', () => {
    expect(square.length).toBeGreaterThan(80);
    expect(market.length).toBeGreaterThan(50);
    // The first twenty to come don't all end up in one corner.
    const quarters = new Set(square.slice(0, 20).map((s) => `${s.x > FOUNTAIN.x} ${s.z > FOUNTAIN.z}`));
    expect(quarters.size).toBe(4);
  });

  it('has nobody standing in a tree, a lamp or the water', () => {
    const ground = new Ground(world);
    for (const s of square) {
      if (!s.sit) expect(Math.hypot(s.x - FOUNTAIN.x, s.z - FOUNTAIN.z)).toBeGreaterThan(FOUNTAIN.r + 0.4);
      const near = world.placements.filter((p) => !['monument', 'town_hall', 'tavern', 'bank'].includes(p.model) && Math.hypot(p.x - s.x, p.z - s.z) < 0.7);
      if (!s.sit) expect(near.map((p) => p.model)).toEqual([]);
    }
    expect(square.filter((s) => !s.sit && ground.at(s.x, s.z) !== null).length).toBeGreaterThan(50);
  });

  it('leaves room for a street fight and its ring of bystanders', () => {
    const ground = new Ground(world);
    const some = square.filter((_, i) => i % 3 === 0);
    const sites = some.map((s) => findSite(ground, world.blockers, s, { x: s.x + 0.8, z: s.z })).filter((site) => site && site.ring.length > 15);
    expect(sites.length).toBeGreaterThan(some.length * 0.6);
  });

  it('sees nobody walk through the water or the town hall', () => {
    const sim = new Sim({ residents: 120 });
    const strays = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      sim.tick(0.4);
      for (const c of sim.characters) {
        if (c.brawl || c.arena || c.inside) continue;
        const inWater = Math.hypot(c.x - FOUNTAIN.x, c.z - FOUNTAIN.z) < 5.6;
        if (inWater || (Math.abs(c.x) < 6 && c.z > -14 && c.z < -7)) strays.add(`${c.name} ${sim.describe(c)}`);
      }
    }
    expect([...strays]).toEqual([]);
  });
});

it('sends cars only down streets that are open, and leaves no lamp without one', () => {
  const field = { add: () => 0, move: () => {} } as unknown as Field;
  const traffic = new Traffic(field);
  for (let i = 0; i < 1200; i++) {
    traffic.update(0.1, i * 0.1, [], []);
    for (const { x, z } of traffic.engines) expect(onStreet(x, z, 0.4), `${x}, ${z}`).toBe(true);
  }
  const { x, z, w, d } = PLOTS.kitchen; // has its own lamps
  const atKitchen = (px: number, pz: number) => Math.abs(px - x) < w / 2 && Math.abs(pz - z) < d / 2;
  for (const p of world.placements) if (p.model === 'street_lamp' && Math.abs(p.x) < ROAD_END_X && p.z > ROADS_Z[0] - 5 && p.z < ROAD_END_Z) expect(inSquare(p.x, p.z) || atKitchen(p.x, p.z) || onStreet(p.x, p.z, 2.5)).toBe(true);
});

it('keeps people seated for a chat, and stands them clear of the bench for a row', () => {
  const sim = new Sim({ residents: 2 });
  const [a, b] = sim.characters;
  const [s, t] = world.spots.square.filter((spot) => spot.sit);
  const sitDown = () => {
    for (const [c, spot] of [[a, s], [b, t]] as const) {
      const { x, z, heading } = spot;
      Object.assign(c, { spot, phase: 'doing', inside: false, social: null, offX: 0, offZ: 0, baseX: x, baseZ: z, x, z, heading });
    }
  };
  const moved = () => Math.hypot(a.x - s.x, a.z - s.z);
  const seen = { chat: 0, argue: 0 };
  for (let i = 0; i < 40; i++) {
    sitDown();
    sim.meet(a, b);
    const { kind } = a.social!;
    seen[kind]++;
    expect(moved() > 0.5).toBe(kind === 'argue');
    if (kind === 'chat') expect(a.heading).toBe(s.heading);
  }
  expect(Math.min(seen.chat, seen.argue)).toBeGreaterThan(0);
});
