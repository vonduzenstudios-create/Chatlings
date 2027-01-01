import * as THREE from 'three';
import { Ground } from '../src/engine/brawl/ground';
import { Director } from '../src/engine/camera/director';
import { LocalFeed } from '../src/engine/feed';
import { routeAt } from '../src/engine/games/bulls/herd';
import { EVENTS } from '../src/engine/sim/events';
import { Sim } from '../src/engine/sim/sim';
import { makeWorld } from '../src/engine/sim/world';

/**
 * How steady and how wide the main camera is, without drawing anything:
 *
 *   node --import tsx scripts/measure-cameras.ts [event ids, or "between"] [--crowd=60] [--residents=150] [--shots]
 *
 * For each kind of shot: how much of the picture's height the person takes up that it is about, how often the head of the race is out of
 * the picture, how many of those taking part are in it and how tall most of them are in there, and how far the camera swings up and down and to the sides about its own path. People move as they do on stream, in steps of a tenth of a second.
 */

const args = process.argv.slice(2), option = (name: string, otherwise: number) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? otherwise);
const crowd = option('crowd', 60), residents = option('residents', 150), seed = option('seed', 5), perShot = args.includes('--shots');
const names = args.filter((a) => !a.startsWith('--')), what = names.length ? names : [...EVENTS.map((e) => e.id), 'between'];
const SUB = 3, STEP = 0.1, FRAME = STEP / SUB;
/** Swings slower than this, in seconds, are camera moves. */
const WINDOW = 1.2;

<<<<<<< HEAD
interface Sample { kind: string; shot: number; eye: THREE.Vector3; pitch: number; yaw: number; size: number | null; cut: boolean | null; near: number | null; inView: number; tallness: number | null }
=======
interface Sample { kind: string; shot: number; eye: THREE.Vector3; pitch: number; yaw: number; size: number | null; cut: boolean | null; crowd: number | null; near: number | null }
>>>>>>> 65081d91d8ec3bf75ae0ad875ccbebc065fc57a7
const world = makeWorld();
const round = (v: number, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : '-');
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

function film(id: string): Sample[] {
  const sim = new Sim({ seed, residents }), feed = new LocalFeed(sim);
  let state = seed * 7919, time = 0;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const event = EVENTS.find((e) => e.id === id);
  for (let i = 0; i < crowd; i++) sim.hear({ userId: `${i}`, name: `Viewer${i}`, color: null, command: 'birth' });
  sim.schedule.held = true;
  sim.tick(20);
  if (event) {
    sim.schedule.bringForward(id, sim.time);
    sim.tick(2);
    for (let i = 0; i < crowd; i++) sim.hear({ userId: `${i}`, name: `Viewer${i}`, color: null, command: event.command.slice(1) as 'fish' });
    sim.tick(event.gathers - 12);
  } else {
    (['fish', 'train', 'work', 'chop', 'mine', 'run', 'explore', 'sneak'] as const).forEach((command, n) => { for (let i = n; i < crowd; i += 8) sim.hear({ userId: `${i}`, name: `Viewer${i}`, color: null, command }); });
    sim.tick(60);
  }
  feed.sync();
  feed.takeMoments();
  const view = new Proxy(feed, { get: (o, k) => (k === 'time' ? time : typeof o[k as 'sync'] === 'function' ? o[k as 'sync'].bind(o) : o[k as 'sync']) });
  time = feed.time;
  const director = new Director(view, world.blockers, new Ground(world), { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random, placements: world.placements, landmarks: world.landmarks, glades: world.glades, trees: world.trees });
  const samples: Sample[] = [], look = new THREE.Vector3(), point = new THREE.Vector3(), until = sim.time + (event ? 420 : 240), frustum = new THREE.Frustum(), matrix = new THREE.Matrix4();
  let began = false;
  while (sim.time < until) {
    const before = feed.people.map(({ x, y, z, yaw }) => ({ x, y, z, yaw })), from = feed.time;
    sim.tick(STEP);
    feed.sync();
    const after = feed.people.map(({ x, y, z, yaw }) => ({ x, y, z, yaw })), status = feed.status(), moments = feed.takeMoments();
    const on = status.game?.stage === 'playing' || status.battle?.phase === 'fight' || (!!status.live && !status.game && !status.battle);
    if (on) began = true;
    if (event && began && !status.event) break;
    for (let k = 1; k <= SUB; k++) {
      const u = k / SUB;
      time = from + STEP * u;
      feed.people.forEach((p, i) => {
        const a = before[i], b = after[i];
        if (!a || Math.hypot(a.x - b.x, a.z - b.z) > 6) return;
        p.x = a.x + (b.x - a.x) * u; p.y = a.y + (b.y - a.y) * u; p.z = a.z + (b.z - a.z) * u;
        p.yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * u;
      });
      director.update(FRAME, k === 1 ? moments : [], status);
      const { mainCamera: camera } = director, { kind, subjects } = director.showing('main');
      if (event && !on) continue;
      // The shape of the main picture on stream. The director resets it with every move.
      camera.aspect = 1456 / 1008;
      camera.updateProjectionMatrix();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()));
      camera.getWorldDirection(look);
      const sees = (i: number) => { const p = feed.people[i]; return frustum.containsPoint(point.set(p.x, p.y + 1.7, p.z)) && frustum.containsPoint(point.set(p.x, p.y + 0.9, p.z)); };
      const tall = (i: number) => { const p = feed.people[i], d = look.dot(point.set(p.x, p.y + 1, p.z).sub(camera.position)); return d > 0.1 ? 1.8 / (2 * d * Math.tan((camera.fov * Math.PI) / 360)) : 9; };
      const facts = status.game?.facts as { front?: unknown } | null | undefined;
      // Whoever leads, and the next few, for as long as they are on their feet.
      let front = Array.isArray(facts?.front) ? (facts.front as number[]).slice(0, 3) : null;
      if (status.game?.id === 'bulls') front = feed.people.filter((p) => p.inEvent && p.visible && p.pose === 'run' && routeAt(p.x, p.z, 8, 300)).map((p) => ({ id: p.id, s: routeAt(p.x, p.z, 8, 300)!.s })).filter((p) => p.s < (facts!.front as unknown as number) + 0.5).sort((a, b) => b.s - a.s).slice(0, 3).map((p) => p.id);
      // In a shot of somebody who is far behind there is no front to be seen.
      if (front?.length && subjects.length && Math.hypot(feed.people[subjects[0]].x - feed.people[front[0]].x, feed.people[subjects[0]].z - feed.people[front[0]].z) > 30) front = null;
<<<<<<< HEAD
      const taking = feed.people.flatMap((p, i) => (p.inEvent && p.visible ? [i] : [])), some = k === 1 ? taking.filter((_, n) => n % Math.ceil(taking.length / 120) === 0) : [], seen = some.filter(sees);
=======
      const crowd = event ? feed.people.filter((p) => p.inEvent && p.visible && p.y > -3) : [];
>>>>>>> 65081d91d8ec3bf75ae0ad875ccbebc065fc57a7
      const about = subjects.length ? subjects : front ?? [];
      samples.push({
        kind, shot: director.shotNumber, eye: camera.position.clone(), pitch: Math.asin(look.y), yaw: Math.atan2(look.x, look.z),
        size: subjects.length ? Math.max(...subjects.map(tall)) : null, cut: front?.length ? !front.every(sees) : null, crowd: crowd.length ? crowd.filter((p) => sees(p.id)).length / crowd.length : null,
        near: about.length ? Math.min(...about.map((i) => camera.position.distanceTo(point.set(feed.people[i].x, feed.people[i].y + 1, feed.people[i].z)))) : null,
        inView: some.length ? seen.length / some.length : NaN, tallness: seen.length ? median(seen.map(tall)) : null,
      });
    }
  }
  return samples;
}

/** How far a line of numbers swings about its own running mean: the root of the mean square. */
function swing(line: number[]): number[] {
  const half = Math.round(WINDOW / FRAME / 2), out: number[] = [];
  for (let i = half; i < line.length - half; i++) out.push((line[i] - mean(line.slice(i - half, i + half + 1))) ** 2);
  return out;
}

const DEG = 180 / Math.PI, rms = (a: number[]) => Math.sqrt(mean(a));
const unwrap = (a: number[]) => { let add = 0; return a.map((v, i) => { if (i) { const d = v - a[i - 1]; if (d > Math.PI) add -= 2 * Math.PI; if (d < -Math.PI) add += 2 * Math.PI; } return v + add; }); };
<<<<<<< HEAD
console.log(['shot'.padEnd(26), 'secs', 'size%', 'metres', 'front cut%', 'in view%', 'of them size%', 'up/down cm', 'nod deg', 'pan deg'].join('\t'));
=======
console.log(['shot'.padEnd(26), 'secs', 'size%', 'metres', 'front cut%', 'crowd%', 'up/down cm', 'nod deg', 'pan deg'].join('\t'));
>>>>>>> 65081d91d8ec3bf75ae0ad875ccbebc065fc57a7
for (const id of what) {
  const samples = film(id), groups = new Map<string, Sample[][]>();
  for (let i = 0; i < samples.length; ) {
    let j = i;
    while (j < samples.length && samples[j].shot === samples[i].shot) j++;
    const key = perShot ? `${samples[i].shot} ${samples[i].kind}` : samples[i].kind;
    groups.set(key, [...(groups.get(key) ?? []), samples.slice(i, j)]);
    i = j;
  }
  const row = (name: string, shots: Sample[][]) => {
    const all = shots.flat(), sizes = all.flatMap((s) => (s.size === null ? [] : [s.size])), cuts = all.flatMap((s) => (s.cut === null ? [] : [Number(s.cut)])), near = all.flatMap((s) => (s.near === null ? [] : [s.near]));
<<<<<<< HEAD
    console.log([name.padEnd(26), round(all.length * FRAME, 0), round(median(sizes) * 100, 0), round(median(near)), round(mean(cuts) * 100, 0), round(mean(all.flatMap((s) => (Number.isNaN(s.inView) ? [] : [s.inView]))) * 100, 0), round(median(all.flatMap((s) => (s.tallness === null ? [] : [s.tallness]))) * 100, 1),
=======
    console.log([name.padEnd(26), round(all.length * FRAME, 0), round(median(sizes) * 100, 0), round(median(near)), round(mean(cuts) * 100, 0), round(mean(all.flatMap((s) => (s.crowd === null ? [] : [s.crowd]))) * 100, 0),
>>>>>>> 65081d91d8ec3bf75ae0ad875ccbebc065fc57a7
      round(rms(shots.flatMap((s) => swing(s.map((o) => o.eye.y)))) * 100), round(rms(shots.flatMap((s) => swing(s.map((o) => o.pitch)))) * DEG, 2), round(rms(shots.flatMap((s) => swing(unwrap(s.map((o) => o.yaw))))) * DEG, 2)].join('\t'));
  };
  console.log(`--- ${id}`);
  for (const [kind, shots] of [...groups].sort((a, b) => b[1].flat().length - a[1].flat().length)) row(kind, shots);
  row(`ALL of ${id}`, [...groups.values()].flat());
}
