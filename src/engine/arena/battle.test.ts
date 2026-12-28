import { describe, expect, it } from 'vitest';
import type { CommandName, GameEvent } from '../../shared';
import { LocalFeed } from '../feed';
import { EVENT_TIMING, EVENTS } from '../sim/events';
import { Sim } from '../sim/sim';
import { ISLAND, shoreAt } from './island';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command });
const OPENS = EVENT_TIMING.first - EVENT_TIMING.arenaGathers;

/** Runs the first battle from sign-up to the end. `watch` is called for every step of it. */
function battle(sim: Sim, watch: () => void = () => {}) {
  sim.tick(EVENT_TIMING.first + 0.1 - sim.time);
  for (let i = 0; sim.arena.phase !== 'closed'; i++) {
    expect(i, 'the battle never ends').toBeLessThan(6000);
    sim.tick(0.1);
    watch();
  }
}

describe('the arena', () => {
  it.each([1, 2, 3])('goes on until one is left, then everyone is back in town (seed %i)', (seed) => {
    const sim = new Sim({ seed });
    for (let i = 0; i < 12; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'arena'); }
    const events: GameEvent[] = [];
    sim.onEvent((e) => events.push(e));
    let left = Infinity;
    battle(sim, () => {
      const { arena } = sim;
      if (arena.phase !== 'fight') return;
      expect(arena.left).toBeLessThanOrEqual(left);
      left = arena.left;
      for (const c of sim.characters) if (c.arena?.stage === 'fighting') {
        const dx = c.x - ISLAND.x, dz = c.z - ISLAND.z;
        expect(Math.hypot(dx, dz)).toBeLessThan(shoreAt(Math.atan2(dx, dz)));
      }
    });
    expect(sim.arena.left).toBe(1);
    expect(sim.arena.entered).toBeGreaterThanOrEqual(16);
    const end = events.filter((e) => e.kind === 'event-end');
    expect(end).toHaveLength(1);
    expect(end[0].who[0].name).toBe(sim.arena.winner);
    const winner = sim.characters.find((c) => c.name === sim.arena.winner)!;
    expect(winner.bestArenaFinish).toBe(1);
    // The best prizes go to the winner.
    expect(events.some((e) => e.kind === 'loot' && e.who[0].id === winner.id && / (Epic|Legendary) /.test(e.text))).toBe(true);
    sim.tick(6);
    for (const c of sim.characters) {
      expect(c.arena).toBeNull();
      expect(c.z).toBeLessThan(120);
    }
  });

  it('costs a loser nothing', () => {
    const sim = new Sim({ seed: 4 });
    const c = say(sim, 'Dan', 'birth')!;
    say(sim, 'Dan', 'fish');
    say(sim, 'Dan', 'arena');
    sim.tick(EVENT_TIMING.first - 1);
    const before = { skills: { ...c.skills }, gear: { ...c.gear }, owned: new Set(c.owned), coins: c.coins };
    battle(sim);
    sim.tick(6);
    for (const [skill, n] of Object.entries(before.skills)) expect(c.skills[skill as keyof typeof c.skills]).toBeGreaterThanOrEqual(n);
    expect(c.skills.Toughness).toBeGreaterThan(before.skills.Toughness ?? 0);
    expect([...before.owned].every((id) => c.owned.has(id))).toBe(true);
    expect(c.coins).toBeGreaterThanOrEqual(before.coins);
    // Back to what they were told to do.
    expect(c.activity).toBe('fish');
    expect(sim.profile(c.id)!.bestArenaFinish).toBe(c.bestArenaFinish);
    expect(c.bestArenaFinish).toBeGreaterThanOrEqual(1);
  });

  it('counts everyone who enters once, and lists the latest', () => {
    const sim = new Sim({ residents: 0 });
    const feed = new LocalFeed(sim);
    for (const name of ['Ann', 'Bo', 'Cy']) say(sim, name, 'birth');
    // Too early: they are signed up as soon as it opens.
    say(sim, 'Ann', 'arena');
    sim.tick(OPENS + 1);
    expect(feed.status().upcoming[0].joined).toBe(1);
    say(sim, 'Bo', 'arena');
    say(sim, 'Bo', 'arena');
    expect(feed.status().upcoming[0].joined).toBe(2);
    expect(feed.status().entrants.map((e) => e.name)).toEqual(['Bo', 'Ann']);
    sim.tick(EVENT_TIMING.arenaGathers);
    expect(feed.status().arena).toMatchObject({ phase: 'lift-off', entered: 2 });
    // Too late for this one.
    say(sim, 'Cy', 'arena');
    say(sim, 'Bo', 'arena');
    expect(sim.characters[2].arena).toBeNull();
    battle(sim);
    // Long enough for the next battle to be over, however slow the two of them are.
    // They have to say something in the meantime, or they would all be asleep by then.
    sim.tick(EVENT_TIMING.every * 3);
    for (const name of ['Ann', 'Bo', 'Cy']) say(sim, name, null);
    sim.tick(EVENT_TIMING.every * (EVENTS.length - 3) + 90);
    expect(sim.characters[2].bestArenaFinish).not.toBeNull();
  });

  it('is called off when nobody can fight, and the next event still comes', () => {
    const sim = new Sim({ residents: 0 });
    say(sim, 'Ann', 'birth');
    say(sim, 'Ann', 'arena');
    sim.tick(EVENT_TIMING.first + 5);
    expect(sim.arena.phase).toBe('closed');
    expect(sim.schedule.open).toBeNull();
    sim.tick(EVENT_TIMING.every);
    expect(sim.schedule.live?.def.id).toBe('derby');
  });

  it('keeps up with a big crowd, and still ends', () => {
    const sim = new Sim();
    for (let i = 0; i < 2000; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'arena'); }
    sim.tick(EVENT_TIMING.first + 0.1);
    const from = sim.time, start = performance.now();
    battle(sim);
    expect((performance.now() - start) / (sim.time - from)).toBeLessThan(150); // ms of work per second of town time
    expect(sim.arena.entered).toBeGreaterThanOrEqual(2000);
    expect(sim.time - from).toBeLessThan(EVENT_TIMING.every - EVENT_TIMING.gathers);
  }, 60_000);
});
