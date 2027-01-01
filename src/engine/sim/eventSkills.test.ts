import { describe, expect, it } from 'vitest';
import { EVENT_SKILLS, MAX_SKILL, SKILLS, type CommandName, type Skill, type SkilledEvent } from '../../shared';
import { EVENTS, type EventDef } from './events';
import { makeRng } from './rng';
import { Sim } from './sim';
import { goodDay } from './skills';

/** One round of an event with 24 people, three of whom have all of its main skills. Says whether one of those won. */
function play({ id, command }: EventDef, seed: number): boolean {
  const sim = new Sim({ residents: 0, seed }), names = Array.from({ length: 24 }, (_, i) => `v${i}`);
  const say = (name: string, what: string) => sim.hear({ userId: name, name, color: null, command: what as CommandName })!;
  const masters = names.map((n) => say(n, 'birth')).filter((_, i) => i % 8 === 3);
  for (const c of masters) for (const s of Object.keys(EVENT_SKILLS[id as SkilledEvent])) c.skills[s as Skill] = MAX_SKILL;
  const ahead = new Map(sim.characters.map((c) => [c.id, c.medals.gold]));
  sim.schedule.bringForward(id, sim.time + 1);
  sim.tick(2);
  for (const n of names) say(n, command.slice(1));
  while (!sim.schedule.live) sim.tick(1);
  while (sim.schedule.live) sim.tick(0.5);
  return masters.some((c) => c.medals.gold > ahead.get(c.id)!);
}

describe('skills in events', () => {
  it('has main skills for every event, and they add up to one', () => {
    expect(EVENTS.filter((e) => !(e.id in EVENT_SKILLS)).map((e) => e.id)).toEqual([]);
    for (const [id, parts] of Object.entries(EVENT_SKILLS)) {
      expect(Object.values(parts).reduce((a: number, b: number) => a + b, 0), id).toBeCloseTo(1, 9);
      for (const s of Object.keys(parts)) expect(SKILLS, id).toContain(s);
    }
  });

  // By chance alone one of them would win one round in eight, or one in three or so as part of a team.
  it.each(EVENTS.map((e) => [e.name, e] as const))('makes masters win %s most of the time', (_, event) => {
    const wins = (...seeds: number[]) => seeds.filter((seed) => play(event, seed)).length;
    let won = wins(1, 2, 3, 4, 5, 6);
    // Even a master who wins three rounds in four has bad luck now and then. Only then is there more to look at.
    if (won < 3) won += wins(7, 8, 9, 10, 11, 12) - 3;
    expect(won).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it('makes a good day count for more than a hundred points, and not for more than a thousand', () => {
    const random = makeRng(7);
    const wins = (able: number) => Array.from({ length: 4000 }, () => goodDay(random, able) > goodDay(random, 0)).filter(Boolean).length / 4000;
    expect(wins(0.1)).toBeGreaterThan(0.56);
    expect(wins(0.1)).toBeLessThan(0.68);
    expect(wins(1)).toBeGreaterThan(0.97);
  });
});
