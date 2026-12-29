import { describe, expect, it } from 'vitest';
import { MATERIALS, minutesForNext, type ChatInput, type GameEvent } from '../../shared';
import { Ground } from '../brawl/ground';
import { Lanes } from './lanes';
import { PLOTS } from './plots';
import { makeRng } from './rng';
import { Sim } from './sim';
import { CREAKS, levelFor, regrowth, TOPPLES, treeAt, Woodland, WOODS, type WoodId } from './woodland';
import { makeWorld } from './world';

const says = (userId: string, name: string, command: ChatInput['command'] = null): ChatInput => ({ userId, name, color: null, command });
const world = makeWorld();
const woodland = () => new Woodland(world.trees, world.spots.forest.filter((s) => s.tree === undefined));
const KINDS = Object.keys(WOODS) as WoodId[];

/** A town with some players and nobody else, all of them chopping. */
function cutters(n: number, level = 0) {
  const sim = new Sim({ seed: 8, residents: 0, world });
  for (let i = 0; i < n; i++) {
    const c = sim.hear(says(`${i}`, `P${i}`, 'birth'))!;
    if (level) c.skills.Woodcutting = level;
  }
  sim.tick(1);
  for (let i = 0; i < n; i++) sim.hear(says(`${i}`, `P${i}`, 'chop'));
  return sim;
}

describe('the forest', () => {
  it('has trees of every kind within reach, enough for beginners, and one giant', () => {
    for (const wood of KINDS) expect(world.trees.filter((t) => t.wood === wood && t.spots.length).length, wood).toBeGreaterThanOrEqual(wood === 'elder' ? 1 : 4);
    expect(world.trees.filter((t) => t.wood === 'pine').flatMap((t) => t.spots).length).toBeGreaterThan(100);
    expect(world.trees.filter((t) => t.wood === 'elder')).toHaveLength(1);
  });

  it('has a way from town to every spot, without walking through a trunk', () => {
    const { x, z, w, d } = PLOTS.forest;
    const [home] = world.homes, lanes = new Lanes(world.nodes, new Ground(world));
    for (const node of new Set(world.spots.forest.map((s) => s.node))) expect(lanes.path([{ node: home, cost: 0 }], node).at(-1)).toBe(node);
    for (const s of world.spots.forest) {
      expect(Math.abs(s.x - x) < w / 2 + 2 && Math.abs(s.z - z) < d / 2 + 2).toBe(true);
      const from = world.nodes[s.node];
      for (const t of world.trees) for (let k = 0; k <= 1; k += 0.05)
        expect(Math.hypot(from.x + (s.x - from.x) * k - t.x, from.z + (s.z - from.z) * k - t.z)).toBeGreaterThan(WOODS[t.wood].trunk * 0.95);
    }
  });

  it('keeps people clear of where their tree lands', () => {
    for (const t of world.trees) for (const s of t.spots) {
      const ahead = (s.x - t.x) * Math.sin(t.yaw) + (s.z - t.z) * Math.cos(t.yaw), beside = Math.abs((s.x - t.x) * Math.cos(t.yaw) - (s.z - t.z) * Math.sin(t.yaw));
      expect(ahead < 0.3 || beside > WOODS[t.wood].trunk + 0.2, `${t.wood} ${t.id}`).toBe(true);
    }
  });
});

describe('trees', () => {
  it('fall after enough work, and grow back', () => {
    const w = woodland();
    const pine = world.trees.find((t) => t.wood === 'pine' && t.spots.length)!;
    let seconds = 0;
    while (!w.chop(pine.id, { id: 3 }, 0, 0.5, 1, 100)) seconds += 0.5;
    expect(seconds).toBeCloseTo(WOODS.pine.logs * WOODS.pine.perLog, -1);
    expect(w.stands(pine.id)).toBe(false);
    expect(w.felled).toEqual([{ tree: pine.id, at: 100 + CREAKS, by: 3 }]);
    expect(w.chop(pine.id, { id: 3 }, 0, 0.5, 1, 100)).toBe(false);
    expect(w.update(100 + CREAKS + 1)).toEqual([]);
    const [fallen] = w.update(100 + CREAKS + TOPPLES);
    expect(fallen.cutters[0]).toMatchObject({ id: 3 });
    expect(fallen.cutters[0].logs).toBeCloseTo(WOODS.pine.logs, 0);
    expect(w.update(120)).toEqual([]);
    w.update(100 + CREAKS + regrowth('pine').grown);
    expect(w.stands(pine.id)).toBe(true);
    expect(w.felled).toEqual([]);
  });

  it('are only for those with the skill, who mostly take the best they can', () => {
    const w = woodland(), r = makeRng(2);
    const chosen = (level: number) => Array.from({ length: 300 }, () => w.findSpot(level, PLOTS.forest, { on: () => 0 }, r)).map((s) => world.trees[s.tree!].wood);
    expect(new Set(chosen(0))).toEqual(new Set(['pine', 'elder']));
    for (const wood of chosen(120)) expect(levelFor(wood)).toBeLessThanOrEqual(120);
    expect(chosen(400).filter((x) => x === 'moonwood' || x === 'yew').length).toBeGreaterThan(100);
  });

  it('are drawn without a jump from one stage to the next', () => {
    for (const wood of ['pine', 'elder'] as const) {
      let before = treeAt(wood, -CREAKS);
      for (let age = -CREAKS; age < regrowth(wood).grown; age += 0.02) {
        const now = treeAt(wood, age);
        // Once it has shrunk to nothing it may stand up again unseen.
        if (before.size > 0.05 && now.size > 0.05) expect(Math.abs(now.tilt - before.tilt)).toBeLessThan(0.08);
        if (before.size > 0.2) expect(before.size - now.size).toBeLessThan(0.04);
        before = now;
      }
      expect(before.size).toBeCloseTo(1, 1);
      expect(before.tilt).toBe(0);
    }
  });
});

describe('woodcutting', () => {
  it('takes a player to the forest, and earns skill, logs and coins', () => {
    const sim = cutters(1);
    expect(sim.profile(0)!.now).toBe('is walking to the forest');
    const seen: GameEvent[] = [];
    sim.onEvent((e) => seen.push(e));
    let forest = false;
    for (let i = 0; i < 420; i++) {
      sim.tick(1);
      if (/chopping at/.test(sim.profile(0)!.now)) forest ||= seen.length >= 0 && sim.placeOf(sim.characters[0]) === 'The forest';
    }
    expect(forest).toBe(true);
    const { materials, coins, skills } = sim.profile(0)!;
    const earned = Object.entries(materials).reduce((n, [id, count]) => n + count! * MATERIALS[id as keyof typeof MATERIALS].value, 0);
    expect(earned).toBeGreaterThan(3);
    // Paid for everything they cut, and about half of it is theirs to keep.
    expect(coins).toBeGreaterThanOrEqual(earned);
    expect(coins).toBeLessThan(earned * 5);
    expect(skills.find((s) => s.skill === 'Woodcutting')!.level).toBeGreaterThan(0);
    expect(seen.some((e) => e.kind === 'timber' && /^cut \d+ (pine|elderwood) logs?$/.test(e.text))).toBe(true);
  });

  it('pays about the same in a crowd as with a few', () => {
    const rate = (n: number) => {
      const sim = cutters(n, 60);
      sim.tick(400);
      return sim.characters.reduce((sum, c) => sum + c.coins, 0) / n;
    };
    const few = rate(12), many = rate(150);
    expect(many / few).toBeGreaterThan(0.4);
    expect(many / few).toBeLessThan(1.8);
  });

  it('brings the giant down when enough people are at it, and says so', () => {
    const sim = cutters(30);
    const seen: string[] = [];
    sim.onEvent((e) => seen.push(e.text));
    const elder = sim.woodland.trees.find((t) => t.wood === 'elder')!;
    // It would take them a while, so start with the last few blows.
    const there = () => sim.characters.filter((c) => c.spot?.tree === elder.id && c.phase === 'doing');
    for (let i = 0; i < 400 && there().length < 2; i++) sim.tick(1);
    (sim.woodland as unknown as { state: { left: number }[] }).state[elder.id].left = 0.01;
    sim.takeMoments();
    sim.tick(2);
    expect(sim.takeMoments().some((m) => m.kind === 'timber' && m.tree?.id === elder.id && m.score > 80)).toBe(true);
    sim.tick(CREAKS + TOPPLES + 1);
    expect(seen.some((t) => /brought down the elder tree/.test(t))).toBe(true);
    // The hardest worker always finds something.
    expect(sim.characters.some((c) => c.owned.size)).toBe(true);
  });

  it('says what a new level opens up', () => {
    const sim = cutters(1, 19);
    sim.characters[0].progress.Woodcutting = minutesForNext(19) - 1;
    const seen: string[] = [];
    sim.onEvent((e) => seen.push(e.text));
    sim.tick(420);
    expect(seen).toContain('reached Woodcutting 20 and can now cut birch');
  });

  it('is remembered when the town opens again', () => {
    const sim = cutters(2);
    sim.tick(300);
    const saves = new Map(sim.characters.map((c) => { const { key, data } = sim.save(c.id); return [key, JSON.parse(JSON.stringify(data))]; }));
    const next = new Sim({ seed: 3, residents: 0 });
    next.restore(saves, sim.age);
    expect(next.profile(0)).toMatchObject({ activity: 'chop', materials: sim.profile(0)!.materials });
    expect(next.placeOf(next.characters[0])).toBe('The forest');
  });
});
