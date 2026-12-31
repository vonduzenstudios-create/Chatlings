import { describe, expect, it } from 'vitest';
import { Sim } from '../../sim/sim';
import { teamsFor } from '../paintball/field';
import { Cookoff } from './cookoff';
import { cartAt, chefAt, inGlare, stepAt, type CookoffFacts } from './gaze';
import { COUNTERS, KITCHEN, outOf, polar, route, sees, SHELVES, SPOTS, LANES, across } from './kitchen';

/** Everybody types !cookoff, and the game begins. */
function play(players: number, seed = 1) {
  const sim = new Sim({ seed, residents: 20 });
  const say = (command: 'birth' | 'cookoff') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('cookoff', sim.time + 1);
  sim.tick(2);
  say('cookoff');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as Cookoff, began: sim.time };
}

describe('the labyrinth', () => {
  it('has a way from everywhere to everywhere that goes round the counters', () => {
    let through = 0, all = 0;
    for (let i = 0; i < 900; i++) {
      const from = SPOTS[(i * 37) % SPOTS.length], to = SPOTS[(i * 101 + 13) % SPOTS.length], way = route(from, to, ((i % 9) - 4) * 0.2);
      expect(way.at(-1)).toMatchObject({ x: to.x, z: to.z });
      let p: { x: number; z: number } = from, hit = false;
      for (const q of way) {
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        for (let s = 0; s < d; s += 0.3) {
          const x = p.x + ((q.x - p.x) * s) / d, z = p.z + ((q.z - p.z) * s) / d;
          hit ||= COUNTERS.some((u) => { const dx = x - u.x, dz = z - u.z; return Math.abs(dx * Math.cos(u.a) - dz * Math.sin(u.a)) < 0.95 && Math.abs(dx * Math.sin(u.a) + dz * Math.cos(u.a)) < 0.4; });
          hit ||= SHELVES.some((u) => { const m = polar(LANES[u.lane], u.a), dx = x - m.x, dz = z - m.z; return Math.abs(dx * Math.cos(u.a) - dz * Math.sin(u.a)) < 0.3 && Math.abs(dx * Math.sin(u.a) + dz * Math.cos(u.a)) < 1.5; });
        }
        p = q;
      }
      all++;
      if (hit) through++;
    }
    expect(through / all).toBeLessThan(0.02);
  });

  it('hides whoever ducks behind a low counter, and nobody who stands there', () => {
    const s = SPOTS.find((o) => !o.unit.tall && o.side > 0 && o.unit.ring === 1)!, far = across(s), chef = polar(LANES[2] + 1, s.a);
    expect(sees(chef, s, true)).toBe(true);
    expect(sees(chef, far, true)).toBe(false);
    expect(sees(chef, far, false)).toBe(true);
  });
});

describe('the cook-off', () => {
  // With seed 23 time is up while the chef is half way to his next step.
  it.each([[5, 1], [60, 2], [420, 23]])('with %i players ends with the best team winning together', (players, seed) => {
    const { sim, game, began } = play(players, seed);
    const kinds = new Set<string>(), was = new Map<number, { x: number; z: number }>();
    let chef = null as ReturnType<typeof chefAt> | null, hauled = 0, longest = 0, jumps = 0, bytes = 0, shields = 0, ducks = 0;
    while (!game.result) {
      const standing = new Map(game.all.map((r) => [r, r.outAt]));
      sim.tick(0.1);
      const text = JSON.stringify(game.facts()), f = JSON.parse(text) as CookoffFacts;
      bytes = Math.max(bytes, text.length);
      // He never jumps, also on a page that hears about him as JSON.
      const now = chefAt(f, sim.time);
      if (chef) expect(Math.hypot(now.x - chef.x, now.z - chef.z), `at ${sim.time - began}`).toBeLessThan(1);
      chef = now;
      // Whoever turns to stone was in his glare, with nothing in between.
      for (const r of game.all) {
        if (r.outAt < Infinity && standing.get(r) === Infinity) {
          const g = f.glares.at(-1)!;
          expect([0, 0.1, -0.02].some((ago) => inGlare(g, now, f.range, sim.time - ago, r.c, 1.2)), `at ${sim.time - began}`).toBe(true);
          // The page knows to the centimetre where he is, which can be just enough to put a corner in the way.
          const at = stepAt(f.walk, sim.time);
          expect([[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]].some(([x, z]) => sees({ x: at.x + x * 0.006, z: at.z + z * 0.006 }, r.c, false))).toBe(true);
        }
        if (r.mode === 'cart') hauled++;
        if (r.mode === 'duck') { if (r.p.held) shields++; else ducks++; }
        // Everybody stays in the building, and nobody is suddenly somewhere else.
        const old = was.get(r.c.id);
        if (r.p.task === 'playing' && old && Math.hypot(old.x - r.c.x, old.z - r.c.z) > 2) jumps++;
        if (r.p.task === 'playing') was.set(r.c.id, { x: r.c.x, z: r.c.z });
        if (r.p.task === 'playing') expect(outOf(r.c)).toBeLessThan(KITCHEN.walk + 1.5);
      }
      for (const h of f.hauls) expect(cartAt(h, sim.time + 0.2) ?? cartAt(h, h.home)).not.toBeNull();
      for (const { kind } of game.spots) kinds.add(kind);
      longest = sim.time - began;
      expect(longest).toBeLessThan(230);
    }
    const n = game.all.length, dishes = game.teams.map((t) => t.dishes), best = Math.max(...dishes);
    console.log({ players, n, teams: game.teams.length, dishes, left: game.left, longest: Math.round(longest), bytes, jumps, hauled, shields, ducks, kinds: [...kinds].join(' ') });
    expect(n % game.teams.length).toBe(0);
    expect(game.teams.length).toBe(teamsFor(n));
    for (const t of game.teams) expect(t.left).toBeGreaterThanOrEqual(1);
    // All of the best team wins, and three of them who are still standing are on the stage.
    const first = game.result.places[0].map((c) => game.all.find((r) => r.c === c)!);
    expect(first).toHaveLength(game.teams[first[0].team].cooks.length);
    for (const r of first) expect(game.teams[r.team].dishes).toBe(best);
    for (const r of first.slice(0, Math.min(3, game.teams[first[0].team].left))) { expect(r.outAt).toBe(Infinity); expect(outOf(r.c)).toBeLessThan(KITCHEN.stage); expect(r.c.y).toBeCloseTo(KITCHEN.high); }
    expect(new Set(game.result.places.flat()).size).toBe(n);
    expect(jumps).toBe(0);
    expect(game.left).toBeLessThan(n * 0.75);
    expect(hauled).toBeGreaterThan(0);
    expect(ducks).toBeGreaterThan(shields);
    expect(bytes).toBeLessThan(5000);
    for (const kind of ['stone', 'duck', 'dish', 'cook', 'taste']) expect(kinds, kind).toContain(kind);
    // Whoever was turned to stone comes back in front of the clinic, and only they.
    const out = game.all.filter((r) => r.outAt < Infinity), back = new Set<number>();
    sim.tick(1);
    expect(game.all.filter((r) => r.p.task === 'dead')).toHaveLength(out.length);
    for (let i = 0; i < 220; i++) { sim.tick(1); for (const c of sim.characters) if (c.fallen) back.add(c.id); }
    expect([...back].sort()).toEqual(out.map((r) => r.c.id).sort());
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
  }, 120_000);
});
