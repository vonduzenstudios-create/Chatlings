import * as THREE from 'three';
import { expect, it } from 'vitest';
import { CAR_SPACING, carAt, TRAIN_CARS, trainAt } from '../sim/transit';
import { makeWorld } from '../sim/world';
import { rollingTrain } from './aerials';
import { besideTrain, openAir, sideOfTrain, type Pose, type Surroundings } from './rigs';

it('keeps the whole train in the picture, from the front of the engine to the last car', () => {
  const world = makeWorld();
  let seed = 5, now = 0, shots = 0, tried = 0;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const s = { people: [], blockers: world.blockers, palms: [], sun: new THREE.Vector3(0.4, 0.8, 0.4), time: () => now, lift: () => 0, random } as unknown as Surroundings;
  // As narrow as the main picture is.
  const camera = new THREE.PerspectiveCamera(40, 1.44, 0.3, 900);
  const pose: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 40 };
  for (let start = 0; start < 900; start += 23) {
    now = start;
    const train = rollingTrain(now, 8);
    if (train === null) continue;
    tried++;
    const o = { up: tried % 2 ? 0.3 : 0.55, fov: 40 }, from = sideOfTrain(s, train, { ...o, seconds: 8 });
    if (from === null) continue;
    shots++;
    const rig = besideTrain(s, train, { ...o, from });
    for (let t = 0; t < 8; t += 0.5) {
      now = start + t;
      rig.move(t, 0.5, pose);
      camera.position.copy(pose.eye);
      camera.fov = pose.fov;
      camera.lookAt(pose.at);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      expect(openAir(world.blockers, pose.eye, 0)).toBe(true);
      const along = trainAt(now, train).s;
      for (const [car, end] of [[0, 1], [TRAIN_CARS - 1, -1]]) {
        const c = carAt(along, car), half = (end * CAR_SPACING) / 2;
        const p = new THREE.Vector3(c.x + Math.sin(c.yaw) * half, c.y + 2, c.z + Math.cos(c.yaw) * half).project(camera);
        expect(p.z).toBeLessThan(1);
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(0.97);
      }
    }
  }
  expect(shots).toBeGreaterThan(tried * 0.7);
});
