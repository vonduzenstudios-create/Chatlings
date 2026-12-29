import { describe, expect, it } from 'vitest';
import { Sim } from '../../sim/sim';
import { groundHeight } from '../../sim/land';
import { baseOf, blocksNear, COVERS, inTheWay, isFree, PARK, TALL, teamsFor, waitingAt } from './field';
import type { Paintball } from './paintball';

/** Everybody types !paintball, and the game begins. */
function play(players: number, seed = 1, residents = 10) {
  const sim = new Sim({ seed, residents });
  const say = (command: 'birth' | 'paintball') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('paintball', sim.time + 1);
  sim.tick(2);
  say('paintball');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as Paintball, began: sim.time };
}

describe('Splatter Park', () => {
  it('is level, and leaves room between the things on it', () => {
    for (let a = 0; a < 6.28; a += 0.4) for (const d of [0, 20, 40, PARK.fence]) expect(Math.abs(groundHeight(PARK.x + Math.sin(a) * d, PARK.z + Math.cos(a) * d))).toBeLessThan(0.1);
    expect(COVERS.length).toBeGreaterThan(120);
    // The way in from the gate.
    for (let z = PARK.z + 3; z < PARK.z + PARK.fence; z += 0.5) expect(isFree(PARK.x, z, 1)).toBe(true);
    for (let i = 0; i < 1000; i++) { const p = waitingAt(i); expect(isFree(p.x, p.z, 0.3)).toBe(true); }
  });

  it('knows what is in the way', () => {
    const [can] = COVERS;
    expect(inTheWay(can.x - 6, can.z, can.x + 6, can.z, TALL)?.block.cover).toBe(0);
    expect(inTheWay(can.x - 6, can.z + 6, can.x - 5, can.z + 6, TALL)).toBeNull();
    expect(blocksNear(can.x, can.z)).toContain(can.blocks[0]);
  });
});

describe('the teams', () => {
  it.each([[20, 5], [25, 5], [24, 4], [28, 4], [21, 3], [27, 3], [22, 2], [26, 2], [40, 5], [36, 4], [1000, 5], [999, 3], [998, 2]])('of %i people are %i', (n, teams) => expect(teamsFor(n)).toBe(teams));
  it.each([7, 11, 13, 23, 37, 997])('can not be even with %i people, but can with one more', (n) => {
    expect(teamsFor(n)).toBeNull();
    expect(teamsFor(n + 1)).not.toBeNull();
  });
  it('start evenly spread in a circle', () => {
    for (const n of [2, 3, 4, 5]) {
      const bases = Array.from({ length: n }, (_, i) => baseOf(i, n, 40)), gaps = bases.map((b, i) => { const o = bases[(i + 1) % n]; return Math.hypot(b.x - o.x, b.z - o.z); });
      for (const g of gaps) expect(g).toBeCloseTo(gaps[0]);
      for (const b of bases) expect(Math.hypot(b.x - PARK.x, b.z - PARK.z)).toBeCloseTo(37);
    }
  });
});

describe('paintball', () => {
  it.each([[3, 1], [23, 2], [60, 3], [200, 4], [1000, 5]])('with %i players has one team left at the end, and everybody ranked', (players, seed) => {
    const { sim, game, began } = play(players, seed, 30);
    let before = Infinity, fought = 0;
    while (!game.result) {
      sim.tick(0.1);
      if (game.part === 'fight') {
        fought ||= sim.time;
        expect(game.left).toBeLessThanOrEqual(before);
        before = game.left;
      }
      expect(sim.time - began).toBeLessThan(240);
    }
    const n = game.fighters.length, took = sim.time - began;
    expect(took).toBeGreaterThan(75);
    // Even teams, in the number that Matthew asked for.
    expect(game.teams.length).toBe(teamsFor(n));
    for (const t of game.teams) expect(t.players.length).toBe(n / game.teams.length);
    expect(game.teams.filter((t) => t.left > 0)).toHaveLength(1);
    const { places } = game.result, winners = game.teams.find((t) => t.left > 0)!.players;
    expect(new Set(places.flat()).size).toBe(n);
    expect(winners.map((f) => f.c)).toContain(places[0][0]);
    expect(winners.find((f) => f.c === places[0][0])!.alive).toBe(true);
    // Everybody else went out on a single hit.
    expect(game.fighters.reduce((s, f) => s + f.splats, 0)).toBe(n - winners.filter((f) => f.alive).length);
    for (const f of game.fighters) expect(Math.hypot(f.x - PARK.x, f.z - PARK.z), f.task).toBeLessThan(PARK.fence);
    sim.tick(25);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
  }, 60_000);
});
