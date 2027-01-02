import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Ground } from './brawl/ground';
import { Director } from './camera/director';
import { LocalFeed } from './feed';
import { LateFeed } from './lateFeed';
import { Mirror } from './mirror';
import { deedOf, lookOf } from './scout';
import { Sim } from './sim/sim';
import { Teller } from './teller';
import { makeWorld } from './sim/world';

const STEP = 0.1, LATE = 3;
const world = makeWorld();

/** A town that goes straight to one event, and a page that shows it late. */
function late(event: string | null, seed = 4, delay = LATE) {
  const sim = new Sim({ seed, residents: 40 }), now = new LocalFeed(sim), feed = new LateFeed(sim, delay);
  if (event) sim.schedule.bringForward(event, sim.time + 1);
  return { sim, now, feed, step: () => { sim.tick(STEP); now.sync(); return feed.pass(STEP, STEP); } };
}

it('shows everything the same number of seconds late: people, numbers and news', () => {
  const { sim, now, feed, step } = late(null);
  const past: { t: number; x: number; z: number; doing: string; upcoming: number }[] = [];
  let worst = 0, compared = 0;
  for (let i = 0; i < 400; i++) {
    step();
    const p = now.people[7];
    past.push({ t: sim.time, x: p.x, z: p.z, doing: p.doing, upcoming: now.status().upcoming[0].startsIn });
    if (i < 60) continue;
    expect(sim.time - feed.time).toBeGreaterThan(LATE - 0.3);
    expect(sim.time - feed.time).toBeLessThan(LATE + 0.3);
    const then = past[i - LATE / STEP], shown = feed.people[7];
    if (Math.hypot(then.x - past[i - LATE / STEP - 2].x, then.z - past[i - LATE / STEP - 2].z) > 2) continue;
    worst = Math.max(worst, Math.hypot(shown.x - then.x, shown.z - then.z));
    expect(Math.abs(feed.status().upcoming[0].startsIn - then.upcoming)).toBeLessThan(0.8);
    compared++;
  }
  // The others were on a train.
  expect(compared).toBeGreaterThan(200);
  // Somebody who runs is half a step behind, because their movement is smoothed.
  expect(worst).toBeLessThan(2);
});

/** A page whose town stands still now and then, and then lives through up to three seconds of what it has missed in one go. */
class Faltering extends Mirror {
  private teller: Teller;
  private last = 0;
  constructor(private sim: Sim, private now = { seconds: 0 }) {
    super(LATE, () => now.seconds);
    this.teller = new Teller(sim);
    this.receive({ type: 'hello', run: 'a', rate: 1, time: sim.time });
    for (const m of this.teller.everything()) this.receive(structuredClone(m));
  }
  /** One picture. */
  pass(dt: number, still: boolean) {
    this.now.seconds += dt;
    if (!still && this.now.seconds - this.last > 0.099) {
      for (let missed = Math.min(3, this.now.seconds - this.last); missed > 1e-6; missed -= STEP) {
        this.sim.tick(Math.min(STEP, missed));
        for (const m of this.teller.changes()) this.receive(m instanceof ArrayBuffer ? m : structuredClone(m));
      }
      this.last = this.now.seconds;
    }
    return this.update(dt);
  }
  protected startAfresh() {}
  protected send() { return true; }
}

it('rides out a town that stands still for a moment: time goes on evenly on screen', () => {
  const dt = 1 / 30;
  /** The slowest and the fastest that time goes on screen when the town stands still for `seconds`. */
  const film = (seconds: number) => {
    const sim = new Sim({ seed: 4, residents: 40 }), feed = new Faltering(sim);
    let slowest = Infinity, fastest = 0, back = 0;
    for (let t = 0; t < 24; t += dt) {
      const before = feed.time;
      feed.pass(dt, t > 10 && t < 10 + seconds);
      const pace = (feed.time - before) / dt;
      back = Math.min(back, pace);
      if (t > 5) [slowest, fastest] = [Math.min(slowest, pace), Math.max(fastest, pace)];
    }
    return { slowest, fastest, back, behind: sim.time - feed.time };
  };
  for (const seconds of [1.3, 2.5]) {
    const { slowest, fastest, behind } = film(seconds);
    expect(slowest, `${seconds} s`).toBeGreaterThan(0.85);
    expect(fastest, `${seconds} s`).toBeLessThan(1.15);
    expect(behind).toBeCloseTo(LATE, 0);
  }
  // It has skipped two seconds, and goes back to being three seconds behind bit by bit.
  const long = film(5);
  expect(long.back).toBeGreaterThanOrEqual(0);
  expect(long.behind).toBeGreaterThan(LATE - 1.5);
});

it('hears of a moment before it is on screen, and shows it once it is time', () => {
  const { sim, feed, step } = late(null);
  for (let i = 0; i < 50; i++) step();
  feed.takeMoments();
  sim.hear({ userId: '1', name: 'Dan', color: null, command: 'birth' });
  let known = -1, shown = -1;
  for (let i = 0; i < 60 && shown < 0; i++) {
    step();
    if (known < 0 && feed.ahead!.moments.some(({ moment }) => moment.kind === 'birth')) known = i;
    if (feed.takeMoments().some((m) => m.kind === 'birth')) shown = i;
  }
  expect(known).toBeGreaterThanOrEqual(0);
  expect((shown - known) * STEP).toBeCloseTo(LATE, 0);
  expect(feed.people.find((p) => p.name === 'Dan')?.visible).toBe(true);
});

it('always has the next line for the ticker on its way', () => {
  const { feed, step } = late(null);
  let lines = 0, waited = 0;
  for (let i = 0; i < 900; i++) {
    step();
    // There is room for one about every seven seconds.
    if (i < 100 || i % 70 > 2) continue;
    if (feed.nextTickerLine()) lines++; else if (i % 70 === 0) waited++;
  }
  expect(lines).toBeGreaterThan(8);
  expect(waited).toBeLessThan(3);
});

it('tells what happens to people in an event, but not what they do on purpose', () => {
  const was = { pose: 'run', health: 1, inEvent: true, visible: true, dead: false } as const;
  expect(deedOf(was, { ...was, pose: 'tumble' })).toBe('falls');
  expect(deedOf(was, { ...was, pose: 'down', dead: true })).toBe('dies');
  expect(deedOf(was, { ...was, health: 0.5 })).toBe('hurt');
  expect(deedOf(was, { ...was, pose: 'cheer' })).toBeNull();
  expect(deedOf({ ...was, pose: 'tumble' }, { ...was, pose: 'out-cold' }), 'one fall, not two').toBeNull();
  expect(deedOf({ ...was, pose: 'dive' }, { ...was, pose: 'swim' })).toBeNull();
  expect(deedOf({ ...was, inEvent: false }, { ...was, inEvent: false, pose: 'tumble' })).toBeNull();
});

it('has the camera on people before something happens to them, when it can look ahead', () => {
  /** Of everything that happens to whoever the main camera turns to, the share that it was there for. */
  const there = (delay: number) => {
    let before = 0, after = 0;
    for (const seed of [5, 7, 8]) {
      const sim = new Sim({ seed, residents: 60 }), feed = delay ? new LateFeed(sim, delay) : new LocalFeed(sim);
      let state = seed;
      const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
      sim.schedule.bringForward('bulls', sim.time + 1);
      const director = new Director(feed, world.blockers, new Ground(world), { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random, placements: world.placements });
      const looks = new Map<number, ReturnType<typeof lookOf>>(), on: number[][] = [], deeds: { k: number; id: number }[] = [];
      while (sim.time < 260) {
        sim.tick(STEP);
        if (feed instanceof LateFeed) feed.pass(STEP, STEP); else feed.sync();
        const status = feed.status();
        director.update(STEP, feed.takeMoments(), status);
        on.push([...director.showing('main').subjects]);
        for (const p of feed.people) {
          const is = lookOf(p), was = looks.get(p.id);
          looks.set(p.id, is);
          if (status.game?.stage === 'playing' && was && deedOf(was, is)) deeds.push({ k: on.length - 1, id: p.id });
        }
      }
      for (const { k, id } of deeds) {
        if (on[k - 7]?.includes(id) && on[k].includes(id)) before++;
        else if ([5, 10, 15, 20].some((n) => on[k + n]?.includes(id))) after++;
      }
    }
    return before / Math.max(1, before + after);
  };
  expect(there(LATE)).toBeGreaterThan(there(0) + 0.15);
}, 90_000);
