import { describe, expect, it } from 'vitest';
import { type CommandName, PLACE_NAMES } from '../../shared';
import { BUS_STOPS } from '../coach/roads';
import { EVENTS } from './events';
import { Sim } from './sim';

/** The games that people take a bus or a cable car to. */
const AWAY = EVENTS.filter((e) => e.kind === 'game' && (e.places[0] in BUS_STOPS || e.id === 'ice' || e.id === 'cheese'));

describe('events out of town', () => {
  it('are the ones that need the time', () => expect(AWAY.length).toBeGreaterThan(8));

  it.each(AWAY.map((e) => [e.id, e] as const))('leave everybody time to get to %s', (id, def) => {
    const sim = new Sim({ residents: 0, seed: 12 });
    for (const e of sim.schedule.upcoming) e.start += 10_000;
    const say = (command: CommandName, from = 0, to = 24) => { for (let i = from; i < to; i++) sim.hear({ userId: `u${i}`, name: `P${i}`, color: null, command }); };
    say('birth');
    // Some are up in the mountains and in the forest when it is announced.
    say('mine', 0, 3);
    say('chop', 3, 6);
    for (let t = 0; t < 120; t += 0.25) sim.tick(0.25);
    sim.schedule.bringForward(id, sim.time + 1);
    for (let t = 0; t < 2; t += 0.25) sim.tick(0.25);
    const { start } = sim.schedule.open!;
    expect(start - sim.time).toBeLessThan(def.gathers);
    say(def.command.slice(1) as CommandName);
    expect(sim.schedule.open!.joined.size).toBe(24);
    while (sim.time < start - 0.5) sim.tick(0.25);
    // A few may still be on their way through a large place, to where they start. Nobody is on the bus or in a cabin any more.
    expect(sim.characters.filter((c) => c.game?.task === 'waiting').length).toBeGreaterThan(6);
    const others = sim.characters.filter((c) => c.game?.task !== 'waiting' && sim.placeOf(c) !== PLACE_NAMES[def.places[0]]);
    expect(others.map((c) => `${c.name}: ${c.game?.task} at ${sim.placeOf(c)}`)).toEqual([]);
  });
});
