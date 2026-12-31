import { describe, expect, it } from 'vitest';
import { LINES_TO } from '../../coach/express';
import { MODELS, type ModelId } from '../../../models/catalogue';
import { TEACHES, type Activity } from '../../../shared';
import { livesOut } from '../character';
import { DOORS, settlementOfDoor, SETTLEMENTS } from '../country';
import { ROADS, ROADSIDE } from '../countryRoads';
import { groundHeight } from '../land';
import { onPlot } from '../plots';
import { RAIL } from '../rail';
import { Sim } from '../sim';
import { theWorld } from '../world';
import { waysTo } from '../paths';
import { flocksOf } from './flocks';
import { villages } from './settlements';

const world = theWorld(), all = villages(), houses = all.flatMap((v) => v.houses.map((h) => ({ ...h, village: v })));
/** Metres on foot, or by train, from the square to every point of every path. */
const from = new Float32Array(world.nodes.length).fill(Infinity);
waysTo(world.nodes, world.spots.square[0].node, from);
const title = (v: { id: number; name: string | null }) => v.name ?? `settlement ${v.id}`;

describe('the small towns', () => {
  it('are many, of every size, and nearly all have houses', () => {
    expect(all).toHaveLength(SETTLEMENTS.length);
    expect(all.filter((v) => v.houses.length > 0).length).toBeGreaterThan(50);
    expect(houses.length).toBeGreaterThan(200);
    for (const v of all) expect(v.houses.length, title(v)).toBeLessThanOrEqual(DOORS);
    // Down to a couple of houses, and a single one.
    expect(all.filter((v) => v.houses.length > 0 && v.houses.length < 4).length).toBeGreaterThan(20);
    expect(all.filter((v) => v.houses.length > 7).length).toBeGreaterThan(5);
  });

  it('have front doors of their own, which can be reached from the city', () => {
    expect(new Set(houses.map((h) => h.door)).size).toBe(houses.length);
    for (const { door, village, step } of houses) {
      expect(settlementOfDoor(door)).toBe(village.id);
      expect(Math.hypot(world.nodes[door].x - step.x, world.nodes[door].z - step.z), title(village)).toBeLessThan(0.1);
      expect(from[door], title(village)).toBeLessThan(Infinity);
    }
    for (const s of world.spots.village) expect(from[s.node]).toBeLessThan(Infinity);
  });

  // Homes are saved by these numbers. If this fails because a village was changed on purpose, characters who live there move house.
  it('keep the numbers of their doors', () => {
    const sum = houses.reduce((n, h) => (n * 31 + h.door * 7 + Math.round(h.x) + Math.round(h.z)) % 1_000_003, 7);
    expect([houses.length, Math.min(...houses.map((h) => h.door)), sum]).toMatchInlineSnapshot(`
      [
        244,
        1000,
        139039,
      ]
    `);
  });

  it('stand on level ground, clear of the roads, the railway and the express', () => {
    for (const { village: v, model, x, y, z, yaw } of houses) {
      const { w, d } = MODELS[model], c = Math.cos(yaw), s = Math.sin(yaw);
      expect(onPlot(x, z, 2), title(v)).toBeFalsy();
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
        const px = x + ((a * w) / 2) * c + ((b * d) / 2) * s, pz = z - ((a * w) / 2) * s + ((b * d) / 2) * c;
        expect(Math.abs(groundHeight(px, pz) - y), `${title(v)} ${x} ${z}`).toBeLessThan(0.4);
        expect(RAIL.nearest(px, pz, 4), title(v)).toBeNull();
        for (const { line } of ROADS) expect(line.nearest(px, pz, ROADSIDE), title(v)).toBeNull();
        for (const line of Object.values(LINES_TO)) expect(line.nearest(px, pz, 3), title(v)).toBeNull();
      }
    }
  });

  it('are where many of the residents live and work, day after day', () => {
    const sim = new Sim({ residents: 150, seed: 4 });
    for (const e of sim.schedule.upcoming) e.start += 1e6;
    const out = sim.characters.filter(livesOut), lived = new Set(out.map((c) => settlementOfDoor(c.home)));
    expect(out.length).toBeGreaterThan(50);
    expect(lived.size).toBeGreaterThan(30);
    const did = new Set<string>();
    for (let i = 0; i < 240; i++) {
      sim.tick(2);
      if (i % 10) continue;
      for (const c of out) {
        const s = SETTLEMENTS[settlementOfDoor(c.home)!];
        did.add(sim.describe(c));
        expect(Math.hypot(c.x - s.x, c.z - s.z), `${c.name} ${sim.describe(c)}`).toBeLessThan(s.r + 70);
      }
    }
    expect(did.size).toBeGreaterThan(15);
  });

  // Saves from before the small towns were there have people in the middle of taming or riding who live out there now.
  it.each(Object.keys(TEACHES) as Activity[])('keep their residents out there after a restart, even those who were busy with: %s', (activity) => {
    for (let seed = 1; seed < 4; seed++) {
      const old = new Sim({ residents: 150, seed }), sim = new Sim({ residents: 150, seed: seed + 50 });
      old.hear({ userId: 'a', name: 'Ann', color: null, command: 'birth' });
      sim.restore(new Map(old.characters.map((c) => { const { key, data } = old.save(c.id); return [key, { ...JSON.parse(JSON.stringify(data)), activity, ordered: false, asleep: false }]; })));
      for (const c of sim.characters.filter(livesOut)) expect(['work', 'hangout', 'home'], c.name).toContain(c.activity);
      for (let t = 0; t < 60; t += 0.5) sim.tick(0.5);
      for (const c of sim.characters.filter(livesOut)) {
        const s = SETTLEMENTS[settlementOfDoor(c.home)!];
        expect(Math.hypot(c.x - s.x, c.z - s.z), `${c.name} ${sim.describe(c)}`).toBeLessThan(s.r + 70);
      }
    }
  });

  it('are still home to the players who moved there after the town was restarted', () => {
    const sim = new Sim({ residents: 0, seed: 1 }), c = sim.hear({ userId: 'a', name: 'Ann', color: null, command: 'birth' })!;
    c.homeless = false;
    c.home = all.find((v) => v.name === 'Saltmere')!.houses[1].door;
    const next = new Sim({ residents: 0, seed: 2 });
    next.restore(new Map([sim.save(c.id)].map(({ key, data }) => [key, JSON.parse(JSON.stringify(data))])));
    const back = next.hear({ userId: 'a', name: 'Ann', color: null, command: null })!;
    expect(back.home).toBe(c.home);
    expect(next.world.nodes[back.home].x).toBeCloseTo(houses.find((h) => h.door === c.home)!.step.x);
  });
});

describe('what lies between them', () => {
  const marks = world.landmarks, flocks = flocksOf(world.placements);
  it('is seldom the same twice, and never too close to anything else', () => {
    expect(marks.length).toBeGreaterThan(80);
    expect(new Set(marks.map((m) => m.id)).size).toBeGreaterThan(18);
    marks.forEach((m, i) => {
      for (const o of marks.slice(0, i)) expect(Math.hypot(m.x - o.x, m.z - o.z)).toBeGreaterThan(o.id === m.id ? 1400 : 290);
      for (const s of SETTLEMENTS) expect(Math.hypot(m.x - s.x, m.z - s.z), `${m.name} ${title(s)}`).toBeGreaterThan(s.r + m.reach + 30);
      expect(onPlot(m.x, m.z, m.reach + 40), m.name).toBeFalsy();
    });
  });
  it('has sheep and cows on dry, open ground', () => {
    expect(flocks.length).toBeGreaterThan(40);
    expect(new Set(flocks.map((f) => f.kind)).size).toBe(2);
    for (const f of flocks) {
      expect(groundHeight(f.x, f.z)).toBeGreaterThan(0.2);
      for (const p of world.placements) if (Math.abs(p.x - f.x) < f.r + 12 && Math.abs(p.z - f.z) < f.r + 12) expect(Math.hypot(p.x - f.x, p.z - f.z), p.model).toBeGreaterThan(f.r + Math.min(MODELS[p.model as ModelId].w, MODELS[p.model as ModelId].d) * p.scale * 0.5);
    }
  });
});
