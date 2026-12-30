import * as THREE from 'three';
import { expect, it } from 'vitest';
import { clearingRound, fadedBy, NO_CLEARING } from './clearing';

/** A camera at head height, ten metres from two people who fight. */
function filming() {
  const camera = new THREE.PerspectiveCamera(40, 1.44, 0.3, 900);
  camera.position.set(0, 1.8, 10);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const fighters = [{ x: -0.8, y: 0, z: 0 }, { x: 0.8, y: 0, z: 0 }];
  return { camera, fighters, clearing: clearingRound(camera, fighters) };
}

it('fades out whoever comes between the camera and a fight', () => {
  const { camera, clearing } = filming();
  for (const p of [{ x: 0, y: 0, z: 5 }, { x: 0.3, y: 0, z: 8.8 }, { x: -0.7, y: 0, z: 2 }]) expect(fadedBy(clearing, camera, p)).toBeGreaterThan(0.95);
});

it('leaves the fighters, whoever is behind or beside them, and whoever is far below the picture', () => {
  const { camera, fighters, clearing } = filming();
  for (const p of [...fighters, { x: 0, y: 0, z: -3 }, { x: 3.5, y: 0, z: 2 }, { x: 0, y: -4, z: 5 }]) expect(fadedBy(clearing, camera, p)).toBe(0);
});

it('hides nobody when there is nothing to keep clear, or when a fighter is right at the lens', () => {
  const { camera } = filming();
  expect(clearingRound(camera, [])).toEqual(NO_CLEARING);
  expect(clearingRound(camera, [{ x: 0, y: 0, z: 9.6 }, { x: 0, y: 0, z: 0 }])).toEqual(NO_CLEARING);
  expect(fadedBy(NO_CLEARING, camera, { x: 0, y: 0, z: 5 })).toBe(0);
});
