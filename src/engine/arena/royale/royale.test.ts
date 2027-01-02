import { describe, expect, it } from 'vitest';
import type { CommandName } from '../../../shared';
import { EVENT_TIMING } from '../../sim/events';
import { makeRng } from '../../sim/rng';
import { Sim } from '../../sim/sim';
import { ARENA_TIMING } from '../battle';
import { ISLAND } from '../island';
import { circleAt, firstStorm, nextStorm } from '../storm';
import { VENUES } from '../venues';
import { openness, overLand, royaleApart, royaleField, royaleLanding, royaleRadius, royaleWeapons, ROYALE_FIELD, ROYALE_GROUNDS, ROYALE_WILD } from './grounds';
import { BIOMES, biomeAt, BIOME_NAMES, PEAK, ROYALE, royaleHeight } from './land';
import { Trail, WALK } from './walk';

const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('Last Laugh Island', () => {
  it('has a mountain in the middle that is higher than everything else', () => {
    let top = { x: 0, z: 0, y: -Infinity };
    for (let x = -ROYALE.r; x <= ROYALE.r; x += 4) for (let z = -ROYALE.r; z <= ROYALE.r; z += 4) {
      const y = royaleHeight(ROYALE.x + x, ROYALE.z + z);
      if (y > top.y) top = { x, z, y };
    }
    expect(gap(top, PEAK)).toBeLessThan(40);
    expect(top.y).toBeGreaterThan(50);
  });

  it('has room for all its landscapes, spread out, and none of them takes half of it', () => {
    const size = new Map<string, number>();
    let all = 0;
    for (let cell = 0; cell < WALK.free.length; cell++) if (WALK.free[cell]) { const at = WALK.middleOf(cell), b = biomeAt(at.x, at.z); size.set(b, (size.get(b) ?? 0) + 1); all++; }
    for (const b of BIOMES) {
      expect(size.get(b)! / all, b).toBeGreaterThan(0.03);
      expect(size.get(b)! / all, b).toBeLessThan(0.35);
      expect(BIOME_NAMES[b]).toBeTruthy();
    }
  });

  it('keeps clear of the colosseum and everything else on land', () => {
    expect(gap(ROYALE, ISLAND)).toBeGreaterThan(ROYALE.r + ISLAND.r + 40);
  });

  it('can be walked all over: from the summit there is a way to every camp and every place worth a look', () => {
    const summit = { x: ROYALE.x + PEAK.x, z: ROYALE.z + PEAK.z };
    WALK.keepIn(summit);
    const way = new Trail(summit);
    expect(ROYALE_WILD.camps.length).toBeGreaterThan(12);
    expect(ROYALE_WILD.haunts.length).toBeGreaterThan(70);
    for (const h of ROYALE_WILD.haunts) expect(way.from(h), `${ROYALE_WILD.nameOf(h)} ${h.x} ${h.z}`).toBeLessThan(1500);
  });

  it('leads people round the cliffs, one step after another', () => {
    const [to, ...others] = ROYALE_WILD.camps;
    for (const from of others) {
      const at = { x: from.x, z: from.z };
      let steps = 0;
      for (; gap(at, to) > 4 && steps < 4000; steps++) {
        const next = ROYALE_WILD.next(at, to), d = gap(at, next) || 1;
        at.x += ((next.x - at.x) / d) * Math.min(0.5, d);
        at.z += ((next.z - at.z) / d) * Math.min(0.5, d);
        ROYALE_GROUNDS.keepIn(at);
      }
      expect(gap(at, to), `from ${ROYALE_WILD.nameOf(from)}`).toBeLessThanOrEqual(4);
    }
  });

  it('drops people and weapons on open ground, however many there are', () => {
    const random = makeRng(5);
    for (const n of [2, 60, 1000, 10000]) {
      const field = royaleField(random, n);
      expect(field.r).toBe(royaleRadius(n));
      // All of it is within reach of the storm, and the mountain is there every time.
      expect(gap(field, ROYALE_FIELD) + field.r).toBeLessThan(ROYALE_FIELD.r + 0.001);
      expect(gap(field, { x: ROYALE.x + PEAK.x, z: ROYALE.z + PEAK.z })).toBeLessThan(field.r);
      for (let k = 0; k < 200; k++) {
        const at = royaleLanding(random, field);
        expect(gap(at, field)).toBeLessThan(field.r);
        expect(ROYALE_GROUNDS.isClear(at.x, at.z, 0.6)).toBe(true);
        expect(royaleHeight(at.x, at.z)).toBeGreaterThan(-0.2);
      }
      const weapons = royaleWeapons(random, field, n);
      expect(weapons.length).toBeGreaterThan(20);
      expect(weapons.length).toBeLessThan(400);
    }
  });

  it('has time for its storm, wherever that goes, before the next event', () => {
    for (const n of [16, 5000]) for (let seed = 1; seed <= 40; seed++) {
      const random = makeRng(seed), { takes, storm } = VENUES.royale;
      let { storm: next, round } = firstStorm(random, royaleField(random, n), takes.lift + takes.drop, storm);
      while (next.to.r > 0) next = nextStorm(next.to, next.heart, next.closedAt, ++round, storm);
      // With few people it is all over much sooner, even if they use all the time that the last ring gives them.
      expect(next.closedAt + ARENA_TIMING.won, `seed ${seed}`).toBeLessThan(n < 100 ? 240 : EVENT_TIMING.every - EVENT_TIMING.gathers);
    }
  });

  it('has its storm round the whole island at first, and closing in as soon as they fight', () => {
    const random = makeRng(9);
    for (const n of [2, 70, 300, 5000]) {
      const field = royaleField(random, n), { storm } = firstStorm(random, field, 100, VENUES.royale.storm), at = circleAt(storm, 100);
      for (const h of ROYALE_WILD.haunts) expect(gap(h, at)).toBeLessThan(at.r + 1);
      expect(storm.closesAt - 100).toBeLessThanOrEqual(3);
      // A few seconds later it is at the edge of the field, however small that is.
      expect(circleAt(storm, 115).r).toBeLessThan(Math.max(field.r + 6, ROYALE_FIELD.r - 25));
    }
  });

  it('closes in on the summit most of the time, and otherwise on open ground somewhere else', () => {
    const summit = { x: ROYALE.x + PEAK.x, z: ROYALE.z + PEAK.z }, { storm: pace } = VENUES.royale;
    for (const n of [14, 70, 5000]) {
      let hill = 0;
      for (let seed = 1; seed <= 100; seed++) {
        const random = makeRng(seed);
        let { storm, round } = firstStorm(random, royaleField(random, n), 0, pace);
        while (storm.to.r > 0) storm = nextStorm(storm.to, storm.heart, storm.closedAt, ++round, pace);
        // The last ring is where it was meant to be, and it stands there for a while.
        const last = storm.from;
        expect(last.r).toBe(pace.ring.r);
        expect(gap(last, storm.heart), `seed ${seed}`).toBeLessThan(0.01);
        expect(storm.closesAt).toBeGreaterThan(30);
        expect(openness(last), `seed ${seed}`).toBeGreaterThan(gap(last, summit) < 15 ? 0.35 : 0.8);
        if (gap(last, summit) < 15 && royaleHeight(last.x, last.z) > 45) hill++;
      }
      expect(hill, `${n} players`).toBeGreaterThan(65);
      // Around a small crowd there is hardly anything else large enough.
      if (n > 50) expect(hill, `${n} players`).toBeLessThan(97);
    }
  });
});

/** A whole battle, and what it looked like from start to end. */
function battle(n: number, seed: number) {
  const sim = new Sim({ seed, residents: 20 }), say = (i: number, command: CommandName) => sim.hear({ userId: `id-${i}`, name: `v${i}`, color: null, command });
  for (let i = 0; i < n; i++) { say(i, 'birth'); say(i, 'arena'); }
  sim.tick(EVENT_TIMING.first + 0.1 - sim.time);
  const from = sim.time, spots = new Set<string>(), stormed = new Set<string>();
  let lonely = -1, first = 0, late = 0;
  while (sim.arena.phase !== 'closed' && sim.time - from < 500) {
    sim.tick(0.1);
    const { arena } = sim;
    if (arena.phase !== 'fight') continue;
    first ||= sim.time;
    for (const s of arena.spots) spots.add(s.kind);
    for (const k of arena.knockouts) if (!k.by) stormed.add(k.name);
    const people = sim.characters.filter((c) => c.arena?.stage === 'fighting');
    // Just after the last ones came down: how many of the others does each of them have in sight?
    if (lonely < 0 && sim.time - first > 14) {
      let seen = 0, pairs = 0;
      for (const a of people) for (const b of people) if (a.id < b.id) { pairs++; if (gap(a, b) < 60 && overLand(a, b)) seen++; }
      lonely = 1 - seen / pairs;
    }
    if (people.length > arena.entered / 2) late = sim.time - first;
  }
  return { sim, lasted: sim.time - from, spots, stormed: stormed.size, lonely, half: late };
}

describe('battle royale', () => {
  it.each([[2, 1], [60, 2], [600, 3]])('spreads %i players out over the field, and lands one where a camera can see them', (n, seed) => {
    const sim = new Sim({ seed, residents: 20 }), say = (i: number, command: CommandName) => sim.hear({ userId: `id-${i}`, name: `v${i}`, color: null, command });
    for (let i = 0; i < n; i++) { say(i, 'birth'); say(i, 'arena'); }
    sim.tick(EVENT_TIMING.first + 0.1 - sim.time);
    while (sim.arena.phase === 'lift-off') sim.tick(0.1);
    const down = sim.characters.flatMap((c) => (c.arena?.stage === 'dropping' ? [c.arena.to] : []));
    expect(down.length).toBe(sim.arena.entered);
    const { field, mark } = sim.arena, room = royaleApart(field, down.length) * 0.5;
    // Hardly anybody has somebody else close by, for as many as there are.
    const lonely = down.filter((a) => down.every((b) => a === b || gap(a, b) > room));
    expect(lonely.length / down.length).toBeGreaterThan(0.95);
    // On nearly every side of its middle, for some of it is cliffs, and many of them far out: 43 to 47% with 600 players, depending on the seed.
    expect(new Set(down.map((a) => Math.floor(((Math.atan2(a.x - field.x, a.z - field.z) + Math.PI) / (Math.PI * 2)) * 4))).size).toBeGreaterThan(2);
    expect(down.filter((a) => gap(a, field) > field.r * 0.6).length / down.length).toBeGreaterThan(0.42);
    // The camera waits 6 metres away, close to the ground.
    expect(ROYALE_WILD.bare(mark!, 6)).toBe(true);
  });

  it.each([[14, 4], [200, 2]])('with %i players: they look for each other first, and it still ends in time', (n, seed) => {
    const { sim, lasted, spots, stormed, lonely, half } = battle(n, seed);
    expect(sim.arena.left).toBe(1);
    expect(sim.arena.venue).toBe(VENUES.royale);
    // Hardly anybody has the others in sight when they come down.
    expect(lonely).toBeGreaterThan(0.9);
    // It takes a while until half of them are out.
    expect(half).toBeGreaterThan(45);
    expect(spots).toContain('search');
    expect(spots).toContain('duel');
    // People knock each other out. The storm only hurries them along.
    expect(stormed).toBeLessThan(sim.arena.entered * 0.2);
    expect(lasted).toBeLessThan(EVENT_TIMING.every - EVENT_TIMING.gathers);
  }, 60_000);
});
