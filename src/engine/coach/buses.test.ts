import { describe, expect, it } from 'vitest';
import { MODELS } from '../../models/catalogue';
import { isOn, PLOTS } from '../sim/plots';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import { BUS_TIMING, ON_BUS } from './buses';
import { groundHeight } from '../sim/land';
import { ROADS } from '../sim/countryRoads';
import { RAIL } from '../sim/rail';
import { nearestStreet } from '../sim/streets';
import { LINES_TO } from './express';
import { BUS_STOPS, FLEET, ROW, STATION, type BusStopId } from './roads';
import { busAt, busesAt, DRIVES, planReturn, planTrip } from './trips';

const stops = Object.keys(BUS_STOPS) as BusStopId[];
const BUS = MODELS.express_car;

describe.each(stops)('the express to %s', (stop) => {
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
          // Back at the station the cars get their numbers from the other end, if they went to the east.
          const before = t >= trip.back! ? busesAt(trip, t - 0.1) : [last];
          expect(Math.min(...before.map((o) => Math.hypot(b.x - o.x, b.z - o.z)))).toBeLessThan(9.5);
          last = b;
        }
        expect(Math.min(...busesAt(trip, trip.back! + 1).map((o) => Math.hypot(o.x - first.x, o.z - first.z)))).toBeLessThan(0.5);
      }
    }
  });

  it('gets there in less than two minutes', () => expect(DRIVES[stop].seconds).toBeLessThan(120));

  it('is high above everything that people walk, drive and ride on', () => {
    const way = LINES_TO[stop], { stand } = BUS_STOPS[stop], over = (at: { x: number; z: number; y: number } | null, room: number, what: string) => { if (at) expect(way.nearest(at.x, at.z, 20)!.y - at.y, `${what} at ${at.x.toFixed(0)}, ${at.z.toFixed(0)}`).toBeGreaterThan(room); };
    for (let s = 0; s < way.length; s += 3) {
      const p = way.at(s), left = way.length - s;
      if (left > ROW + 110) expect(p.y - groundHeight(p.x, p.z), `over the ground at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeGreaterThan(5);
      else if (left > ROW) expect(p.y - groundHeight(p.x, p.z), `over the ground at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeGreaterThan(-0.15);
      if (nearestStreet(p.x, p.z, 3)) expect(p.y).toBeGreaterThan(5);
      over(RAIL.nearest(p.x, p.z, 3), 5, 'the railway');
      for (const { line } of ROADS) over(line.nearest(p.x, p.z, 3), 4.5, 'a road');
    }
    expect(way.at(ROW).y).toBeCloseTo(STATION.y, 1);
    expect(way.at(way.length).y).toBeCloseTo(stand.y, 1);
  });

  it('runs through nothing', () => {
    // What lies flat on the ground, and the garlands on the square, which only reach inwards.
    const flat = /^(string_lights|grass_tuft|flowers|platform|pier|quay|harbour_quay|yard_ground|road|crossing|rail)/, hits = new Set<string>();
    const { placements } = makeWorld(), sizes: Record<string, { w: number; d: number; h: number }> = MODELS, way = LINES_TO[stop];
    for (const p of placements) {
      if (flat.test(p.model) || !way.nearest(p.x, p.z, 14)) continue;
      const m = sizes[p.model], tree = p.model.startsWith('tree'), w = tree ? 0.5 : (m.w / 2) * p.scale, d = tree ? 0.5 : (m.d / 2) * p.scale;
      for (const { x, y, z } of way.points) {
        const dx = x - p.x, dz = z - p.z, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
        const away = Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - w), Math.max(0, Math.abs(dx * sin + dz * cos) - d));
        if (away < BUS.w / 2 && p.y + m.h * p.scale > y - 1.2) hits.add(`${p.model} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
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
    expect(seen.reduce((sum, n) => sum + n, 0) / seen.length).toBeGreaterThan(2);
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
