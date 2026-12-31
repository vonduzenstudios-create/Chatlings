import { describe, expect, it } from 'vitest';
import { animalMotion, SPECIES } from '../../models/animals';
import { BIOME_IDS, MOB_KINDS, MOB_LOOKS, MOBS, type CommandName, type GameEvent } from '../../shared';
import { LocalFeed } from '../feed';
import type { Character } from '../sim/character';
import { Sim } from '../sim/sim';
import { GLADE, inWilds, onLaughIsland, WILD_CORNERS } from '../wilds/land';
import { groundHeight } from '../sim/land';
import { landsCharge, lessonsWith, ORB, summonToCharge } from './summons';
import { whereIs } from './taming';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command });

/** A town of players who are all out in the wild already. */
function wildsOf(count: number, taming = 0, seed = 3) {
  const sim = new Sim({ residents: 0, seed });
  // No events, so nobody is called away.
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  const events: GameEvent[] = [];
  sim.onEvent((e) => events.push(e));
  const people = Array.from({ length: count }, (_, i) => {
    const c = say(sim, `P${i}`, 'birth')!;
    say(sim, `P${i}`, 'tame');
    c.skills.Taming = taming;
    c.awakeUntil = Infinity;
    return c;
  });
  const been = new Set<Character>();
  for (let i = 0; i < 1200 && been.size < count; i++) { sim.tick(1); for (const c of people) if (c.taming) been.add(c); }
  expect(been.size).toBe(count);
  events.length = 0;
  return { sim, people, events };
}
const keepAwake = (people: Character[]) => { for (const c of people) c.awakeUntil = Infinity; };

describe('taming', () => {
  it('takes a beginner out to a glade, and home with a mob before long', () => {
    const { sim, people: [c] } = wildsOf(1);
    keepAwake([c]);
    const seen = new Set<string>();
    let minutes = 0;
    for (; !c.mobs.length && minutes < 40; minutes += 0.2 / 60) {
      sim.tick(0.2);
      if (!c.taming) continue;
      const { task, glade, beast } = c.taming;
      seen.add(task);
      expect(Math.hypot(c.x - glade.x, c.z - glade.z)).toBeLessThan(GLADE.edge);
      expect(Math.abs(c.y - groundHeight(c.x, c.z))).toBeLessThan(0.3);
      if (beast) expect(MOBS[beast.kind].biome).toBe(glade.biome);
    }
    expect(c.mobs).toHaveLength(1);
    expect((c.skills.Taming ?? 0) + (c.progress.Taming ?? 0)).toBeGreaterThan(0);
    for (const task of ['waiting', 'walking', 'creeping', 'offering']) expect(seen).toContain(task);
  });

  it('gets everybody to their first creatures within minutes, also when many set out at once', () => {
    for (const count of [40, 600]) {
      const sim = new Sim({ residents: 0, seed: 5 }), there = new Map<Character, number>();
      sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
      const people = Array.from({ length: count }, (_, i) => { say(sim, `P${i}`, 'birth'); return say(sim, `P${i}`, 'tame')!; });
      keepAwake(people);
      const hurt = new Set<Character>();
      while (sim.time < 540) { sim.tick(1); for (const c of people) { if (c.taming && !there.has(c)) there.set(c, sim.time); if (c.brawl || c.care) hurt.add(c); } }
      const times = people.filter((c) => !hurt.has(c)).map((c) => there.get(c) ?? Infinity).sort((a, b) => a - b);
      expect(times[times.length >> 1]).toBeLessThan(270);
      expect(times.at(-1)).toBeLessThan(500);
    }
  });

  it('shows people different landscapes, each with creatures of its own', () => {
    const { sim, people: [c] } = wildsOf(1, 300);
    keepAwake([c]);
    const been = new Set<string>();
    for (let i = 0; i < 150 * 60; i++) { sim.tick(1); if (c.taming) been.add(c.taming.glade.biome); }
    expect(been.size).toBeGreaterThan(3);
    for (const id of BIOME_IDS) expect(MOB_KINDS.filter((k) => MOBS[k].biome === id).length).toBeGreaterThan(2);
    for (const b of sim.wilds.herd) expect(sim.world.glades.filter((g) => g.biome === MOBS[b.kind].biome).some((g) => Math.hypot(whereIs(b, sim.time).x - g.x, whereIs(b, sim.time).z - g.z) < GLADE.edge)).toBe(true);
  });

  it('pays people for the creatures they befriend, and masters more', () => {
    const earn = (taming: number) => {
      const { sim, people } = wildsOf(4, taming, 8);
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

  it('gives everybody in a big crowd something to do, spread over the country, and only a few in the middle of a glade', () => {
    const { sim, people } = wildsOf(400);
    keepAwake(people);
    let out = 0;
    for (let i = 0; i < 6 * 60; i++) {
      sim.tick(1);
      for (const g of sim.world.glades) out = Math.max(out, people.filter((c) => c.taming?.glade === g && !['waiting', 'returning'].includes(c.taming.task)).length);
    }
    expect(out).toBeGreaterThan(2);
    expect(out).toBeLessThan(7);
    expect(new Set(people.map((c) => c.taming?.glade.id)).size).toBeGreaterThan(9);
    expect(people.filter((c) => (c.skills.Taming ?? 0) > 0 || c.progress.Taming).length).toBeGreaterThan(390);
    expect(people.filter((c) => c.mobs.length).length).toBeGreaterThan(100);
    // Everybody has a place of their own at the edge.
    const waiting = people.filter((c) => c.taming?.task === 'waiting');
    expect(new Set(waiting.map((c) => `${c.x.toFixed(2)} ${c.z.toFixed(2)}`)).size).toBeGreaterThan(waiting.length * 0.9);
  });

  it('lets people leave at any moment, and lets go of the creature', () => {
    const left = new Set<string>();
    const { sim, people } = wildsOf(8, 100);
    keepAwake(people);
    for (let i = 0; i < 12000 && left.size < 7; i++) {
      sim.tick(0.25);
      const c = people.find((p) => p.taming && p.activity === 'tame' && !left.has(p.taming.task));
      if (c) {
        left.add(c.taming!.task);
        say(sim, c.name, 'fish');
        sim.tick(12);
        expect(c.taming).toBeNull();
        say(sim, c.name, 'tame');
      }
      for (const b of sim.wilds.herd as readonly { tamer?: { c: Character } | null }[]) if (b.tamer) expect(b.tamer.c.taming).toBe(b.tamer);
    }
    expect(left.size).toBeGreaterThanOrEqual(7);
  });

  it('happens all over the mainland, with the creatures that suit each place', () => {
    const sim = new Sim({ residents: 0, seed: 4 }), met = new Set<string>();
    sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
    const people = Array.from({ length: 40 }, (_, i) => { const c = say(sim, `P${i}`, 'birth')!; say(sim, `P${i}`, 'tame'); return c; });
    keepAwake(people);
    for (let i = 0; i < 900; i++) {
      sim.tick(1);
      for (const c of people) {
        const { glade: g, beast } = c.taming ?? {};
        if (!g || g.isle || inWilds(g.x, g.z)) continue;
        expect(sim.placeOf(c)).toBe(g.title);
        expect(Math.hypot(c.x - g.x, c.z - g.z)).toBeLessThan(GLADE.edge * g.size);
        expect(Math.abs(c.y - groundHeight(c.x, c.z))).toBeLessThan(0.3);
        if (beast) { expect(MOBS[beast.kind].biome).toBe(g.biome); met.add(g.title!); }
      }
    }
    for (const g of WILD_CORNERS) expect(met).toContain(g.title);
    // Those that the game found by itself, too.
    expect(met.size).toBeGreaterThan(WILD_CORNERS.length + 1);
  });

  it('happens on Last Laugh Island too, until a battle starts there', () => {
    const sim = new Sim({ residents: 20, seed: 3 });
    sim.schedule.held = true;
    const people = Array.from({ length: 80 }, (_, i) => { const c = say(sim, `P${i}`, 'birth')!; say(sim, `P${i}`, 'tame'); return c; });
    keepAwake(people);
    const there = () => people.filter((c) => !c.arena && (onLaughIsland(c.x, c.z) || c.ride?.line === 'laugh'));
    const met = new Set<string>();
    for (let i = 0; i < 900; i++) {
      sim.tick(1);
      for (const c of there()) {
        if (!c.ride) expect(Math.abs(c.y - groundHeight(c.x, c.z)), `${c.x} ${c.z}`).toBeLessThan(0.3);
        if (c.taming?.beast) met.add(MOBS[c.taming.beast.kind].biome);
      }
    }
    expect(met.size).toBeGreaterThan(3);
    expect(there().length).toBeGreaterThan(4);
    sim.schedule.held = false;
    sim.schedule.bringForward('arena', sim.time);
    for (let i = 0; i < 200 && !sim.battleOnIsland; i++) sim.tick(0.5);
    // Those who were taken up from a glade don't go back to it when they are knocked out, but to the roost.
    for (let i = 0; i < 900 && sim.battleOnIsland; i++) { expect(there()).toHaveLength(0); sim.tick(1); }
    for (const c of people) if (!c.arena) expect(c.taming?.glade.isle).toBeFalsy();
  });

  it('keeps every creature in the middle of a glade', () => {
    const { sim, people } = wildsOf(6, 200, 11);
    keepAwake(people);
    for (let i = 0; i < 1800; i++) {
      sim.tick(1);
      for (const b of sim.wilds.herd) {
        const { x, z } = whereIs(b, sim.time);
        expect(Math.min(...sim.world.glades.map((g) => Math.hypot(x - g.x, z - g.z) - GLADE.roam * g.size))).toBeLessThan(3);
      }
    }
  });

  it('has a legendary one now and then, but never for long', () => {
    const { sim } = wildsOf(1);
    let there = 0, visits = 0, was = false;
    for (let i = 0; i < 6 * 360; i++) {
      sim.tick(10);
      const is = sim.wilds.herd.some((b) => MOBS[b.kind].grade === 'Legendary');
      if (is) there++;
      if (is && !was) visits++;
      was = is;
    }
    expect(visits).toBeGreaterThan(5);
    expect(visits).toBeLessThan(16);
    expect(there / (6 * 360)).toBeLessThan(0.3);
  });
});

describe('mobs', () => {
  const owner = () => {
    const sim = new Sim({ residents: 0, seed: 4 }), c = say(sim, 'Ana', 'birth')!;
    c.mobs = [{ kind: 'mudgeon', name: 'Truffle', look: 1 }, { kind: 'croakle', name: 'Gus', look: 0 }, { kind: 'shardle', name: 'Fig', look: 2 }];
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
      if (c.summon.mob.kind === 'croakle') expect(lessonsWith(c, 'Fishing')).toBeCloseTo(1.3);
      expect(lessonsWith(c, 'Mining')).toBe(1);
    }
    expect([...out.keys()].sort()).toEqual(['croakle', 'mudgeon']);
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

  it('send their best one at a giant beast, which hits once', () => {
    const { sim, c } = owner();
    summonToCharge(c, sim.time, { x: c.x + 3, y: c.y, z: c.z });
    expect(c.summon!.mob.kind).toBe('mudgeon');
    expect(landsCharge(c, sim.time)).toBeNull();
    expect(landsCharge(c, sim.time + ORB.lands)?.harm).toBeGreaterThan(5);
    expect(landsCharge(c, sim.time + ORB.lands + 0.1)).toBeNull();
    // Nothing is learned from a mudgeon in full flight.
    expect(lessonsWith(c, 'Fishing')).toBe(1);
  });

  it('come back with their owner after a restart', () => {
    const { sim, c } = owner();
    const { key, data } = sim.save(c.id), again = new Sim({ residents: 0, seed: 9 });
    // Whatever else is written there, a creature that this version doesn't know is left out.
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
    summonToCharge(c, sim.time, { x: c.x + 3, y: c.y, z: c.z });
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
