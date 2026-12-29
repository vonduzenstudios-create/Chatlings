import { describe, expect, it } from 'vitest';
import { animalMotion, SPECIES } from '../../models/animals';
import { MOB_KINDS, MOB_LOOKS, type CommandName, type GameEvent } from '../../shared';
import { LocalFeed } from '../feed';
import type { Character } from '../sim/character';
import { isOn, PLOTS } from '../sim/plots';
import { Sim } from '../sim/sim';
import { FIELD } from './meadow';
import { landsCharge, lessonsWith, ORB, summonToCharge } from './summons';
import { whereIs } from './taming';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command });

/** A town of players who are all at the meadow already. */
function meadowOf(count: number, taming = 0, seed = 3) {
  const sim = new Sim({ residents: 0, seed });
  const events: GameEvent[] = [];
  sim.onEvent((e) => events.push(e));
  const people = Array.from({ length: count }, (_, i) => {
    const c = say(sim, `P${i}`, 'birth')!;
    say(sim, `P${i}`, 'tame');
    c.skills.Taming = taming;
    c.awakeUntil = Infinity;
    return c;
  });
  for (let i = 0; i < 600 && !people.every((c) => c.taming); i++) sim.tick(1);
  expect(people.every((c) => c.taming)).toBe(true);
  events.length = 0;
  return { sim, people, events };
}
const keepAwake = (people: Character[]) => { for (const c of people) c.awakeUntil = Infinity; };

describe('taming', () => {
  it('takes a beginner out to the animals, and home with a mob before long', () => {
    const { sim, people: [c] } = meadowOf(1);
    keepAwake([c]);
    const seen = new Set<string>();
    let minutes = 0;
    for (; !c.mobs.length && minutes < 25; minutes += 0.2 / 60) {
      sim.tick(0.2);
      if (c.taming) {
        seen.add(c.taming.task);
        expect(isOn(PLOTS.meadow, c.x, c.z)).toBe(true);
      }
    }
    expect(c.mobs).toHaveLength(1);
    expect((c.skills.Taming ?? 0) + (c.progress.Taming ?? 0)).toBeGreaterThan(0);
    for (const task of ['waiting', 'walking', 'creeping', 'offering']) expect(seen).toContain(task);
  });

  it('pays people for the animals that go to the farms, and masters more', () => {
    const earn = (taming: number) => {
      const { sim, people } = meadowOf(4, taming, 8);
      keepAwake(people);
      const before = people.reduce((n, c) => n + c.coins + c.banked, 0);
      sim.tick(40 * 60);
      return (people.reduce((n, c) => n + c.coins + c.banked, 0) - before) / 4 / 40;
    };
    const beginner = earn(0), master = earn(900);
    expect(beginner).toBeGreaterThan(1);
    expect(master).toBeGreaterThan(beginner * 2);
    expect(master).toBeLessThan(30);
  });

  it('gives everybody in a big crowd something to do, a few of them in the field at a time', () => {
    const { sim, people } = meadowOf(400);
    keepAwake(people);
    let out = 0;
    for (let i = 0; i < 6 * 60; i++) {
      sim.tick(1);
      out = Math.max(out, people.filter((c) => c.taming && c.taming.task !== 'waiting').length);
    }
    expect(out).toBeGreaterThan(5);
    expect(out).toBeLessThan(40);
    expect(people.filter((c) => (c.skills.Taming ?? 0) > 0 || c.progress.Taming).length).toBe(400);
    expect(people.filter((c) => c.mobs.length).length).toBeGreaterThan(100);
    // Everybody has a place of their own by the fence.
    const waiting = people.filter((c) => c.taming?.task === 'waiting');
    expect(new Set(waiting.map((c) => `${c.x.toFixed(2)} ${c.z.toFixed(2)}`)).size).toBeGreaterThan(waiting.length * 0.9);
  });

  it('lets people leave at any moment, and lets go of the animal', () => {
    const left = new Set<string>();
    const { sim, people } = meadowOf(8, 100);
    keepAwake(people);
    for (let i = 0; i < 6000 && left.size < 7; i++) {
      sim.tick(0.25);
      const c = people.find((p) => p.taming && p.activity === 'tame' && !left.has(p.taming.task));
      if (c) {
        left.add(c.taming!.task);
        say(sim, c.name, 'fish');
        sim.tick(12);
        expect(c.taming).toBeNull();
        say(sim, c.name, 'tame');
      }
      for (const b of sim.meadow.herd as readonly { tamer?: { c: Character } | null }[]) if (b.tamer) expect(b.tamer.c.taming).toBe(b.tamer);
    }
    expect(left.size).toBeGreaterThanOrEqual(7);
  });

  it('keeps the animals in the field, or on their way through the trees', () => {
    const { sim, people } = meadowOf(6, 200, 11);
    keepAwake(people);
    for (let i = 0; i < 1800; i++) {
      sim.tick(1);
      for (const b of sim.meadow.herd) {
        const { x, z } = whereIs(b, sim.time);
        expect(Number.isFinite(x + z)).toBe(true);
        expect(x).toBeGreaterThan(FIELD.x0 - 40);
        expect(x).toBeLessThan(FIELD.x1 + 40);
        expect(z).toBeLessThan(FIELD.z1 + 3);
      }
    }
  });

  it('has a unicorn now and then, but never for long', () => {
    const { sim } = meadowOf(1);
    let there = 0, visits = 0, was = false;
    for (let i = 0; i < 6 * 360; i++) {
      sim.tick(10);
      const is = sim.meadow.herd.some((b) => b.kind === 'unicorn');
      if (is) there++;
      if (is && !was) visits++;
      was = is;
    }
    expect(visits).toBeGreaterThan(5);
    expect(visits).toBeLessThan(16);
    expect(there / (6 * 360)).toBeLessThan(0.25);
  });
});

describe('mobs', () => {
  const owner = () => {
    const sim = new Sim({ residents: 0, seed: 4 }), c = say(sim, 'Ana', 'birth')!;
    c.mobs = [{ kind: 'pig', name: 'Truffle', look: 1 }, { kind: 'duck', name: 'Gus', look: 0 }, { kind: 'sheep', name: 'Fig', look: 2 }];
    sim.tick(8);
    return { sim, c };
  };

  it('come out of their orbs at work they are good at, a small part of the time', () => {
    const { sim, c } = owner();
    say(sim, 'Ana', 'fish');
    const out = new Map<string, number>();
    let total = 0;
    for (let i = 0; i < 3600; i++) {
      sim.tick(1);
      if (!c.summon) continue;
      total++;
      out.set(c.summon.mob.kind, (out.get(c.summon.mob.kind) ?? 0) + 1);
      if (c.summon.mob.kind === 'duck') expect(lessonsWith(c, 'Fishing')).toBeCloseTo(1.3);
      expect(lessonsWith(c, 'Mining')).toBe(1);
    }
    expect([...out.keys()].sort()).toEqual(['duck', 'pig']);
    expect(total / 3600).toBeGreaterThan(0.05);
    expect(total / 3600).toBeLessThan(0.25);
  });

  it('stay in there while their owner rests, and go back when the work is over', () => {
    const { sim, c } = owner();
    say(sim, 'Ana', 'fish');
    while (!c.summon) sim.tick(0.5);
    say(sim, 'Ana', 'home');
    sim.tick(ORB.back + 0.2);
    expect(c.summon).toBeNull();
    // Until she thinks of something to do by herself.
    for (let i = 0; i < 200 && c.activity === 'home'; i++) { sim.tick(1); if (c.activity === 'home') expect(c.summon).toBeNull(); }
    expect(lessonsWith(c, 'Fishing')).toBe(1);
  });

  it('send their best one into a battle, which hits once', () => {
    const { sim, c } = owner();
    summonToCharge(c, sim.time, { x: c.x + 3, y: c.y, z: c.z }, null);
    expect(c.summon!.mob.kind).toBe('pig');
    expect(landsCharge(c, sim.time)).toBeNull();
    expect(landsCharge(c, sim.time + ORB.lands)?.harm).toBeGreaterThan(5);
    expect(landsCharge(c, sim.time + ORB.lands + 0.1)).toBeNull();
    // Nothing is learned from a pig in full flight.
    expect(lessonsWith(c, 'Fishing')).toBe(1);
  });

  it('come back with their owner after a restart', () => {
    const { sim, c } = owner();
    const { key, data } = sim.save(c.id), again = new Sim({ residents: 0, seed: 9 });
    // Whatever else is written there, an animal that this version doesn't know is left out.
    const saved = JSON.parse(JSON.stringify(data));
    saved.mobs.push({ kind: 'dragon', name: 'Puff', look: 0 });
    again.restore(new Map([[key, saved]]), sim.age);
    expect(again.byUser.get('id-Ana')!.mobs).toEqual(c.mobs);
  });

  it('are on the page only while they are out', () => {
    const { sim, c } = owner(), feed = new LocalFeed(sim);
    feed.sync();
    expect(feed.people[c.id].summon).toBeNull();
    const { rev } = feed.people[c.id];
    summonToCharge(c, sim.time, { x: c.x + 3, y: c.y, z: c.z }, null);
    feed.sync();
    expect(feed.people[c.id].summon?.mob.name).toBe('Truffle');
    expect(feed.people[c.id].rev).toBeGreaterThan(rev);
    sim.tick(5);
    feed.sync();
    expect(feed.people[c.id].summon).toBeNull();
  });

  it('has a shape for every look, and movements that a graphics card can hold', () => {
    for (const kind of MOB_KINDS) expect(SPECIES[kind].coats.length).toBeLessThanOrEqual(MOB_LOOKS);
    const { width, height } = animalMotion().texture.image as { width: number; height: number };
    expect(Math.max(width, height)).toBeLessThanOrEqual(4096);
  });
});
