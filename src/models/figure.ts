import * as THREE from 'three';
import type { Appearance, FigureLook, Gear, ItemId, Slot } from '../shared';
import { noGear } from '../shared';
import { Batch } from './kit/batch';
import { DataTable } from './kit/dataTexture';
import { LOOK_CELLS, WORLD_MOVE_CELLS } from './kit/material';
import { fineMaterials } from './fine/material';
import { fetchModels, has, onArrival } from './fine/shelf';
import { clothes, PeopleCrowd } from './people/crowd';
import { Slot as Paint } from './kit/paint';
import type { AnyClip } from './people/clips';
import { HEADS, type HeadId } from './people/looks';
import { B } from './people/rig';

const SKIN = Paint.skin;

/**
 * One character or one item by itself, for pages that do not draw the town.
 * Works in any three.js scene with lights. Sizes are in metres: a person is about 1.7 tall and faces +z.
 */
export interface Figure {
  readonly object: THREE.Object3D;
  /** Changes one slot and leaves the rest alone. Null shows their own plain clothes. */
  wear(slot: Slot, item: ItemId | null): void;
  /** Changes their body, face, hair or colours. */
  restyle(appearance: Appearance): void;
  /** Something their activity puts in their hands. */
  carry(tool: FigureLook['tool']): void;
  /** Puts a trade pack on their back, or takes it off. */
  load(pack: FigureLook['pack']): void;
  /** Plays any animation. They start out idle. */
  play(clip: AnyClip): void;
  /** Nods off on their feet, or wakes up. */
  setAsleep(asleep: boolean): void;
  /** Moves the animation to a time in seconds. Call it before drawing. */
  pose(time: number): void;
  setNight(night: number): void;
  /** Call it when the figure isn't needed any more. */
  dispose(): void;
}

/** What has to be fetched before somebody can be drawn. */
export const neededFor = ({ head }: Appearance) => ['body_1', `${headOf(head)}_1`] as const;
const headOf = (id: string) => (HEADS as readonly string[]).includes(id) ? id as HeadId : HEADS[0];

/**
 * Their model is fetched when it is first needed: nothing shows until then, and the finest details arrive a moment
 * later. `small` leaves those out, for little pictures.
 */
export function createFigure(appearance: Appearance, gear: Gear = noGear(), small = false): Figure {
  const crowd = new PeopleCrowd(small ? 1 : 0);
  const look: FigureLook = { appearance, gear: { ...gear }, tool: null };
  const me = crowd.add(look);
  let last = 0;
  const pose = (time: number) => {
    crowd.update(Math.max(0, Math.min(0.1, time - last)));
    last = time;
    crowd.prepare();
  };
  const arrived = () => {
    crowd.object.visible = has(...neededFor(look.appearance));
    crowd.setLook(me, look);
    pose(last);
  };
  const fetch = () => {
    const needed = neededFor(look.appearance), head = headOf(look.appearance.head);
    // A failed download is tried again when they next change.
    void fetchModels(...needed).then(() => small || headOf(look.appearance.head) !== head ? undefined : fetchModels('body_0', `${head}_0`)).catch(() => {});
    arrived();
  };
  const stop = onArrival(arrived);
  fetch();
  return {
    object: crowd.object,
    wear(slot, item) {
      look.gear[slot] = item;
      crowd.setLook(me, look);
      pose(last);
    },
    restyle(appearance) {
      look.appearance = appearance;
      fetch();
    },
    carry(tool) {
      look.tool = tool ?? null;
      crowd.setLook(me, look);
      pose(last);
    },
    load(pack) {
      look.pack = pack ?? null;
      crowd.setLook(me, look);
      pose(last);
    },
    play: (clip) => crowd.play(me, clip),
    setAsleep: (asleep) => crowd.play(me, asleep ? 'doze' : 'idle', { fade: 0.5 }),
    pose,
    setNight: (night) => crowd.setNight(night),
    dispose: stop,
  };
}

/**
 * One item by itself, turned to its best side. Null when there is no model for it. Clothes come without the arms,
 * legs and feet that would show in them. A null item is what they were born with: their plain shirt, trousers or shoes.
 */
export function createItem(slot: Slot, item: ItemId | null, appearance: Appearance): THREE.Object3D | null {
  const shape = clothes(slot, item, 0)?.clone();
  if (!shape) return null;
  const place = new DataTable(WORLD_MOVE_CELLS, 1), look = new DataTable(LOOK_CELLS, 1);
  place.set(0, 0, 0, 0, 0, 0);
  place.set(0, 1, 1, 0, 0, 0);
  const c = new THREE.Color();
  [appearance.skin, appearance.hairColor, appearance.topColor, appearance.legsColor, '#f2bd3e'].forEach((hex, i) => {
    c.set(hex);
    look.set(0, i, c.r, c.g, c.b, 0);
  });
  hideSkin(shape);
  const batch = new Batch(shape, fineMaterials('world', { uTime: { value: 0 }, uNight: { value: 0 }, tMove: place.uniform, tLook: look.uniform }));
  batch.push(0);
  batch.done();
  const turned = new THREE.Group().add(batch.mesh);
  // Lets a page turn the item and still measure it.
  batch.mesh.matrixAutoUpdate = true;
  // Held things point forwards in the hand; here they stand up. Bags and wings show their back.
  // Blades turn their flat side to the front, and the frying pan shows its breakfast.
  if (slot === 'held') turned.rotation.set(-Math.PI / 2, 0, item === 'frying-pan' ? Math.PI : shape.getAttribute('aBone').getX(0) === B.staff ? 0 : Math.PI / 2);
  if (slot === 'back' && item !== 'parrot') turned.rotation.y = Math.PI;
  return new THREE.Group().add(turned);
}

/** Leaves out every triangle that takes the wearer's skin colour. */
function hideSkin(shape: THREE.BufferGeometry) {
  const mat = shape.getAttribute('aMat'), idx = shape.index!, keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
    if (mat.getX(t[0]) !== SKIN) keep.push(...t);
  }
  shape.setIndex(keep);
  // The box is worked out from every point, so points that nothing uses move onto one that is used.
  const pos = shape.getAttribute('position'), used = new Set(keep), first = keep[0] ?? 0;
  for (let i = 0; i < pos.count; i++) if (!used.has(i)) pos.setXYZ(i, pos.getX(first), pos.getY(first), pos.getZ(first));
  shape.computeBoundingBox();
  shape.computeBoundingSphere();
}
