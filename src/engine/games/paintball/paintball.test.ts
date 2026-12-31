import { describe, expect, it } from 'vitest';
import { Sim } from '../../sim/sim';
import { groundHeight } from '../../sim/land';
import { baseOf, blocksNear, COVERS, fieldFor, FORT, FORTS, inTheWay, isFree, PARK, TALL, teamsFor, waitingAt, wayFromGate } from './field';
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

describe('the field of the Paint Works', () => {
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

  it('has a fort for every base, which hides people without shutting them in', () => {
    for (const players of [10, 60, 200, 1000]) for (const teams of [2, 3, 4, 5]) for (let i = 0; i < teams; i++) {
      const { x, z, angle } = baseOf(i, teams, fieldFor(players));
      expect(FORTS.some((f) => Math.hypot(f.x - x, f.z - z) < 0.2), `${teams} teams, ${players} players`).toBe(true);
      const beside = (side: number, out: number) => ({ x: x + Math.cos(angle) * side + Math.sin(angle) * out, z: z - Math.sin(angle) * side + Math.cos(angle) * out });
      // Nobody sees through the tins. Over the wall between them, people can shoot.
      const shot = (side: number) => { const a = beside(side, 1.6), b = beside(side, -1.6); return inTheWay(a.x, a.z, b.x, b.z, TALL); };
      expect(shot(FORT.tin.x)).not.toBeNull();
      expect(shot(0)).toBeNull();
      for (const side of [-2.9, 2.9]) { const p = beside(side, 0); expect(isFree(p.x, p.z, 0.25)).toBe(true); }
    }
  });
});

describe('the way from the bus', () => {
  it('is short enough for everybody to be there when the teams are drawn', () => {
    const { sim, game } = play(80, 6, 30);
    while (game.part === 'land') sim.tick(0.5);
    expect(game.fighters.filter((f) => f.p.task === 'playing').length).toBeGreaterThan(game.fighters.length * 0.9);
  });

  it('goes round things, there and back', () => {
    const spots = [...Array.from({ length: 300 }, (_, i) => waitingAt(i)), ...Array.from({ length: 40 }, (_, i) => ({ x: PARK.x + Math.sin(i) * 57.5, z: PARK.z + Math.cos(i) * 57.5 }))];
    for (const spot of spots.filter((p) => isFree(p.x, p.z))) {
      let at: { x: number; z: number } = { x: PARK.x, z: PARK.z + PARK.fence };
      for (const next of [...wayFromGate(spot.x, spot.z), spot]) {
        for (let k = 0; k <= 1; k += 0.02) expect(isFree(at.x + (next.x - at.x) * k, at.z + (next.z - at.z) * k, 0.2), `to ${spot.x}, ${spot.z}`).toBe(true);
        at = next;
      }
    }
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
  it('lets nobody walk against something for ever, on the way out of their cover', () => {
    const { sim, game } = play(60, 3);
    while (game.part !== 'fight') sim.tick(0.5);
    // Inside a block, where nobody can get to.
    const peek = COVERS[2].blocks[0], alive = game.fighters.filter((f) => f.alive);
    for (const f of alive) Object.assign(f, { task: 'aim', peek, foe: alive.find((o) => o.team !== f.team), until: 0, shots: 1 });
    // Some of them come from the far end of the field.
    sim.tick(40);
    expect(alive.filter((f) => f.alive && f.task === 'aim' && f.peek === peek)).toHaveLength(0);
  });

  it.each([[3, 1], [23, 2], [60, 3], [200, 4], [1000, 5]])('with %i players has one team left at the end, and everybody ranked', (players, seed) => {
    const { sim, game, began } = play(players, seed, 30);
    let before = Infinity, fought = 0;
    const steppingOut = new Map<object, number>();
    while (!game.result) {
      sim.tick(0.1);
      if (game.part === 'fight') {
        fought ||= sim.time;
        expect(game.left).toBeLessThanOrEqual(before);
        before = game.left;
        // Nobody keeps trying to step out behind something that is in the way. They used to do so forever.
        for (const f of game.fighters) {
          if (f.alive && f.task === 'aim') steppingOut.set(f, steppingOut.get(f) ?? sim.time);
          else steppingOut.delete(f);
          if (sim.time - (steppingOut.get(f) ?? sim.time) > 6) throw new Error(`${f.c.name} is stuck`);
        }
      }
      expect(sim.time - began).toBeLessThan(240);
    }
    const n = game.fighters.length, took = sim.time - began;
    expect(took).toBeGreaterThan(60);
    // Even teams, in the number that Matthew asked for.
    expect(game.teams.length).toBe(teamsFor(n));
    for (const t of game.teams) expect(t.players.length).toBe(n / game.teams.length);
    expect(game.teams.filter((t) => t.left > 0)).toHaveLength(1);
    const { places } = game.result, winners = game.teams.find((t) => t.left > 0)!.players;
    expect(new Set(places.flat()).size).toBe(n);
    // The whole team shares first place, also those who are out.
    expect(new Set(places[0])).toEqual(new Set(winners.map((f) => f.c)));
    expect(game.result.team).toMatch(/^The \w+ team$/);
    expect(winners.find((f) => f.c === places[0][0])!.alive).toBe(true);
    // Everybody else went out on a single hit.
    expect(game.fighters.reduce((s, f) => s + f.splats, 0)).toBe(n - winners.filter((f) => f.alive).length);
    for (const f of game.fighters) expect(Math.hypot(f.x - PARK.x, f.z - PARK.z), f.task).toBeLessThan(PARK.fence);
    // Home by bus.
    for (const until = sim.time + 200; sim.time < until && sim.characters.some((c) => c.game); ) sim.tick(1);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
  }, 60_000);
});
