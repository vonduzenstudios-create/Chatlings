import { describe, expect, it } from 'vitest';
import { Sim } from '../../sim/sim';
import { WON_FOR } from '../runner';
import { TomatoFight } from './tomato';
import { ARRIVES, FOUNT, fromMiddle, giantAt, GIANT, lorryAt, makeGiant, washedTo, WASHES, YARD, type TomatoFacts } from './yard';

describe('the lorries and the giant tomato', () => {
  it('come and go without jumps', () => {
    for (const side of [-1, 1] as const) {
      let before = lorryAt({ side, at: 0, load: 'tomatoes' }, -ARRIVES)!;
      for (let t = -ARRIVES + 0.05; t < 12; t += 0.05) {
        const now = lorryAt({ side, at: 0, load: 'tomatoes' }, t);
        if (!now) break;
        expect(Math.hypot(now.x - before.x, now.z - before.z)).toBeLessThan(1);
        before = now;
      }
      // Far down the street by then.
      expect(Math.abs(before.x)).toBeGreaterThan(35);
    }
    for (const side of [-1, 1] as const) for (const way of [-1, 1] as const) {
      const g = makeGiant(side, way, 0);
      let before = giantAt(g, 0)!;
      for (let t = 0.05; t < g.burstsAt; t += 0.05) {
        const now = giantAt(g, t)!;
        expect(Math.hypot(now.x - before.x, now.z - before.z)).toBeLessThan(0.7);
        before = now;
      }
      expect(before.z).toBeGreaterThan(YARD.z + GIANT.ring - 0.5);
    }
  });
});

function open(players: number, seed: number) {
  const sim = new Sim({ residents: 16, seed });
  const say = (i: number, command: 'birth' | 'tomato') => sim.hear({ userId: `v${i}`, name: `Viewer${i}`, color: null, command });
  for (let i = 0; i < players; i++) say(i, 'birth');
  sim.tick(2);
  sim.schedule.bringForward('tomato', sim.time + 1);
  sim.tick(2);
  for (let i = 0; i < players; i++) say(i, 'tomato');
  while (sim.games.stage !== 'playing') sim.tick(0.1);
  return { sim, game: sim.games.game as TomatoFight };
}

describe('the tomato fight', () => {
  it.each([[0, 1], [0, 2], [30, 3], [300, 4]])('with %i players ends on time, with everybody ranked and the winner still in it', (players, seed) => {
    const { sim, game } = open(players, seed);
    const from = sim.time, parts = new Set<string>();
    while (!game.result && sim.time - from < 300) {
      sim.tick(0.1);
      parts.add(game.part);
      for (const c of sim.characters) {
        if (c.game?.task !== 'playing') continue;
        expect(game.splatsOn(c.id)).toBeGreaterThanOrEqual(0);
        // Whoever is in the fountain is on its wall, in its water, or on the way in or out.
        if (fromMiddle(c) < FOUNT.step - 0.1) expect(['leap', 'scrub', 'floored', 'slump', 'lob']).toContain(c.game.pose);
      }
    }
    expect(sim.time - from).toBeGreaterThan(85);
    expect(sim.time - from).toBeLessThan(240);
    expect([...parts]).toEqual(expect.arrayContaining(['grab', 'fight', 'empty', 'refill', 'giant', 'duel']));
    const { places } = game.result!, ids = places.map(([c]) => c.id);
    expect(ids).toHaveLength(sim.games.entered);
    expect(new Set(ids).size).toBe(ids.length);
    expect(JSON.stringify(game.facts()).length).toBeLessThan(1500);
    sim.tick(3);
    expect(sim.characters[ids[0]].game!.pose).toBe('cheer');
    // The fountain gets everybody clean again.
    const { washAt } = game.facts() as TomatoFacts;
    sim.tick(washAt! + WASHES.after + WASHES.takes + 0.5 - sim.time);
    expect(washedTo(sim.time - washAt!)).toBe(WASHES.reach);
    expect(sim.characters.every((c) => !c.game?.stain)).toBe(true);
    sim.tick(WON_FOR + 4);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
    // Nobody was left in the water. The town sits on the step again.
    expect(sim.characters.every((c) => c.voyage || fromMiddle(c) > FOUNT.step + 0.2)).toBe(true);
  });
});
