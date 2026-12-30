import { describe, expect, it } from 'vitest';
import { Sim } from '../../sim/sim';
import { FINALISTS, outOf, POOL, STAIRS } from '../../skate/pool';
import { WON_FOR } from '../runner';
import type { Skate } from './skate';

/** Everybody types !shred, and it begins. */
function open(players: number, seed: number) {
  const sim = new Sim({ residents: 24, seed });
  const say = (command: 'birth' | 'shred') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('skate', sim.time + 1);
  sim.tick(2);
  say('shred');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as Skate, began: sim.time };
}

describe('the big shred', () => {
  it.each([[0, 1], [12, 2], [150, 3], [1000, 4]])('with %i players goes from the rim to the last jump, and everybody is ranked and goes home', (players, seed) => {
    const { sim, game, began } = open(players, seed);
    // One who was a little late still gets to skate.
    sim.hear({ userId: 'late', name: 'Late', color: null, command: 'birth' });
    sim.hear({ userId: 'late', name: 'Late', color: null, command: 'shred' });
    const parts = new Set<string>(), kinds = new Set<string>();
    let left = Infinity;
    while (!game.result) {
      sim.tick(0.1);
      parts.add(game.part.split('-')[0]);
      for (const { kind } of game.spots) kinds.add(kind);
      if (!game.final.length && game.part !== 'wake' && game.part !== 'ready' && game.part !== 'drop') { expect(game.left).toBeLessThanOrEqual(left); left = game.left; }
      for (const r of game.riders) if (r.task === 'ride' && r.p.task === 'playing') expect(outOf(r.c.x, r.c.z)).toBeLessThan(POOL.r);
      // From the foam they walk over the ground to the stairs, not through the air.
      for (const { c, task } of game.riders) if (task === 'walk' && c.x > POOL.x + STAIRS.half) expect(outOf(c.x, c.z) < POOL.deck ? POOL.rim - c.y : c.y).toBeLessThan(1);
      expect(sim.time - began).toBeLessThan(200);
    }
    expect(sim.time - began).toBeGreaterThan(120);
    expect([...parts].sort()).toEqual(['air', 'drop', 'flood', 'land', 'last', 'lift', 'ready', 'score', 'session', 'slippery', 'tap', 'wake']);
    for (const kind of ['fall', 'skater', 'cling', 'spat']) expect(kinds, kind).toContain(kind);
    expect(game.jumps).toHaveLength(FINALISTS);
    // No two of them get the same points, and the best comes first.
    const totals = game.jumps.map((j) => j.total), { places } = game.result, everybody = game.riders.length;
    expect(new Set(totals).size).toBe(totals.length);
    expect(game.jumps.find((j) => j.id === places[0][0].id)!.total).toBe(Math.max(...totals));
    for (const { marks } of game.jumps) for (const m of marks) { expect(m).toBeGreaterThanOrEqual(0); expect(m).toBeLessThanOrEqual(10); expect(m * 2).toBe(Math.round(m * 2)); }
    expect(everybody).toBeGreaterThanOrEqual(Math.max(16, players + 1));
    expect(places).toHaveLength(everybody);
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(JSON.stringify(game.facts()).length).toBeLessThan(1600);
    const winner = places[0][0];
    sim.tick(6);
    expect(winner.game!.pose).toBe('cheer');
    sim.tick(WON_FOR + 4);
    expect(sim.characters.every((c) => c.game?.task !== 'playing')).toBe(true);
    sim.tick(240);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
    // Nobody is left behind in the pool, except to skate.
    expect(sim.characters.filter((c) => !c.skating && !c.inside && outOf(c.x, c.z) < POOL.r).length).toBe(0);
  }, 60_000);

  it('has the pool to itself, and is what !skate means while it takes entries', () => {
    const sim = new Sim({ residents: 24, seed: 9 }), say = (command: 'birth' | 'skate', i: number) => sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command })!;
    const early = [0, 1, 2].map((i) => (say('birth', i), say('skate', i)));
    while (!early.some((c) => c.skating?.stage === 'skate')) sim.tick(0.5);
    while (sim.schedule.open) sim.tick(1);
    early.forEach((_, i) => say('skate', i));
    sim.tick(30);
    sim.schedule.bringForward('skate', sim.time + 1);
    sim.tick(2);
    say('birth', 7);
    expect(say('skate', 7).game).not.toBeNull();
    while (sim.games.stage !== 'playing') sim.tick(0.5);
    expect(early.every((c) => !c.skating)).toBe(true);
    say('birth', 8);
    expect(sim.characters.filter((c) => c.skating)).toHaveLength(0);
  }, 30_000);
});
