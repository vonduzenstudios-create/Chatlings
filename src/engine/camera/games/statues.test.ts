import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { GameStatus } from '../../games/game';
import type { StatuesFacts } from '../../games/statues/gaze';
import { onField } from '../../sim/crowField';
import { makeWorld } from '../../sim/world';
import { openAir, PLACE_SHOTS, glide, type Pose, type Rig, type Surroundings } from '../rigs';
import { STATUES_CAMERA } from './statues';

const { blockers } = makeWorld();

/** Films for some seconds, and says where the camera was inside a wall. */
function inWalls(rig: Rig, seconds: number): string[] {
  const out = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 45 } as Pose, bad: string[] = [];
  for (let t = 0; t <= seconds; t += 0.1) {
    rig.move(t, 0.1, out);
    if (!openAir(blockers, out.eye, 0.25)) bad.push(`${t.toFixed(1)}: ${out.eye.toArray().map((v) => v.toFixed(1))}`);
  }
  return bad;
}

describe('the cameras in the cathedral', () => {
  it('never fly through its walls when people are called', () => {
    expect(inWalls(STATUES_CAMERA.invites!(7), 7)).toEqual([]);
    expect(inWalls(STATUES_CAMERA.arrives!(8), 8)).toEqual([]);
    for (const { from, to } of PLACE_SHOTS.crowfield) expect(inWalls(glide(from, to, 45, 6), 6)).toEqual([]);
  });

  it('keep out of the walls in every wide shot, wherever the first one is', () => {
    for (let s = -2; s < 56; s += 4) for (let kind = 0.05; kind < 1; kind += 0.1) for (const side of [0.2, 0.8]) {
      const people = [{ id: 0, name: 'Dana', ...onField(s, 3), inEvent: true, visible: true }];
      const random = [side, kind, 0.5];
      let i = 0;
      const around = { people, blockers, time: () => 0, random: () => random[i++ % 3] } as unknown as Surroundings;
      const game = { part: 'creep', facts: { front: [0], toGo: 50 - s } as Partial<StatuesFacts> } as unknown as GameStatus;
      expect(inWalls(STATUES_CAMERA.wide(game, around).rig, 6.5), `kind ${kind.toFixed(2)} at ${s}`).toEqual([]);
    }
  });
});
