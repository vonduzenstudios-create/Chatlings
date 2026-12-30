import * as THREE from 'three';
import { expect, it } from 'vitest';
import { groundBelow } from '../sim/land';
import { makeWorld } from '../sim/world';
import { FLIGHTS, fly } from './aerials';
import { openAir, type Pose } from './rigs';

it.each(FLIGHTS)('$kind keeps clear of roofs, trees and hills', (flight) => {
  const { blockers } = makeWorld();
  const pose: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 };
  const rig = fly(flight);
  for (let t = 0; t <= flight.seconds; t += 0.25) {
    rig.move(t, 0.25, pose);
    expect(openAir(blockers, pose.eye, 2), `at ${t} s`).toBe(true);
    expect(pose.eye.y - groundBelow(pose.eye.x, pose.eye.y, pose.eye.z)).toBeGreaterThan(8);
  }
});
