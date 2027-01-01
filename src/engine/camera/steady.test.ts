import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bullAt, onRoute, planRun, when } from '../games/bulls/herd';
import type { GameStatus } from '../games/game';
import { LAP, onTrack } from '../run/track';
import { makeWorld } from '../sim/world';
import type { GameCamera } from './games';
import { BULLS_CAMERA } from './games/bulls';
import { endsOf, everybody, MAIN_SHAPE, type Way } from './games/line';
import { RACE_CAMERA } from './games/race';
import type { Pose, Surroundings } from './rigs';
import { Dolly, Level, overHeads } from './steady';

const DT = 1 / 30;

describe('steady cameras', () => {
  it('ride over hops and uneven steps, without falling behind', () => {
    const along = new Dolly(0, 0.6), up = new Level(0);
    let high = 0, behind = 0, roughest = 0, last = 0, speed = 5;
    for (let t = DT; t < 8; t += DT) {
      // Somebody who runs 5 m/s, a little faster and slower all the time, and hops.
      const goal = 5 * t + 0.25 * Math.sin(t * 9), at = along.to(goal, DT);
      high = Math.max(high, up.to(Math.max(0, 0.45 * Math.sin(t * 9)), DT));
      if (t > 2) { behind = Math.max(behind, Math.abs(5 * t - at)); roughest = Math.max(roughest, Math.abs((at - last) / DT - speed)); }
      [speed, last] = [(at - last) / DT, at];
    }
    expect(behind).toBeLessThan(0.5);
    expect(high).toBeLessThan(0.25);
    expect(roughest).toBeLessThan(0.5);
  });

  it('go after somebody who is thrown into the air, and jump along with somebody who is suddenly elsewhere', () => {
    const up = new Level(0), along = new Dolly(0, 0.6);
    for (let t = 0; t < 1; t += DT) up.to(6, DT);
    expect(up.at).toBeGreaterThan(5);
    expect(along.to(80, DT)).toBe(80);
  });

  it('rise over heads once, and do not dip again', () => {
    const people = [0, 1, 2].map((x) => ({ x, z: 0, visible: true, inEvent: true })), rise = overHeads(people), heights: number[] = [];
    for (let t = 0; t < 4; t += DT) {
      if (t > 2) people.length = 0;
      const eye = new THREE.Vector3(0, 2, 0);
      rise(eye, DT);
      heights.push(eye.y);
    }
    expect(heights.at(-1)).toBeGreaterThan(4);
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThanOrEqual(heights[i - 1] - 1e-3);
  });
});

/** Where twelve people are who run in a line, hopping and weaving: the first is number 0. `place` takes metres along and metres to the side. */
function film(camera: GameCamera, kind: string, who: number, dice: number, start: number, pace: number, place: (s: number, u: number) => { x: number; y?: number; z: number }, game: (lead: number) => GameStatus, clock: number) {
  const people = Array.from({ length: 12 }, (_, id) => ({ id, name: `Runner ${id}`, x: 0, y: 0, z: 0, yaw: 0, inEvent: true, visible: true, pose: 'run' }));
  let time = 0;
  const go = () => people.forEach((p, i) => { const spot = place(start + time * pace - i * 1.3, Math.sin(i * 2.4) * 1.6 + 0.2 * Math.sin(time * 7 + i)); Object.assign(p, spot, { y: (spot.y ?? 0) + Math.max(0, 0.3 * Math.sin(time * 9 + i)) }); });
  go();
  const now = () => game(start + time * pace);
  const around = { people, blockers, time: () => clock + time, random: () => dice, game: now } as unknown as Surroundings;
  const rig = camera.spot!({ kind, subjects: [who], weight: 1 } as never, now(), around)!, lens = new THREE.PerspectiveCamera(50, MAIN_SHAPE, 0.1, 500);
  const out = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 45 } as Pose, heights: number[] = [];
  let cut = 0, frames = 0;
  for (; time < 5; time += DT) {
    go();
    rig.move(time, DT, out);
    lens.position.copy(out.eye); lens.fov = out.fov; lens.lookAt(out.at); lens.updateProjectionMatrix(); lens.updateMatrixWorld();
    const seen = new THREE.Vector3(people[0].x, people[0].y + 1, people[0].z).project(lens);
    frames++;
    if (Math.abs(seen.x) > 1 || Math.abs(seen.y) > 1 || seen.z > 1) cut++;
    if (time > 0.5) heights.push(out.eye.y - (place(start + time * pace, 0).y ?? 0));
  }
  // How much it goes up and down within a third of a second, which is what bobbing looks like.
  const bob = Math.max(...heights.slice(10).map((h, i) => Math.abs(h - (heights[i] + heights[i + 9]) / 2)));
  return { cut: cut / frames, bob };
}

const { blockers } = makeWorld();

describe('whoever a shot of a line of runners is about', () => {
  it('has the first of them in the picture too, in the bull run', () => {
    const legs = planRun(0);
    for (const start of [60, 150, 260]) for (const who of [0, 4, 11]) for (const dice of [0.2, 0.7]) {
      const from = when(legs, start), facts = (front: number) => ({ opens: 0, legs, bulls: 5, charges: [], front, back: front - 15, tossed: [], winner: null });
      const pace = (bullAt(legs, [], 0, from + 5).s - bullAt(legs, [], 0, from).s) / 5;
      const { cut, bob } = film(BULLS_CAMERA, 'front', who, dice, start + 20, pace, onRoute, (lead) => ({ part: 'run', partAt: from - 20, left: 12, facts: facts(lead) }) as unknown as GameStatus, from);
      expect(cut, `number ${who} from ${start} with ${dice}`).toBeLessThan(who === 11 ? 0.4 : 0.1); // The last of them may be round the corner from the first.
      expect(bob, `number ${who} from ${start} with ${dice}`).toBeLessThan(0.06);
    }
  });

  it('and in the town race', () => {
    for (const start of [150, 320, 520]) for (const who of [0, 4, 11]) for (const dice of [0.2, 0.7]) {
      const { cut, bob } = film(RACE_CAMERA, 'climb', who, dice, start, 5.2, (s, u) => onTrack(s % LAP, u), (lead) => ({ part: 'race', facts: { front: [0], lead, wonAt: null } }) as unknown as GameStatus, 0);
      expect(cut, `number ${who} from ${start} with ${dice}`).toBeLessThan(0.1);
      expect(bob, `number ${who} from ${start} with ${dice}`).toBeLessThan(0.06);
    }
  });
});

it('fits everybody into a picture from the air', () => {
  // A hundred people on a straight road, 40 m from the first to the last.
  const people = Array.from({ length: 100 }, (_, id) => ({ id, x: (id % 5) - 2, y: 0, z: 0, inEvent: true, visible: true })), lens = new THREE.PerspectiveCamera(50, MAIN_SHAPE, 0.1, 500);
  const road: Way = { at: (s, u, up) => ({ x: -u, y: up, z: s }), find: (p) => ({ s: p.z, u: -p.x, up: 0 }), half: 4 };
  let time = 0;
  const go = () => people.forEach((p) => { p.z = time * 5 - p.id * 0.4; });
  for (const dice of [0.1, 0.5, 0.9]) {
    time = 0;
    go();
    const s = { people, blockers: [], time: () => time, random: () => dice } as unknown as Surroundings, rig = everybody(road, s, endsOf(road, s, () => people[0].z), 5)!;
    const out = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 45 } as Pose;
    for (; time < 7; time += DT) {
      go();
      rig.move(time, DT, out);
      lens.position.copy(out.eye); lens.fov = out.fov; lens.lookAt(out.at); lens.updateProjectionMatrix(); lens.updateMatrixWorld();
      const seen = people.filter((p) => { const at = new THREE.Vector3(p.x, 1, p.z).project(lens); return Math.abs(at.x) < 1 && Math.abs(at.y) < 1 && at.z < 1; });
      expect(seen.length).toBeGreaterThan(88);
      expect(seen[0].id).toBe(0);
    }
  }
});
