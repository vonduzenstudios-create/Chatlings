import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MOB_KINDS, MOBS, type Animals, type Mob, type MobKind } from '../../shared';
import { LocalFeed } from '../feed';
import type { Character } from '../sim/character';
import { makeRng } from '../sim/rng';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import type { Celebration } from '../view/celebration';
import { Mobs } from '../view/mobs';
import type { Brawl } from './brawls';
import { Ground } from './ground';
import { MOB_TIMING, MobBattle } from './mobBattle';

const mobs = (...kinds: MobKind[]): Mob[] => kinds.map((kind) => ({ kind, name: `${kind}y`, look: 0 }));

/** Ana and Bo have fallen out on the pier, and nobody else is about. */
function row(ana: Mob[], bo: Mob[], seed = 1, residents = 0) {
  const sim = new Sim({ seed, residents });
  sim.time = 620;
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  const [a, b] = ['Ana', 'Bo'].map((name) => sim.hear({ userId: name, name, color: null, command: 'birth' })!);
  sim.tick(20);
  for (const c of sim.characters) if (c.brawl) sim.brawls.drop(c);
  [a, b].forEach((c, i) => Object.assign(c, { x: 31.4, baseX: 31.4, y: 0.5, baseY: 0.5, z: 60 + i, baseZ: 60 + i, offX: 0, offZ: 0, route: [], phase: 'doing', social: null, coins: 200 }));
  [a.mobs, b.mobs] = [ana, bo];
  const brawl = sim.brawls.start(a, b, 'a hat', true)!;
  expect(brawl.mobs).not.toBeNull();
  return { sim, a, b, brawl };
}

function finish(sim: Sim, brawl: Brawl, each = () => {}): { winner: Character; loser: Character; took: number } {
  const start = sim.time;
  while (brawl.phase !== 'over') {
    sim.tick(0.1);
    each();
    expect(sim.time - start).toBeLessThan(MOB_TIMING.most + 30);
  }
  const { fighters, winner } = brawl;
  return { winner: fighters[winner!].role.c, loser: fighters[1 - winner!].role.c, took: sim.time - start };
}

/** Only the battle itself, without a town round it. Gives back who won, 0 or 1, and how long it took. */
function alone(ana: Mob[], bo: Mob[], seed: number, taming = 0) {
  const host = { time: 0, random: makeRng(seed), skill: (c: Character) => (c === a ? taming : 0) };
  const [a, b] = [ana, bo].map((m) => ({ mobs: m, summon: null }) as unknown as Character);
  const battle = new MobBattle(host, { x: 0, y: 0, z: 0, front: 0, ring: [] }, a, b);
  battle.begin();
  for (;; host.time += 0.1) {
    const lost = battle.step(0);
    if (lost !== null) return { won: 1 - lost, took: host.time };
  }
}
const winsOf = (ana: Mob[], bo: Mob[], taming = 0) => Array.from({ length: 400 }, (_, i) => alone(ana, bo, i + 1, taming)).filter(({ won }) => won === 0).length / 400;

describe('a mob battle', () => {
  it('hurts nobody, settles the score, and leaves everybody with all of their mobs', () => {
    const { sim, a, b, brawl } = row(mobs('boltbeard', 'croakle'), mobs('scootrich', 'flurrit', 'mudgeon'));
    const bond = sim.bond(a, b), seen = new Set<string>();
    const { winner, loser } = finish(sim, brawl, () => {
      for (const c of [a, b]) {
        expect(['walk', 'argue', 'stand', 'throw', 'egg-on', 'cheer', 'sob']).toContain(c.brawl!.pose);
        if (c.summon) { expect(c.summon.charge).toBeNull(); seen.add(`${c.name} ${c.summon.mob.kind}`); }
      }
    });
    // As many on both sides, so only Bo's best two take part.
    expect(seen).not.toContain('Bo flurrit');
    expect(seen.size).toBeGreaterThan(2);
    expect([winner.mobWins, loser.mobLosses, a.fightsWon + b.fightsWon, a.fightsLost + b.fightsLost]).toEqual([1, 1, 0, 0]);
    expect(sim.bond(a, b)).toBe(bond + 1);
    expect(winner.coins + loser.coins).toBe(400);
    expect(loser.diary.at(-1)!.text + loser.diary[0].text).toContain('lost a mob battle against');
    // Nobody lies on the ground, and both are back on their feet and on their way within seconds.
    sim.tick(25);
    for (const c of [a, b]) { expect(c.brawl).toBeNull(); expect(c.summon?.bout ?? null).toBeNull(); }
    expect([a.mobs.length, b.mobs.length]).toEqual([2, 3]);
    expect(sim.save(winner.id).data).toMatchObject({ numbers: { mobWins: 1 } });
  });

  it('lasts long enough to watch, and not too long', () => {
    const mean = (n: number) => { const t = mobs(...MOB_KINDS.slice(3, 3 + n)); return Array.from({ length: 200 }, (_, i) => alone(t, t, i + 1).took).reduce((x, y) => x + y) / 200; };
    expect(mean(1)).toBeGreaterThan(14);
    expect(mean(1)).toBeLessThan(30);
    expect(mean(3)).toBeLessThan(75);
  });

  it('is likelier to go to the rarer mob and to the better tamer, but never certain', () => {
    expect(Math.abs(winsOf(mobs('boltbeard'), mobs('boltbeard')) - 0.5)).toBeLessThan(0.08);
    const odds = [winsOf(mobs('auroryx'), mobs('sproutle')), winsOf(mobs('boltbeard'), mobs('boltbeard'), 300)];
    for (const o of odds) { expect(o).toBeGreaterThan(0.6); expect(o).toBeLessThan(0.97); }
    // No kind is hopeless against others of its grade.
    for (const grade of ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary']) { const all = MOB_KINDS.filter((k) => MOBS[k].grade === grade); for (const [i, k] of all.entries()) for (const l of all.slice(i + 1)) expect(Math.abs(winsOf(mobs(k), mobs(l)) - 0.5), `${k} ${l}`).toBeLessThan(0.17); }
  });

  it('only happens when both have a mob, and otherwise they use their fists', () => {
    const seen = { mobs: 0, fists: 0 };
    for (const seed of [2, 5, 7, 11]) {
      // Two quiet towns can go without one kind. Only then is there more to look at.
      if (seed > 5 && seen.mobs && seen.fists) break;
      const sim = new Sim({ seed });
      for (const c of sim.characters) if (c.id % 3) c.mobs = mobs('croakle'); else c.mobs = [];
      const known = new Set<Brawl>();
      for (let i = 0; i < 3600; i++) {
        sim.tick(1);
        for (const b of sim.brawls.active) if (!known.has(b)) {
          known.add(b);
          if (b.mobs) { seen.mobs++; for (const f of b.fighters) expect(f.role.c.mobs.length).toBeGreaterThan(0); } else seen.fists++;
        }
      }
    }
    expect(seen.mobs).toBeGreaterThan(0);
    expect(seen.fists).toBeGreaterThan(0);
  }, 60_000);

  it('ends at once when one of them is called away, and the mobs go home', () => {
    const { sim, a, b, brawl } = row(mobs('boltbeard'), mobs('scootrich'));
    while (brawl.phase !== 'fight') sim.tick(0.1);
    sim.tick(4);
    expect(b.summon?.bout).toBeTruthy();
    sim.brawls.drop(a);
    a.summon = null;
    sim.tick(1.5);
    // By then they may have let one out to help them at work.
    expect(b.summon?.bout ?? null).toBeNull();
    expect(sim.brawls.active).toHaveLength(0);
  });

  it('goes on to its end when an owner types something else meanwhile', () => {
    for (const command of ['fish', 'home', 'run'] as const) {
      const { sim, a, b, brawl } = row(mobs('boltbeard', 'croakle'), mobs('scootrich', 'flurrit'));
      while (!a.summon?.bout) sim.tick(0.1);
      sim.tick(3);
      sim.hear({ userId: 'Ana', name: 'Ana', color: null, command });
      sim.hear({ userId: 'Bo', name: 'Bo', color: null, command: 'chop' });
      finish(sim, brawl);
      sim.tick(25);
      expect([a.brawl, b.brawl]).toEqual([null, null]);
      expect([a.activity, b.activity]).toEqual([command, 'chop']);
    }
  });

  it('goes on to its end when an owner types something else meanwhile', () => {
    for (const command of ['fish', 'home', 'skate'] as const) {
      const { sim, a, b, brawl } = row(mobs('boltbeard', 'croakle'), mobs('scootrich', 'flurrit'));
      while (!a.summon?.bout) sim.tick(0.1);
      sim.tick(3);
      sim.hear({ userId: 'Ana', name: 'Ana', color: null, command });
      sim.hear({ userId: 'Bo', name: 'Bo', color: null, command: 'chop' });
      finish(sim, brawl);
      sim.tick(25);
      expect([a.brawl, b.brawl]).toEqual([null, null]);
      expect([a.activity, b.activity]).toEqual([command, 'chop']);
    }
  });

  it('is drawn without jumps, in front of the owners, and with the mobs touching when a blow lands', () => {
    const herd = { object: new Object3D(), add: () => 0, setTransform() {}, setSize() {}, setVisible() {}, play() {}, setNight() {}, update() {}, prepare() {}, rehearse: () => [] } as Animals;
    const party = { burst() {}, hearts() {} } as unknown as Celebration;
    for (const [seed, ...teams] of [[1, 'boltbeard', 'cinderpug'], [2, 'auroryx', 'sproutle'], [3, 'grizzicle', 'flurrit'], [4, 'mudgeon', 'scootrich']] as const) {
      const { sim, a, b, brawl } = row(mobs(teams[0]), mobs(teams[1]), seed), feed = new LocalFeed(sim), view = new Mobs(herd, party, new Ground(makeWorld()));
      const last = new Map<string, { x: number; y: number; z: number }>();
      let touched = 0;
      finish(sim, brawl, () => {
        feed.sync();
        view.update(0.1, sim.time, feed.people, { isle: true, herd: [], won: [] }, [new Vector3(brawl.site.x, 2, brawl.site.z)]);
        const all = view.all;
        for (const m of all) {
          const was = last.get(m.key);
          if (was) expect(Math.hypot(m.x - was.x, m.y - was.y, m.z - was.z), `${m.key} ${m.clip}`).toBeLessThan(1.25);
          last.set(m.key, { x: m.x, y: m.y, z: m.z });
          for (const c of [a, b]) expect(Math.hypot(m.x - c.x, m.z - c.z), m.key).toBeGreaterThan(0.45);
        }
        if (all.length === 2 && Math.hypot(all[0].x - all[1].x, all[0].z - all[1].z) < 1.5) touched++;
      });
      expect(touched).toBeGreaterThan(0);
    }
  });
});
