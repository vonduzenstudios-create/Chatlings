import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bullAt, LOOP, onRoute, planRun, RING_GATE, when } from '../../games/bulls/herd';
import type { GameStatus } from '../../games/game';
import { LAP, onTrack } from '../../run/track';
import { makeWorld } from '../../sim/world';
import { glide, openAir, PLACE_SHOTS, type Pose, type Rig, type Surroundings } from '../rigs';
import { BULLS_CAMERA } from './bulls';
import { RACE_CAMERA } from './race';

const { blockers } = makeWorld();

/** Films for some seconds while the clock runs, and says where the camera was inside a wall. */
function inWalls(rig: Rig, seconds: number, go: (t: number) => void = () => {}): string[] {
  const out = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 45 } as Pose, bad: string[] = [];
  for (let t = 0; t <= seconds; t += 0.1) {
    go(t);
    rig.move(t, 0.1, out);
    if (!openAir(blockers, out.eye, 0.2)) bad.push(`${t.toFixed(1)}: ${out.eye.toArray().map((v) => v.toFixed(1))}`);
  }
  return bad;
}

describe('the cameras in the stadium and the Bullring', () => {
  it('never fly through a wall when people are called', () => {
    for (const camera of [RACE_CAMERA, BULLS_CAMERA]) expect(inWalls(camera.invites!(7), 7)).toEqual([]);
    expect(inWalls(RACE_CAMERA.arrives!(8), 8)).toEqual([]);
    for (const place of ['track', 'bullring'] as const) for (const { from, to } of PLACE_SHOTS[place]) expect(inWalls(glide(from, to, 45, 6), 6), place).toEqual([]);
  });

  it('keep out of the walls all the way round in the race', () => {
    for (const from of [...Array.from({ length: 14 }, (_, i) => i * 5 + 1), ...Array.from({ length: 18 }, (_, i) => LAP - 100 + i * 5),
      // Under the track of the express, west and east of the town.
      ...Array.from({ length: 12 }, (_, i) => 290 + i * 6), ...Array.from({ length: 10 }, (_, i) => 490 + i * 6)]) for (const dice of [0.2, 0.8]) {
      const people = [{ id: 0, name: 'Dana', x: 0, y: 0, z: 0, inEvent: true, visible: true }];
      const run = (t: number) => { const { x, z } = onTrack(Math.min(from + t * 5.2, LAP + 14) % LAP, 0.5); Object.assign(people[0], { x, z }); };
      run(0);
      const around = { people, blockers, time: () => 0, random: () => dice } as unknown as Surroundings;
      const game = { part: 'race', facts: { front: [0], lead: from, wonAt: null } } as unknown as GameStatus;
      expect(inWalls(RACE_CAMERA.wide(game, around)!.rig, 7, run), `from ${from.toFixed()} with ${dice}`).toEqual([]);
    }
  });

  it('keep out of the walls on the way into the ring, and round it', () => {
    const legs = planRun(0);
    for (let s = RING_GATE - 60; s < LOOP + 60; s += 6) for (const dice of [0.1, 0.35, 0.6, 0.9]) {
      const from = when(legs, s), people = [{ id: 0, name: 'Dana', x: 0, y: 0, z: 0, inEvent: true, visible: true }];
      let now = from;
      const run = (t: number) => { now = from + t; const { x, z } = onRoute(bullAt(legs, [], 0, now).s + 6, 0.5); Object.assign(people[0], { x, z }); };
      run(0);
      const around = { people, blockers, time: () => now, random: () => dice } as unknown as Surroundings;
      const facts = { opens: 0, legs, bulls: 5, charges: [], front: s + 9, back: s + 5, tossed: [], winner: null };
      const game = { part: s > LOOP - 4 ? 'ring' : 'run', partAt: from, left: 3, facts } as unknown as GameStatus;
      expect(inWalls(BULLS_CAMERA.wide(game, around)!.rig, 6.5, run), `from ${s.toFixed()} with ${dice}`).toEqual([]);
    }
  });
});
