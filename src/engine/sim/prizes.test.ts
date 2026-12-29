import { describe, expect, it } from 'vitest';
import { GRADES, ITEMS, PACE, type CommandName, type GameEvent } from '../../shared';
import { LocalFeed } from '../feed';
import { EVENT_TIMING } from './events';
import { bracketAt, bracketsFor, ordinal, poolOf } from './prizes';
import { Sim } from './sim';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;
const sizes = (n: number) => bracketsFor(n).map((b) => b.to - b.from + 1);

describe('the prize brackets', () => {
  it('go by percentages after the medals, and have somebody in each when few take part', () => {
    expect(sizes(10)).toEqual([1, 1, 1, 1, 1, 5]);
    expect(sizes(100)).toEqual([1, 1, 1, 5, 5, 87]);
    expect(sizes(1000)).toEqual([1, 1, 1, 50, 50, 897]);
    expect(sizes(2)).toEqual([1, 1]);
    expect(bracketsFor(10).map((b) => b.label)).toEqual(['gold', 'silver', 'bronze', '4th place', '5th place', 'Everyone else']);
    expect(bracketsFor(1000)[3].label).toBe('Top 5%');
  });

  it('cover every place once, pay less further down and share out the whole pool', () => {
    for (const n of [1, 2, 3, 4, 5, 7, 10, 23, 24, 50, 101, 1000, 10_000]) {
      const all = bracketsFor(n);
      let next = 1, before = Infinity, paid = 0;
      for (const b of all) {
        expect(b.from).toBe(next);
        expect(b.coins).toBeLessThan(before);
        next = b.to + 1;
        before = b.coins;
        paid += (b.to - b.from + 1) * b.coins;
      }
      expect(next).toBe(n + 1);
      if (n >= 3) expect(Math.abs(paid - poolOf(n))).toBeLessThanOrEqual(2);
      else expect(paid).toBeLessThanOrEqual(poolOf(n));
    }
  });

  it('give no place to people without a score', () => {
    const all = bracketsFor(20, { placed: 2 });
    expect(all.map((b) => b.label)).toEqual(['gold', 'silver', 'Everyone else']);
    expect(bracketAt(all, 3).coins).toBe(10);
    expect(bracketsFor(3, { placed: 0 })).toMatchObject([{ from: 1, to: 3, coins: 10, label: 'Everyone' }]);
  });

  it('count in words', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 102, 111, 1003].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '102nd', '111th', '1,003rd']);
  });
});

/** Plays the arena and the fishing derby after it. Says who had how many coins and medals just before the derby was over. */
function derby(players: number) {
  const sim = new Sim({ seed: 2 });
  sim.tick(EVENT_TIMING.first + EVENT_TIMING.every - EVENT_TIMING.gathers + 1);
  for (let i = 0; i < players; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'fish'); }
  sim.tick(EVENT_TIMING.gathers + EVENT_TIMING.lasts - 1.2);
  const { there, joined } = sim.schedule.live!;
  const before = sim.characters.map((c) => ({ coins: c.coins, xp: c.xp, medals: { ...c.medals } }));
  const events: GameEvent[] = [];
  sim.onEvent((e) => events.push(e));
  for (let i = 0; sim.schedule.live; i++) {
    expect(i).toBeLessThan(40);
    sim.tick(0.1);
  }
  return { sim, there, joined, before, events };
}

describe('a contest', () => {
  it.each([0, 300])('pays everyone who was there, and medals the first three (%i players)', (players) => {
    const { sim, there, before, events } = derby(players);
    const results = new LocalFeed(sim).status().results!;
    expect(results.event).toBe('Fishing derby');
    expect(results.medals.map((m) => m.medal)).toEqual(['gold', 'silver', 'bronze']);
    expect(results.medals.length + results.brackets.reduce((sum, b) => sum + b.people, 0)).toBe(there.size);
    for (const id of there) expect(sim.characters[id].coins).toBeGreaterThanOrEqual(before[id].coins + 10);
    for (const id of there) expect(sim.characters[id].xp).toBeGreaterThanOrEqual(before[id].xp + 50 * PACE.experience * (sim.characters[id].userId ? 1 : PACE.residents) - 0.01);
    results.medals.forEach(({ medal, name, coins }, i) => {
      const c = sim.characters.find((x) => x.name === name)!;
      expect(c.medals[medal]).toBe(before[c.id].medals[medal] + 1);
      expect(c.coins).toBeGreaterThanOrEqual(before[c.id].coins + coins);
      expect(ITEMS[c.finds.at(-1)!.item].grade).toBe((['Epic', 'Rare', 'Uncommon'] as const)[i]);
    });
    expect(events.filter((e) => e.kind === 'medal').map((e) => e.text)[0]).toMatch(/^finished 2nd of \d+ in the fishing derby, and got a silver medal and \d+ coins$/);
    if (players) expect(events.filter((e) => e.kind === 'prize').length).toBeGreaterThan(200);
    sim.tick(60);
    expect(new LocalFeed(sim).status().results).toBeNull();
  });

  it('keeps medals in the save', () => {
    const { sim } = derby(0);
    const { name } = sim.results!.medals[0];
    const { key, data } = sim.save(sim.characters.find((c) => c.name === name)!.id);
    const later = new Sim({ seed: 9 });
    later.restore(new Map([[key, JSON.parse(JSON.stringify(data))]]), 1000);
    const c = later.characters.find((x) => x.name === name)!;
    expect(c.medals.gold).toBeGreaterThanOrEqual(1);
    expect(later.profile(c.id)!.medals).toEqual(c.medals);
  });
});

describe('the arena', () => {
  it('pays by place as well', () => {
    const sim = new Sim({ seed: 3 });
    sim.tick(EVENT_TIMING.first + 1);
    const { entered } = sim.arena;
    for (let i = 0; !sim.results; i++) {
      expect(i, 'the battle never ends').toBeLessThan(6000);
      sim.tick(0.1);
    }
    const { event, medals, brackets } = sim.results;
    expect(event).toBe('Arena');
    expect(medals.map((m) => m.medal)).toEqual(['gold', 'silver', 'bronze']);
    expect(medals[0].name).toBe(sim.arena.winner);
    expect(medals.length + brackets.reduce((sum, b) => sum + b.people, 0)).toBe(entered);
    const best = Math.max(...sim.characters.flatMap((c) => (c.name === sim.arena.winner ? c.finds.map((f) => GRADES.indexOf(ITEMS[f.item].grade)) : [])));
    expect(best).toBeGreaterThanOrEqual(GRADES.indexOf('Epic'));
  });
});
