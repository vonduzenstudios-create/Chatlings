import { describe, expect, it } from 'vitest';
import { Ground } from '../../brawl/ground';
import { RAIL } from '../../sim/rail';
import { Sim } from '../../sim/sim';
import { trainNear } from '../../sim/transit';
import { makeWorld } from '../../sim/world';
import type { BullRun } from './bullRun';
import { bullAt, HALF, herdAt, onRoute, planRun, RAILS, routeAt, SHORE, when } from './herd';

/** Everybody types !bulls, and it begins. */
function run(players: number, seed = 1, residents = 20) {
  const sim = new Sim({ seed, residents });
  const say = (command: 'birth' | 'bulls') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('bulls', sim.time + 1);
  sim.tick(2);
  say('bulls');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as BullRun, began: sim.time };
}

describe('the way of the bulls', () => {
  it('goes through the streets with nothing standing in it', () => {
    const ground = new Ground(makeWorld());
    const taken: string[] = [];
    for (let s = 14; s < SHORE; s += 0.5) for (const u of [-HALF + 0.3, -1.5, 0, 1.5, HALF - 0.3]) {
      const { x, z } = onRoute(s, u);
      if (ground.isTaken({ x, z })) taken.push(`${s} ${u}: ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
    expect(taken).toEqual([]);
  });

  it('finds the place on the way again', () => {
    for (const [s, u] of [[30, 2], [200, -2.5], [400, 1]]) {
      const { x, z } = onRoute(s, u), at = routeAt(x, z)!;
      expect(at.s).toBeCloseTo(s, 0);
      expect(at.u).toBeCloseTo(u, 1);
    }
  });

  it('never meets a train, whenever it starts, and never jumps', () => {
    const rail = RAIL.nearest(onRoute(RAILS, 0).x, onRoute(RAILS, 0).z, 5)!.s;
    for (let start = 0; start < 130; start += 3) {
      const legs = planRun(start), at = when(legs, RAILS);
      expect(herdAt(legs, at).s).toBeCloseTo(RAILS, 1);
      for (let t = at - 4; t <= at + 5; t++) expect(trainNear(rail, 3, t, 0), `${start}`).toBe(false);
    }
    const legs = planRun(10), charge = { bull: 2, at: 40, takes: 2, reach: 9, u: 2, id: 0 };
    for (let t = 10; t < 140; t += 0.1) {
      const a = bullAt(legs, [charge], 2, t), b = bullAt(legs, [charge], 2, t + 0.1);
      expect(Math.abs(b.s - a.s)).toBeLessThan(1.9);
      expect(Math.abs(b.u - a.u)).toBeLessThan(0.5);
    }
  });
});

describe('the bull run', () => {
  it.each([[4, 1], [60, 2], [600, 3]])('with %i players ends on the beach with one of them left, and everybody gets home', (players, seed) => {
    const { sim, game, began } = run(players, seed);
    const everybody = game.runners.length, kinds = new Set<string>(), ways = new Set<string>();
    while (!game.result) {
      sim.tick(0.1);
      for (const { kind } of game.spots) kinds.add(kind);
      for (const r of game.runners) if (r.out) ways.add(r.out.how);
      expect(sim.time - began).toBeLessThan(230);
    }
    expect(sim.time - began).toBeGreaterThan(100);
    const { places } = game.result;
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(places).toHaveLength(everybody);
    for (const kind of ['charge', 'toss', 'flowers', 'daring']) expect(kinds, kind).toContain(kind);
    if (players > 20) for (const way of ['tossed', 'fell', 'dived', 'climbed']) expect(ways, way).toContain(way);
    // The winner ends up on the sand, side by side with a bull.
    const [winner] = places[0];
    sim.tick(8);
    const at = routeAt(winner.x, winner.z)!;
    expect(at.s).toBeGreaterThan(SHORE - 9);
    const { legs, charges } = game.facts(), after = charges.find((c) => c.stays)!;
    const bull = bullAt(legs, charges, after.bull, sim.time);
    expect(Math.abs(at.s - bull.s)).toBeLessThan(1.2);
    expect(Math.abs(at.u - bull.u)).toBeGreaterThan(1.1);
    expect(Math.abs(at.u - bull.u)).toBeLessThan(2.4);
    sim.tick(60);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
  }, 60_000);
});
