import { beforeAll, describe, expect, it } from 'vitest';
import { FAITH_IDS, FAITHS, type ChatInput, type CommandName, type FaithId } from '../../shared';
import type { Character } from '../sim/character';
import { groundHeight } from '../sim/land';
import { Sim } from '../sim/sim';
import { theWorld } from '../sim/world';
import { onShrine, SHRINES } from './shrines';

const says = (userId: string, command: CommandName, faith?: FaithId): ChatInput => ({ userId, name: userId, color: null, command, faith });
/** Runs the town until something is true, for so many seconds at most. */
const until = (sim: Sim, done: () => boolean, most = 900) => { for (let t = 0; t < most && !done(); t++) sim.tick(1); return done(); };

describe('the shrines', () => {
  const { spots } = theWorld();
  it('are far apart, on level ground, with room for a crowd that looks at the idol', () => {
    for (const a of FAITH_IDS) {
      const { plot } = SHRINES[a], here = spots[FAITHS[a].shrine];
      for (const b of FAITH_IDS) if (a !== b) expect(Math.hypot(plot.x - SHRINES[b].plot.x, plot.z - SHRINES[b].plot.z)).toBeGreaterThan(900);
      expect(here.length).toBeGreaterThan(50);
      const idol = onShrine(SHRINES[a], 0, -11);
      for (const s of here) {
        expect(Math.abs(groundHeight(s.x, s.z) + 0.1 - s.y)).toBeLessThan(0.05);
        expect((idol.x - s.x) * Math.sin(s.heading) + (idol.z - s.z) * Math.cos(s.heading)).toBeGreaterThan(10);
      }
    }
  });
});

describe('praying', () => {
  const sim = new Sim({ seed: 3, residents: 0 }), all: Record<string, Character> = {};
  beforeAll(() => {
    for (const id of ['ada', 'bram', 'cleo', 'dov']) all[id] = sim.hear(says(id, 'birth'))!;
    sim.tick(14);
    sim.hear(says('ada', 'fish'));
    sim.tick(1);
    sim.hear(says('ada', 'pray', 'duck'));
    sim.hear(says('bram', 'pray', 'helix'));
    sim.hear(says('cleo', 'pray', 'cheese'));
    sim.hear(says('dov', 'pray', 'duck'));
  });

  it('makes somebody a follower only once they have been to the shrine, and then they carry on', () => {
    const { ada, bram, cleo } = all;
    expect([ada.faith, ada.spot?.place]).toEqual([null, 'duckshrine']);
    // Half-way there they may still choose another one.
    sim.tick(5);
    sim.hear(says('dov', 'pray', 'cheese'));
    expect(all.dov.spot?.place).toBe('cheeseshrine');
    expect(until(sim, () => ada.faith !== null)).toBe(true);
    expect(ada.activity).toBe('pray');
    sim.tick(5);
    // By then it may be night, and they go to bed first.
    expect(ada.abed ? ada.resume : ada.activity).toBe('fish');
    expect(until(sim, () => [ada, bram, cleo, all.dov].every((c) => c.faith !== null))).toBe(true);
    expect([ada.faith, bram.faith, cleo.faith, all.dov.faith]).toEqual(['duck', 'helix', 'cheese', 'cheese']);
    expect(sim.profile(ada.id)!.faith).toEqual({ id: 'duck', prayers: 1 });
  });

  it('goes back to their own shrine without a name, and starts over with another faith', () => {
    const { cleo } = all;
    sim.hear(says('cleo', 'pray'));
    // Out in the country they may have to go and catch a train first.
    expect(until(sim, () => cleo.spot?.place === 'cheeseshrine', 120)).toBe(true);
    expect(until(sim, () => cleo.prayers === 2)).toBe(true);
    sim.hear(says('cleo', 'pray', 'helix'));
    expect(until(sim, () => cleo.faith === 'helix')).toBe(true);
    expect(cleo.prayers).toBe(1);
  });

  it('is still there after a restart, and the pilgrims go back to what they were doing', () => {
    sim.hear(says('ada', 'pray'));
    const next = new Sim({ seed: 9, residents: 0 });
    next.restore(new Map(Object.values(all).map((c) => { const { key, data } = sim.save(c.id); return [key, JSON.parse(JSON.stringify(data))]; })), sim.age);
    const ada = next.byUser.get('ada')!;
    expect([ada.faith, ada.prayers, ada.activity]).toEqual(['duck', 1, 'fish']);
    // Saved by a town that knew nothing of this, or by one with other faiths.
    for (const faith of [undefined, 'toast']) {
      const { key, data } = sim.save(all.ada.id), old = new Sim({ seed: 9, residents: 0 });
      old.restore(new Map([[key, { ...JSON.parse(JSON.stringify(data)), faith }]]));
      expect(old.byUser.get('ada')!.faith).toBeNull();
    }
  });
});
