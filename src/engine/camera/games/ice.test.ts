import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Person } from '../../feed';
import { makeWorld } from '../../sim/world';
import type { LineId } from '../../lift/line';
import { groundHeight } from '../../view/terrain';
import { liftShot, type LiftPart } from '../liftShots';
import { openAir, type Pose, type Rig, type Surroundings } from '../rigs';
import { ICE_CAMERA } from './ice';

const { blockers } = makeWorld();
const trouble = (rig: Rig, seconds: number, step = 0.25) => {
  const pose: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 }, bad: string[] = [];
  for (let t = 0; t <= seconds; t += step) {
    rig.move(t, step, pose);
    if (!openAir(blockers, pose.eye, 0.5)) bad.push(`in something at ${t} s`);
    if (pose.eye.y - groundHeight(pose.eye.x, pose.eye.z) < 1) bad.push(`in the ground at ${t} s`);
  }
  return bad;
};

it('flies in over the gate of the Frozen Crown without touching a spire', () => {
  expect(trouble(ICE_CAMERA.invites!(7), 7)).toEqual([]);
});

describe.each<LineId>(['crown', 'cheese'])('the cable car to the %s', (line) => it.each<[LiftPart, number]>([['lift-board', 9], ['lift-ride', 12], ['lift-top', 11], ['lift-gate', 12]])('is filmed from the open air: %s', (part, seconds) => {
  for (const start of [100, 117, 131]) {
    let now = start;
    const s: Surroundings = { people: [] as Person[], blockers, palms: [], sun: new THREE.Vector3(0, 1, 0), time: () => now, lift: () => 0, random: () => 0.5 };
    const { rig } = liftShot(line, part, s);
    expect(trouble({ move(t, dt, out) { now = start + t; rig.move(t, dt, out); } }, seconds), `from ${start} s`).toEqual([]);
  }
}));
