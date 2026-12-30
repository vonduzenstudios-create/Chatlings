import { describe, expect, it } from 'vitest';
import type { CommandName } from '../../shared';
import { Sim } from '../sim/sim';
import { cupReach, ringAt, roundName, roundsFor, type Cup } from './bouts';
import { HEALTH } from './fighter';
import { ISLAND } from './island';

/** Runs a cup from its entries to the end. */
function cup(viewers: number, seed: number, watch: (sim: Sim, cup: Cup) => void) {
  const sim = new Sim({ seed });
  sim.schedule.bringForward('duels', sim.time + 1);
  for (let i = 0; i < viewers; i++) for (const command of ['birth', 'duel'] as CommandName[]) sim.hear({ userId: `u${i}`, name: `v${i}`, color: null, command });
  for (let i = 0; i < 2000 && sim.arena.phase !== 'fight'; i++) sim.tick(0.1);
  expect(sim.arena.def.id).toBe('duels');
  const began = sim.time;
  for (let i = 0; i < 4000 && sim.arena.phase === 'fight'; i++) {
    sim.tick(0.1);
    if (sim.arena.cup) watch(sim, sim.arena.cup);
  }
  expect(sim.arena.phase).toBe('won');
  return { sim, took: sim.time - began };
}
const fighting = (sim: Sim) => sim.characters.flatMap((c) => (c.arena?.stage === 'fighting' ? [c.arena] : []));

describe('a cup of duels', () => {
  it.each([[1, 1], [150, 2]])('halves the crowd every round, down to a final, with %i viewers', (viewers, seed) => {
    const rounds: number[] = [];
    const { sim, took } = cup(viewers, seed, (s, { round, part, partAt, of, rings }) => {
      // They recover before each duel.
      if (part === 'call') expect(fighting(s).every((f) => f.health === HEALTH)).toBe(true);
      // Once everybody has noticed that it is on.
      if (part !== 'fight' || rounds.length === round || s.time < partAt + 0.9) return;
      rounds.push(s.arena.left);
      expect(of).toBe(roundsFor(s.arena.entered));
      // Everybody is there with somebody to fight, with bare hands. With an odd number, one goes on without a duel.
      const all = fighting(s), paired = all.filter((f) => f.foe);
      expect(rings).toBe(Math.ceil(all.length / 2));
      // Whoever has knocked the other one over already lets go of them for a moment.
      expect(all.length - paired.length).toBeLessThanOrEqual((all.length % 2) + all.filter((f) => f.pose === 'floored').length);
      for (const f of paired) {
        if (f.pose !== 'floored') expect(f.foe!.foe).toBe(f);
        expect(Math.hypot(f.c.x - f.foe!.c.x, f.c.z - f.foe!.c.z)).toBeLessThan(5);
        expect(f.weapon).toBeNull();
      }
    });
    for (let i = 1; i < rounds.length; i++) expect(rounds[i]).toBe(Math.ceil(rounds[i - 1] / 2));
    expect(rounds.at(-1)).toBe(2);
    expect(rounds.length).toBe(roundsFor(sim.arena.entered));
    // Short enough to watch, however many there are.
    expect(took).toBeLessThan(viewers > 50 ? 240 : 170);
    expect(sim.characters.find((c) => c.name === sim.arena.winner)!.medals.gold).toBe(1);
  }, 40_000);

  it('has room for every ring on the floor, and keeps them apart', () => {
    for (const rings of [1, 2, 3, 4, 7, 8, 9, 60, 300, 1000]) {
      const all = Array.from({ length: rings }, (_, i) => ringAt(i, rings));
      for (const [i, a] of all.entries()) {
        expect(Math.hypot(a.x, a.z) + a.r).toBeLessThanOrEqual(cupReach(rings) + 1);
        expect(ISLAND.isClear(ISLAND.x + a.x, ISLAND.z + a.z, 1)).toBe(true);
        for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan((a.r + b.r) * 0.94);
      }
    }
  });

  it('calls the last rounds by their names', () => {
    expect([1, 2, 3, 4, 5].map((round) => roundName({ round, of: 5 }))).toEqual(['Round 1', 'Round 2', 'Quarterfinals', 'Semifinals', 'The final']);
    expect([1, 2, 3, 16, 17, 1000].map(roundsFor)).toEqual([1, 1, 2, 4, 5, 10]);
  });
});
