import { expect, it } from 'vitest';
import { groundHeight } from '../sim/land';
import { Sim } from '../sim/sim';
import { makeRng } from '../sim/rng';
import { FLAT, FLOOD, floorY, inPool, LIP, outOf, POOL, profile, RAMP, rideAt, SLOTS, TAKES_OFF, airTime, TOWER, upTo, deckY, waterQ, waterY } from './pool';
import { newSkater, skate, whereIs, type Pack } from './skater';

const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

it('has a bowl without a step in it, and room on the rim for more than a thousand', () => {
  for (let q = 0; q < LIP + 3; q += 0.1) {
    const a = profile(q), b = profile(q + 0.1);
    expect(Math.hypot(a.r - b.r, a.y - b.y), `${q}`).toBeLessThan(0.23);
  }
  expect(profile(LIP).y).toBeCloseTo(POOL.rim);
  expect(SLOTS.length).toBeGreaterThan(1000);
  for (const { a, r } of SLOTS) { expect(r).toBeGreaterThan(POOL.r + 0.8); expect(r).toBeLessThan(POOL.deck); expect(Number.isFinite(a)).toBe(true); }
});

it('lets people walk up to any place on the rim without crossing the bowl', () => {
  for (let a = -3; a < 3.1; a += 0.3) for (const p of upTo(a)) {
    expect(outOf(p.x, p.z)).toBeGreaterThan(POOL.r);
    expect(p.y).toBeCloseTo(deckY(p.x, p.z), 0);
  }
});

it('fills with water and empties again', () => {
  expect(waterY(FLOOD.comes - 0.1)).toBeNull();
  expect(waterY(FLOOD.gone + 0.1)).toBeNull();
  const full = waterY(FLOOD.full)!;
  expect(full).toBeGreaterThan(floorY(FLAT) + 2);
  expect(full).toBeLessThan(POOL.rim - 2);
  expect(profile(waterQ(full)).y).toBeCloseTo(full, 1);
});

it('rides from the top of the tower into the air and back in one line', () => {
  expect(RAMP[0].y).toBe(TOWER.top);
  for (const high of [8, 13]) {
    let before = rideAt(0, high), top = 0;
    for (let t = 0.02; t < TAKES_OFF + airTime(high) + 3; t += 0.02) {
      const now = rideAt(t, high);
      expect(far(before, now), `${t}`).toBeLessThan(0.75);
      top = Math.max(top, now.y * Number(t > TAKES_OFF));
      before = now;
    }
    expect(top).toBeCloseTo(POOL.rim + high, 0);
  }
});

it('keeps skaters in the pool, and out of the water', () => {
  const random = makeRng(5), pack: Pack = { a: 0, half: 1, water: null, bold: 0.7 }, all = Array.from({ length: 20 }, (_, i) => newSkater(random, i / 10));
  let highest = 0;
  for (let t = 0; t < 90; t += 0.1) {
    pack.water = t > 50 && t < 60 ? 5.6 : null;
    for (const s of all) {
      skate(s, pack, random, 0.1);
      const at = whereIs(s);
      expect(outOf(at.x, at.z)).toBeLessThan(POOL.r);
      expect(s.q).toBeGreaterThan(POOL.hole);
      highest = Math.max(highest, at.y);
      if (t > 53 && t < 60) expect(inPool(s.q, s.a).y).toBeGreaterThan(5.6);
    }
  }
  expect(highest).toBeGreaterThan(POOL.rim + 1.5);
});

it('takes anybody who types !skate all the way round, down the plughole and back to what they were doing', () => {
  const sim = new Sim({ seed: 3, residents: 0 }), crowd = Array.from({ length: 8 }, (_, i) => sim.hear({ userId: `u${i}`, name: `P${i}`, color: null, command: 'birth', text: '' } as never)!);
  for (const c of crowd) { sim.hear({ userId: c.userId!, name: c.name, color: null, command: 'fish', text: '' } as never); sim.hear({ userId: c.userId!, name: c.name, color: null, command: 'skate', text: '' } as never); }
  const stages = new Set<string>(), said = new Set<string>();
  let was = crowd.map((c) => ({ x: c.x, y: c.y, z: c.z, skating: false })), done = false;
  for (let t = 0; t < 700 && !done; t += 0.1) {
    sim.tick(0.1);
    crowd.forEach((c, i) => {
      if (c.skating) { stages.add(c.skating.stage); said.add(sim.describe(c)); expect(sim.placeOf(c)).toBe('The Deep End'); }
      if (c.skating && was[i].skating && c.skating.stage !== 'spat') expect(far(c, was[i]), `${c.skating.stage} ${t}`).toBeLessThan(2.2);
    });
    was = crowd.map((c) => ({ x: c.x, y: c.y, z: c.z, skating: !!c.skating }));
    done = stages.has('leaving') && crowd.every((c) => !c.skating && c.activity === 'fish');
  }
  expect([...stages].sort()).toEqual(['drop', 'fall', 'foam', 'leaving', 'pipe', 'skate', 'spat', 'wait']);
  expect(said.size).toBeGreaterThan(7);
  expect(done).toBe(true);
  // Back on the ground, or on their way there in a train.
  for (const c of crowd) { expect(c.y - groundHeight(c.x, c.z)).toBeLessThan(2); expect(c.xp).toBeGreaterThan(0); }
}, 60_000);
