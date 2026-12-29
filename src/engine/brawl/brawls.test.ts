import { describe, expect, it } from 'vitest';
import type { CommandName, Temperament } from '../../shared';
import type { Character } from '../sim/character';
import { EVENT_TIMING } from '../sim/events';
import { makeRng } from '../sim/rng';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import { BRAWL_TIMING, type Brawl } from './brawls';
import { Ground } from './ground';
import { reactionOf } from './reactions';
import { findSite } from './site';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;

/** A town where Dan and Eve have just come to blows on the pier, with their own orders still standing. */
function fight(seed = 3, residents = 50) {
  const sim = new Sim({ seed, residents });
  // Early in the morning, so that nobody goes to bed before it is over.
  sim.time = 620;
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  const dan = say(sim, 'Dan', 'birth'), eve = say(sim, 'Eve', 'birth');
  // Not before the test says so.
  for (const c of [dan, eve]) c.socialReadyAt = Infinity;
  for (const c of [dan, eve]) say(sim, c.name, 'fish');
  sim.tick(90);
  // Leave nobody in the middle of another fight.
  for (const c of sim.characters) if (c.brawl) sim.brawls.drop(c);
  for (const c of [dan, eve]) Object.assign(c, { social: null, socialReadyAt: 0, fightsWon: 0, fightsLost: 0 });
  // Side by side on the pier.
  [dan, eve].forEach((c, i) => Object.assign(c, { x: 31.4, baseX: 31.4, y: 0.5, baseY: 0.5, z: 60 + i, baseZ: 60 + i, offX: 0, offZ: 0, route: [], phase: 'doing' }));
  const brawl = sim.brawls.start(dan, eve, 'a boat')!;
  return { sim, dan, eve, brawl };
}

/** Lets the fight run to its end, and says who won. */
function finish(sim: Sim, brawl: Brawl): { winner: Character; loser: Character } {
  for (let i = 0; i < 800 && brawl.phase !== 'over'; i++) sim.tick(0.1);
  expect(brawl.phase).toBe('over');
  const [winner, loser] = brawl.winner ? [1, 0] : [0, 1];
  return { winner: brawl.fighters[winner].role.c, loser: brawl.fighters[loser].role.c };
}

describe('a street fight', () => {
  it('has each of them let their best mob out once, which helps without deciding it', () => {
    let wins = 0, charges = 0;
    const rounds = 120;
    for (let seed = 1; seed <= rounds; seed++) {
      const { sim, dan, eve, brawl } = fight(seed, 0);
      dan.mobs = [{ kind: 'duck', name: 'Gus', look: 0 }, { kind: 'fox', name: 'Fig', look: 0 }];
      brawl.fighters.find((f) => f.role.c === dan)!.chargeAt = 6;
      const times = new Set<number>();
      for (let i = 0; i < 800 && brawl.phase !== 'over'; i++) {
        sim.tick(0.1);
        expect(eve.summon).toBeNull();
        if (dan.summon) { times.add(dan.summon.at); expect(dan.summon.mob.kind).toBe('fox'); }
      }
      expect(times.size).toBeLessThanOrEqual(1);
      charges += times.size;
      if (brawl.fighters[brawl.winner!].role.c === dan) wins++;
    }
    expect(charges).toBeGreaterThan(rounds * 0.7);
    expect(wins / rounds).toBeGreaterThan(0.45);
    expect(wins / rounds).toBeLessThan(0.75);
  });

  it('ends in a knockout, and only carried coins can change hands', () => {
    let took = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { sim, dan, eve, brawl } = fight(seed, 0);
      for (const c of [dan, eve]) { c.coins = 200; c.banked = 500; }
      const { winner, loser } = finish(sim, brawl);
      expect([dan.banked, eve.banked]).toEqual([500, 500]);
      expect(winner.coins - 200).toBe(brawl.taken);
      expect(200 - loser.coins).toBe(brawl.taken);
      expect(brawl.taken).toBeLessThanOrEqual(24);
      expect([winner.fightsWon, loser.fightsLost]).toEqual([1, 1]);
      if (brawl.taken) took++;
    }
    // A small chance, not a certainty.
    expect(took).toBeGreaterThan(1);
    expect(took).toBeLessThan(18);
  });

  it('leaves the loser on the ground for a few minutes, and then they carry on', () => {
    // With nobody else about, who could draw them into the next one.
    const { sim, brawl } = fight(3, 0);
    const { loser } = finish(sim, brawl);
    sim.tick(BRAWL_TIMING.out[0] - 5);
    expect(loser.brawl?.pose).toBe('out-cold');
    expect(sim.describe(loser)).toBe('out cold');
    sim.tick(BRAWL_TIMING.out[1] - BRAWL_TIMING.out[0] + 40);
    expect(loser.brawl).toBeNull();
    expect(loser.activity).toBe('fish');
    expect(loser.phase).toBe('doing');
    expect(loser.diary.some((d) => d.text.startsWith('was knocked out by'))).toBe(true);
  });

  it('does what the loser is told as soon as they are back up', () => {
    const { sim, brawl } = fight();
    const { loser } = finish(sim, brawl);
    sim.tick(20);
    say(sim, loser.name, 'work');
    expect(loser.brawl?.task).toBe('out');
    sim.tick(BRAWL_TIMING.out[1] + 90);
    expect(loser.activity).toBe('work');
    expect(loser.phase).toBe('doing');
  });

  it('is likelier to go to the better fighter, but never certain', () => {
    let wins = 0;
    const fights = 60;
    for (let seed = 1; seed <= fights; seed++) {
      const { sim, dan, brawl } = fight(seed, 0);
      dan.skills['Self-defense'] = 200;
      if (finish(sim, brawl).winner === dan) wins++;
    }
    expect(wins).toBeGreaterThan(fights * 0.65);
    expect(wins).toBeLessThan(fights);
  }, 20_000);

  it('breaks up when the arena calls one of them away', () => {
    const { sim, dan, eve } = fight();
    sim.schedule.upcoming[0].start = sim.time + EVENT_TIMING.arenaGathers;
    sim.tick(0.2);
    say(sim, 'Dan', 'arena');
    sim.tick(EVENT_TIMING.arenaGathers - 3);
    if (dan.brawl) sim.brawls.drop(dan);
    if (eve.brawl) sim.brawls.drop(eve);
    const again = sim.brawls.start(dan, eve, 'a hat');
    sim.tick(4);
    expect(dan.arena).not.toBeNull();
    expect(dan.brawl).toBeNull();
    if (again) expect(sim.brawls.active).not.toContain(again);
  });
});

describe('bystanders', () => {
  it('make a ring with an open side, and go back to what they were doing', () => {
    const { sim, brawl } = fight(12, 100);
    const before = new Map(sim.characters.map((c) => [c.id, { activity: c.activity, spot: c.spot }]));
    sim.tick(18);
    const ring = brawl.crowd.filter((r) => r.task !== 'flee' && r.pose !== 'walk');
    expect(ring.length).toBeGreaterThan(2);
    for (const { c } of ring) {
      const dx = c.x - brawl.site.x, dz = c.z - brawl.site.z;
      expect(Math.hypot(dx, dz)).toBeGreaterThan(3);
      // Nobody stands between the fight and the camera.
      expect(Math.cos(Math.atan2(dx, dz) - brawl.site.front)).toBeLessThan(0.65);
    }
    const crowd = ring.map((r) => r.c);
    finish(sim, brawl);
    sim.tick(45);
    for (const c of crowd) {
      if (c.brawl?.brawl === brawl) throw new Error(`${c.name} never left`);
      if (c.ordered) expect(c.activity).toBe(before.get(c.id)!.activity);
    }
  });

  it('react the way they are', () => {
    const usual = (t: Partial<Temperament>) => {
      const r = makeRng(4), seen: Record<string, number> = {};
      for (let i = 0; i < 200; i++) {
        const what = reactionOf({ bold: 0, patient: 0, kind: 0, sociable: 0, ...t }, false, r);
        seen[what] = (seen[what] ?? 0) + 1;
      }
      return Object.entries(seen).sort((a, b) => b[1] - a[1])[0][0];
    };
    expect(usual({ sociable: 80 })).toBe('film');
    expect(usual({ bold: 80, kind: -50 })).toBe('egg-on');
    expect(usual({ kind: 90, sociable: -40 })).toBe('sob');
    expect(usual({ bold: -90 })).toBe('flee');
    expect(usual({ patient: 90, sociable: -70 })).toBe('watch');
  });
});

it('nobody goes on fishing in the middle of a fight, or on top of whoever lost it', () => {
  for (const seed of [3, 4, 5]) {
    const { sim, brawl } = fight(seed);
    const still = () => sim.characters.filter((c) => !c.brawl && !c.care && !c.show && !c.moving && !c.inside);
    sim.tick(BRAWL_TIMING.faceOff + 3);
    expect(still().filter((c) => Math.hypot(c.x - brawl.site.x, c.z - brawl.site.z) < 2).map((c) => c.name)).toEqual([]);
    const { loser } = finish(sim, brawl);
    const lies = { x: loser.x - Math.sin(loser.heading) * 0.75, z: loser.z - Math.cos(loser.heading) * 0.75 };
    for (let t = 0; t < 90; t += 10) {
      sim.tick(10);
      // Medics may have got them up or carried them off by now.
      if (!loser.brawl) break;
      expect(still().filter((c) => Math.hypot(c.x - lies.x, c.z - lies.z) < 1.1).map((c) => c.name)).toEqual([]);
    }
  }
});

it('fights break out by themselves, now and then, and nobody stays caught up in one', () => {
  // One hour in each of two towns, because one hour can be a quiet one.
  let fights = 0;
  for (const seed of [2, 5]) {
    const sim = new Sim({ seed });
    sim.onEvent((e) => { if (e.kind === 'scuffle') fights++; });
    const since = new Map<number, number>();
    for (let i = 0; i < 3600; i++) {
      sim.tick(1);
      for (const c of sim.characters) {
        if (!c.brawl) since.delete(c.id);
        else if (!since.has(c.id)) since.set(c.id, sim.time);
        else expect(sim.time - since.get(c.id)!, sim.describe(c)).toBeLessThan(420);
      }
    }
  }
  expect(fights).toBeGreaterThan(4);
  expect(fights).toBeLessThan(40);
});

it('keeps the lamps on the pier out of the picture', () => {
  const world = makeWorld();
  const ground = new Ground(world);
  const [a, b] = world.spots.pier.slice(4);
  const site = findSite(ground, world.blockers, a, b)!;
  const camera = { x: site.x + Math.sin(site.front) * 6, z: site.z + Math.cos(site.front) * 6 };
  for (const side of [-2, 0, 2]) expect(ground.inView({ x: site.x + Math.cos(site.front) * side, z: site.z - Math.sin(site.front) * side }, camera)).toBe(true);
  // The line between two people on either side of a lamp.
  expect(ground.inView({ x: 31.8, z: 57 }, { x: 31.8, z: 62 })).toBe(false);
});
