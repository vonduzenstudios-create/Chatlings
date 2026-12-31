import { describe, expect, it } from 'vitest';
import { isOn, PLOTS } from '../../sim/plots';
import { Sim } from '../../sim/sim';
import type { Part } from './chairs';
import { chairsFor, layoutOf, STAGE, type ChairsFacts } from './stage';
import { CASE, HALL, RECORD, STALLS, STEPS_END, TIERS, TIERS_END, wayTo } from './venue';

describe('the chairs', () => {
  it.each([2, 3, 4, 5, 12, 24, 60, 61, 200, 1000, 10_000])('go from %i people to one chair, a few fewer each round', (people) => {
    const plan = chairsFor(people);
    expect(plan.length).toBeLessThanOrEqual(10);
    expect(plan.at(-1)).toBe(1);
    plan.forEach((n, i) => expect(n).toBeLessThan(plan[i - 1] ?? people));
    if (people > 2) expect(plan.at(-2)).toBe(2);
  });

  it.each([[1, 2], [2, 3], [8, 12], [40, 60], [500, 1000]])('all %i of them and all %i people have room on the stage', (chairs, people) => {
    const { seats, files, radius } = layoutOf(chairs, people);
    expect(seats).toHaveLength(chairs);
    expect(files.reduce((n, f) => n + f.people, 0)).toBe(people);
    let nearest = Infinity;
    seats.forEach((a, i) => {
      expect(Math.hypot(a.x, a.z)).toBeLessThan(radius);
      for (const b of seats.slice(i + 1)) nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.z - b.z));
    });
    expect(nearest).toBeGreaterThan(0.75);
  });
});

describe('the stalls', () => {
  it('have a seat of their own for everybody who is out, all of them in the stands', () => {
    expect(STALLS.length).toBeGreaterThan(1000);
    expect(new Set(STALLS.map(({ x, y, z }) => `${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`)).size).toBe(STALLS.length);
    for (const { x, z } of STALLS) {
      const r = Math.hypot(x - HALL.x, z - HALL.z);
      expect(r).toBeGreaterThan(TIERS.r - 0.7);
      expect(r).toBeLessThan(TIERS_END);
    }
  });

  it('are reached up the steps and along the front, never through the case or the record', () => {
    for (const s of STALLS.filter((_, i) => i % 40 === 0)) {
      const way = wayTo(s.x, s.z);
      expect(way[0].y).toBe(0);
      expect(way[0].z - HALL.z).toBeGreaterThan(STEPS_END);
      for (const p of way) expect(Math.hypot(p.x - HALL.x, p.z - HALL.z)).toBeGreaterThan(CASE.half);
    }
    // Those who dance go straight on from the top of the steps, and nobody needs a way who is on the lawn already.
    expect(wayTo(HALL.x, HALL.z)).toHaveLength(2);
    expect(wayTo(HALL.x, HALL.z + STEPS_END + 3)).toHaveLength(0);
  });

  it('are where everybody ends up but the winner', () => {
    const { sim } = play(200, 5);
    // The last one out is still in the air.
    sim.tick(8);
    const winner = sim.characters.filter((c) => c.game && Math.hypot(c.x - STAGE.x, c.z - STAGE.z) < RECORD);
    expect(winner).toHaveLength(1);
    const sat = sim.characters.filter((c) => c.game && c.id !== winner[0].id && Math.hypot(c.x - STAGE.x, c.z - STAGE.z) > TIERS.r - 1 && c.y >= TIERS.y - 0.01);
    expect(sat).toHaveLength(sim.games.entered - 1);
  });
});

/** Plays one game to the end. */
function play(players: number, seed: number) {
  const sim = new Sim({ residents: 20, seed });
  for (const e of sim.schedule.upcoming) e.start += 10_000;
  const say = (command: 'birth' | 'chairs') => { for (let i = 0; i < players; i++) sim.hear({ userId: `u${i}`, name: `P${i}`, color: null, command }); };
  say('birth');
  sim.tick(5);
  sim.schedule.bringForward('chairs', sim.time + 1);
  sim.tick(2);
  say('chairs');
  while (sim.games.stage === 'gathering') sim.tick(0.25);
  const began = sim.time, { game } = sim.games;
  const parts: { part: Part; at: number; facts: ChairsFacts; standing: number }[] = [];
  let part = '';
  while (sim.games.stage === 'playing' && sim.time < began + 400) {
    sim.tick(0.05);
    if (game!.part === part) continue;
    part = game!.part;
    const up = sim.characters.filter((c) => c.game && Math.abs(c.y - STAGE.y) < 0.6 && c.game.pose === 'sit').length;
    parts.push({ part: part as Part, at: game!.partAt, facts: { ...(game!.facts() as ChairsFacts) }, standing: up });
  }
  return { sim, took: sim.time - began, places: game!.result!.places, entered: sim.games.entered, parts };
}

describe.each([[3, 1], [40, 2], [300, 3]])('a game with %i players', (players, seed) => {
  const { sim, took, places, entered, parts } = play(players, seed);

  it('ranks everybody once and takes two to four minutes', () => {
    expect(entered).toBeGreaterThanOrEqual(Math.max(12, players));
    expect(places.map((p) => p.length)).toEqual(Array(entered).fill(1));
    expect(new Set(places.flat()).size).toBe(entered);
    expect(took).toBeGreaterThan(110);
    expect(took).toBeLessThan(240);
  });

  it('says ahead of time when the music stops, and keeps to it', () => {
    const stops = parts.filter((p) => p.part === 'scramble');
    const starts = parts.filter((p) => p.part === 'music');
    expect(stops).toHaveLength(starts.length);
    starts.forEach(({ at, facts }, i) => {
      // On the first tick after it.
      expect(stops[i].at - facts.stopsAt!).toBeGreaterThanOrEqual(0);
      expect(stops[i].at - facts.stopsAt!).toBeLessThan(0.051);
      expect(facts.stopsAt! - at).toBeGreaterThan(4);
      if (facts.hiccup) expect(facts.hiccup[1]).toBeLessThan(facts.stopsAt!);
    });
  });

  it('has somebody on every chair before the trapdoors open', () => {
    for (const { part, facts, standing } of parts) if (part === 'out') expect(standing).toBeGreaterThanOrEqual(facts.chairs);
  });

  it('gives everybody their life back', () => {
    // The bus waits for a moment, and then it is a long way home.
    sim.tick(130);
    expect(sim.games.stage).toBe('closed');
    // Whoever is out there now has gone to the pier or has a pack to deliver.
    expect(sim.characters.filter((c) => isOn(PLOTS.green, c.x, c.z) && !c.voyage && !c.pack && c.activity !== 'ride')).toHaveLength(0);
    expect(sim.characters.filter((c) => c.game)).toHaveLength(0);
    expect(sim.characters.filter((c) => c.y > 12 && Math.hypot(c.x, c.z - STAGE.z) < 30)).toHaveLength(0);
  });
});
