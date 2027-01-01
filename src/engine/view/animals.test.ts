import { Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AnimalClip, AnimalKind, Animals } from '../../shared';
import { Ground, onRoad } from '../brawl/ground';
import { LocalFeed, type BrawlStatus, type Person } from '../feed';
import { Sim } from '../sim/sim';
import { makeWorld, SQUARE } from '../sim/world';
import { Wildlife, type Animal } from './animals';

class FakeHerd implements Animals {
  object = new Object3D();
  clips: AnimalClip[] = [];
  add(_: AnimalKind) { return this.clips.push('idle') - 1; }
  setTransform() {}
  setSize() {}
  setVisible() {}
  play(i: number, clip: AnimalClip) { this.clips[i] = clip; }
  setNight() {}
  update() {}
  prepare() {}
  rehearse() { return []; }
}

const world = makeWorld();
const FRAME = 1 / 30;
const someone = (over: Partial<Person>) => ({ id: 0, x: 0, y: 0, z: 0, yaw: 0, speed: 0, pose: 'stand', visible: true, ...over }) as Person;
const run = (w: Wildlife, seconds: number, people: Person[], { night = 0, brawls = [] as BrawlStatus[], each = () => {} } = {}) => {
  for (let t = 0; t < seconds; t += FRAME) { w.update(FRAME, people, brawls, [], night); each(); }
};
const of = (w: Wildlife, kind: AnimalKind) => w.all.filter((a) => a.kind === kind);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('animals through ten minutes of town life', () => {
  const herd = new FakeHerd(), wild = new Wildlife(herd, world), ground = new Ground(world);
  const seen = new Set<string>();
  const count = { broken: 0, frames: 0, still: 0, stillOnRoad: 0, inWalls: 0 };
  let jump = 0;

  beforeAll(() => {
    const sim = new Sim({ seed: 7 }), feed = new LocalFeed(sim);
    const before = wild.all.map((a) => [a.x, a.y, a.z]);
    for (let i = 0; i < 600 / FRAME; i++) {
      if (i % 3 === 0) { sim.tick(0.1); feed.sync(); }
      wild.update(FRAME, feed.people, [], [], i * FRAME > 400 ? 1 : 0);
      wild.all.forEach((a, k) => {
        if (![a.x, a.y, a.z, a.yaw].every(Number.isFinite)) count.broken++;
        jump = Math.max(jump, Math.hypot(a.x - before[k][0], a.y - before[k][1], a.z - before[k][2]));
        before[k] = [a.x, a.y, a.z];
        seen.add(`${a.kind} ${herd.clips[a.handle]}`);
        if (a.flight || a.y > 2) return;
        count.frames++;
        if (a.z < 50 && ground.isTaken(a)) count.inWalls++;
        if (a.speed === 0) { count.still++; if (onRoad(a.x, a.z)) count.stillOnRoad++; }
      });
    }
  }, 60000);

  it('moves smoothly and keeps out of walls and off the road', () => {
    expect(count.broken).toBe(0);
    expect(jump).toBeLessThan(0.45);
    expect(count.inWalls / count.frames).toBeLessThan(0.01);
    expect(count.stillOnRoad / count.still).toBeLessThan(0.01);
  });
  it('shows every kind doing different things', () => {
    for (const s of ['cat walk', 'cat sit', 'cat sleep', 'cat play', 'dog walk', 'dog run', 'dog sit', 'dog sleep', 'chicken eat', 'chicken sleep', 'chick run', 'duck swim', 'duckling swim', 'pigeon eat', 'pigeon fly', 'gull glide', 'gull walk']) expect(seen, s).toContain(s);
  });
  it('sends the birds up to the lamps at night and the hens to sleep', () => {
    expect(of(wild, 'pigeon').filter((a) => a.y > 3).length).toBeGreaterThan(4);
    // Somebody who comes by late wakes them, so look once nobody has for two minutes.
    run(wild, 120, [], { night: 1 });
    expect(of(wild, 'chicken').map((a) => herd.clips[a.handle])).toEqual(['sleep', 'sleep', 'sleep']);
  });
});

describe('animals and people', () => {
  it('has the same number of animals whatever the size of the town', () => {
    expect(new Wildlife(new FakeHerd(), world).all.length).toBeLessThanOrEqual(35);
  });
  it('scatters the pigeons when someone runs through', () => {
    const w = new Wildlife(new FakeHerd(), world);
    run(w, 1, []);
    const { x, z } = of(w, 'pigeon')[0];
    let flew = 0;
    run(w, 2, [someone({ x, z, speed: 3.3, pose: 'run' })], { each: () => { flew = Math.max(flew, of(w, 'pigeon').filter((a) => a.flight).length); } });
    expect(flew).toBeGreaterThan(0);
  });
  it('makes a hen run from whoever walks up to it, with the chicks behind the first', () => {
    const w = new Wildlife(new FakeHerd(), world), [hen] = of(w, 'chicken');
    run(w, 2, []);
    const who = someone({ x: hen.x + 0.7, z: hen.z, speed: 1.4, pose: 'walk' });
    run(w, 5, [who]);
    expect(apart(hen, who)).toBeGreaterThan(1.2);
    for (const c of of(w, 'chick')) expect(apart(c, hen)).toBeLessThan(3);
  });
  it('keeps clear of a street fight', () => {
    const w = new Wildlife(new FakeHerd(), world), dog = of(w, 'dog')[0];
    const brawl = { x: dog.x + 1, y: 0, z: dog.z + 1 } as BrawlStatus;
    run(w, 20, [], { brawls: [brawl] });
    for (const a of w.all) if (!a.flight && a.y < 2) expect(apart(a, brawl), a.kind).toBeGreaterThan(5);
  });
  it('sends the pigeons up when the square is packed', () => {
    const w = new Wildlife(new FakeHerd(), world), people: Person[] = [];
    for (let { x0: x } = SQUARE; x < SQUARE.x1; x++) for (let { z0: z } = SQUARE; z < SQUARE.z1; z++) people.push(someone({ id: people.length, x, z, speed: 0.5 }));
    run(w, 12, people);
    expect(of(w, 'pigeon').every((a: Animal) => a.flight || a.y > 3)).toBe(true);
  });
});

describe('cost', () => {
  it('takes little time with 10,000 people', () => {
    const w = new Wildlife(new FakeHerd(), world);
    const people = Array.from({ length: 10_000 }, (_, id) => someone({ id, x: ((id * 7) % 1400) / 10 - 70, z: ((id * 13) % 1000) / 10 - 50, speed: id % 3 ? 1.4 : 0 }));
    run(w, 1, people);
    const start = performance.now();
    run(w, 10, people);
    const each = (performance.now() - start) / (10 / FRAME);
    console.log(`animals: ${each.toFixed(3)} ms a frame`);
    // A tenth of a millisecond or two on a desktop. Lenient, because tests share the machine.
    expect(each).toBeLessThan(3);
  });
});
