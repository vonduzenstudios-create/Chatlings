import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { AnimalClip, AnimalKind, Animals, CommandName } from '../../shared';
import { Ground } from '../brawl/ground';
import { LocalFeed } from '../feed';
import { HULLS } from '../../models/ships/hulls';
import { fromWorld } from '../sea/charts';
import { summonToCharge } from '../taming/summons';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import type { Celebration } from './celebration';
import { Mobs } from './mobs';

class FakeHerd implements Animals {
  object = new Object3D();
  shown: boolean[] = [];
  add(_: AnimalKind) { return this.shown.push(true) - 1; }
  setTransform() {}
  sizes: number[] = [];
  setSize(i: number, size: number) { this.sizes[i] = size; }
  setVisible(i: number, visible: boolean) { this.shown[i] = visible; }
  play(_: number, __: AnimalClip) {}
  setNight() {}
  update() {}
  prepare() {}
  rehearse() { return []; }
}
const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: name, name, color: null, command })!;
const party = { burst() {}, hearts() {} } as unknown as Celebration;
const FRAME = 1 / 30;

describe('mobs on the page', () => {
  it('run at whatever they are sent at, are there when the blow lands, and go back into the orb', () => {
    const sim = new Sim({ residents: 0, seed: 2 }), feed = new LocalFeed(sim), herd = new FakeHerd(), mobs = new Mobs(herd, party, new Ground(makeWorld()));
    const [c, foe] = ['Ana', 'Bo'].map((n) => say(sim, n, 'birth'));
    c.mobs = [{ kind: 'boltbeard', name: 'Kevin', look: 1 }];
    sim.tick(8);
    for (const [who, x] of [[c, 0], [foe, 5]] as const) Object.assign(who, { x, y: 0, z: 20 });
    const start = sim.time;
    summonToCharge(c, start, foe);
    feed.sync();
    const lands = c.summon!.charge!.lands;
    let jump = 0, near = Infinity, before: { x: number; z: number } | null = null;
    for (let t = start; t < c.summon!.until; t += FRAME) {
      mobs.update(FRAME, t, feed.people, { isle: true, herd: [], won: [] }, [new Vector3(0, 2, 20)]);
      const [a] = mobs.all;
      if (!a) continue;
      if (before) jump = Math.max(jump, Math.hypot(a.x - before.x, a.z - before.z));
      before = { x: a.x, z: a.z };
      if (Math.abs(t - lands) < 0.05) near = Math.min(near, Math.hypot(a.x - foe.x, a.z - foe.z));
    }
    expect(near).toBeLessThan(0.8);
    expect(jump).toBeLessThan(0.5);
    c.summon = null;
    feed.sync();
    mobs.update(FRAME, start + 5, feed.people, { isle: true, herd: [], won: [] }, [new Vector3(0, 2, 20)]);
    expect(herd.shown.filter(Boolean)).toHaveLength(0);
  });

  it('stay on the deck of a ship that sails on, in a fight with the kraken', () => {
    const sim = new Sim({ residents: 0, seed: 5 }), feed = new LocalFeed(sim), herd = new FakeHerd(), mobs = new Mobs(herd, party, new Ground(makeWorld())), { sea } = sim;
    sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
    sea.expects = 'kraken';
    const crew = Array.from({ length: 8 }, (_, i) => say(sim, `P${i}`, 'birth'));
    for (const c of crew) { c.mobs = [{ kind: 'boltbeard', name: 'Kevin', look: 1 }]; say(sim, c.name, 'sail'); }
    while (sea.fight?.phase !== 'fight' && sim.time < 700) sim.tick(0.1);
    const { ship } = sea.fight!, hull = HULLS[ship.type], thrown = new Map<number, Set<number>>();
    let seen = 0;
    while (sea.fight?.phase === 'fight') {
      sim.tick(0.1);
      feed.sync();
      const at = sea.attitude(ship);
      mobs.update(0.1, sim.time, feed.people, { isle: true, herd: [], won: [] }, [new Vector3(at.x, 5, at.z)]);
      for (const c of crew) if (c.summon) thrown.set(c.id, (thrown.get(c.id) ?? new Set()).add(c.summon.at));
      for (const a of mobs.all) {
        const on = fromWorld(at, a);
        seen++;
        expect(Math.abs(on.x), `${on.x} ${on.z}`).toBeLessThan(hull.half + 0.5);
        expect(on.z).toBeGreaterThan(hull.aft - 1);
        expect(on.z).toBeLessThan(hull.fore + 1);
        expect(Math.abs(on.y - hull.deck)).toBeLessThan(0.8);
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(thrown.size).toBeGreaterThan(2);
    // Once in a fight each.
    expect([...thrown.values()].every((s) => s.size === 1)).toBe(true);
  });

  it('are only there near a camera, and never in a crowd', () => {
    const sim = new Sim({ residents: 0, seed: 2 }), feed = new LocalFeed(sim), herd = new FakeHerd(), mobs = new Mobs(herd, party, new Ground(makeWorld()));
    for (let i = 0; i < 300; i++) say(sim, `P${i}`, 'birth');
    sim.tick(60);
    for (const c of sim.characters) c.summon = { mob: { kind: 'croakle', name: 'Gus', look: c.id % 3 }, at: sim.time - 3, until: sim.time + 20, charge: null, caught: null, bout: null };
    feed.sync();
    const show = (x: number) => { for (let i = 0; i < 20; i++) mobs.update(FRAME, sim.time, feed.people, { isle: true, herd: [], won: [] }, [new Vector3(x, 2, 0)]); };
    show(0);
    expect(mobs.all).toHaveLength(24);
    expect(herd.shown.filter(Boolean)).toHaveLength(24);
    show(4000);
    expect(mobs.all).toHaveLength(0);
    expect(herd.shown.filter(Boolean)).toHaveLength(0);
  });
});
