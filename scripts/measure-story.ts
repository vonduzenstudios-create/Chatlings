import * as THREE from 'three';
import { Ground } from '../src/engine/brawl/ground';
import { nearbyOf } from '../src/engine/camera/nearby';
import { Director } from '../src/engine/camera/director';
import { LocalFeed, type TownStatus } from '../src/engine/feed';
import { LateFeed } from '../src/engine/lateFeed';
import { deedOf, lookOf, type DeedKind } from '../src/engine/scout';
import { EVENTS } from '../src/engine/sim/events';
import { Sim } from '../src/engine/sim/sim';
import { clearView, makeWorld } from '../src/engine/sim/world';

/**
 * Whether the main camera tells the story of an event, without drawing anything:
 *
 *   node --import tsx scripts/measure-story.ts [event ids] [--crowd=60] [--seeds=3] [--shots]
 *
 * It plays events as the stream page sees them, notes every shot, and then looks back from the moment that decided each of them:
 * was whoever won in the picture, for how long before that without a cut to something else, and how long after it.
 * `--shots` also lists the last shots before the end. `--delay=3` shows everything 3 seconds late, as on the stream.
 *
 * It also counts what happens to people during the event, such as falls and blows, and how many of those are in the picture at that moment and
 * in the second before it. A third of the players go on chatting: `chatters` is how often the main camera is on one of them, compared with the others.
 * `--idle` is about the time between two events instead: whom the main camera is on.
 */

const args = process.argv.slice(2), option = (name: string, otherwise: number) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? otherwise);
const crowd = option('crowd', 60), seeds = option('seeds', 3), first = option('from', 1), list = args.includes('--shots'), delay = option('delay', 0);
const names = args.filter((a) => !a.startsWith('--')), what = names.length ? names : EVENTS.filter((e) => e.kind !== 'contest').map((e) => e.id);
const STEP = 0.1;
const world = makeWorld();

interface Sample { t: number; shot: number; kind: string; subjects: number[]; caption: string; title: string; eye: THREE.Vector3; view: THREE.Matrix4; fov: number; score: number; best: number; bestKind: string; left: number; at: Float32Array; part: string }
interface Happened { t: number; id: number; kind: DeedKind }
interface Round { deeds: Happened[]; samples: Sample[]; winner: number | null; decided: number; together: boolean; seed: number; id: string }

/** The town goes on for a moment, and the page after it. */
function go(sim: Sim, feed: LocalFeed | LateFeed) {
  sim.tick(STEP);
  if (feed instanceof LateFeed) feed.pass(STEP, STEP); else feed.sync();
}

/** Every third player says something about every 40 seconds. */
const chats = (i: number) => i % 3 === 0;
function chatOn(sim: Sim, step: number) {
  for (let i = 0; i < crowd; i++) if (chats(i) && (step + i * 37) % 400 === 0) sim.hear({ userId: `${i}`, name: `Viewer${i}`, color: null, command: null });
}

export function play(id: string, seed: number): Round {
  const sim = new Sim({ seed, residents: 150 });
  let state = seed * 7919;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const event = EVENTS.find((e) => e.id === id)!;
  for (let i = 0; i < crowd; i++) sim.hear({ userId: `${i}`, name: `Viewer${i}`, color: null, command: 'birth' });
  sim.schedule.held = true;
  sim.tick(20);
  sim.schedule.bringForward(id, sim.time);
  sim.tick(2);
  for (let i = 0; i < crowd; i++) sim.hear({ userId: `${i}`, name: `Viewer${i}`, color: null, command: event.command.slice(1) as 'fish' });
  sim.tick(event.gathers - 12);
  const feed = delay ? new LateFeed(sim, delay) : new LocalFeed(sim);
  for (let t = 0; t < delay + 0.5; t += STEP) go(sim, feed);
  feed.takeMoments();
  const director = new Director(feed, world.blockers, new Ground(world), { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random, placements: world.placements, landmarks: world.landmarks, glades: world.glades, trees: world.trees });
  const samples: Sample[] = [], until = sim.time + 480, matrix = new THREE.Matrix4();
  let winner: number | null = null, alone: number | null = null, decided = 0, together = false, wonAt: number | null = null, over = Infinity, sent: TownStatus = feed.status(), sentAt = 0, key = '';
  const looks = new Map(feed.people.map((p) => [p.id, lookOf(p)])), deeds: Happened[] = [];
  while (sim.time < until && sim.time < over) {
    chatOn(sim, samples.length);
    go(sim, feed);
    const moments = feed.takeMoments();
    // The page hears about the town twice a second, and at once when something changes that can't wait.
    const now = feed instanceof LocalFeed ? feed.urgentKey() : '';
    if (now !== key || feed instanceof LateFeed || sim.time - sentAt >= 0.5) { sent = feed.status(); sentAt = sim.time; key = now; }
    director.update(STEP, moments, sent);
    for (const p of feed.people) {
      const is = lookOf(p), was = looks.get(p.id), kind = was && deedOf(was, is);
      looks.set(p.id, is);
      if (kind && (sent.game?.stage === 'playing' || sent.battle?.phase === 'fight')) deeds.push({ t: feed.time, id: p.id, kind });
    }
    const { game, battle } = sent, facts = game?.facts as { wonAt?: number | null } | null | undefined;
    if (typeof facts?.wonAt === 'number') wonAt = facts.wonAt;
    // With teams, it is decided by whoever is the last of theirs.
    if (id === 'paintball' && game?.stage === 'playing') alone = game.spots.find((s) => s.kind === 'last')?.subjects[0] ?? null;
    const win = moments.find((m) => m.kind === 'winner');
    if (win && over === Infinity) { winner = alone ?? win.subjects[0]; decided = wonAt ?? feed.time; over = feed.time + 9; }
    if (game?.stage === 'won' && over === Infinity) { together = true; decided = feed.time; over = feed.time + 9; }
    const info = director.info('main', STEP), { kind, subjects } = director.showing('main'), { mainCamera: camera } = director;
    // The shape of the main picture on the page.
    camera.aspect = 1456 / 1008;
    camera.updateProjectionMatrix();
    const spots = game?.spots ?? battle?.spots ?? [], best = spots[0];
    samples.push({
      t: feed.time, shot: director.shotNumber, kind, subjects: [...subjects], caption: info.caption, title: director.title()?.text ?? '', eye: camera.position.clone(), fov: camera.fov,
      view: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, matrix.copy(camera.matrixWorld).invert()),
      score: Math.max(0, ...spots.filter((s) => s.subjects.some((id) => subjects.includes(id))).map((s) => s.score)), best: best?.score ?? 0, bestKind: best?.kind ?? '', left: game?.left ?? battle?.left ?? 0,
      at: new Float32Array(feed.people.flatMap((p) => [p.x, p.y, p.z, Number(p.visible)])), part: game ? `${game.stage}/${game.part}` : battle?.phase ?? '',
    });
  }
  return { deeds, samples, winner, decided, together, seed, id };
}

const point = new THREE.Vector3();
/** How much of the picture's height somebody takes up, in percent. 0 if they can't be seen. */
export function seen(s: Sample, id: number): number {
  const [x, y, z, visible] = s.at.slice(id * 4, id * 4 + 4);
  if (!visible) return 0;
  point.set(x, y + 1.2, z).applyMatrix4(s.view);
  if (point.z > 1 || Math.abs(point.x) > 0.97 || Math.abs(point.y) > 0.97) return 0;
  const d = s.eye.distanceTo(point.set(x, y + 1, z));
  if (!clearView(nearbyOf(world.blockers).at(x, z), s.eye, { x, y: y + 1.5, z })) return 0;
  return (180 / (2 * d * Math.tan((s.fov * Math.PI) / 360)));
}

const round = (v: number, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : '-'), mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
/** Smaller than this, in percent of the picture's height, nobody can tell who it is. */
const TELLS = 4;
const CAUGHT: Record<string, number[]> = {}, ON: Record<string, [number, number]> = {};
const REASONS: Record<string, number> = {}, KINDS: Record<string, number[]> = {};

/** How much of what happened the main camera had in the picture, and whom it was on. */
function count(id: string, samples: Sample[], deeds: Happened[]) {
  const on = (ON[id] ??= [0, 0]), caught = (CAUGHT[id] ??= [0, 0, 0, 0]);
  for (const s of samples) if (s.subjects.length && /^(playing|fight)/.test(s.part)) on[chats(s.subjects[0] - 150) && s.subjects[0] >= 150 ? 0 : 1]++;
  for (const d of deeds) {
    const k = samples.findIndex((s) => s.t >= d.t - 0.01);
    if (k < 0) continue;
    const big = (i: number) => !!samples[i] && seen(samples[i], d.id) >= TELLS * 2, about = (i: number) => !!samples[i]?.subjects.includes(d.id);
    caught[0]++;
    // Seen from before it happens until after it.
    if ([-8, -4, 0, 5].every((n) => big(k + n))) caught[1]++;
    if ([-8, 0].every((n) => about(k + n))) caught[2]++;
    else if ([5, 10, 15, 20, 25].some((n) => about(k + n))) caught[3]++;
  }
  const during = samples.filter((s) => /^(playing|fight)/.test(s.part));
  CUTS[id] = (CUTS[id] ?? 0) + new Set(during.map((s) => s.shot)).size;
  (MINUTES[id] ??= [0])[0] += (during.length * STEP) / 60;
}
const MINUTES: Record<string, [number]> = {}, CUTS: Record<string, number> = {};

/** Whom the main camera is on while there is no event: players who chat, players who are around but quiet, players who have left, and residents. */
function idle(seed: number) {
  const sim = new Sim({ seed, residents: 150 }), shots: Record<string, number> = {}, share = [0, 0, 0, 0], kinds = ['chatting', 'quiet', 'away', 'residents'];
  let state = seed * 7919;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647, doing = ['fish', 'train', 'mine', 'chop', 'work', 'run', 'cook'] as const;
  sim.schedule.held = true;
  for (let i = 0; i < 24; i++) { const who = { userId: `${i}`, name: `Viewer${i}`, color: null }; sim.hear({ ...who, command: 'birth' }); sim.hear({ ...who, command: doing[i % doing.length] }); }
  sim.tick(600);
  for (let i = 16; i < 24; i++) sim.characters[150 + i].awakeUntil = sim.time;
  const feed = delay ? new LateFeed(sim, delay) : new LocalFeed(sim);
  for (let t = 0; t < delay + 0.5; t += STEP) go(sim, feed);
  const director = new Director(feed, world.blockers, new Ground(world), { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random, placements: world.placements, landmarks: world.landmarks, glades: world.glades, trees: world.trees });
  for (let step = 0; step < option('minutes', 10) * 600; step++) {
    for (let i = 0; i < 8; i++) if ((step + i * 53) % 400 === 0) sim.hear({ userId: `${i}`, name: `Viewer${i}`, color: null, command: null });
    go(sim, feed);
    director.update(STEP, feed.takeMoments(), feed.status());
    director.info('main', STEP);
    const [first] = director.showing('main').subjects, n = first - 150;
    if (first === undefined) continue;
    const who = n < 0 ? 3 : n < 8 ? 0 : n < 16 ? 1 : 2, key = `${kinds[who]}: ${director.showing('main').kind}`;
    share[who]++;
    shots[key] = (shots[key] ?? 0) + STEP;
  }
  const all = share.reduce((a, b) => a + b, 0);
  console.log(`seed ${seed}: on people ${Math.round((all / (option('minutes', 10) * 600)) * 100)}% of the time: ${kinds.map((k, i) => `${k} ${Math.round((share[i] / all) * 100)}%`).join(', ')}`);
  if (list) console.log(Object.entries(shots).sort((a, b) => b[1] - a[1]).map(([k, t]) => `  ${Math.round(t)} s  ${k}`).join('\n'));
}

if (process.argv[1]?.includes('measure-story') && args.includes('--idle')) for (let seed = first; seed < first + seeds; seed++) idle(seed);
else if (process.argv[1]?.includes('measure-story')) {
  console.log(['event'.padEnd(10), 'seed', 'run-up s', 'seen at it', 'size %', 'cuts in 4s', 'after s', 'dropped', 'shot at the moment'].join('\t'));
  for (const id of what) {
    const rows: number[][] = [];
    for (let seed = first; seed < first + seeds; seed++) {
      const { samples, winner, decided, together, deeds } = play(id, seed);
      count(id, samples, deeds);
      if (winner === null) { console.log([id.padEnd(10), seed, together ? 'together' : 'nobody won'].join('\t')); continue; }
      const k = samples.findIndex((s) => s.t >= decided - 0.01), at = samples[k] ?? samples.at(-1)!;
      for (const s of samples) if (s.subjects.length) (KINDS[s.kind] ??= []).push(Number(seen(s, s.subjects[0]) > 0));
      // How long they had been in the picture, allowing for the blink of an eye.
      let from = k, missed = 0;
      for (let i = k; i >= 0 && missed < 5; i--) if (seen(samples[i], winner) >= TELLS) { from = i; missed = 0; } else missed++;
      let to = k; missed = 0;
      for (let i = k; i < samples.length && missed < 5; i++) if (seen(samples[i], winner) >= TELLS) { to = i; missed = 0; } else missed++;
      const size = seen(at, winner), before = samples.filter((s) => s.t > decided - 4 && s.t <= decided), cuts = new Set(before.map((s) => s.shot)).size - 1;
      // Cuts away from something good that was still going on, to something much less.
      let dropped = 0;
      for (let i = 1; i < samples.length; i++) {
        const a = samples[i - 1], b = samples[i];
        if (b.shot === a.shot || !a.subjects.length || a.score < 75 || b.t > decided) continue;
        if (b.score < a.score - 15 && !a.subjects.some((p) => b.subjects.includes(p))) { dropped++; const r = `${id}: ${a.kind} > ${b.kind}`; REASONS[r] = (REASONS[r] ?? 0) + 1; }
      }
      rows.push([at.t - samples[from].t, Number(size >= TELLS), size, cuts, samples[to].t - at.t, dropped]);
      console.log([id.padEnd(10), seed, round(at.t - samples[from].t), size >= TELLS ? 'yes' : size ? 'tiny' : 'NO', round(size), cuts, round(samples[to].t - at.t), dropped, `${at.kind} "${at.caption}"`].join('\t'));
      if (list) {
        let last = -1;
        for (const s of samples) if (s.shot !== last && s.t > decided - option('back', 30)) { last = s.shot; console.log(`    ${round(s.t - decided).padStart(6)}  ${s.kind.padEnd(18)} ${round(s.score, 0).padStart(4)} of ${round(s.best, 0).padStart(4)} ${s.bestKind.padEnd(10)} left ${s.left} ${s.part.padEnd(14)} winner ${round(seen(s, winner), 0)}%  ${s.subjects.includes(winner) ? '*' : ' '} ${s.title ? `[${s.title}] ` : ''}${s.caption}`); }
      }
    }
    if (rows.length) console.log([`= ${id}`.padEnd(10), '', round(mean(rows.map((r) => Math.min(r[0], 15)))), `${Math.round(mean(rows.map((r) => r[1])) * 100)}%`, round(mean(rows.map((r) => r[2]))), round(mean(rows.map((r) => r[3]))), round(mean(rows.map((r) => r[4]))), round(mean(rows.map((r) => r[5])))].join('\t'));
  }
  console.log(['\nevent'.padEnd(10), 'happened a minute', 'seen from before', 'about them from before', 'came too late', 'on chatters', 'shots a minute'].join('\t'));
  for (const [id, [n, whole, about, late]] of Object.entries(CAUGHT)) console.log([id.padEnd(10), ...[n, whole, about, late].map((v) => round(v / MINUTES[id][0])), `${round((100 * ON[id][0]) / (ON[id][0] + ON[id][1]), 0)}%`, round(CUTS[id] / MINUTES[id][0])].join('\t'));
  if (process.argv.includes('--kinds')) for (const [kind, all] of Object.entries(KINDS).sort((a, b) => a[0].localeCompare(b[0]))) console.log(`  ${kind.padEnd(18)} ${round(all.length * STEP, 0).padStart(4)} s, whom it is about can be seen ${round(mean(all) * 100, 0)}%`);
  const worst = Object.entries(REASONS).sort((a, b) => b[1] - a[1]).slice(0, 25);
  if (worst.length) console.log(`\nLeft something good for something lesser:\n${worst.map(([r, n]) => `  ${n}  ${r}`).join('\n')}`);
}
