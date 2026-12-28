import { describe, expect, it } from 'vitest';
import type { CommandName, GameEvent } from '../../shared';
import { MODELS } from '../../models/catalogue';
import { Sim } from '../sim/sim';
import type { Character } from '../sim/character';
import { planYard, YARD, type Point } from './yard';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command });

/** A town of players who are all at the scrapyard already. */
function yardOf(count: number, stealth = 0, seed = 3) {
  const sim = new Sim({ residents: 0, seed });
  const events: GameEvent[] = [];
  sim.onEvent((e) => events.push(e));
  const people = Array.from({ length: count }, (_, i) => {
    const c = say(sim, `P${i}`, 'birth')!;
    say(sim, `P${i}`, 'sneak');
    c.skills.Stealth = stealth;
    return c;
  });
  for (let i = 0; i < 600 && !people.every((c) => c.sneak); i++) sim.tick(1);
  expect(people.every((c) => c.sneak)).toBe(true);
  events.length = 0;
  return { sim, people, events };
}
const keepAwake = (people: Character[]) => { for (const c of people) c.awakeUntil = Infinity; };
const count = (events: GameEvent[], text: RegExp) => events.filter((e) => text.test(e.text)).length;

describe('the plan of the scrapyard', () => {
  /** Whether a point is inside something that stands in the yard. */
  const hit = (p: Point) => YARD.things.find(({ model, x, z, yaw, scale }) => {
    if (model === 'yard_gate' || model === 'scrap_fence' || model === 'yard_ground') return false;
    const { w, d } = MODELS[model], turned = Math.abs(Math.sin(yaw)) > 0.5;
    return Math.abs(p.x - x) < ((turned ? d : w) * scale) / 2 && Math.abs(p.z - z) < ((turned ? w : d) * scale) / 2;
  })?.model;

  it('has a way from each hiding place to the next that goes through nothing', () => {
    for (const { covers, picks } of YARD.lanes) {
      const stops = [[YARD.start], ...covers.map((c) => c.spots), picks];
      for (let i = 1; i < stops.length; i++) for (const from of stops[i - 1]) for (const to of stops[i]) {
        let at = from;
        for (const p of YARD.way(from, to)) {
          for (let k = 0; k <= 20; k++) expect(hit({ x: at.x + ((p.x - at.x) * k) / 20, z: at.z + ((p.z - at.z) * k) / 20 })).toBeUndefined();
          at = p;
        }
        expect(at).toEqual(to);
      }
    }
  });

  it('hides people from the dog', () => {
    for (const { covers } of YARD.lanes) for (const { spots } of covers) {
      const [p] = spots;
      const between = Array.from({ length: 60 }, (_, k) => ({ x: p.x + ((YARD.dog.x - p.x) * k) / 60, z: p.z + ((YARD.dog.z - p.z) * k) / 60 }));
      expect(between.some((q) => hit(q))).toBe(true);
    }
  });

  it('faces its gate, whichever side that is on', () => {
    for (const [x, z] of [[15, 0], [-15, 0], [0, 15], [0, -15]]) {
      const plan = planYard({ x: 100, z: 50, gate: { x: 100 + x, z: 50 + z } });
      expect(Math.hypot(plan.start.x - 100 - x, plan.start.z - 50 - z)).toBeLessThan(5);
      expect(plan.depthOf(plan.start)).toBeLessThan(0);
      expect(plan.depthOf(plan.dog)).toBeGreaterThan(8);
    }
  });
});

describe('sneaking', () => {
  it('!sneak teaches Stealth and brings in coins, but not every time', () => {
    const { sim, people, events } = yardOf(8);
    keepAwake(people);
    sim.tick(20 * 60);
    for (const c of people) {
      expect(c.skills.Stealth).toBeGreaterThan(10);
      expect(c.coins).toBeGreaterThan(10);
    }
    expect(count(events, /sneaked .* past/)).toBeGreaterThan(10);
    expect(count(events, /spotted by|dropped/)).toBeGreaterThan(5);
  });

  it('goes better for those who are good at it', () => {
    const caught = (stealth: number) => {
      const { sim, people, events } = yardOf(10, stealth);
      keepAwake(people);
      sim.tick(30 * 60);
      return count(events, /spotted by|dropped/);
    };
    expect(caught(1000)).toBeLessThan(caught(0) * 0.6);
  });

  it('gives everybody a turn, however many come', () => {
    const { sim, people } = yardOf(150);
    keepAwake(people);
    const went = new Set<number>();
    let most = 0;
    for (let i = 0; i < 1800; i++) {
      sim.tick(0.5);
      const inside = people.filter((c) => c.sneak && !['waiting', 'returning'].includes(c.sneak.task));
      for (const c of inside) went.add(c.id);
      most = Math.max(most, inside.length);
    }
    expect(most).toBeLessThanOrEqual(24);
    expect(went.size).toBe(150);
  });

  it('lets go of someone who is told to do something else, and they walk out of the gate', () => {
    const { sim, people: [c] } = yardOf(1);
    for (let i = 0; i < 400 && !(c.sneak && YARD.depthOf(c) > 10); i++) sim.tick(0.5);
    expect(YARD.depthOf(c)).toBeGreaterThan(10);
    say(sim, 'P0', 'fish');
    expect(c.sneak).toBeNull();
    for (let i = 0; i < 300 && c.phase === 'going'; i++) {
      const { x, z } = c;
      sim.tick(0.5);
      expect(Math.hypot(c.x - x, c.z - z)).toBeLessThan(3);
    }
    expect(c.spot?.place).toMatch(/pier|beach/);
    expect(c.phase).toBe('doing');
  });

  it('can be seen: the dog wakes and barks, and people hide and run', () => {
    const { sim, people } = yardOf(12);
    keepAwake(people);
    const moods = new Set<string>(), poses = new Set<string>(), words = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      sim.tick(0.2);
      moods.add(sim.scrapyard.dog.mood);
      for (const c of people) if (c.sneak) { poses.add(c.sneak.pose); words.add(sim.describe(c)); }
    }
    expect([...moods].sort()).toEqual(['asleep', 'awake', 'barking', 'stirring']);
    expect([...poses].sort()).toEqual(['box', 'freeze', 'hide', 'rummage', 'run', 'sneak', 'stand', 'walk']);
    expect([...words].join()).not.toContain('undefined');
  });
});
