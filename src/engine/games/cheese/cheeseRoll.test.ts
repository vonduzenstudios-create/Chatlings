import { describe, expect, it } from 'vitest';
import { HILL, hillAt, onHill } from '../../sim/cheeseHill';
import { groundHeight } from '../../sim/land';
import { Sim } from '../../sim/sim';
import { LET_GO, type CheeseFacts, type CheeseRoll } from './cheeseRoll';
import { leap, wheelAt } from './wheel';

/** Everybody types !cheese, and the game begins. */
function race(players: number, seed = 1) {
  const sim = new Sim({ seed, residents: 10 });
  const say = (command: 'birth' | 'cheese') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('cheese', sim.time + 1);
  sim.tick(2);
  say('cheese');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as CheeseRoll, began: sim.time };
}

describe('Cheese Hill', () => {
  it('is where the ground is, and knows every place on it', () => {
    for (let s = -HILL.back; s <= HILL.end; s += 7) for (const u of [-HILL.half, -4, 0, 9]) {
      const p = onHill(s, u), back = hillAt(p.x, p.z)!;
      expect(Math.abs(groundHeight(p.x, p.z) - p.y), `${s} ${u}`).toBeLessThan(0.3);
      expect(Math.abs(back.s - s) + Math.abs(back.u - u), `${s} ${u}`).toBeLessThan(1);
    }
    expect(hillAt(0, 0)).toBeNull();
  });
});

describe('the cheese roll', () => {
  it.each([[4, 1], [60, 2], [400, 3]])('with %i players ends with somebody on the cheese and everybody ranked', (players, seed) => {
    const { sim, game, began } = race(players, seed);
    const everybody = game.runners.length;
    expect(everybody).toBeGreaterThanOrEqual(14);
    let before = { s: 0, u: 0 }, at = sim.time, ledges = 0, last = '';
    while (!game.result) {
      sim.tick(0.1);
      // The cheese never jumps from one place to another, also on a page that hears about it as JSON.
      const { legs } = JSON.parse(JSON.stringify(game.facts())) as CheeseFacts, wheel = wheelAt(legs, sim.time);
      expect(Math.hypot(wheel.s - before.s, wheel.u - before.u), `at ${sim.time - began}`).toBeLessThan(14 * (sim.time - at) + 0.6);
      [before, at] = [wheel, sim.time];
      if (wheel.kind === 'spin' && last !== 'spin') ledges++;
      last = wheel.kind;
      expect(sim.time - began).toBeLessThan(110);
    }
    expect(ledges).toBe(2);
    expect(sim.time - began).toBeGreaterThan(LET_GO + 35);
    const { places } = game.result;
    expect(places).toHaveLength(everybody);
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(game.leadChanges).toBeGreaterThan(0);
    const [winner] = places[0];
    // The cheese may still be rolling when the result stands, and the winner runs after it.
    sim.tick(8);
    const flat = wheelAt(game.facts().legs, sim.time), there = hillAt(winner.x, winner.z)!;
    expect(flat.kind).toBe('flat');
    expect(Math.hypot(there.s - flat.s, there.u - flat.u)).toBeLessThan(0.3);
    expect(winner.y - there.y).toBeCloseTo(1, 1);
    sim.tick(15);
    expect(sim.characters.every((c) => c.game === null && groundHeight(c.x, c.z) < 30)).toBe(true);
  });

  it('lets the cheese leap over the humps and land again', () => {
    for (const h of HILL.humps) {
      expect(leap(h)).toBe(0);
      expect(leap(h + 4.5)).toBeGreaterThan(1.5);
      expect(leap(h + 14)).toBe(0);
    }
  });
});
