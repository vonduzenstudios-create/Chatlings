import { describe, expect, it } from 'vitest';
import { MATERIALS, type GameEvent, type MaterialId } from '../../shared';
import { LocalFeed } from '../feed';
import { EVENTS } from './events';
import { Sim } from './sim';

/** A miner with some skill, after so many minutes. Tests can't wait for the train, so they start at the mine. */
function miner(level: number, minutes: number, seed = 1) {
  const sim = new Sim({ seed, residents: 0 });
  const seen: GameEvent[] = [];
  sim.onEvent((e) => seen.push(e));
  const say = (command: 'birth' | 'mine') => sim.hear({ userId: '1', name: 'Dan', color: null, command })!;
  const c = say('birth');
  c.skills.Mining = level;
  say('mine');
  while (c.phase === 'going') sim.tick(1);
  // Talk now and then, or they fall asleep.
  for (let i = 0; i < minutes; i++) { sim.tick(60); sim.hear({ userId: '1', name: 'Dan', color: null, command: null }); }
  return { sim, c, seen };
}

describe('mining', () => {
  it('fills the store, pays coins and teaches Mining and a little Toughness', () => {
    const { sim, c } = miner(0, 40);
    expect(sim.describe(c)).toBe('mining up in the mountains');
    expect(Object.keys(c.materials).length).toBeGreaterThan(2);
    // One or two blocks with every load, a load every half minute or so, and half of it theirs to keep.
    expect(c.materials.stone).toBeGreaterThan(30);
    expect(c.materials.stone).toBeLessThan(90);
    expect(c.coins).toBeGreaterThan(40);
    expect(c.skills.Mining).toBeGreaterThan(5);
    expect(c.skills.Toughness).toBeGreaterThan(0);
    expect(c.skills.Toughness!).toBeLessThan(c.skills.Mining!);
  });

  it('never gives a miner what is beyond their skill', () => {
    for (const level of [0, 100, 300]) {
      const { c } = miner(level, 60, level + 2);
      for (const id of Object.keys(c.materials) as MaterialId[]) expect(MATERIALS[id].level, id).toBeLessThanOrEqual(c.skills.Mining!);
    }
  });

  it('is worth getting better at', () => {
    // What the ore pays, without the prizes from gold rushes.
    const paid = (level: number) => (Object.entries(miner(level, 60).c.materials) as [MaterialId, number][]).filter(([id]) => id !== 'stone').reduce((sum, [id, n]) => sum + n * MATERIALS[id].value, 0);
    const [beginner, skilled, master] = [0, 250, 900].map(paid);
    expect(skilled).toBeGreaterThan(beginner * 1.5);
    expect(master).toBeGreaterThan(skilled * 1.5);
  });

  it('makes news of a new kind of ore, once', () => {
    const { seen } = miner(39, 120);
    expect(seen.filter((e) => e.text === 'struck iron')).toHaveLength(1);
  });

  it('puts everybody in front of their rock, with a place for each', () => {
    const sim = new Sim({ residents: 0 });
    const spots = sim.world.spots.mine;
    expect(spots.length).toBeGreaterThanOrEqual(30);
    const rocks = sim.world.placements.filter((p) => p.model === 'ore_rock');
    for (const s of spots) {
      const ahead = { x: s.x + Math.sin(s.heading) * 1.75, z: s.z + Math.cos(s.heading) * 1.75 };
      expect(rocks.some((r) => Math.hypot(r.x - ahead.x, r.z - ahead.z) < 0.01)).toBe(true);
      for (const o of spots) if (o !== s) expect(Math.hypot(o.x - s.x, o.z - s.z)).toBeGreaterThan(1.1);
    }
  });

  it('puts miners up for the night, with or without a home', () => {
    const { sim, c } = miner(0, 1);
    sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
    const now = () => sim.profile(c.id)!.now;
    for (let t = 0; t < 900 && !c.inside; t++) {
      sim.tick(1);
      // They stay up for a player who has just said something.
      if (c.turnAt === Infinity) c.turnAt = sim.time;
      c.awakeUntil = sim.time + 60;
    }
    expect(now()).toBe("is asleep in the miners' bunkhouse");
    for (let t = 0; t < 600 && c.inside; t++) { sim.tick(1); c.awakeUntil = sim.time + 90; }
    sim.tick(60);
    // They may have found something to show off.
    for (let t = 0; t < 30 && c.show; t++) sim.tick(1);
    expect(now()).toBe('is mining up in the mountains');
  });

  it('holds a gold rush that people can get to in time', () => {
    const sim = new Sim({ seed: 3 });
    const feed = new LocalFeed(sim);
    const rush = EVENTS.find((e) => e.id === 'gold-rush')!;
    const seen: GameEvent[] = [];
    sim.onEvent((e) => seen.push(e));
    // Straight to the rush, without the events before it.
    sim.schedule.upcoming = [{ def: rush, start: 170 }];
    sim.tick(200);
    expect(feed.status().live?.name).toBe('Gold rush');
    sim.tick(100);
    expect(sim.schedule.live!.scores.size).toBeGreaterThan(8);
    while (sim.schedule.live) sim.tick(1);
    expect(seen.find((e) => e.kind === 'event-end')!.text).toMatch(/^won the gold rush with \d+ ore, and got a gold medal and [\d,]+ coins$/);
  });
});

it('nobody crosses the hills on foot, and a hundred miners each find room', () => {
  const sim = new Sim({ residents: 0, seed: 4 });
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  const say = (i: number, command: 'birth' | 'mine') => sim.hear({ userId: `m${i}`, name: `Digger${i}`, color: null, command })!;
  for (const command of ['birth', 'mine'] as const) for (let i = 0; i < 100; i++) say(i, command);
  for (let t = 0; t < 265; t++) {
    sim.tick(1);
    for (const c of sim.characters) if (!c.ride) expect(c.y < 1.1 || c.y > 21, `${c.name} at ${c.y}`).toBe(true);
  }
  const there = sim.characters.filter((c) => c.phase === 'doing' && c.activity === 'mine' && !c.brawl);
  expect(there.length).toBeGreaterThan(70);
  expect(there.every((c) => !c.inside)).toBe(true);
  const alone = there.filter((a) => there.every((b) => a === b || Math.hypot(a.x - b.x, a.z - b.z) > 0.3));
  expect(alone.length / there.length).toBeGreaterThan(0.75);
});
