import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { AnimalClip, AnimalKind, Animals, CommandName } from '../../shared';
import { Ground } from '../brawl/ground';
import { LocalFeed } from '../feed';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import type { Celebration } from './celebration';
import { Pets } from './pets';

class FakeHerd implements Animals {
  object = new Object3D();
  shown: boolean[] = [];
  add(_: AnimalKind) { return this.shown.push(true) - 1; }
  setTransform() {}
  setVisible(i: number, visible: boolean) { this.shown[i] = visible; }
  play(_: number, __: AnimalClip) {}
  setNight() {}
  update() {}
  prepare() {}
  rehearse() { return []; }
}
const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: name, name, color: null, command })!;
const FRAME = 1 / 30;

describe('pets on the page', () => {
  it('stay near their owners, without jumping, and rest beside them', () => {
    const sim = new Sim({ residents: 0, seed: 2 }), feed = new LocalFeed(sim), herd = new FakeHerd();
    const pets = new Pets(herd, {} as Celebration, new Ground(makeWorld()));
    const c = say(sim, 'Ana', 'birth');
    c.pets = [{ kind: 'goat', name: 'Kevin', look: 1 }];
    sim.tick(8);
    say(sim, 'Ana', 'fish');
    let far = 0, jump = 0, resting = 0, before: { x: number; z: number } | null = null;
    for (let i = 0; i < 150 / FRAME; i++) {
      if (i % 3 === 0) { sim.tick(0.1); feed.sync(); }
      const p = feed.people[c.id];
      pets.update(FRAME, sim.time, feed.people, { herd: [], won: [] }, [new Vector3(p.x, 2, p.z)], 0);
      const [a] = pets.all;
      if (!a) continue;
      far = Math.max(far, Math.hypot(a.x - p.x, a.z - p.z));
      // Places here come ten times a second, so people move in steps, but animals never do.
      if (before) jump = Math.max(jump, Math.hypot(a.x - before.x, a.z - before.z));
      before = { x: a.x, z: a.z };
      if (p.pose === 'fish' && a.speed === 0) resting++;
    }
    expect(before).not.toBeNull();
    expect(far).toBeLessThan(5);
    expect(jump).toBeLessThan(0.45);
    expect(resting).toBeGreaterThan(100);
  });

  it('are only there near a camera, and make room for each other in a big crowd', () => {
    const sim = new Sim({ residents: 0, seed: 2 }), feed = new LocalFeed(sim), herd = new FakeHerd();
    const pets = new Pets(herd, {} as Celebration, new Ground(makeWorld()));
    for (let i = 0; i < 600; i++) say(sim, `P${i}`, 'birth').pets = [{ kind: 'duck', name: 'Gus', look: i % 3 }];
    sim.tick(60);
    feed.sync();
    const show = (x: number) => { for (let i = 0; i < 80; i++) pets.update(FRAME, sim.time, feed.people, { herd: [], won: [] }, [new Vector3(x, 2, 0)], 0); };
    show(0);
    expect(pets.all.length).toBeGreaterThan(80);
    expect(pets.all.length).toBeLessThanOrEqual(230);
    expect(herd.shown.filter(Boolean)).toHaveLength(pets.all.length);
    show(4000);
    expect(pets.all).toHaveLength(0);
    expect(herd.shown.filter(Boolean)).toHaveLength(0);
  });
});
