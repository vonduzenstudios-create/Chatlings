import * as THREE from 'three';
import { expect, it } from 'vitest';
import { makeWorld } from '../../sim/world';
import { groundHeight } from '../../view/terrain';
import { openAir, type Pose, type Rig } from '../rigs';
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
