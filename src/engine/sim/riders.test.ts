import { describe, expect, it } from 'vitest';
import type { CommandName } from '../../shared';
import { LocalFeed } from '../feed';
import { groundHeight } from './land';
import { MOUNTAIN_Y, RAIL } from './rail';
import { Sim } from './sim';
import { carAt, HALTS, rideBetween, STOPS, TRAIN_CARS, TRAIN_PERIOD, trainAt, trainIn, TRAINS } from './transit';
import { WAITING } from './world';

import { onLaughIsland } from '../wilds/land';
import { NESTS } from '../wilds/nests';
import { RAY_LINES, RAY_STOPS, rayAt, rayIn, rayPlace, raysOn, roundOn } from '../wilds/rays';

function town(players = 1, seed = 1) {
  const sim = new Sim({ seed, residents: 0 });
  // No events, so nobody is called away.
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  const say = (command: CommandName | null, i = 0) => sim.hear({ userId: `${i}`, name: `Dan${i}`, color: null, command })!;
  const people = Array.from({ length: players }, (_, i) => say('birth', i));
  const until = (done: () => boolean, most = 700) => { for (let t = 0; t < most && !done(); t += 0.1) { for (const c of people) c.awakeUntil = Infinity; sim.tick(0.1); } expect(done()).toBe(true); };
  return { sim, say, people, c: people[0], until };
}

describe('the trains', () => {
  it('go round without a jump, stop at every station and never meet', () => {
    const stood = new Set<string>();
    for (let t = 0; t < TRAIN_PERIOD * 2; t += 0.1) {
      const now = Array.from({ length: TRAINS }, (_, i) => trainAt(t, i)), next = Array.from({ length: TRAINS }, (_, i) => trainAt(t + 0.1, i));
      now.forEach((a, i) => {
        const b = next[i], moved = (((b.s - a.s) % RAIL.length) + RAIL.length) % RAIL.length;
        // A train that stands may be a hair further back, because of rounding.
        expect(moved > RAIL.length - 0.001 ? 0 : moved).toBeLessThan(9.1);
        if (a.at) stood.add(`${i} ${a.at}`);
      });
      now.forEach((a, i) => now.slice(0, i).forEach((b) => {
        const apart = Math.abs(a.s - b.s);
        expect(Math.min(apart, RAIL.length - apart)).toBeGreaterThan(100);
      }));
    }
    expect(stood.size).toBe(TRAINS * STOPS.length);
  });

  it('stand beside the platform', () => {
    for (const stop of STOPS) {
      let t = 0;
      while (trainIn(stop, t) === null) t += 0.5;
      const { s } = trainAt(t, trainIn(stop, t)!), p = WAITING[stop];
      const cars = Array.from({ length: TRAIN_CARS }, (_, k) => carAt(s, k));
      expect(cars.filter((c) => c.x > p.x0 && c.x < p.x1).length).toBeGreaterThanOrEqual(2);
      for (const c of cars) expect(HALTS[stop].side < 0 ? Math.abs(c.z - p.z1 - 1.7) : Math.abs(p.z0 - c.z - 1.7)).toBeLessThan(0.3);
    }
  });
});

describe('taking the train', () => {
  it('brings somebody to the mine and back, always on the ground, on a platform or on the train', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const { sim, say, c, until } = town(1, seed);
      sim.tick(seed * 17);
      // They may be off on a stroll of their own, as far as the mountains. It has to begin in town.
      if (c.ride || c.y > 1) { say('fish'); until(() => !c.ride && c.y < 1); }
      say('mine');
      const seen = new Set<string>();
      let trips = 0, was = false;
      const watch = () => {
        seen.add(sim.placeOf(c));
        if (c.z < 44 && (!c.ride || c.ride.phase === 'wait')) expect(c.y - groundHeight(c.x, c.z), `${c.x} ${c.z}`).toBeLessThan(0.75);
        const on = c.ride?.phase === 'aboard';
        if (on && !was) trips++;
        was = on;
        return c.phase === 'doing';
      };
      const start = sim.time;
      until(watch);
      // From as far as the forest.
      expect(sim.time - start).toBeLessThan(260);
      expect(c.y).toBeCloseTo(MOUNTAIN_Y);
      expect(seen).toContain('On the train');
      expect(seen).toContain('The mountain station');
      say('fish');
      // By the time they get back it may be night, when people go to bed.
      until(() => { watch(); return !c.ride && c.y < 1; });
      // There and back, without going round in circles.
      expect(trips, `seed ${seed}`).toBe(2);
    }
  });

  it('never moves anybody faster than the train goes', () => {
    const { sim, say, people } = town(40);
    people.forEach((_, i) => say('mine', i));
    let last = people.map(({ x, z }) => ({ x, z }));
    for (let t = 0; t < 420; t += 0.1) {
      // Some change their mind on the way.
      if (Math.round(t * 10) % 130 === 0) say(t % 2 < 1 ? 'fish' : 'mine', Math.floor(t) % 40);
      sim.tick(0.1);
      people.forEach((c, i) => { if (!c.brawl) expect(Math.hypot(c.x - last[i].x, c.z - last[i].z), `${c.name} ${sim.describe(c)}`).toBeLessThan(9.1); });
      last = people.map(({ x, z }) => ({ x, z }));
    }
  });

  it('seats people in the open carriages, one to a seat, and hides the rest in the closed ones', () => {
    const { sim, say, people, until } = town(60);
    const feed = new LocalFeed(sim);
    people.forEach((_, i) => say('mine', i));
    const aboard = () => people.filter((c) => c.ride?.phase === 'aboard' && !trainAt(sim.time, c.ride.train).at);
    until(() => aboard().length > 25);
    feed.sync();
    const seated = aboard().filter((c) => c.ride!.seat >= 0);
    expect(seated.length).toBeGreaterThan(10);
    expect(new Set(seated.map((c) => `${c.ride!.line} ${c.ride!.train} ${c.ride!.seat}`)).size).toBe(seated.length);
    for (const c of aboard()) expect(feed.people[c.id].visible).toBe(c.ride!.seat >= 0);
    for (const c of seated) expect(feed.people[c.id].pose).toBe('sit');
  });

  it('takes someone who changes their mind on board to the next station first', () => {
    const { sim, say, c, until } = town();
    say('mine');
    until(() => c.ride?.phase === 'aboard' && trainAt(sim.time, c.ride.train).speed > 10);
    say('fish');
    expect(c.ride?.phase).toBe('aboard');
    until(() => c.phase === 'doing', 2 * TRAIN_PERIOD + rideBetween('town', 'mountain'));
    expect(c.activity).toBe('fish');
    expect(c.y).toBeLessThan(1);
  });

  it('lets someone on the platform walk off when they get something else to do', () => {
    const { say, c, until } = town();
    say('mine');
    until(() => c.ride?.phase === 'wait');
    say('fish');
    expect(c.ride).toBe(null);
    until(() => c.phase === 'doing');
  });

  it('lets trains go by for a medal winner, until the cameras have been to them', () => {
    const { sim, say, c, until } = town();
    say('mine');
    until(() => c.ride?.phase === 'wait' && !c.moving);
    const after = sim.time + 80;
    c.finds.push({ item: 'straw-hat', story: 'won a straw hat', prize: true, after, medal: { kind: 'silver', event: 'Arena' } });
    let trains = 0, was = false;
    until(() => {
      if (!c.show) expect(c.ride?.phase).toBe('wait');
      const now = trainIn('town', sim.time) !== null;
      if (now && !was) trains++;
      was = now;
      return !!c.show;
    });
    expect(sim.time).toBeGreaterThanOrEqual(after);
    expect(trains).toBeGreaterThan(0);
    until(() => c.ride?.phase === 'aboard');
    expect(c.finds).toHaveLength(0);
  });
});

describe('the sky rays', () => {
  it.each(RAY_LINES)('fly without a jump, high enough above the land, and one is soon at each stop: %s', (line) => {
    const last = [0, 0], fast = 5.1;
    for (let t = 0; t < roundOn(line) * 2; t += 0.1) {
      for (let i = 0; i < raysOn(line); i++) {
        const a = rayPlace(rayAt(t, i, line).s, line), b = rayPlace(rayAt(t + 0.1, i, line).s, line), { at } = rayAt(t, i, line);
        expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(fast * 1.6);
        if (at) expect(a.y).toBeCloseTo(NESTS[at].y, 1);
        else expect(a.y - groundHeight(a.x, a.z), `${a.x} ${a.z}`).toBeGreaterThan(-0.1);
      }
      RAY_STOPS[line].forEach((stop, i) => { if (rayIn(stop, t, line) !== null) last[i] = t; else expect(t - last[i]).toBeLessThan(line === 'laugh' ? 60 : 120); });
    }
  });

  it('never come near each other', () => {
    for (let t = 0; t < roundOn('laugh') * 2; t += 0.25) {
      const all = RAY_LINES.flatMap((line) => Array.from({ length: raysOn(line) }, (_, i) => rayPlace(rayAt(t, i, line).s, line)));
      all.forEach((a, i) => all.slice(0, i).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(40)));
    }
  });

  it('take people to Last Laugh Island and home again, and out of everybody\'s sight only while they fly', () => {
    const { sim, say, people, until } = town(40, 3);
    people.forEach((_, i) => say('tame', i));
    const flown = new Set<number>(), there = new Set<number>();
    let seats = 0;
    until(() => {
      const aboard = people.filter((c) => c.ride?.phase === 'aboard' && c.ride.line !== 'rail');
      for (const c of aboard) flown.add(c.id);
      seats = Math.max(seats, aboard.filter((c) => c.ride!.seat >= 0).length);
      // Nobody sits on somebody else's lap.
      const taken = aboard.filter((c) => c.ride!.seat >= 0).map((c) => `${c.ride!.line} ${c.ride!.train} ${c.ride!.seat}`);
      expect(new Set(taken).size).toBe(taken.length);
      for (const c of people) if (c.taming) {
        there.add(c.id);
        // The others walked, or took the train.
        if (c.taming.glade.isle) expect(flown).toContain(c.id);
      }
      return there.size >= 37;
    }, 1000);
    expect(flown.size).toBeGreaterThan(5);
    expect(seats).toBeGreaterThan(2);
    for (const c of people) if (Math.hypot(c.x, c.z) > 160) expect(sim.placeOf(c)).not.toBe('Out in the streets');
    const n = people.findIndex((c) => onLaughIsland(c.x, c.z)), c = people[n];
    say('fish', n);
    until(() => c.phase === 'doing' && c.activity === 'fish', 600);
    expect(c.z).toBeGreaterThan(0);
  });
});
