import * as THREE from 'three';
import { Batch } from './kit/batch';
import { DataTable } from './kit/dataTexture';
import { LOOK_CELLS, makeMaterials, WORLD_MOVE_CELLS } from './kit/material';
import { Sculpt, type Lod } from './kit/sculpt';
import { cheeseWheel } from './world/cheese';
import { scarecrowBody, scarecrowHat, scarecrowHead } from './world/crowField';

/** One model as an object of its own, for things that turn in ways a Field can't, such as a wheel that falls over. Give it a clock for its flags and lamps. */
export function solo(name: string, build: (s: Sculpt) => void, lod: Lod = 0, clock = { uTime: { value: 0 }, uNight: { value: 0 } }): THREE.Object3D {
  const place = new DataTable(WORLD_MOVE_CELLS, 1), look = new DataTable(LOOK_CELLS, 1);
  place.set(0, 0, 0, 0, 0, 0);
  place.set(0, 1, 1, 0, 0, 0);
  place.flush();
  look.flush();
  const s = new Sculpt(lod);
  build(s);
  const batch = new Batch(s.build(), makeMaterials('world', { ...clock, tMove: place.uniform, tLook: look.uniform }));
  batch.push(0);
  batch.done();
  const object = new THREE.Group().add(batch.mesh);
  object.name = name;
  return object;
}

/** The wheel of cheese: its origin is in its middle, its axle lies along x, and it is 2.2 m across and 1 m wide. */
export const createCheese = () => solo('cheese', cheeseWheel);

/** The giant scarecrow: its body stands on the ground facing +z, its head turns about its own middle, and the hat sits on that. */
export const createScarecrow = () => ({ body: solo('scarecrow', scarecrowBody), head: solo('scarecrow head', scarecrowHead), hat: solo('scarecrow hat', scarecrowHat) });
