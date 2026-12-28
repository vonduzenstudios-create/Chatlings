import { describe, expect, it } from 'vitest';
import { Sim } from '../../sim/sim';
import { COUNTS_AT, HIDE } from './hide';

/** Plays one round and keeps an eye on it. Returns how it went. */
function play(residents: number, dt = 0.1) {
  const sim = new Sim({ residents });
  sim.schedule.bringForward('hide', sim.time);
  const heard: string[] = [];
  sim.onEvent((e) => { if (e.kind === 'game' || e.kind === 'event-end') heard.push(`${e.who.map((w) => w.name).join(' and ')} ${e.text}`); });
  while (sim.games.stage !== 'playing') sim.tick(1);
  const begun = sim.time, { entered } = sim.games;
  const left: [number, number][] = [], kinds: Record<string, number> = {}, lost: string[] = [];
  let slowest = 0, tasks: Record<string, number> = {};
  const last = new Map<number, { x: number; z: number }>();
  while (sim.games.stage === 'playing' && sim.time - begun < 600) {
    const t = performance.now();
    sim.tick(dt);
    slowest = Math.max(slowest, performance.now() - t);
    const { game } = sim.games;
    if (!left.length || left[left.length - 1][1] !== game!.left) left.push([Math.round(sim.time - begun), game!.left]);
    for (const s of game!.spots) kinds[s.kind] = (kinds[s.kind] ?? 0) + 1;
    for (const c of sim.characters) if (c.game?.task === 'playing') {
      const was = last.get(c.id);
      if (was && Math.hypot(c.x - was.x, c.z - was.z) > 1.6) lost.push(`${c.name} jumped ${Math.hypot(c.x - was.x, c.z - was.z).toFixed(1)} m while ${c.game.doing}`);
      last.set(c.id, { x: c.x, z: c.z });
    }
  }
  return { sim, entered, seconds: sim.time - begun, left, kinds, lost, heard, slowest, tasks };
}

export { play };

describe('hide and seek', () => {
  it('ends with one person hidden, whatever the size of the crowd', () => {
    for (const n of [16, 150]) {
      const { sim, entered, seconds, heard, lost } = play(n);
      expect(entered).toBeGreaterThanOrEqual(HIDE.fewest);
      expect(sim.games.stage).toBe('won');
      expect(seconds).toBeGreaterThan(100);
      expect(seconds).toBeLessThan(330);
      expect(lost).toEqual([]);
      expect(heard.some((h) => /was found .* by /.test(h))).toBe(true);
      const { places } = sim.games.game!.result!;
      expect(places.length).toBe(entered);
      expect(new Set(places.map(([c]) => c.id)).size).toBe(entered);
      // Everybody gets their life back.
      sim.tick(20);
      expect(sim.characters.every((c) => !c.game)).toBe(true);
    }
  });

  it('gathers everyone on free ground, and leaves room for whoever counts', () => {
    const sim = new Sim({ residents: 1 });
    const meets = Array.from({ length: 700 }, (_, i) => HIDE.meet(i, (sim.games as unknown as { host: Parameters<typeof HIDE.meet>[1] }).host));
    expect(new Set(meets.map((m) => `${m.x}:${m.z}`)).size).toBe(700);
    for (const m of meets) expect(Math.hypot(m.x - COUNTS_AT.x, m.z - COUNTS_AT.z)).toBeGreaterThan(1.5);
  });
});
