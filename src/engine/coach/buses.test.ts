import { describe, expect, it } from 'vitest';
import { MODELS } from '../../models/catalogue';
import { isOn, PLOTS } from '../sim/plots';
import { Sim } from '../sim/sim';
import { trainNear } from '../sim/transit';
import { makeWorld } from '../sim/world';
import { BUS_TIMING, ON_BUS } from './buses';
import { BUS_STOPS, FLEET, PITCH, railCrossings, trackCrossings, type BusStopId } from './roads';
import { busAt, DRIVES, planReturn, planTrip, trackClosedAt } from './trips';

const stops = Object.keys(BUS_STOPS) as BusStopId[];
const BUS = MODELS.tour_bus;

describe.each(stops)('the buses to %s', (stop) => {
  it('are there in time, keep a fair speed and end up where they started', () => {
    for (let by = 200; by < 900; by += 37) {
      const trip = planTrip(stop, by);
      trip.buses = FLEET;
      expect(trip.there).toBeLessThanOrEqual(by);
      expect(trip.there).toBeGreaterThan(by - 25);
      planReturn(trip, by + 200);
      expect(trip.leaves! - by - 200).toBeLessThan(25);
      if (by > 210) continue;
      for (let bus = 0; bus < FLEET; bus++) {
        let last = busAt(trip, bus, trip.off - 1);
        const first = last;
        for (let t = trip.off; t < trip.back! + 1; t += 0.1) {
          const b = busAt(trip, bus, t);
          expect(Math.hypot(b.x - last.x, b.z - last.z)).toBeLessThan(3.4);
          last = b;
        }
        expect(Math.hypot(last.x - first.x, last.z - first.z)).toBeLessThan(0.5);
      }
    }
  });

  it('never meet a train', () => {
    const { out, back } = DRIVES[stop];
    for (let by = 200; by < 1500; by += 61) {
      const trip = planTrip(stop, by);
      planReturn(trip, by + 150);
      for (const [drive, off] of [[out, trip.off], [back, trip.leaves!]] as const) {
        for (const { s, at } of railCrossings(drive.way)) {
          for (let t = off + drive.when(s); t < off + drive.when(Math.min(drive.way.length, s + PITCH * FLEET)); t += 0.5) expect(trainNear(at, 4, t, 0)).toBe(false);
        }
      }
    }
  });

  it('have the running track to themselves when they cross it', () => {
    const { out } = DRIVES[stop], trip = planTrip(stop, 300);
    for (const { s, at } of trackCrossings(out.way)) {
      expect(trackClosedAt(trip, trip.off + out.when(s), 0)).toContain(at);
      expect(trackClosedAt(trip, trip.there + 5, 0)).toEqual([]);
    }
  });

  it('drive over nothing', () => {
    // What lies flat, hangs overhead, or is a road or a building's grounds itself.
    const flat = /^(grass_tuft|flowers|platform|pier|quay|harbour_quay|yard_ground|string_lights|road|crossing|rail)/;
    const hits = new Set<string>();
    const { placements } = makeWorld(), sizes: Record<string, { w: number; d: number }> = MODELS;
    for (const way of [BUS_STOPS[stop].out, BUS_STOPS[stop].back]) {
      for (const p of placements) {
        if (flat.test(p.model) || !way.nearest(p.x, p.z, 14)) continue;
        const m = sizes[p.model], tree = p.model.startsWith('tree'), w = tree ? 0.5 : (m.w / 2) * p.scale, d = tree ? 0.5 : (m.d / 2) * p.scale;
        for (const { x, z } of way.points) {
          const dx = x - p.x, dz = z - p.z, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
          const away = Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - w), Math.max(0, Math.abs(dx * sin + dz * cos) - d));
          if (away < BUS.w / 2) hits.add(`${p.model} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        }
      }
    }
    expect([...hits]).toEqual([]);
  });
});

describe.each([[10, [16, 17, 18, 19, 20, 21]], [400, [16]]])('a trip to the green for %i viewers', (viewers, seeds) => {
  /** How many could be seen on the bus in each town. */
  const seen: number[] = [];
  it.each(seeds)('gets everybody there before the start, and everybody back to town (seed %i)', (seed) => {
    const sim = new Sim({ residents: 20, seed });
    for (const e of sim.schedule.upcoming) e.start += 10_000;
    const say = (command: 'birth' | 'chairs' | 'mine', from = 0, to = viewers) => {
      for (let i = from; i < to; i++) sim.hear({ userId: `u${i}`, name: `P${i}`, color: null, command });
    };
    say('birth');
    // Some are up in the mountains when it is announced.
    say('mine', 0, 3);
    sim.tick(120);
    sim.schedule.bringForward('chairs', sim.time + 1);
    sim.tick(2);
    say('chairs', 0, viewers - 2);
    const { start } = sim.schedule.open!, { buses } = sim.games, trip = buses.trip!;
    expect(trip.off - sim.time).toBeGreaterThan(30);
    sim.tick(trip.off + 10 - sim.time);
    const riding = sim.characters.filter((c) => c.game?.place === ON_BUS), upstairs = riding.filter((c) => c.game!.visible);
    seen.push(upstairs.length);
    expect(new Set(upstairs.map((c) => `${c.game!.bus!.bus} ${c.game!.bus!.seat}`)).size).toBe(upstairs.length);
    expect(trip.buses).toBe(viewers > 100 ? FLEET : 1);
    // These two only make up their minds when the buses are long gone.
    say('chairs', viewers - 2);
    sim.tick(trip.there + 1 - sim.time);
    expect(sim.characters.filter((c) => c.game)).toHaveLength(sim.schedule.open!.joined.size);
    sim.tick(start - 0.5 - sim.time);
    const late = sim.characters.filter((c) => c.game && c.game.task !== 'waiting');
    expect(late.map((c) => `${c.name} ${c.game!.task}`)).toEqual([]);
    expect(start - trip.there).toBeGreaterThanOrEqual(BUS_TIMING.early);

    while (sim.games.stage !== 'closed' && sim.time < start + 500) sim.tick(0.25);
    expect(sim.games.stage).toBe('closed');
    // The stage of the last game is free again while people are still on the bus.
    sim.tick(trip.back! + BUS_TIMING.alights + 1 - sim.time);
    expect(sim.characters.filter((c) => c.game).length).toBe(0);
    // Nobody is left at the green or by the stand.
    expect(sim.characters.filter((c) => isOn(PLOTS.green, c.x, c.z)).length).toBe(0);
  });
  // Where they happen to be when it is announced differs from town to town, and whoever is far away gets off at the green with the others.
  it('has people on the bus to look at', () => {
    expect(seen).toHaveLength(seeds.length);
    expect(Math.min(...seen)).toBeGreaterThan(0);
    expect(seen.reduce((sum, n) => sum + n, 0) / seen.length).toBeGreaterThan(3);
  });
});

it('brings somebody who entered while they were still on the way home from a battle', () => {
  const sim = new Sim({ seed: 4, residents: 16 }), names = Array.from({ length: 6 }, (_, i) => `V${i}`);
  const say = (name: string, command: 'birth' | 'melee' | 'paintball') => sim.hear({ userId: name, name, color: null, command })!;
  for (const n of names) say(n, 'birth');
  sim.schedule.bringForward('melee', sim.time + 1);
  sim.tick(2);
  for (const n of names) say(n, 'melee');
  do sim.tick(0.5); while (sim.arena.phase !== 'closed');
  sim.schedule.bringForward('paintball', sim.time + 0.1);
  sim.tick(0.3);
  const flying = sim.characters.filter((c) => c.arena);
  expect(flying.length).toBeGreaterThan(0);
  for (const n of names) say(n, 'paintball');
  while (sim.games.stage === 'gathering') sim.tick(0.1);
  expect(sim.games.stage).toBe('playing');
  for (const c of sim.characters) if (c.userId) expect(c.game, c.name).not.toBeNull();
});

it('lets a battle have people who are still on the bus home', () => {
  const sim = new Sim({ seed: 4, residents: 16 }), names = Array.from({ length: 12 }, (_, i) => `V${i}`);
  const say = (name: string, command: 'birth' | 'melee' | 'pull') => sim.hear({ userId: name, name, color: null, command })!;
  for (const n of names) say(n, 'birth');
  sim.schedule.bringForward('pull', sim.time + 1);
  sim.tick(2);
  for (const n of names) say(n, 'pull');
  do sim.tick(0.5); while (sim.games.stage !== 'closed');
  sim.tick(0.1);
  expect(sim.schedule.bringForward('melee', sim.time + 0.1)).toBe(true);
  sim.tick(0.3);
  for (const n of names) say(n, 'melee');
  // Long before the bus is back.
  sim.schedule.open!.start = sim.time + 30;
  expect(sim.characters.some((c) => c.game?.task === 'leaving')).toBe(true);
  while (sim.arena.phase === 'entries') sim.tick(0.1);
  expect(sim.arena.phase).toBe('lift-off');
  while (sim.arena.phase !== 'closed') {
    sim.tick(0.1);
    for (const c of sim.characters) if (c.arena) {
      expect(c.game, c.name).toBeNull();
      expect(Number.isFinite(c.y), c.name).toBe(true);
    }
  }
});
