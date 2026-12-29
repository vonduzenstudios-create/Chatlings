import { describe, expect, it } from 'vitest';
import { PIER, SHORE_Z } from '../../sim/world';
import { Sim } from '../../sim/sim';
import { WON_FOR } from '../runner';
import { edgeOf, floesFor, ICE_TOP, iceField } from './field';
import type { ThinIce } from './ice';

describe('the frozen bay', () => {
  it.each([2, 40, 1000, 10000])('has room for %i people between the beach, the pier and the arena', (players) => {
    const field = iceField(7, players);
    expect(field.count).toBeGreaterThan(floesFor(players) * 0.75);
    for (const f of field.floes) {
      for (const c of f.corners) {
        expect(f.x + c.x).toBeLessThan(PIER.x - 14);
        expect(f.z + c.z).toBeGreaterThan(SHORE_Z);
        expect(f.z + c.z).toBeLessThan(180);
      }
      if (f.shelf) continue;
      expect(f.room).toBeGreaterThan(0.6);
      // Everybody can get away from everywhere, and back.
      expect(f.links.length).toBeGreaterThan(0);
      for (const l of f.links) expect(field.floes[l].links).toContain(f.i);
      expect(field.at(f.x, f.z)).toBe(f);
      const e = edgeOf(f, f.x + 5, f.z);
      expect(Math.hypot(e.x + e.outX - f.x, e.z + e.outZ - f.z)).toBeGreaterThan(Math.hypot(e.x - f.x, e.z - f.z));
    }
  });
});

function open(players: number, seed: number) {
  const sim = new Sim({ residents: 12, seed });
  const say = (i: number, command: 'birth' | 'ice') => sim.hear({ userId: `v${i}`, name: `Viewer${i}`, color: null, command });
  for (let i = 0; i < players; i++) say(i, 'birth');
  sim.tick(2);
  sim.schedule.bringForward('ice', sim.time + 1);
  sim.tick(2);
  for (let i = 0; i < players; i++) say(i, 'ice');
  while (sim.games.stage !== 'playing') sim.tick(0.1);
  return { sim, game: sim.games.game as ThinIce };
}

describe('thin ice', () => {
  it.each([[0, 1], [0, 2], [30, 3], [300, 4]])('with %i players ends on time, with everybody ranked and one of them dry', (players, seed) => {
    const { sim, game } = open(players, seed);
    const from = sim.time;
    const went = new Set<number>();
    let left = game.left;
    while (!game.result && sim.time - from < 300) {
      sim.tick(0.1);
      expect(game.left).toBeLessThanOrEqual(sim.time - from < 6 ? Infinity : left);
      left = game.left;
      for (const c of sim.characters) if (c.game?.pose === 'swim') went.add(c.id);
    }
    expect(sim.time - from).toBeGreaterThan(75);
    expect(sim.time - from).toBeLessThan(230);
    const { places } = game.result!, ids = places.map(([c]) => c.id);
    expect(ids).toHaveLength(sim.games.entered);
    expect(new Set(ids).size).toBe(ids.length);
    expect(went.has(ids[0])).toBe(false);
    expect(went.size).toBe(ids.length - 1);
    // The winner has ice under their feet for the cheering.
    sim.tick(8);
    const winner = sim.characters[ids[0]];
    expect(winner.game!.pose).toBe('cheer');
    expect(winner.y).toBeCloseTo(ICE_TOP);
    expect(JSON.stringify(game.facts()).length).toBeLessThan(4000);
    sim.tick(WON_FOR + 4);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
    // Nobody was left in the water. The rides on the pier stand in the sea.
    expect(sim.characters.every((c) => c.voyage || c.activity === 'ride' || c.z < SHORE_Z + 25 && c.y > -1.4)).toBe(true);
  });

  it('is all over the ice before the way back breaks up', () => {
    const { sim, game } = open(120, 5);
    while (game.part !== 'shelf') sim.tick(0.1);
    for (const c of sim.characters) if (c.game) expect(game.field.at(c.x, c.z)?.shelf).toBe(false);
  });
});
