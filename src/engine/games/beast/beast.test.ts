import { describe, expect, it } from 'vitest';
import { LocalFeed } from '../../feed';
import { RAIL, RAIL_Z } from '../../sim/rail';
import { groundHeight } from '../../sim/land';
import { Sim } from '../../sim/sim';
import { WON_FOR } from '../runner';
import { OPENING, worthOf, type BeastAttack } from './beast';
import { beastAt, END_Z, START_Z, toBeast, toWorld, wayLeft, type BeastFacts } from './moves';

const say = (sim: Sim, name: string, command: 'birth' | 'defend') => sim.hear({ userId: name, name, color: null, command })!;

/** A town in which `players` people have typed !defend and the beast is about to rise. */
function attack(players: number, seed = 1, residents = 20) {
  const sim = new Sim({ residents, seed });
  for (const e of sim.schedule.upcoming) e.start += 10_000;
  const names = Array.from({ length: players }, (_, i) => `P${i}`);
  for (const n of names) say(sim, n, 'birth');
  sim.schedule.bringForward('beast', sim.time + 1);
  sim.tick(2);
  for (const n of names) say(sim, n, 'defend');
  while (sim.games.stage === 'gathering') sim.tick(1);
  return { sim, game: sim.games.game as BeastAttack };
}

/** Runs on until there is a result. `each` sees every step. */
function untilOver(sim: Sim, game: BeastAttack, each?: () => void) {
  const began = sim.time;
  while (!game.result && sim.time - began < 400) { sim.tick(0.1); each?.(); }
  return sim.time - began;
}

describe('the beast attack', () => {
  it('has mobs charge at its legs, once each', () => {
    const { sim, game } = attack(12, 3, 0);
    for (const d of game.all) { d.p.c.mobs = [{ kind: 'boltbeard', name: 'Kevin', look: 0 }]; d.charged = false; }
    const charges = new Map<number, Set<number>>();
    untilOver(sim, game, () => {
      for (const { p: { c } } of game.all) if (c.summon?.charge) {
        charges.set(c.id, (charges.get(c.id) ?? new Set()).add(c.summon.at));
        expect(Math.hypot(c.summon.charge.x - c.x, c.summon.charge.z - c.z)).toBeLessThan(25);
      }
    });
    expect(charges.size).toBeGreaterThan(8);
    for (const times of charges.values()) expect(times.size).toBe(1);
  });

  it.each([[3, 2], [120, 5]])('lets %i players fight for two to four minutes, and ranks each of them once', (players, seed) => {
    const { sim, game } = attack(players, seed);
    const heard: string[] = [];
    sim.onEvent((e) => { if (e.kind === 'event-end') heard.push(e.text); });
    let deepest = 0, flew = 0;
    const took = untilOver(sim, game, () => {
      for (const { p, task } of game.all) {
        if (task !== 'fly' && task !== 'ride' && task !== 'leap') deepest = Math.min(deepest, p.c.y);
        else if (task === 'fly') flew = Math.max(flew, p.c.y);
        expect(Number.isFinite(p.c.x + p.c.y + p.c.z)).toBe(true);
      }
    });
    expect(took).toBeGreaterThan(80);
    expect(took).toBeLessThan(240);
    // Up to the neck, never further down.
    expect(deepest).toBeGreaterThan(-1.7);
    expect(flew).toBeGreaterThan(4);
    const { places, lost } = game.result!;
    const ranked = places.flat();
    expect(ranked).toHaveLength(game.all.length);
    expect(new Set(ranked).size).toBe(game.all.length);
    expect(!lost).toBe(game.health <= 0);
    const worth = ranked.map((c) => worthOf(game.all.find((d) => d.p.c === c)!));
    expect(worth).toEqual([...worth].sort((a, b) => b - a));
    sim.tick(WON_FOR + 6);
    expect(heard).toHaveLength(1);
    expect(sim.schedule.open).toBeNull();
    // Back in town, on their feet and in one piece.
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
    expect(sim.characters.every((c) => c.y > -2 && c.y < 30)).toBe(true);
  }, 30_000);

  it('ends with everybody winning once its health is gone', () => {
    const { sim, game } = attack(20, 3);
    sim.tick(OPENING + 15);
    const resident = game.all.find((d) => !d.p.c.userId)!;
    resident.damage = 5000;
    game.health = 1;
    untilOver(sim, game);
    expect(game.part).toBe('fall');
    expect(game.result).toMatchObject({ together: expect.any(String) });
    expect(game.result!.lost).toBeFalsy();
    sim.tick(1);
    expect(sim.takeMoments().filter((m) => m.kind === 'winner')).toHaveLength(1);
    // The medal, the title and the place on its head are all for the same person, also when that is a resident.
    expect(resident.p.c.medals.gold).toBe(1);
    expect(game.result!.note).toContain(resident.p.c.name);
    expect(game.facts().champion).toBe(resident.p.c.id);
    sim.tick(WON_FOR + 6);
    // Nobody is left standing in the air once the beast has gone, on its head or anywhere else.
    expect(sim.characters.every((c) => c.game === null && (c.voyage || c.y - Math.max(0, groundHeight(c.x, c.z)) < 1.5))).toBe(true);
  }, 30_000);

  it('gets through when nobody can hurt it, and has no winner then', () => {
    const { sim, game } = attack(20, 4);
    const coins = game.all.map((d) => d.p.c.coins);
    untilOver(sim, game, () => { game.health = game.most; });
    expect(game.part).toBe('lost');
    expect(game.result!.lost).toBe(true);
    expect(game.board().bar).toBeUndefined();
    sim.tick(1);
    expect(sim.takeMoments().filter((m) => m.kind === 'winner')).toHaveLength(0);
    expect(sim.results).toMatchObject({ together: 'The beast got through', medals: [] });
    // No medals, but a little something for everybody.
    expect(game.all.every((d, i) => d.p.c.coins > coins[i])).toBe(true);
    expect(game.all.every((d) => Object.values(d.p.c.medals).every((n) => n === 0))).toBe(true);
    sim.tick(WON_FOR + 6);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
  }, 30_000);

  it('makes room for people who are a few seconds late, and gives the beast more health for each', () => {
    const { sim, game } = attack(10);
    const { most } = game, { entered } = sim.games;
    say(sim, 'Late', 'birth');
    say(sim, 'Late', 'defend');
    expect(sim.games.entered).toBe(entered + 1);
    expect(game.most).toBeGreaterThan(most);
    sim.tick(OPENING + 6);
    expect(game.all.at(-1)!.p.task).toBe('playing');
  });

  it('never goes back on what it has told the pages, and tells them in time', () => {
    const { sim, game } = attack(30, 7);
    const feed = new LocalFeed(sim);
    untilOver(sim, game, () => {
      // What goes over the line is JSON.
      const { acts } = JSON.parse(JSON.stringify(game.facts())) as BeastFacts;
      const { z } = beastAt(acts, sim.time);
      expect(z).toBeGreaterThan(END_Z - 0.1);
      expect(z).toBeLessThanOrEqual(START_Z);
      expect(acts.at(-1)!.until).toBeGreaterThan(sim.time + (game.part === 'lost' ? -1 : 1));
      expect(acts.length).toBeLessThan(12);
    });
    feed.sync();
    expect(feed.status()?.game?.id).toBe('beast');
  }, 30_000);
});

describe('its place in the world', () => {
  it('turns places on the beast into places in town and back', () => {
    const b = { x: 2, z: 40, yaw: Math.PI + 0.3 };
    const at = toWorld(b, 3, 5), back = toBeast(b, at.x, at.z);
    expect(back.x).toBeCloseTo(3);
    expect(back.z).toBeCloseTo(5);
    expect(wayLeft(START_Z)).toBeGreaterThan(wayLeft(END_Z));
  });

  it('has a straight railway line past the beach, which is how it knows where the trains are', () => {
    const middle = RAIL.nearest(0, RAIL_Z, 5)!.s;
    for (const x of [-40, -7, 0, 7, 40]) {
      expect(RAIL.at(middle + x).x).toBeCloseTo(x, 1);
      expect(RAIL.at(middle + x).z).toBeCloseTo(RAIL_Z, 1);
    }
  });

  it('has medics, who get those who are out cold back into the fight', () => {
    const { sim, game } = attack(60, 6, 0);
    const { all } = game;
    // One of them at least is asked to, although nobody here has ever typed !heal.
    expect(all.some((d) => d.medic) || all.every((d) => d.p.c.userId)).toBe(true);
    for (const d of all.slice(0, 6)) d.medic = true;
    const helped = new Set<string>();
    let alone = 0;
    untilOver(sim, game, () => {
      for (const d of all) {
        if (d.task !== 'tend') continue;
        expect(d.medic).toBe(true);
        expect(Math.hypot(d.p.c.x - d.patient!.p.c.x, d.p.c.z - d.patient!.p.c.z)).toBeLessThan(2.2);
        helped.add(d.patient!.p.c.name);
      }
      const patients = all.flatMap((d) => (d.patient ? [d.patient] : []));
      // Nobody has two of them at a time.
      if (new Set(patients).size < patients.length) alone++;
    });
    expect(alone).toBe(0);
    expect(helped.size).toBeGreaterThan(3);
    const medics = all.filter((d) => d.revived > 0);
    expect(medics.length).toBeGreaterThan(1);
    expect(medics.every((d) => (d.p.c.skills.Healing ?? 0) >= 0 && d.medic)).toBe(true);
    // They still throw things at it when nobody needs them.
    expect(medics.some((d) => d.damage > 0)).toBe(true);
  }, 30_000);

  it('makes medics of the people who are medics in everyday life', () => {
    const sim = new Sim({ residents: 20, seed: 8 });
    for (const e of sim.schedule.upcoming) e.start += 10_000;
    const heals = say(sim, 'Medic', 'birth');
    sim.hear({ userId: 'Medic', name: 'Medic', color: null, command: 'heal' });
    sim.schedule.bringForward('beast', sim.time + 1);
    sim.tick(2);
    say(sim, 'Medic', 'defend');
    while (sim.games.stage === 'gathering') sim.tick(1);
    expect((sim.games.game as BeastAttack).all.find((d) => d.p.c === heals)!.medic).toBe(true);
  });
});
