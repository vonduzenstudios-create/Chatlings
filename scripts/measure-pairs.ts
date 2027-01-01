import * as THREE from 'three';
import { Ground } from '../src/engine/brawl/ground';
import { figureOf, hiddenPart, TOO_MUCH, type Figure } from '../src/engine/camera/apart';
import { Director } from '../src/engine/camera/director';
import { creatureWith, isTaming } from '../src/engine/camera/tameShots';
import { LocalFeed } from '../src/engine/feed';
import { EVENTS } from '../src/engine/sim/events';
import { Sim } from '../src/engine/sim/sim';
import { makeWorld } from '../src/engine/sim/world';

/**
 * How often one of two hides the other, in shots that are about both, without drawing anything:
 *
 *   node --import tsx scripts/measure-pairs.ts [tame] [fights] [town] [event ids] [--seeds=1] [--from=1] [--minutes=6] [--list]
 *
 * `tame` is somebody with a creature, `fights` are street fights and mob battles, and `town` is two people who talk or argue.
 * In events it is every two people that a shot is about. For each kind of shot: seconds on screen, and how much of that time more than
 * a third of the one behind is hidden by the one in front. `--list` names each shot in which that lasts longer than a second.
 */

const args = process.argv.slice(2), option = (name: string, otherwise: number) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? otherwise);
const names = args.filter((a) => !a.startsWith('--')), what = names.length ? names : ['tame', 'fights', 'town'], list = args.includes('--list');
const STEP = 0.1, ASPECT = 1456 / 1008, TOGETHER = 14;
const world = makeWorld(), tally: Record<string, { seconds: number; hidden: number; out: number }> = {};

const point = new THREE.Vector3();
const isIn = (camera: THREE.PerspectiveCamera, f: Figure) => {
  const tan = Math.tan((camera.fov * Math.PI) / 360), { x, y, z } = point.set(f.x, f.y + f.h / 2, f.z).applyMatrix4(camera.matrixWorldInverse);
  return z < -0.3 && Math.abs(x / z) < tan * ASPECT && Math.abs(y / z) < tan;
};

function run(name: string, seed: number) {
  const event = EVENTS.find((e) => e.id === name), crowd = name === 'tame' ? 30 : event ? 60 : 24;
  const sim = new Sim({ seed, residents: 150 });
  let state = seed * 7919;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const say = (i: number, command: string | null) => sim.hear({ userId: `${i}`, name: `Viewer${i}`, color: null, command: command as 'fish' });
  for (let i = 0; i < crowd; i++) say(i, 'birth');
  sim.schedule.held = true;
  sim.tick(20);
  if (name === 'tame') { for (let i = 0; i < crowd; i++) say(i, 'tame'); sim.tick(480); }
  if (event) {
    sim.schedule.bringForward(name, sim.time);
    sim.tick(2);
    for (let i = 0; i < crowd; i++) say(i, event.command.slice(1));
    sim.tick(event.gathers - 12);
  }
  const feed = new LocalFeed(sim);
  feed.sync();
  const director = new Director(feed, world.blockers, new Ground(world), { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random, placements: world.placements, landmarks: world.landmarks, glades: world.glades, trees: world.trees });
  const until = sim.time + (event ? 480 : option('minutes', 6) * 60);
  let over = Infinity, shot = -1, bad = 0;
  for (let n = 0; sim.time < until && sim.time < over; n++) {
    if (name === 'tame' && n % 600 === 0) for (let i = 0; i < crowd; i++) say(i, 'tame');
    if (name === 'fights' && n % 300 === 0 && !sim.characters.some((c) => c.brawl)) {
      const free = sim.characters.filter((c) => !c.inside && !c.social && !c.ride && !c.asleep);
      if (n % 600) free.some((c) => sim.stageMobBattle(c));
      else free.some((a) => free.some((b) => a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 8 && sim.brawls.start(a, b, 'a hat')));
    }
    sim.tick(STEP);
    feed.sync();
    const moments = feed.takeMoments(), status = feed.status();
    if (moments.some((m) => m.kind === 'winner')) over = Math.min(over, sim.time + 8);
    director.update(STEP, moments, status);
    director.info('main', STEP);
    const { kind, subjects } = director.showing('main'), camera = director.mainCamera;
    if (director.shotNumber !== shot) { shot = director.shotNumber; bad = 0; }
    const person = (id: number) => figureOf(feed.people[id]);
    const pairs: [string, Figure, Figure][] = [], ids = subjects.filter((id) => feed.people[id].visible);
    if (ids.length <= 4) for (const a of ids) for (const b of ids) if (a < b && Math.hypot(feed.people[a].x - feed.people[b].x, feed.people[a].z - feed.people[b].z) < TOGETHER) pairs.push(['', person(a), person(b)]);
    if (ids.length === 1) {
      const p = feed.people[ids[0]], creature = isTaming(p) ? creatureWith(p, status.wilds.herd, feed.time) : null;
      if (creature) pairs.push([' + creature', person(p.id), creature]);
    }
    const mobs = ids.length === 2 ? ids.map((id) => feed.people[id].summon?.bout).filter((b) => !!b) : [];
    if (mobs.length === 2) pairs.push([' mobs', ...(mobs.map(({ x, y, z }) => ({ x, y, z, half: 0.35, h: 0.8 })) as [Figure, Figure])]);
    let worst = 0;
    for (const [also, a, b] of pairs) {
      const t = (tally[`${name.padEnd(9)} ${kind}${also}`] ??= { seconds: 0, hidden: 0, out: 0 }), part = isIn(camera, a) && isIn(camera, b) ? hiddenPart(camera.position, a, b) : null;
      t.seconds += STEP;
      if (part === null) t.out += STEP; else if (part > TOO_MUCH) t.hidden += STEP;
      worst = Math.max(worst, part ?? 0);
    }
    if (worst > TOO_MUCH && ++bad === 10 && list) console.log(`${name} ${seed}  ${sim.time.toFixed(0)} s  ${kind}: ${director.info('main', 0).caption}`);
  }
}

for (const name of what) for (let seed = option('from', 1); seed < option('from', 1) + option('seeds', 1); seed++) run(name, seed);
const all = { seconds: 0, hidden: 0, out: 0 };
for (const t of Object.values(tally)) { all.seconds += t.seconds; all.hidden += t.hidden; all.out += t.out; }
for (const [kind, t] of [...Object.entries(tally).sort((a, b) => b[1].hidden - a[1].hidden), ['all', all] as const]) console.log(`${kind.padEnd(34)} ${t.seconds.toFixed(0).padStart(5)} s   hidden ${((100 * t.hidden) / t.seconds).toFixed(0).padStart(3)}%   one outside the picture ${((100 * t.out) / t.seconds).toFixed(0).padStart(3)}%`);
