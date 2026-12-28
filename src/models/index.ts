import type { CreateModels } from '../shared';
import { PeopleCrowd } from './people/crowd';
import { WorldField } from './world/field';

export { MODELS, type ModelId } from './catalogue';
export * from './people/looks';

/** Everything the world view draws: the town in one, the people in the other. */
export const createModels: CreateModels = async () => ({ field: new WorldField(), crowd: new PeopleCrowd() });
export { Beast } from './beast';
export { BEAST, type BeastClip } from './catalogue';

import * as THREE from 'three';
export function createGuardDog() {
  const object = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x8a6a4a });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 2.6).translate(0, 0.5, 0), m), head = new THREE.Group();
  head.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 1.1).translate(0, 0, 0.5), m));
  head.position.set(0, 0.6, 1.2); object.add(body, head);
  return { object, play(s: string) { head.position.y = s === 'asleep' ? 0.5 : s === 'stirring' ? 0.9 : 1.9; }, look(a: number) { head.rotation.y = a; }, setNight(_n: number) {}, update(_dt: number) {} };
}
