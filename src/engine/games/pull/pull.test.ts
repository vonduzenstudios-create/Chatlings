import { describe, expect, it } from 'vitest';
import { groundHeight } from '../../sim/land';
import { Sim } from '../../sim/sim';
import { WON_FOR } from '../runner';
import { inWorld, lineup, onField, out } from './field';
import type { TugOfWar } from './pull';

/** Everybody types !pull, and it begins. */
function open(players: number, seed: number) {
  const sim = new Sim({ residents: 20, seed });
  const say = (command: 'birth' | 'pull') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('pull', sim.time + 1);
  sim.tick(2);
  say('pull');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as TugOfWar, began: sim.time };
}

describe('the line-up', () => {
  it.each([7, 60, 500, 5000])('has a place for each of %i people a side, on level ground', (most) => {
    const plan = lineup(most), seen = new Set<string>();
    for (let i = 0; i < most; i++) {
      const { along, across } = plan.slot(i);
      seen.add(`${along.toFixed(4)} ${across.toFixed(4)}`);
      expect(along).toBeGreaterThan(plan.mud.half);
      // Even the winners' last row stays on the grass.
      expect(along + plan.need + plan.haul).toBeLessThan(43);
      expect(Math.abs(across)).toBeLessThan(plan.mud.wide);
    }
    expect(seen.size).toBe(most);
    expect(plan.mud.wide).toBeLessThan(19.5);
  });
  it('lies on level grass', () => {
    for (let a = -42; a <= 42; a += 4) for (let b = -18; b <= 18; b += 4) {
      const { x, z } = inWorld(a, b);
      expect(Math.abs(groundHeight(x, z) + 0.05), `${a} ${b}`).toBeLessThan(0.35);
    }
  });
});

describe('the tug of war', () => {
  it.each([[0, 1], [9, 2], [60, 3], [500, 4]])('with %i players goes to two wins, and everybody is ranked and goes home', (players, seed) => {
    const { sim, game, began } = open(players, seed);
    expect(Math.abs(game.sides[0].length - game.sides[1].length)).toBeLessThan(2);
    // One who was a little late makes up the numbers.
    sim.hear({ userId: 'late', name: 'Late', color: null, command: 'birth' });
    sim.hear({ userId: 'late', name: 'Late', color: null, command: 'pull' });
    const parts = new Set<string>(), kinds = new Set<string>();
    while (!game.result) {
      sim.tick(0.1);
      parts.add(`${game.part} ${game.round}`);
      for (const { kind } of game.spots) kinds.add(kind);
      if (game.part === 'ready') for (const m of game.all) {
        const at = onField(m.c.x, m.c.z);
        expect(Math.hypot(at.along - out(m.side) * m.along, at.across - m.across), `${m.mode} ${m.p.task}`).toBeLessThan(0.3);
      }
      expect(sim.time - began).toBeLessThan(230);
    }
    expect(sim.time - began).toBeGreaterThan(75);
    expect(Math.abs(game.sides[0].length - game.sides[1].length)).toBeLessThan(2);
    for (const kind of ['topple', 'strong', 'front', 'puller', 'mud']) if (players || kind !== 'puller') expect(kinds, kind).toContain(kind);
    const everybody = game.all.length, { places } = game.result, winner = game.all.find((m) => m.c === places[0][0])!;
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(game.wins[winner.side]).toBe(2);
    const half = game.sides[winner.side].length;
    // The whole side shares first place.
    expect(new Set(places[0])).toEqual(new Set(game.sides[winner.side].map((m) => m.c)));
    expect(sim.results).toMatchObject({ team: { name: game.result.team, people: half }, medals: [] });
    expect(JSON.stringify(game.facts()).length).toBeLessThan(1000);
    sim.tick(8);
    expect(winner.c.game!.pose).toBe('cheer');
    expect(sim.characters.filter((c) => c.stained).length).toBeGreaterThan(half * 0.8);
    sim.tick(WON_FOR + 4);
    expect(sim.characters.every((c) => c.game === null && c.y > -0.6)).toBe(true);
    sim.tick(210);
    // Hundreds leave by one path, so it takes a while. Whoever is still there stopped for a fight or a chat.
    expect(sim.characters.filter((c) => { const at = onField(c.x, c.z); return Math.abs(at.along) < 43 && Math.abs(at.across) < 15 && !c.brawl && !c.social; }).map((c) => `${c.name} ${c.activity} ${c.phase} ${c.moving} ${c.x} ${c.z}`)).toEqual([]);
  }, 60_000);
});
