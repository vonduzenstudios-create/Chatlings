import { describe, expect, it } from 'vitest';
import { MODELS } from '../../models/catalogue';
import { CROWN } from '../sim/crown';
import { groundHeight } from '../sim/land';
import { RAIL } from '../sim/rail';
import { Sim } from '../sim/sim';
import { LIFT_TIMING, ON_LIFT } from './lift';
import { ASIDE, HANGS, LINES, type LineId } from './line';

describe.each(Object.keys(LINES) as LineId[])('the cabins of the line to the %s', (id) => {
  const line = LINES[id], { cabins, every, lap, marks, ride, span } = line;

  it('go round smoothly, evenly spaced, and come back to where they were', () => {
    let last = line.cabinAt(0, 0);
    for (let t = 0.1; t < lap + 0.1; t += 0.1) {
      const c = line.cabinAt(0, t), step = Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z);
      expect(step).toBeLessThan(1.7);
      expect(step).toBeGreaterThan(0.1);
      last = c;
    }
    const a = line.cabinAt(3, 100), b = line.cabinAt(3, 100 + lap), next = line.cabinAt(4, 100 + every);
    for (const other of [b, next]) expect(Math.hypot(a.x - other.x, a.y - other.y, a.z - other.z)).toBeLessThan(0.05);
    for (let t = 0; t < lap; t += 0.5) for (let i = 1; i < cabins; i++) {
      const p = line.cabinAt(0, t), o = line.cabinAt(i, t);
      expect(Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z)).toBeGreaterThan(MODELS.cable_cabin.w);
    }
  });

  it('stop for nobody, but one is at the platform when it says so', () => {
    for (const way of ['up', 'down'] as const) for (const from of [0, 33.3, 512.7]) {
      const { cabin, at } = line.nextCabin(way, from);
      expect(at).toBeGreaterThanOrEqual(from);
      expect(at).toBeLessThan(from + every + 0.01);
      const on = line.cabinAt(cabin, at), off = line.cabinAt(cabin, at + ride[way]);
      expect(on.t).toBeCloseTo(way === 'up' ? marks.up.on : span - 3, 0);
      expect(off.t).toBeCloseTo(way === 'up' ? span - 2 : 2, 0);
      expect(Math.abs(on.y - off.y)).toBeGreaterThan(40);
    }
  });

  it('pass over the ground, and well over the trains', () => {
    for (let t = 9; t < span - 9; t += 1) for (const side of [-ASIDE, ASIDE]) {
      const { x, y, z } = line.beside(t, side), rail = RAIL.nearest(x, z, 4);
      if (t > 14) expect(y - groundHeight(x, z)).toBeGreaterThan(2.6);
      if (rail) expect(y - RAIL.at(rail.s).y).toBeGreaterThan(6);
    }
    expect(line.beside(20, 0, HANGS).y).toBeGreaterThan(line.beside(20, 0).y);
  });
});

describe.each([10, 400])('the way up for %i viewers', (viewers) => {
  it('gets everybody there before the start, and everybody back to town', () => {
    const sim = new Sim({ residents: 20, seed: 8 });
    for (const e of sim.schedule.upcoming) e.start += 10_000;
    const say = (command: 'birth' | 'ice' | 'mine', from = 0, to = viewers) => {
      for (let i = from; i < to; i++) sim.hear({ userId: `u${i}`, name: `P${i}`, color: null, command });
    };
    say('birth');
    // Some are up in the mountains when it is announced.
    say('mine', 0, 3);
    sim.tick(120);
    sim.schedule.bringForward('ice', sim.time + 1);
    sim.tick(2);
    say('ice', 0, viewers - 2);
    const { start } = sim.schedule.open!;
    let most = 0;
    while (sim.time < start - LIFT_TIMING.there - 1) {
      sim.tick(0.25);
      const riding = sim.characters.filter((c) => c.game?.place === ON_LIFT && c.game.visible);
      most = Math.max(most, riding.length);
      expect(new Set(riding.map((c) => `${c.game!.lift!.cabin} ${c.game!.lift!.seat}`)).size).toBe(riding.length);
    }
    // With so few, it is up to luck how many sit in a cabin at the same moment.
    // At least the five who are neither late nor in the mountains.
    expect(most).toBeGreaterThanOrEqual(viewers > 100 ? 4 : 2);
    // These two only make up their minds when it is too late to walk.
    say('ice', viewers - 2);
    sim.tick(start - 0.5 - sim.time);
    const late = sim.characters.filter((c) => c.game && c.game.task !== 'waiting');
    expect(late.map((c) => `${c.name} ${c.game!.task} ${c.game!.lift?.phase}`)).toEqual([]);
    // With so few, one or two residents who set out from the far ends of the coast are a large share.
    expect(sim.characters.filter((c) => c.game).length).toBeGreaterThan(sim.schedule.open!.joined.size * (viewers > 100 ? 0.9 : 0.75));
    for (const c of sim.characters) if (c.game) expect(Math.hypot(c.x - CROWN.x, c.z - CROWN.z)).toBeLessThan(20);

    while (sim.games.stage !== 'closed' && sim.time < start + 500) sim.tick(0.25);
    expect(sim.games.stage).toBe('closed');
    sim.tick(130);
    expect(sim.characters.filter((c) => c.game).length).toBe(0);
    expect(sim.characters.filter((c) => c.y > 30 && !c.ride).length).toBe(0);
  });
});
