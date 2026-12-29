import { describe, expect, it } from 'vitest';
import type { CommandName } from '../../shared';
import { onRoad } from '../brawl/ground';
import { isAboard, type Character } from './character';
import { Sim } from './sim';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;
const gap = (a: Character, b: Character) => Math.hypot(a.x - b.x, a.z - b.z);

/** A town without events, residents or conversations, so that only the walking counts. */
function quiet(seed = 1) {
  const sim = new Sim({ seed, residents: 0 });
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  return sim;
}

function newcomer(sim: Sim, name: string) {
  const c = say(sim, name, 'birth');
  c.socialReadyAt = Infinity;
  return c;
}

/** Players who get an order now and then. */
function busy(players: number, seconds: number) {
  const sim = new Sim({ seed: 3 });
  for (let i = 0; i < players; i++) { say(sim, `v${i}`, 'birth'); if (i % 5 === 0) sim.tick(1); }
  const orders = ['fish', 'train', 'work', 'bank', 'home'] as const;
  const step = (k: number) => { say(sim, `v${(k * 37) % players}`, orders[k % 5]); sim.tick(0.5); };
  for (let k = 0; k < seconds * 2; k++) step(k);
  return { sim, step };
}

describe('walking', () => {
  it('crosses the road once from the square to the sea, and keeps to the pavement from there', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const sim = quiet(seed), c = newcomer(sim, 'Dan');
      sim.tick(1);
      say(sim, 'Dan', 'fish');
      let times = 0, was = false;
      for (let i = 0; i < 3000 && c.phase === 'going'; i++) {
        sim.tick(0.1);
        const now = onRoad(c.x, c.z);
        if (now && !was) times++;
        was = now;
      }
      expect(c.phase).toBe('doing');
      expect(times).toBe(1);
    }
  });

  it('does not cut across the end of the road on the way up from the beach', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const sim = quiet(seed), c = newcomer(sim, 'Dan');
      sim.tick(1);
      say(sim, 'Dan', 'fish');
      for (let i = 0; i < 300 && c.phase === 'going'; i++) sim.tick(1);
      expect(c.z).toBeGreaterThan(50);
      say(sim, 'Dan', 'train');
      while (c.phase === 'going' && c.z > 31) {
        sim.tick(0.1);
        expect(onRoad(c.x, c.z), `${c.x} ${c.z}`).toBe(false);
      }
    }
  });

  it.each([['head-on', 60, 68, 68, 52], ['from behind', 54, 68, 56, 69]])('passes someone on the pier %s without touching them', (_, z1, to1, z2, to2) => {
    const sim = quiet(), a = newcomer(sim, 'Dan'), b = newcomer(sim, 'Eve');
    const set = (c: Character, z: number, to: number, speed: number) => {
      Object.assign(c, { x: 30, baseX: 30, y: 0.5, baseY: 0.5, z, baseZ: z, offX: 0, offZ: 0, phase: 'going', activity: 'home', walkSpeed: speed, heading: to > z ? 0 : Math.PI });
      c.route = [{ x: 30, y: 0.5, z: to, node: -1 }];
    };
    set(a, z1, to1, 2.6);
    set(b, z2, to2, 1.4);
    let nearest = Infinity;
    for (let i = 0; i < 60 && a.phase === 'going' && b.phase === 'going'; i++) { sim.tick(0.05); nearest = Math.min(nearest, gap(a, b)); }
    expect(nearest).toBeGreaterThan(0.45);
  });

  it('rarely has anyone walk through anybody else in a busy town', () => {
    const { sim, step } = busy(250, 60);
    let walking = 0, touching = 0;
    for (let k = 0; k < 200; k++) {
      step(k);
      const out = sim.characters.filter((c) => !c.inside && !c.arena && !c.brawl);
      for (const c of out) if (c.phase === 'going') { walking++; if (out.some((o) => o !== c && gap(o, c) < 0.5)) touching++; }
    }
    expect(walking).toBeGreaterThan(5000);
    // It was about one in six before people looked where they were going.
    expect(touching / walking).toBeLessThan(0.06);
  });

  it('gets everybody there, also when the streets are full', () => {
    const { sim, step } = busy(700, 30);
    const since = new Map<number, number>();
    let longest = 0;
    for (let k = 0; k < 900; k++) {
      step(k);
      for (const c of sim.characters) {
        if (c.phase !== 'going' || c.voyage || c.arena || c.brawl || c.care || c.social || c.show || c.ride || isAboard(c) || c.moving) since.set(c.id, sim.time);
        longest = Math.max(longest, sim.time - (since.get(c.id) ?? sim.time));
      }
    }
    // Not counting those who take the train, or are still on a ride at the pier. The others wait at most until it has passed the crossing. Nobody stands waiting for longer than that and a bit.
    expect(longest).toBeLessThan(60);
  });
});

describe('standing', () => {
  it('gives three hundred people who fish a place of their own', () => {
    const sim = quiet();
    for (let i = 0; i < 300; i++) say(sim, `v${i}`, 'birth');
    for (let i = 0; i < 300; i++) say(sim, `v${i}`, 'fish');
    sim.tick(200);
    // Not counting whoever has moved over for somebody who was knocked out.
    const there = sim.characters.filter((c) => c.phase === 'doing' && !c.social && !c.brawl && !c.offX && !c.offZ);
    expect(there.length).toBeGreaterThan(200);
    for (const a of there) for (const b of there) if (a.id < b.id) expect(gap(a, b)).toBeGreaterThan(0.6);
  });
});
