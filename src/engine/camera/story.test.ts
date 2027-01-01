import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Ground } from '../brawl/ground';
import { LocalFeed } from '../feed';
import { Sim } from '../sim/sim';
import { clearView, makeWorld } from '../sim/world';
import { Director } from './director';
import { nearbyOf } from './nearby';
import { everyone } from './rigs';

/**
 * Matthew's rule for the cameras: whoever wins is on the main camera before they win, while they do, and for a moment after it.
 * `scripts/measure-story.ts` measures the same for every event and any number of rounds.
 */

const STEP = 0.1;
const world = makeWorld();

/** Plays an event as the stream page sees it, and notes what the main camera shows around the end. */
function film(id: string, seed: number) {
  const sim = new Sim({ seed }), feed = new LocalFeed(sim);
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const director = new Director(feed, world.blockers, new Ground(world), { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random, placements: world.placements });
  const pictures: { t: number; shot: number; seen: Set<number>; spoken: boolean }[] = [], point = new THREE.Vector3(), view = new THREE.Matrix4();
  let winner = -1, wonAt = 0, until = Infinity;
  sim.schedule.bringForward(id, sim.time);
  while (sim.time < Math.min(until, 600)) {
    sim.tick(STEP);
    feed.sync();
    const status = feed.status(), { game } = status, moments = feed.takeMoments();
    director.update(STEP, moments, status);
    const win = moments.find((m) => m.kind === 'winner');
    if (win && until === Infinity) { winner = win.subjects[0]; wonAt = (game?.facts as { wonAt?: number } | null)?.wonAt ?? sim.time; until = sim.time + 3; }
    if (game?.stage !== 'playing' && game?.stage !== 'won') continue;
    const camera = director.mainCamera, seen = new Set<number>(), { subjects, kind } = director.showing('main');
    // The shape of the main picture on the page.
    camera.aspect = 1456 / 1008;
    camera.updateProjectionMatrix();
    view.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix);
    for (const p of feed.people) {
      if (!p.visible || !sim.isTakingPart(sim.characters[p.id])) continue;
      point.set(p.x, p.y + 1.2, p.z).applyMatrix4(view);
      if (point.z < 1 && Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && clearView(nearbyOf(world.blockers).at(p.x, p.z), camera.position, { x: p.x, y: p.y + 1.5, z: p.z })) seen.add(p.id);
    }
    pictures.push({ t: sim.time, shot: director.shotNumber, seen, spoken: !game.climax || kind === 'ending' || subjects.some((s) => game.climax!.ids.includes(s)) });
  }
  return { pictures, winner, wonAt };
}

it.each([['gauntlet', 3], ['cheese', 4], ['race', 5], ['triathlon', 6], ['bulls', 5], ['ice', 7]])('shows whoever wins the %s before, while and after they do, without a cut', (id, seed) => {
  const { pictures, winner, wonAt } = film(id, seed);
  expect(winner).toBeGreaterThan(-1);
  const around = (from: number, to: number) => pictures.filter((p) => p.t > wonAt + from && p.t < wonAt + to);
  const end = around(-1.5, 1.5);
  expect(end.length).toBeGreaterThan(20);
  expect(end.filter((p) => p.seen.has(winner)).length / end.length).toBeGreaterThan(0.85);
  expect(new Set(around(-1, 1.5).map((p) => p.shot)).size).toBe(1);
  // Nobody who can't win any more gets the main camera in those moments.
  const close = around(-4, 0);
  expect(close.filter((p) => p.spoken).length / close.length).toBeGreaterThan(0.7);
});

it('follows those who chat while nothing is on, rather than residents and players who have left', () => {
  const sim = new Sim({ seed: 2, residents: 100 }), feed = new LocalFeed(sim);
  let state = 5;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  sim.schedule.held = true;
  for (const [i, command] of (['fish', 'train', 'mine', 'chop', 'work', 'run', 'cook', 'fish', 'train', 'mine'] as const).entries()) {
    const who = { userId: `${i}`, name: `Viewer${i}`, color: null };
    sim.hear({ ...who, command: 'birth' });
    sim.hear({ ...who, command });
  }
  sim.tick(400);
  // Five of them go on chatting. The others have gone.
  const chats = sim.characters.slice(-10, -5).map((c) => c.id);
  for (const c of sim.characters.slice(-5)) c.awakeUntil = sim.time;
  const director = new Director(feed, world.blockers, new Ground(world), { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random, placements: world.placements });
  const on = { chatters: 0, others: 0 }, whom = new Set<number>();
  for (let i = 0; i < 3600; i++) {
    for (const [n, id] of chats.entries()) if ((i + n * 61) % 300 === 0) sim.hear({ userId: sim.characters[id].userId!, name: sim.characters[id].name, color: null, command: null });
    sim.tick(STEP);
    feed.sync();
    director.update(STEP, feed.takeMoments(), feed.status());
    const [first] = director.showing('main').subjects;
    if (first === undefined || i < 200) continue;
    on[chats.includes(first) ? 'chatters' : 'others']++;
    if (chats.includes(first)) whom.add(first);
  }
  expect(on.chatters).toBeGreaterThan(on.others * 2);
  expect(whom.size, 'not always the same one').toBeGreaterThan(2);
}, 30_000);

it('keeps the last ones of a game in one picture, and lets go of whoever is out', () => {
  const sim = new Sim({ seed: 2 }), feed = new LocalFeed(sim);
  sim.tick(1);
  feed.sync();
  const people = feed.people.map((p) => ({ ...p })), trio = people.slice(0, 3);
  // On the open water, where nothing is in the way.
  trio.forEach((p, i) => Object.assign(p, { x: 30 + i * 6, y: 0, z: -2600 + i * 5, visible: true, speed: 0 }));
  let who = trio.map((p) => p.id);
  const rig = everyone({ people, blockers: [], lift: () => 0, sun: new THREE.Vector3(0, 1, 0), random: () => 0.4, time: () => 0 } as never, () => who)!;
  const pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 50 }, camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 4000), point = new THREE.Vector3();
  const inside = (id: number) => {
    camera.fov = pose.fov;
    camera.position.copy(pose.eye);
    camera.lookAt(pose.at);
    // The shape of the main picture on the page.
    camera.aspect = 1456 / 1008;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    point.set(people[id].x, people[id].y + 1, people[id].z).project(camera);
    return Math.abs(point.x) < 1 && Math.abs(point.y) < 1;
  };
  for (let t = 0; t < 4; t += STEP) { rig.move(t, STEP, pose); expect(who.every(inside), `at ${t}`).toBe(true); }
  const wide = pose.eye.distanceTo(pose.at);
  who = who.slice(0, 1);
  rig.move(4, STEP, pose);
  expect(rig.shows(), 'whoever went out is still in the picture').toHaveLength(3);
  for (let t = 4 + STEP; t < 10; t += STEP) rig.move(t, STEP, pose);
  expect(rig.shows()).toEqual(who);
  expect(pose.eye.distanceTo(pose.at)).toBeLessThan(wide);
  // Too far apart for one picture: then somebody has to choose.
  who = trio.map((p) => p.id);
  trio[2].x += 90;
  expect(everyone({ people, blockers: [], lift: () => 0, sun: new THREE.Vector3(0, 1, 0), random: () => 0.4, time: () => 0 } as never, () => who)).toBeNull();
});
