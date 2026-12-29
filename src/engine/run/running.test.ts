import { describe, expect, it } from 'vitest';
import { minutesForNext } from '../../shared';
import { MODELS, type ModelId } from '../../models/catalogue';
import { trainAt, TRAIN_LENGTH, TRAINS } from '../sim/transit';
import { RAIL } from '../sim/rail';
import { Sim } from '../sim/sim';
import { groundHeight } from '../sim/land';
import { onStreet } from '../sim/streets';
import { makeWorld, onPlatform } from '../sim/world';
import { footwayAt, HALF, halfAt, HURDLES, LAP, onTrack, RAILWAY, TRACK, trackAt } from './track';

const say = (sim: Sim, name: string, command: 'birth' | 'run' | 'fish') => sim.hear({ userId: name, name, color: null, command })!;

/** Is a train on the rails right here? */
const trainHere = (x: number, z: number, time: number) => {
  const rail = RAIL.nearest(x, z, 1.5);
  if (!rail) return false;
  return Array.from({ length: TRAINS }, (_, i) => (trainAt(time, i).s - rail.s + RAIL.length) % RAIL.length).some((behind) => behind < TRAIN_LENGTH);
};

describe('the track', () => {
  const world = makeWorld();

  it('is clear and level all the way round', () => {
    const allowed = new Set(['hurdle', 'stadium_gate', 'finish_arch']);
    for (const p of world.placements) {
      const at = trackAt(p.x, p.z);
      if (!at || allowed.has(p.model)) continue;
      const { w, d } = MODELS[p.model as ModelId], half = p.model.startsWith('tree_') ? 0.5 : (Math.min(w, d) / 2) * p.scale;
      expect(Math.abs(at.u) - half, `${p.model} at ${p.x}, ${p.z}`).toBeGreaterThan(halfAt(at.s) + 0.2);
    }
    for (const t of world.trees) expect(Math.abs(trackAt(t.x, t.z)?.u ?? 99)).toBeGreaterThan(HALF + 1);
    for (let s = 0; s < LAP; s += 2) {
      const { x, z } = TRACK.at(s);
      expect(Math.abs(groundHeight(x, z)), `at ${s}`).toBeLessThan(0.2);
      expect(onPlatform(x, z, HALF)).toBeUndefined();
    }
  });

  it('has no hurdle on a street, a path or the rails', () => {
    for (const h of HURDLES) {
      const { x, z } = TRACK.at(h);
      expect(onStreet(x, z, 2)).toBe(false);
      expect(RAIL.nearest(x, z, 4), `at ${h}`).toBeNull();
      expect(world.tracks.some(({ points }) => points.some((p) => Math.hypot(p.x - x, p.z - z) < 5)), `at ${h}`).toBe(false);
    }
    expect(RAILWAY).toHaveLength(2);
  });

  it('has places to get off it', () => {
    for (const n of world.lap) { const { s, u } = trackAt(world.nodes[n].x, world.nodes[n].z)!; expect(Math.abs(u - footwayAt(s))).toBeLessThan(0.1); }
    const out = world.lap.filter((n) => world.nodes[n].links.some((l) => !world.lap.includes(l.to)));
    expect(out.length).toBeGreaterThanOrEqual(6);
    // To the right is away from town, and everybody sets off to the north.
    expect(onTrack(0, 1).x).toBeGreaterThan(TRACK.at(0).x);
    expect(TRACK.at(5).z).toBeLessThan(TRACK.at(0).z);
  });
});

describe('running', () => {
  it('takes somebody round the town, who learns, earns and gets faster', () => {
    const sim = new Sim({ residents: 6 });
    for (const e of sim.schedule.upcoming) e.start += 10_000;
    const c = say(sim, 'Ada', 'birth');
    const slow = c.walkSpeed;
    // The record is out of reach for a beginner.
    sim.characters.find((d) => !d.userId)!.bestLap = 100;
    // A few seconds short of the point that makes them quicker.
    c.skills.Running = 5;
    c.progress.Running = minutesForNext(5) - 0.1;
    sim.tick(1);
    say(sim, 'Ada', 'run');
    const heard: string[] = [];
    sim.onEvent((e) => { if (e.who[0]?.id === c.id) heard.push(e.text); });
    const seen = new Set<string>();
    for (let i = 0; i < 6500; i++) {
      sim.tick(0.1);
      if (c.run?.stage === 'laps') seen.add(`${Math.floor(((c.run.s % LAP) / LAP) * 8)}`);
      expect(trainHere(c.x, c.z, sim.time)).toBe(false);
    }
    expect(seen.size).toBeGreaterThanOrEqual(8);
    expect(c.bestLap).toBeGreaterThan(110);
    expect(c.bestLap).toBeLessThan(230);
    expect(c.coins).toBeGreaterThan(15);
    expect(sim.skill(c, 'Running')).toBeGreaterThanOrEqual(5);
    expect(c.walkSpeed).toBeGreaterThan(slow * 1.03);
    expect(heard.some((t) => t.startsWith('ran a first lap round the town in '))).toBe(true);
  });

  it('lets people go in the middle of a lap, and they find their way from there', () => {
    const sim = new Sim({ residents: 0 });
    for (const e of sim.schedule.upcoming) e.start += 10_000;
    const c = say(sim, 'Ada', 'birth');
    for (const far of [0.15, 0.5, 0.75]) {
      say(sim, 'Ada', 'run');
      for (let i = 0; i < 9000 && !(c.run && c.run.stage === 'laps' && c.run.s > far * LAP); i++) sim.tick(0.1);
      const before = { x: c.x, z: c.z };
      say(sim, 'Ada', 'fish');
      expect(c.run).toBeNull();
      sim.tick(0.1);
      expect(Math.hypot(c.x - before.x, c.z - before.z)).toBeLessThan(1);
      for (let i = 0; i < 4000 && c.phase !== 'doing'; i++) { sim.tick(0.1); expect(trainHere(c.x, c.z, sim.time)).toBe(false); }
      expect(c.phase).toBe('doing');
      expect(c.activity).toBe('fish');
    }
  });

  it('never leaves anybody in front of a train or on top of each other, with a crowd on the track', () => {
    const sim = new Sim({ residents: 10 });
    for (const e of sim.schedule.upcoming) e.start += 10_000;
    for (let i = 0; i < 250; i++) { say(sim, `P${i}`, 'birth'); say(sim, `P${i}`, 'run'); }
    let out = 0, falls = 0, close = 0, pairs = 0;
    for (let i = 0; i < 4500; i++) {
      sim.tick(0.1);
      const on = sim.characters.filter((c) => c.run?.stage === 'laps');
      for (const c of on) if (trainHere(c.x, c.z, sim.time)) throw new Error(`${c.name} was hit by a train at ${sim.time} ${JSON.stringify({ ...c.run, c: 0 })}`);
      if (i % 50) continue;
      out = Math.max(out, on.length);
      falls += on.filter((c) => c.run!.task === 'tumble').length;
      for (const a of on) for (const b of on) if (a.id < b.id && a.run!.air + b.run!.air === 0) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 2) pairs++; if (d < 0.35) close++; }
    }
    expect(out).toBeGreaterThan(120);
    expect(falls).toBeGreaterThan(5);
    expect(close / pairs).toBeLessThan(0.06);
  }, 30_000);
});
