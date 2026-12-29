import { describe, expect, it } from 'vitest';
import { animalMotion, SPECIES } from '../../models/animals';
import { PET_KINDS, PET_LOOKS, type CommandName, type GameEvent } from '../../shared';
import { LocalFeed } from '../feed';
import type { Character } from '../sim/character';
import { isOn, PLOTS } from '../sim/plots';
import { Sim } from '../sim/sim';
import { FIELD } from './meadow';
import { lessonsWith, petOf } from './pets';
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
  it('takes a beginner out to the animals, and home with a pet before long', () => {
    const { sim, people: [c] } = meadowOf(1);
    keepAwake([c]);
    const seen = new Set<string>();
    let minutes = 0;
    for (; !c.pets.length && minutes < 25; minutes += 0.2 / 60) {
      sim.tick(0.2);
      if (c.taming) {
        seen.add(c.taming.task);
        expect(isOn(PLOTS.meadow, c.x, c.z)).toBe(true);
      }
    }
    expect(c.pets).toHaveLength(1);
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
    expect(people.filter((c) => c.pets.length).length).toBeGreaterThan(100);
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

describe('pets', () => {
  const owner = () => {
    const sim = new Sim({ residents: 0, seed: 4 }), c = say(sim, 'Ana', 'birth')!;
    c.pets = [{ kind: 'pig', name: 'Truffle', look: 1 }, { kind: 'duck', name: 'Gus', look: 0 }, { kind: 'fox', name: 'Fig', look: 2 }];
    return { sim, c };
  };

  it('has the best one go along until the player chooses', () => {
    const { sim, c } = owner();
    expect(petOf(c)?.kind).toBe('fox');
    expect(sim.follow(c.id, 'duck')).toEqual({ ok: true });
    expect(petOf(c)?.kind).toBe('duck');
    expect(sim.profile(c.id)?.follower).toBe('duck');
    expect(sim.follow(c.id, 'bear')).toEqual({ ok: false, reason: 'no-such-pet' });
    expect(sim.follow(999, 'duck')).toEqual({ ok: false, reason: 'no-such-character' });
    sim.follow(c.id, null);
    expect(petOf(c)).toBeNull();
    expect(sim.profile(c.id)?.follower).toBeNull();
  });

  it('teaches only what it knows, and only while it is there', () => {
    const { sim, c } = owner();
    sim.follow(c.id, 'duck');
    expect(lessonsWith(c, 'Fishing')).toBeCloseTo(1.05);
    expect(lessonsWith(c, 'Mining')).toBe(1);
    sim.follow(c.id, null);
    expect(lessonsWith(c, 'Fishing')).toBe(1);
  });

  it('comes back with its owner after a restart', () => {
    const { sim, c } = owner();
    sim.follow(c.id, 'duck');
    const { key, data } = sim.save(c.id), again = new Sim({ residents: 0, seed: 9 });
    // Whatever else is written there, an animal that this version doesn't know is left out.
    const saved = JSON.parse(JSON.stringify(data));
    saved.pets.push({ kind: 'dragon', name: 'Puff', look: 0 });
    again.restore(new Map([[key, saved]]), sim.age);
    const back = again.byUser.get('id-Ana')!;
    expect(back.pets).toEqual(c.pets);
    expect(petOf(back)?.name).toBe('Gus');
  });

  it('is on the page only while it can walk along', () => {
    const { sim, c } = owner(), feed = new LocalFeed(sim);
    sim.tick(1);
    feed.sync();
    expect(feed.people[c.id].pet?.name).toBe('Fig');
    c.inside = true;
    feed.sync();
    expect(feed.people[c.id].pet).toBeNull();
  });

  it('has a shape for every look, and movements that a graphics card can hold', () => {
    for (const kind of PET_KINDS) expect(SPECIES[kind].coats.length).toBeLessThanOrEqual(PET_LOOKS);
    const { width, height } = animalMotion().texture.image as { width: number; height: number };
    expect(Math.max(width, height)).toBeLessThanOrEqual(4096);
  });
});
