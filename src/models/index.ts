import { ITEMS, type CreateModels } from '../shared';
import { Herd } from './animals';
import { createItem } from './figure';
import { PeopleCrowd } from './people/crowd';
import { withFeatures } from './people/looks';
import { WorldField } from './world/field';

export { MODELS, type ModelId } from './catalogue';
export * from './people/looks';

/** Items are shown without their wearer, but some take a colour from whoever has them. */
const SOMEONE = withFeatures({ skin: '#c68a5c', hair: 'short', hairColor: '#4a3020', topColor: '#d9534f', legsColor: '#3f5a7a' });

/** Everything the world view draws: the town, the people, the animals, and items by themselves. */
export const createModels: CreateModels = async () => ({
  field: new WorldField(),
  crowd: new PeopleCrowd(),
  animals: new Herd(),
  item: (id) => createItem(ITEMS[id].slot, id, SOMEONE)!,
});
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
