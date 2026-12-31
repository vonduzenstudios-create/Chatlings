import { describe, expect, it } from 'vitest';
import { LocalFeed } from '../feed';
import { TESTER } from './character';
import { EVENTS } from './events';
import { AWAKE_FOR, Sim } from './sim';
import { SEATS, stallsAt } from './stands';

const say = (sim: Sim, userId: string, command: 'birth' | null = null) => sim.hear({ userId, name: userId, color: null, command })!;
/** A town without residents, with players who have gone quiet. */
function quietTown(away: number, prefix = 'u') {
  const sim = new Sim({ seed: 4, residents: 0 });
  sim.schedule.held = true;
  for (let i = 0; i < away; i++) sim.sendAway(say(sim, `${prefix}${i}`, 'birth'));
  return sim;
}
const seated = (sim: Sim) => { const feed = new LocalFeed(sim); feed.sync(); return feed.people.filter((p) => p.stall); };

describe('the stands', () => {
  it('have a limited number of seats with room between them, wherever an event has any', () => {
    const with100 = EVENTS.filter((e) => stallsAt(e.id).length);
    expect(with100.map((e) => e.id).sort()).toEqual(['bulls', 'chairs', 'cheese', 'cookoff', 'duels', 'gauntlet', 'ice', 'melee', 'paintball', 'race', 'skate', 'statues', 'triathlon']);
    for (const { id } of with100) {
      const all = stallsAt(id);
      expect(all.length, id).toBeGreaterThan(SEATS * 0.6);
      expect(all.length, id).toBeLessThanOrEqual(SEATS);
      for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), id).toBeGreaterThan(0.6);
    }
  });

  it('are empty without players who are away from chat, and never seat residents, test players or anybody who is active', () => {
    const sim = quietTown(3, TESTER);
    say(sim, 'busy', 'birth');
    sim.schedule.bringForward('melee', sim.time + 1);
    sim.tick(3);
    expect(sim.schedule.open?.def.id).toBe('melee');
    expect(seated(sim)).toHaveLength(0);
  });

  it('seat players who went quiet, until they say something', () => {
    const sim = quietTown(5);
    sim.schedule.bringForward('statues', sim.time + 1);
    expect(seated(sim)).toHaveLength(0);
    sim.tick(3);
    const there = seated(sim);
    expect(there).toHaveLength(5);
    // At home to everything but the pictures.
    expect(there.every((p) => !p.visible && p.stall!.hall === 'cathedral')).toBe(true);
    expect(sim.profileOfUser('u2')!.now).toBe('is watching the game of statues from the stands');
    say(sim, 'u2');
    expect(seated(sim).map((p) => p.name)).not.toContain('u2');
    expect(sim.profileOfUser('u2')!.asleep).toBe(false);
  });

  it('take somebody who fell silent by themselves, also on their first day, without a house', () => {
    const sim = quietTown(0), c = say(sim, 'new', 'birth');
    sim.tick(AWAKE_FOR + 240);
    expect(c.asleep).toBe(true);
    // They may still be on their way home, by train from the other end of the land.
    for (let i = 0; i < 600 && c.phase !== 'doing'; i++) sim.tick(1);
    sim.schedule.bringForward('race', sim.time + 1);
    sim.tick(3);
    expect(seated(sim).map((p) => [p.name, p.visible])).toEqual([['new', false]]);
  });

  it('draw lots when there are more people than seats, and empty after the event', () => {
    const sim = quietTown(SEATS + 60), at = () => new Set(seated(sim).map((p) => p.id));
    sim.schedule.bringForward('ice', sim.time + 1);
    sim.tick(3);
    const first = at();
    expect(first.size).toBe(stallsAt('ice').length);
    sim.callOff();
    sim.tick(10);
    expect(at().size).toBe(first.size);
    sim.tick(15);
    expect(at().size).toBe(0);
    sim.schedule.bringForward('melee', sim.time + 1);
    sim.tick(3);
    expect([...at()].some((id) => !first.has(id))).toBe(true);
  });
});
