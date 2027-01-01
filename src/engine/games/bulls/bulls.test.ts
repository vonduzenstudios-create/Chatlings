import { describe, expect, it } from 'vitest';
import { Ground } from '../../brawl/ground';
import { groundHeight } from '../../sim/land';
import { Sim } from '../../sim/sim';
import { makeWorld } from '../../sim/world';
import { groundMaker, TILE_WIDE } from '../../view/groundTile';
import type { BullRun } from './bullRun';
import { ALLEY, BULL_LANE, bullAt, FENCE, HALF, herdAt, LOOP, onRoute, planRun, RING_GATE, ROUND, routeAt, when } from './herd';
import { inBullring, inRing, RING } from './ring';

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
  it('goes through the streets and into the ring with nothing standing in it', () => {
    const ground = new Ground(makeWorld());
    const taken: string[] = [];
    for (let s = 14; s < LOOP + ROUND; s += 0.5) for (const u of [-HALF + 0.3, -1.5, 0, 1.5, HALF - 0.3]) {
      const { x, z } = onRoute(s, u);
      if (ground.isTaken({ x, z })) taken.push(`${s} ${u}: ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
    expect(taken).toEqual([]);
  });

  it('runs on top of the ground everywhere, also as it is drawn, and is nowhere steep', () => {
    const maker = groundMaker([]);
    for (const [i, j] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) maker.near(i, j);
    for (let s = 0; s < LOOP + ROUND; s += 1) {
      expect(Math.abs(onRoute(s + 1, 0).y - onRoute(s, 0).y), `${s}`).toBeLessThan(0.17);
      for (const u of [-HALF - 0.35, -1.5, 0, 1.5, HALF + 0.35]) {
        const { x, y, z } = onRoute(s, u), where = `${s} ${u}: ${x.toFixed(1)}, ${z.toFixed(1)}`;
        expect(TILE_WIDE).toBeGreaterThan(Math.max(Math.abs(x), Math.abs(z)));
        for (const h of [groundHeight(x, z), maker.heightOn(x, z)]) {
          expect(h - y, where).toBeLessThan(0.01);
          expect(h - y, where).toBeGreaterThan(-0.2);
        }
      }
    }
  }, 60_000);

  it('can be walked to the Bullring without sinking into the hills', () => {
    const { nodes } = makeWorld();
    for (const a of nodes) if (a && a.z < -75 && BULL_LANE.nearest(a.x, a.z, 1)) expect(Math.abs(groundHeight(a.x, a.z) - a.y), `${a.x} ${a.z}`).toBeLessThan(0.2);
  });

  it('leaves an alley behind the fence, all the way round, and a wall behind that', () => {
    const ground = new Ground(makeWorld());
    for (let s = LOOP; s < LOOP + ROUND; s += 0.5) {
      const { x, z } = onRoute(s, ALLEY), a = Math.atan2(x - RING.x, z - RING.z) - RING.gate;
      expect(ground.isTaken({ x, z }), `${s}`).toBe(false);
      const wall = onRoute(s, RING.front + 1 - RING.run);
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.5) expect(inBullring(wall.x, wall.z)).toBe(true);
    }
    expect(ALLEY).toBeGreaterThan(FENCE);
    expect(ground.isTaken(inRing(0, 0))).toBe(false);
  });

  it('finds the place on the way again', () => {
    for (const [s, u] of [[30, 2], [200, -2.5], [400, 1], [RING_GATE, 2], [LOOP + 20, -2], [LOOP + ROUND * 2 + 9, 2]]) {
      const { x, z } = onRoute(s, u), at = routeAt(x, z, 14, s + 4)!;
      expect(at.s).toBeCloseTo(s, 0);
      expect(at.u).toBeCloseTo(u, 1);
    }
  });

  it('never jumps', () => {
    expect(herdAt(planRun(3), when(planRun(3), RING_GATE)).s).toBeCloseTo(RING_GATE, 1);
    for (let s = 0; s < LOOP + ROUND; s += 0.5) {
      const a = onRoute(s, 0), b = onRoute(s + 0.5, 0);
      expect(Math.hypot(a.x - b.x, a.z - b.z), `${s}`).toBeLessThan(0.7);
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
  it.each([[4, 1], [60, 2], [600, 3]])('with %i players ends in the ring with one of them left, and everybody gets home', (players, seed) => {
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
    if (players > 20) {
      for (const way of ['tossed', 'fell', 'dived']) expect(ways, way).toContain(way);
      // Only a few get away upwards: none of 60 in one run of ten.
      expect(ways.has('climbed') || ways.has('fence')).toBe(true);
    }
    // The winner ends up on the sand of the ring, side by side with a bull.
    const [winner] = places[0];
    sim.tick(8);
    const { legs, charges } = game.facts(), at = routeAt(winner.x, winner.z, 14, herdAt(legs, sim.time).s)!;
    expect(at.s).toBeGreaterThan(LOOP - 9);
    expect(Math.hypot(winner.x - RING.x, winner.z - RING.z)).toBeLessThan(RING.fence);
    const after = charges.find((c) => c.stays)!;
    const bull = bullAt(legs, charges, after.bull, sim.time);
    expect(Math.abs(at.s - bull.s)).toBeLessThan(1.2);
    expect(Math.abs(at.u - bull.u)).toBeGreaterThan(1.1);
    expect(Math.abs(at.u - bull.u)).toBeLessThan(2.4);
    sim.tick(60);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
  }, 60_000);
});
