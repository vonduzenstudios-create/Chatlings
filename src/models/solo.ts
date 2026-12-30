import * as THREE from 'three';
import { fineMaterials } from './fine/material';
import { Batch } from './kit/batch';
import { DataTable } from './kit/dataTexture';
import { LOOK_CELLS, makeMaterials, WORLD_MOVE_CELLS } from './kit/material';
import { Sculpt, type Lod } from './kit/sculpt';
import { cheeseWheel } from './world/cheese';
import { scarecrowBody, scarecrowHat, scarecrowHead } from './world/crowField';

export interface Clock { uTime: { value: number }; uNight: { value: number } }
const stopped = (): Clock => ({ uTime: { value: 0 }, uNight: { value: 0 } });

/** One shape as an object of its own. Shapes made with Fine have surfaces, others have none. */
export function soloShape(name: string, shape: THREE.BufferGeometry, clock = stopped()): THREE.Group {
  const place = new DataTable(WORLD_MOVE_CELLS, 1), look = new DataTable(LOOK_CELLS, 1);
  place.set(0, 0, 0, 0, 0, 0);
  place.set(0, 1, 1, 0, 0, 0);
  place.flush();
  look.flush();
  const batch = new Batch(shape, (shape.hasAttribute('aLoc') ? fineMaterials : makeMaterials)('world', { ...clock, tMove: place.uniform, tLook: look.uniform }), 'both', 1);
  batch.push(0);
  batch.done();
  // It stands where its object is, so the renderer can tell when it is out of view.
  batch.mesh.frustumCulled = true;
  const object = new THREE.Group().add(batch.mesh);
  object.name = name;
  return object;
}

/** One model as an object of its own, for things that turn in ways a Field can't, such as a wheel that falls over. Give it a clock for its flags and lamps, and a kit of its own if it needs one. */
export function solo<S extends Sculpt = Sculpt>(name: string, build: (s: S) => void, lod: Lod = 0, clock = stopped(), kit: S = new Sculpt(lod) as S): THREE.Object3D {
  build(kit);
  return soloShape(name, kit.build(), clock);
}

/** The wheel of cheese: its origin is in its middle, its axle lies along x, and it is 2.2 m across and 1 m wide. */
export const createCheese = () => solo('cheese', cheeseWheel);

/** The giant scarecrow: its body stands on the ground facing +z, its head turns about its own middle, and the hat sits on that. */
export const createScarecrow = () => ({ body: solo('scarecrow', scarecrowBody), head: solo('scarecrow head', scarecrowHead), hat: solo('scarecrow hat', scarecrowHat) });
