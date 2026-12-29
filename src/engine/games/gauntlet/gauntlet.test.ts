import { describe, expect, it } from 'vitest';
import { Sim } from '../../sim/sim';
import { BALL, ballAt, clockAt, DECK, FINISH, floorAt, gapAt, HALF, inWorld, LANE, laneAt, LANES, malletAt, MALLETS, nearestLane, onCourse, openFor, slopeY, STRETCHES, TOP } from './course';
import { GO, type Gauntlet } from './gauntlet';

/** Everybody types !gauntlet, and it begins. */
function gauntlet(players: number, seed = 1) {
  const sim = new Sim({ seed, residents: 10 });
  const say = (command: 'birth' | 'gauntlet') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('gauntlet', sim.time + 1);
  sim.tick(2);
  say('gauntlet');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as Gauntlet, began: sim.time };
}

describe('the course at Wallop Bay', () => {
  it('has floor where there should be, and water beside it', () => {
    for (let lane = 0; lane < LANES; lane++) for (const s of [2, 30, 45]) {
      expect(nearestLane(laneAt(lane))).toBe(lane);
      expect(floorAt(s, laneAt(lane))).not.toBeNull();
      expect(floorAt(s, gapAt(lane))).toBeNull();
    }
    for (const { to, rest } of STRETCHES) expect(floorAt((to + rest) / 2, gapAt(3))).not.toBeNull();
    expect(slopeY(FINISH)).toBe(TOP);
    const { x, z } = inWorld(40, -7);
    expect(onCourse(x, z)).toEqual({ s: 40, u: -7 });
  });

  it('opens lanes in its middle, more of them for a bigger crowd', () => {
    for (const [players, lanes] of [[14, 3], [100, 5], [1000, 7]]) {
      const open = openFor(players);
      expect(open.lanes).toBe(lanes);
      expect(laneAt(open.first)).toBeCloseTo(-laneAt(open.last));
    }
  });

  it('starts its mallets gently, and swings them right across the lane', () => {
    let widest = 0, last = malletAt(0, 2, clockAt(0)).off;
    expect(last).toBeCloseTo(0);
    for (let t = 0; t < 20; t += 0.05) {
      const { off } = malletAt(0, 2, clockAt(t));
      expect(Math.abs(off - last)).toBeLessThan(0.3);
      widest = Math.max(widest, Math.abs(off));
      last = off;
    }
    expect(widest).toBeGreaterThan(LANE);
    expect(MALLETS.pivot - MALLETS.handle - MALLETS.round).toBeGreaterThan(DECK);
  });

  it('rolls beach balls down into the sea between two lanes', () => {
    const ball = { id: 1, at: 10, gap: 3, bend: 3 };
    expect(ballAt(ball, 9.9)).toBeNull();
    let wet = false;
    for (let t = 10; t < 60; t += 0.1) {
      const at = ballAt(ball, t);
      if (!at) continue;
      if (at.s < BALL.over) expect(at.u).toBeCloseTo(gapAt(3), 5);
      wet ||= at.wet;
    }
    expect(wet).toBe(true);
    expect(ballAt(ball, 60)).toBeNull();
  });
});

describe('the gauntlet', () => {
  it.each([[4, 1], [60, 2], [400, 3]])('with %i players ends at the bell, with everybody ranked and home again', (players, seed) => {
    const { sim, game, began } = gauntlet(players, seed);
    // Latecomers are let in during the first seconds.
    sim.tick(6);
    const everybody = game.racers.length;
    expect(everybody).toBeGreaterThanOrEqual(14);
    const kinds = new Set<string>();
    while (!game.result) {
      sim.tick(0.1);
      for (const { kind } of game.spots) kinds.add(kind);
      expect(sim.time - began).toBeLessThan(215);
      for (const r of game.racers) {
        expect(Number.isFinite(r.s + r.u + r.y) && Math.abs(r.u) < HALF + 3 && r.s > -17 && r.s < 110, `${r.c.name} at ${r.s} ${r.u}, ${r.task}`).toBe(true);
        // Nobody walks on water.
        if (r.task === 'run' && r.air === 0 && r.stage !== 1) expect(floorAt(r.s, r.u), `${r.c.name} at ${r.s} ${r.u}`).not.toBeNull();
      }
    }
    expect(sim.time - began).toBeGreaterThan(GO + 40);
    const { places } = game.result;
    expect(places).toHaveLength(everybody);
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(game.leadChanges).toBeGreaterThan(2);
    for (const how of ['mallet', 'fish', 'bridge', 'bouncer', 'butter', 'ball']) expect(game.spills[how], how).toBeGreaterThan(0);
    for (const kind of ['rash', 'flying', 'flip', 'slope', 'top', 'bell']) expect(kinds, kind).toContain(kind);
    // The first one is at the bell, and stays there to be looked at.
    const [winner] = places[0];
    expect(game.racers.find((r) => r.c === winner)!.place).toBe(1);
    sim.tick(3);
    expect(Math.abs(onCourse(winner.x, winner.z).u)).toBeLessThan(0.1);
    expect(winner.y).toBeCloseTo(TOP);
    sim.tick(100);
    expect(sim.characters.every((c) => c.game === null && floorAt(onCourse(c.x, c.z).s, onCourse(c.x, c.z).u) === null)).toBe(true);
  }, 40_000);

  it('lets those walk who have the time, and hears about falls', () => {
    const sim = new Sim({ seed: 5, residents: 10 });
    const say = (command: 'birth' | 'gauntlet') => { for (let i = 0; i < 20; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
    say('birth');
    sim.tick(2);
    sim.schedule.bringForward('gauntlet', sim.time + 1);
    sim.tick(3);
    say('gauntlet');
    // Out along the coast road, not over the water.
    let onRoad = 0;
    while (sim.games.stage !== 'playing') {
      sim.tick(0.5);
      onRoad = Math.max(onRoad, sim.characters.filter((c) => c.x < -90 && c.x > -170 && c.z > 30 && c.z < 50).length);
    }
    expect(onRoad).toBeGreaterThan(5);
    const game = sim.games.game as Gauntlet;
    expect(game.racers.filter((r) => r.p.task === 'playing').length).toBeGreaterThan(10);
    expect(JSON.parse(JSON.stringify(game.facts()))).toEqual(game.facts());
  });
});
