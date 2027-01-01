import { describe, expect, it } from 'vitest';
import { LAP, trackAt } from '../../run/track';
import { RAIL } from '../../sim/rail';
import { Sim } from '../../sim/sim';
import { trainNear } from '../../sim/transit';
import { GO, type Race } from './race';

/** Is a train on the rails right here? */
const trainHere = (x: number, z: number, time: number) => {
  const rail = RAIL.nearest(x, z, 1.5);
  return !!rail && trainNear(rail.s, 0, time, 0);
};

/** Everybody types !race, and it begins. */
function race(players: number, seed = 1, residents = 20) {
  const sim = new Sim({ seed, residents });
  const say = (command: 'birth' | 'race') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('race', sim.time + 1);
  sim.tick(2);
  say('race');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as Race, began: sim.time };
}

describe('the town race', () => {
  it.each([[4, 1], [60, 2], [400, 4]])('with %i players goes once round the town, and everybody is ranked and gets home', (players, seed) => {
    const { sim, game, began } = race(players, seed);
    const everybody = game.runners.length;
    expect(everybody).toBeGreaterThanOrEqual(14);
    const kinds = new Set<string>();
    const safe = () => { for (const c of sim.characters) if ((c.game || c.route.length) && !c.ride && trackAt(c.x, c.z, 4) && trainHere(c.x, c.z, sim.time)) throw new Error(`${c.name} was hit by a train at ${sim.time - began}: ${JSON.stringify({ x: c.x, z: c.z, doing: c.game?.doing, moving: c.moving, toTrack: c.toTrack, pace: c.pace, last: c.lastNode, route: c.route.slice(0, 3), r: { ...game.runners.find((r) => r.c === c), c: 0, p: 0 } })}`); };
    while (!game.result) {
      sim.tick(0.1);
      safe();
      for (const { kind } of game.spots) kinds.add(kind);
      expect(sim.time - began).toBeLessThan(230);
    }
    expect(sim.time - began).toBeGreaterThan(GO + 95);
    const { places } = game.result;
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(places).toHaveLength(everybody);
    for (const kind of ['lead', 'tumble', 'sprint', 'hurdle']) expect(kinds, kind).toContain(kind);
    // The winner stands in the middle of the track beyond the line, with room all round.
    const [winner] = places[0];
    for (let i = 0; i < 90; i++) { sim.tick(0.1); safe(); }
    const at = trackAt(winner.x, winner.z)!;
    expect(Math.abs(at.s - 15)).toBeLessThan(1);
    expect(Math.abs(at.u)).toBeLessThan(0.2);
    for (const r of game.runners) if (r.c !== winner && r.p.speed === 0 && r.place) expect(Math.hypot(r.c.x - winner.x, r.c.z - winner.z)).toBeGreaterThan(1.2);
    for (let i = 0; i < 1200; i++) { sim.tick(0.1); safe(); }
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
  }, 60_000);

  it('is open until the end: the lead changes hands', () => {
    // In 2 of 24 races the lead changed only once, in the others 3 to 19 times. So one of four may be dull, but no more.
    const changes = [1, 2, 3, 4].map((seed) => {
      const { sim, game } = race(8, seed);
      while (!game.result) sim.tick(0.1);
      return game.leadChanges;
    });
    expect(changes.filter((n) => n > 1).length, changes.join()).toBeGreaterThanOrEqual(3);
    expect(changes.reduce((a, b) => a + b), changes.join()).toBeGreaterThan(12);
  }, 60_000);

  it('makes people who are training step aside, and lets them go on afterwards', () => {
    const sim = new Sim({ residents: 30 });
    const say = (name: string, command: 'birth' | 'run') => sim.hear({ userId: name, name, color: null, command });
    sim.schedule.bringForward('race', sim.time + 40);
    for (let i = 0; i < 8; i++) { say(`P${i}`, 'birth'); say(`P${i}`, 'run'); }
    let aside = 0;
    while (!(sim.games.game as Race | null)?.result) {
      sim.tick(0.1);
      aside = Math.max(aside, sim.characters.filter((c) => c.run?.stage === 'aside').length);
    }
    expect(aside).toBeGreaterThan(0);
    sim.tick(60);
    expect(sim.characters.some((c) => c.run?.stage === 'laps' && c.run.s < LAP * 3)).toBe(true);
    expect(sim.characters.every((c) => c.run?.stage !== 'aside')).toBe(true);
  }, 30_000);
});
