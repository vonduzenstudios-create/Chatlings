import { describe, expect, it } from 'vitest';
import { bendAt, footAt, onArch, rimAt, route, toField } from '../../canyon/land';
import { CANYON_STAND } from '../../canyon/road';
import { groundHeight } from '../../sim/land';
import { CLINICS } from '../../heal/clinics';
import { Sim } from '../../sim/sim';
import { WON_FOR } from '../runner';
import { FIELD, haulOf, inWorld, lineup, needOf, onField, out } from './field';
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
    const plan = lineup(most), need = needOf(plan, most), seen = new Set<string>();
    for (let i = 0; i < most; i++) {
      const { along, across } = plan.slot(i);
      seen.add(`${along.toFixed(4)} ${across.toFixed(4)}`);
      expect(along).toBeGreaterThan(FIELD.half + 1);
      // The edge is as straight as a line in front of everybody.
      expect(Math.abs(across)).toBeLessThan(17);
      expect(rimAt(1, inWorld(0, across).z)).toBe(FIELD.half);
    }
    expect(seen.size).toBe(most);
    // Even the winners' last row stays on the table land, and a round is never decided by the first step.
    expect(need).toBeGreaterThan(1.5);
    expect(plan.front + plan.deep + need + haulOf(plan, most, need, true)).toBeLessThan(44);
  });
  it('lies on level rock, but for the canyon in the middle', () => {
    for (let a = -44; a <= 44; a += 4) for (let b = -18; b <= 18; b += 4) {
      const { x, z } = inWorld(a, b);
      if (Math.abs(a) < 8) expect(groundHeight(x, z)).toBeLessThan(1);
      else if (Math.abs(a) > FIELD.half) expect(groundHeight(x, z), `${a} ${b}`).toBeCloseTo(FIELD.y - 0.05);
    }
  });
  it('can be reached on foot, without a step into the canyon', () => {
    for (const [from, to] of [[CANYON_STAND, inWorld(14, 12)], [CANYON_STAND, inWorld(-14, 12)], [CANYON_STAND, inWorld(-40, -14)], [inWorld(16, -12), inWorld(-30, 14)], [inWorld(-16, 0), inWorld(20, 0)]]) {
      const way = [from, ...route(from, to), to];
      way.slice(1).forEach((b, i) => {
        const a = way[i];
        for (let k = 0; k <= 1; k += 0.05) {
          const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
          expect(groundHeight(x, z), `${JSON.stringify(toField(x, z))}`).toBeGreaterThan(FIELD.y - 0.4);
          if (Math.abs(toField(x, z).along) < 20) expect(onArch(x, z) || Math.abs(toField(x, z).across) < 25).toBe(true);
        }
      });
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
    let pulls = 0;
    const parts = new Set<string>(), kinds = new Set<string>();
    while (!game.result) {
      sim.tick(0.1);
      parts.add(`${game.part} ${game.round}`);
      for (const { kind } of game.spots) kinds.add(kind);
      // The last of them come over the arch a little after the start.
      if (game.part === 'ready' && game.round > 1) for (const m of game.standing.flat()) {
        const at = onField(m.c.x, m.c.z);
        expect(Math.hypot(at.along - out(m.side) * m.along, at.across - m.across), `${m.mode} ${m.p.task} ${m.way.length}`).toBeLessThan(0.3);
      }
      if (game.part === 'pull' && !pulls) { pulls = sim.time; if (players) expect(game.all.filter((m) => m.mode === 'run').length).toBeLessThan(game.all.length * 0.25 + 3); }
      expect(sim.time - began).toBeLessThan(230);
    }
    expect(sim.time - began).toBeGreaterThan(75);
    expect(Math.abs(game.sides[0].length - game.sides[1].length)).toBeLessThan(2);
    for (const kind of ['topple', 'strong', 'front', 'puller', 'fallen', 'brink']) if (players || kind !== 'puller') expect(kinds, kind).toContain(kind);
    const everybody = game.all.length, { places } = game.result, winner = game.all.find((m) => m.c === places[0][0])!;
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(game.wins[winner.side]).toBe(2);
    const half = game.sides[winner.side].length;
    // The whole side shares first place.
    expect(new Set(places[0])).toEqual(new Set(game.sides[winner.side].map((m) => m.c)));
    expect(sim.results).toMatchObject({ team: { name: game.result.team, people: half }, medals: [] });
    expect(JSON.stringify(game.facts()).length).toBeLessThan(1000);
    // All the losers are at the bottom of the canyon. The winners have lost their front rows in a round at the most.
    expect(game.standing[1 - winner.side]).toHaveLength(0);
    expect(game.sides[1 - winner.side].every(({ c }) => c.y < 2 && Math.abs(c.x - FIELD.x - bendAt(c.z)) < footAt(1, c.z) + 0.5)).toBe(true);
    expect(game.standing[winner.side].length).toBeGreaterThan(half * 0.25);
    expect(game.standing[winner.side].every(({ c }) => c.y > FIELD.y - 0.1)).toBe(true);
    // They have come apart down there, and nothing moves them any more.
    const lost = game.sides[1 - winner.side];
    expect(lost.every(({ p }) => p.task === 'dead' && p.pose === 'floored')).toBe(true);
    sim.tick(8);
    expect(winner.c.game!.pose).toBe('cheer');
    expect(lost.every(({ p }) => !p.visible)).toBe(true);
    sim.tick(WON_FOR + 34);
    // The dead are back in one piece in front of the clinics, long before the winners get out of the bus.
    const near = lost.filter(({ c }) => CLINICS.some(({ middle }) => Math.hypot(c.x - middle.x, c.z - middle.z) < 90));
    // One or two may have walked off already.
    expect(near.length).toBeGreaterThan(lost.length * 0.8);
    expect(lost.every(({ c }) => c.game === null)).toBe(true);
    sim.tick(180);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
    // Hundreds leave by one path, so it takes a while. Whoever is still there stopped for a fight or a chat.
    expect(sim.characters.filter((c) => { const at = onField(c.x, c.z); return Math.abs(at.along) < 43 && Math.abs(at.across) < 15 && !c.brawl && !c.social; }).map((c) => `${c.name} ${c.activity} ${c.phase} ${c.moving} ${c.x} ${c.z}`)).toEqual([]);
  }, 60_000);
});
