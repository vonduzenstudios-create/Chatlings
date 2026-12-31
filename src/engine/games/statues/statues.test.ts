import { describe, expect, it } from 'vitest';
import { AISLE, bayAt, CROW_FIELD, middleOfBay, POST, STOREY } from '../../sim/crowField';
import { Sim } from '../../sim/sim';
import { headAt, SEES, turnAt, type StatuesFacts } from './gaze';
import type { Statues } from './statues';

/** Everybody types !statues, and the game begins. */
function play(players: number, seed = 1) {
  const sim = new Sim({ seed, residents: 16 });
  const say = (command: 'birth' | 'statues') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('statues', sim.time + 1);
  sim.tick(2);
  say('statues');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as Statues, began: sim.time };
}

describe('statues', () => {
  it.each([[4, 1], [60, 2], [400, 3]])('with %i players ends with somebody at the scarecrow and everybody ranked', (players, seed) => {
    const { sim, game, began } = play(players, seed);
    const everybody = game.all.length;
    expect(everybody).toBeGreaterThanOrEqual(14);
    const kinds = new Set<string>();
    let head = null as ReturnType<typeof headAt> | null, sent = 0, out = 0;
    while (!game.result) {
      sim.tick(0.1);
      const text = JSON.stringify(game.facts()), facts = JSON.parse(text) as StatuesFacts;
      expect(text.length).toBeLessThan(900);
      // Its head never jumps, also on a page that hears about it as JSON.
      const now = headAt(facts, sim.time, (id) => sim.characters[id]);
      if (head) expect(Math.hypot(now.x - head.x, now.y - head.y, now.z - head.z), `at ${sim.time - began}`).toBeLessThan(6);
      if (head) expect(Math.abs(now.yaw - head.yaw), `at ${sim.time - began}`).toBeLessThan(1.25);
      head = now;
      // While it looks, nobody walks. Whoever can't stop in time is caught.
      if (turnAt(facts.turns, sim.time) > SEES && game.part === 'look') expect(game.all.filter((r) => r.mode === 'creep' && r.fate?.what !== 'late' && r.p.task === 'playing').length, `at ${sim.time - began}`).toBeLessThan(everybody * 0.02 + 1);
      for (const { kind } of game.spots) kinds.add(kind);
      sent = Math.max(sent, game.all.filter((r) => r.strikes).length);
      out = everybody - game.left;
      expect(sim.time - began).toBeLessThan(200);
    }
    const { places } = game.result, [winner] = places[0];
    expect(sim.time - began).toBeGreaterThan(60);
    expect(places).toHaveLength(everybody);
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(Math.hypot(winner.x - POST.x, winner.z - POST.z)).toBeLessThan(3);
    // It lifts the winner onto its arm.
    sim.tick(5);
    expect(winner.y).toBeGreaterThan(7);
    // It catches a good many of them, and most of them can still win.
    expect(sent).toBeGreaterThan(everybody * 0.3);
    expect(out).toBeLessThan(everybody * 0.75);
    for (const kind of ['lead', 'wobble', 'flung', 'dash']) expect(kinds, kind).toContain(kind);
    // Nobody leaves the field through a hedge. In the first bay, by the front, there is none.
    let crossed = 0;
    const inside = (x: number, z: number) => Math.abs(x - CROW_FIELD.x) < CROW_FIELD.half + 0.9 && z < CROW_FIELD.z + CROW_FIELD.back - 2 && z > POST.z - 7;
    sim.tick(16);
    let was = sim.characters.map((c) => inside(c.x, c.z));
    for (let i = 0; i < 500; i++) {
      sim.tick(0.1);
      const is = sim.characters.map((c) => inside(c.x, c.z));
      is.forEach((v, k) => { if (v !== was[k] && sim.characters[k].z < CROW_FIELD.z - bayAt(1) - 0.5) crossed++; });
      was = is;
    }
    // And home by bus.
    sim.tick(70);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
    expect(crossed).toBe(0);
  }, 60_000);

  it('throws people out of the building through its arches, not through its pillars', () => {
    const { sim, game } = play(120, 5), before = new Map<number, number>();
    let through = 0;
    while (!game.result) {
      sim.tick(0.05);
      for (const { c, p, outAt } of game.all) {
        const u = Math.abs(c.x - CROW_FIELD.x), was = before.get(c.id) ?? 0;
        before.set(c.id, u);
        if (outAt === Infinity || p.pose !== 'tumble' || was >= AISLE.pillars || u < AISLE.pillars) continue;
        const s = CROW_FIELD.z - c.z;
        expect(Math.abs(s - middleOfBay(s)), `at ${s.toFixed(1)}`).toBeLessThan(3.2);
        // Higher up the arch closes.
        expect(c.y).toBeLessThan(STOREY.springs + 2);
        through++;
      }
    }
    expect(through).toBeGreaterThan(15);
  });
});
