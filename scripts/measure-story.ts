import * as THREE from 'three';
import { Ground } from '../src/engine/brawl/ground';
import { nearbyOf } from '../src/engine/camera/nearby';
import { Director } from '../src/engine/camera/director';
import { LocalFeed, type TownStatus } from '../src/engine/feed';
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
 * `--shots` also lists the last shots before the end.
 */

const args = process.argv.slice(2), option = (name: string, otherwise: number) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? otherwise);
const crowd = option('crowd', 60), seeds = option('seeds', 3), first = option('from', 1), list = args.includes('--shots');
const names = args.filter((a) => !a.startsWith('--')), what = names.length ? names : EVENTS.filter((e) => e.kind !== 'contest').map((e) => e.id);
const STEP = 0.1;
const world = makeWorld();

interface Sample { t: number; shot: number; kind: string; subjects: number[]; caption: string; title: string; eye: THREE.Vector3; view: THREE.Matrix4; fov: number; score: number; best: number; bestKind: string; left: number; at: Float32Array; part: string }
interface Round { samples: Sample[]; winner: number | null; decided: number; together: boolean; seed: number; id: string }

export function play(id: string, seed: number): Round {
  const sim = new Sim({ seed, residents: 150 }), feed = new LocalFeed(sim);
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
  feed.sync();
  feed.takeMoments();
  const director = new Director(feed, world.blockers, new Ground(world), { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random, placements: world.placements, landmarks: world.landmarks, glades: world.glades, trees: world.trees });
  const samples: Sample[] = [], until = sim.time + 480, matrix = new THREE.Matrix4();
  let winner: number | null = null, alone: number | null = null, decided = 0, together = false, wonAt: number | null = null, over = Infinity, sent: TownStatus = feed.status(), sentAt = 0, key = '';
  while (sim.time < until && sim.time < over) {
    sim.tick(STEP);
    feed.sync();
    const moments = feed.takeMoments();
    // The page hears about the town twice a second, and at once when something changes that can't wait.
    const now = feed.urgentKey();
    if (now !== key || sim.time - sentAt >= 0.5) { sent = feed.status(); sentAt = sim.time; key = now; }
    director.update(STEP, moments, sent);
    const { game, battle } = sent, facts = game?.facts as { wonAt?: number | null } | null | undefined;
    if (typeof facts?.wonAt === 'number') wonAt = facts.wonAt;
    // With teams, it is decided by whoever is the last of theirs.
    if (id === 'paintball' && game?.stage === 'playing') alone = game.spots.find((s) => s.kind === 'last')?.subjects[0] ?? null;
    const win = moments.find((m) => m.kind === 'winner');
    if (win && over === Infinity) { winner = alone ?? win.subjects[0]; decided = wonAt ?? sim.time; over = sim.time + 9; }
    if (game?.stage === 'won' && over === Infinity) { together = true; decided = sim.time; over = sim.time + 9; }
    const info = director.info('main', STEP), { kind, subjects } = director.showing('main'), { mainCamera: camera } = director;
    // The shape of the main picture on the page.
    camera.aspect = 1456 / 1008;
    camera.updateProjectionMatrix();
    const spots = game?.spots ?? battle?.spots ?? [], best = spots[0];
    samples.push({
      t: sim.time, shot: director.shotNumber, kind, subjects: [...subjects], caption: info.caption, title: director.title()?.text ?? '', eye: camera.position.clone(), fov: camera.fov,
      view: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, matrix.copy(camera.matrixWorld).invert()),
      score: Math.max(0, ...spots.filter((s) => s.subjects.some((id) => subjects.includes(id))).map((s) => s.score)), best: best?.score ?? 0, bestKind: best?.kind ?? '', left: game?.left ?? battle?.left ?? 0,
      at: new Float32Array(feed.people.flatMap((p) => [p.x, p.y, p.z, Number(p.visible)])), part: game ? `${game.stage}/${game.part}` : battle?.phase ?? '',
    });
  }
  return { samples, winner, decided, together, seed, id };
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
const REASONS: Record<string, number> = {}, KINDS: Record<string, number[]> = {};

if (process.argv[1]?.includes('measure-story')) {
  console.log(['event'.padEnd(10), 'seed', 'run-up s', 'seen at it', 'size %', 'cuts in 4s', 'after s', 'dropped', 'shot at the moment'].join('\t'));
  for (const id of what) {
    const rows: number[][] = [];
    for (let seed = first; seed < first + seeds; seed++) {
      const { samples, winner, decided, together } = play(id, seed);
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
  if (process.argv.includes('--kinds')) for (const [kind, all] of Object.entries(KINDS).sort((a, b) => a[0].localeCompare(b[0]))) console.log(`  ${kind.padEnd(18)} ${round(all.length * STEP, 0).padStart(4)} s, whom it is about can be seen ${round(mean(all) * 100, 0)}%`);
  const worst = Object.entries(REASONS).sort((a, b) => b[1] - a[1]).slice(0, 25);
  if (worst.length) console.log(`\nLeft something good for something lesser:\n${worst.map(([r, n]) => `  ${n}  ${r}`).join('\n')}`);
}
