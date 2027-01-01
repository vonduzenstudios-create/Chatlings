import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cheeseCamera, NEXT, WIDE } from '../../camera/games/cheese';
import type { Rig, Surroundings } from '../../camera/rigs';
import { LocalFeed } from '../../feed';
import { ON_BUS } from '../../coach/buses';
import { HILL, hillAt, onHill } from '../../sim/cheeseHill';
import { groundHeight } from '../../sim/land';
import { Sim } from '../../sim/sim';
import { makeWorld } from '../../sim/world';
import { LET_GO, type CheeseFacts, type CheeseRoll } from './cheeseRoll';
import { leap, wheelAt, wheelInWorld } from './wheel';

/** Everybody types !cheese, and the game begins. */
function race(players: number, seed = 1) {
  const sim = new Sim({ seed, residents: 10 });
  const say = (command: 'birth' | 'cheese') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('cheese', sim.time + 1);
  sim.tick(2);
  say('cheese');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as CheeseRoll, began: sim.time };
}

describe('Cheese Mountain', () => {
  it('is where the ground is, and knows every place on it', () => {
    for (let s = -HILL.back; s <= HILL.end; s += 7) for (const u of [-HILL.half, -4, 0, 9]) {
      const p = onHill(s, u), back = hillAt(p.x, p.z)!;
      expect(Math.abs(groundHeight(p.x, p.z) - p.y), `${s} ${u}`).toBeLessThan(0.3);
      expect(Math.abs(back.s - s) + Math.abs(back.u - u), `${s} ${u}`).toBeLessThan(1);
    }
    expect(hillAt(0, 0)).toBeNull();
  });

  it('has nothing in the way of the runners, nor of the flights that show it', () => {
    const { blockers } = makeWorld();
    /** Whether a point is inside anything solid, with some room to spare. */
    const solid = ({ x, y, z }: { x: number; y: number; z: number }, room: number) => blockers.some((b) => {
      if (x < b.x0 - room || x > b.x1 + room || z < b.z0 - room || z > b.z1 + room || y > b.h + room || y < (b.from ?? -Infinity) - room) return false;
      const q = b.askew;
      return !q || (Math.abs((x - q.x) * q.cos - (z - q.z) * q.sin) < q.w / 2 + room && Math.abs((x - q.x) * q.sin + (z - q.z) * q.cos) < q.d / 2 + room);
    });
    for (let s = -24; s < HILL.finish - 8; s += 1.5) for (let u = -12; u <= 12; u += 3) { const p = onHill(s, u); expect(solid({ ...p, y: p.y + 1 }, 0.3), `${s} ${u}`).toBe(false); }
    for (const part of ['invites', 'arrives'] as const) {
      const rig = cheeseCamera[part]!(8), pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 50 };
      for (let t = 0; t <= 8; t += 0.25) {
        rig.move(t, 0.25, pose);
        expect(pose.eye.y - groundHeight(pose.eye.x, pose.eye.z), `${part} at ${t}`).toBeGreaterThan(3);
        expect(solid(pose.eye, 1), `${part} at ${t}`).toBe(false);
      }
    }
  });
});

describe('the cheese roll', () => {
  it.each([[4, 1], [60, 2], [400, 3]])('with %i players ends with somebody on the cheese and everybody ranked', (players, seed) => {
    const { sim, game, began } = race(players, seed);
    const everybody = game.runners.length;
    expect(everybody).toBeGreaterThanOrEqual(14);
    let before = { s: 0, u: 0 }, at = sim.time;
    while (!game.result) {
      sim.tick(0.1);
      // The cheese never jumps from one place to another, also on a page that hears about it as JSON.
      const { legs } = JSON.parse(JSON.stringify(game.facts())) as CheeseFacts, wheel = wheelAt(legs, sim.time);
      expect(Math.hypot(wheel.s - before.s, wheel.u - before.u), `at ${sim.time - began}`).toBeLessThan(14 * (sim.time - at) + 0.6);
      // And never waits for anybody, let alone goes back up.
      if (wheel.kind === 'roll' && sim.time > game.facts().letGo + 0.5 && wheel.s < HILL.finish) expect(wheel.s - before.s, `at ${sim.time - began}`).toBeGreaterThan(1.2 * (sim.time - at));
      [before, at] = [wheel, sim.time];
      expect(sim.time - began).toBeLessThan(110);
    }
    // It is down there before anybody else.
    expect(before.s).toBeGreaterThan(HILL.finish);
    expect(sim.time - began).toBeGreaterThan(LET_GO + 35);
    const { places } = game.result;
    expect(places).toHaveLength(everybody);
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(game.leadChanges).toBeGreaterThan(0);
    const [winner] = places[0];
    sim.tick(8);
    const flat = wheelAt(game.facts().legs, sim.time), there = hillAt(winner.x, winner.z)!;
    expect(flat.kind).toBe('flat');
    expect(Math.hypot(there.s - flat.s, there.u - flat.u)).toBeLessThan(0.3);
    expect(winner.y - there.y).toBeCloseTo(1, 1);
    // Up the grass again, and home with the express.
    sim.tick(200);
    expect(sim.characters.every((c) => c.game === null && groundHeight(c.x, c.z) < 30)).toBe(true);
  });

  it.each([
    ['nobody gets away from the start', -5, 1e6], ['everybody has passed it at once', 120, 0], ['everybody lies in the grass halfway', 80, 1e6],
  ])('gets the cheese to the bottom when %s', (_, s, lie) => {
    const { sim, game } = race(20, 4), { letGo } = game.facts();
    sim.tick(letGo + 6 - sim.time);
    for (const r of game.runners) { r.s = s; r.task = lie ? 'lie' : 'run'; r.until = sim.time + lie; }
    for (let before = wheelAt(game.facts().legs, sim.time).s; sim.time < letGo + 75 && before < HILL.finish + 12.9;) {
      sim.tick(0.5);
      const now = wheelAt(game.facts().legs, sim.time).s;
      if (before < HILL.finish) expect(now - before, `${before}`).toBeGreaterThan(0.7);
      before = now;
    }
    expect(wheelAt(game.facts().legs, sim.time).s).toBeGreaterThan(HILL.finish + 12);
  });

  it('rolls on when a page hears nothing from the town for a while', () => {
    const { sim, game } = race(20, 5);
    sim.tick(game.facts().letGo + 12 - sim.time);
    const legs = JSON.parse(JSON.stringify(game.facts().legs)), a = wheelAt(legs, sim.time), b = wheelAt(legs, sim.time + 3), c = wheelAt(legs, sim.time + 5);
    expect(b.s - a.s).toBeGreaterThan(6);
    expect(c.s - b.s).toBeGreaterThan(4);
  });

  it('lets the cheese leap over the humps and land again', () => {
    for (const h of HILL.humps) {
      expect(leap(h)).toBe(0);
      expect(leap(h + 4.5)).toBeGreaterThan(1.5);
      expect(leap(h + 14)).toBe(0);
    }
  });
});

describe.each([12, 400])('the way to the castle and home for %i viewers', (viewers) => {
  it('is made by everybody, without dropping anyone from the sky', () => {
    const sim = new Sim({ residents: 20, seed: 11 });
    for (const e of sim.schedule.upcoming) e.start += 10_000;
    const say = (command: 'birth' | 'cheese' | 'mine', from = 0, to = viewers) => {
      for (let i = from; i < to; i++) sim.hear({ userId: `u${i}`, name: `P${i}`, color: null, command });
    };
    say('birth');
    // Some are up in the mountains when it is announced.
    say('mine', 0, 3);
    sim.tick(120);
    sim.schedule.bringForward('cheese', sim.time + 1);
    sim.tick(2);
    say('cheese', 0, viewers - 3);
    const { start } = sim.schedule.open!;
    let rode = 0;
    while (sim.time < start - 30) {
      sim.tick(0.25);
      rode = Math.max(rode, sim.characters.filter((c) => c.game?.place === ON_BUS).length);
    }
    expect(rode).toBeGreaterThan(viewers / 12);
    // Too late for the train, and then even for the start.
    say('cheese', viewers - 3, viewers - 1);
    sim.tick(start - 0.5 - sim.time);
    // In a big crowd somebody may still be squeezing through to their place.
    const behind = sim.characters.filter((c) => c.game && c.game.task !== 'waiting');
    expect(behind.length, behind.map((c) => c.name).join()).toBeLessThanOrEqual(viewers / 200);
    for (const c of sim.characters) if (c.game) {
      expect(hillAt(c.x, c.z)!.s).toBeGreaterThan(-HILL.back);
      expect(c.y).toBeCloseTo(hillAt(c.x, c.z)!.y, 0);
    }
    sim.tick(2);
    say('cheese', viewers - 1);
    const last = sim.characters.find((c) => c.name === `P${viewers - 1}`)!;
    // Off the last train, and on foot from there.
    let late = 0;
    for (; late < 60 && last.game!.task === 'dropping'; late += 0.5) { sim.tick(0.5); expect(last.y).toBeLessThan(74); }
    expect(late).toBeLessThan(16);

    while (sim.games.stage !== 'closed') sim.tick(0.25);
    // Home by cable car, which goes 16 metres a second.
    let before = sim.characters.map(({ x, y, z }) => ({ x, y, z }));
    for (let t = 0; t < 240; t += 0.5) {
      sim.tick(0.5);
      sim.characters.forEach((c, i) => { if (c.z < -140 && !c.ride && !c.game?.bus) expect(Math.hypot(c.x - before[i].x, c.z - before[i].z), `${c.name} ${c.activity}`).toBeLessThan(c.game ? 9 : 6); });
      before = sim.characters.map(({ x, y, z }) => ({ x, y, z }));
    }
    // Somebody may have lost a street fight on the way.
    const left = sim.characters.filter((c) => !c.brawl && hillAt(c.x, c.z) && c.z < -150 && c.x < 40);
    expect(left.map((c) => `${c.name} ${c.activity} ${c.x.toFixed()} ${c.z.toFixed()}`)).toEqual([]);
  });
});

describe('the wide shots of the chase', () => {
  it.each([15, 80])('have the cheese and nearly everybody of %i in the picture', (viewers) => {
    const { sim } = race(viewers, 6), feed = new LocalFeed(sim), camera = new THREE.PerspectiveCamera(50, 1456 / 1008, 0.3, 900), frustum = new THREE.Frustum(), point = new THREE.Vector3();
    feed.sync();
    const s: Surroundings = { people: feed.people, blockers: [], palms: [], sun: new THREE.Vector3(0, 1, 0), time: () => feed.time, lift: () => 0, random: () => 0.4, game: () => feed.status().game };
    const shots: { id: string; rig: Rig; t: number; from: number; seen: number; cheese: number; times: number; pose: { eye: THREE.Vector3; at: THREE.Vector3; fov: number } }[] = [];
    let next = 8;
    for (;;) {
      sim.tick(0.1);
      feed.sync();
      const g = feed.status().game!, { lead, legs, wonAt } = g.facts as CheeseFacts;
      if (wonAt !== null) break;
      if (lead >= next) {
        for (const id of Object.keys(NEXT.find(([until]) => lead < until)![1]) as (keyof typeof WIDE)[]) shots.push({ id, rig: WIDE[id](g, s), t: 0, from: lead, seen: 0, cheese: 0, times: 0, pose: { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 50 } });
        next += 20;
      }
      const field = feed.people.filter((p) => p.inEvent && p.visible), wheel = wheelInWorld(wheelAt(legs, sim.time));
      for (const shot of shots) {
        if (shot.t > 8) continue;
        const { pose } = shot;
        shot.rig.move(shot.t, shot.t ? 0.1 : 0, pose);
        shot.t += 0.1;
        camera.position.copy(pose.eye);
        camera.fov = pose.fov;
        camera.lookAt(pose.at);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        const sees = (x: number, y: number, z: number) => Number(frustum.containsPoint(point.set(x, y, z)));
        shot.times++;
        shot.cheese += sees(wheel.x, wheel.y, wheel.z);
        shot.seen += field.reduce((n, p) => n + sees(p.x, p.y + 1, p.z), 0) / field.length;
        expect(pose.eye.y - groundHeight(pose.eye.x, pose.eye.z), `${shot.id} from ${shot.from}`).toBeGreaterThan(1.5);
      }
    }
    expect(new Set(shots.map((shot) => shot.id)).size).toBe(Object.keys(WIDE).length);
    for (const { id, from, seen, cheese, times } of shots) {
      const which = `${id} from ${from.toFixed()}`;
      expect(cheese / times, `cheese, ${which}`).toBeGreaterThan(0.85);
      // The end is about those who can still win.
      expect(seen / times, `people, ${which}`).toBeGreaterThan(id === 'finish' ? 0.3 : 0.75);
    }
  });
});
