/**
 * Stand-in models, simple enough to throw away once src/models can draw one
 * character and one item outside the town. Everything else on the page only
 * uses createFigure and createItem.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { Appearance, FigureLook, ItemId, Slot } from '../../../src/shared';

const materials = new Map<string, MeshStandardMaterial>();
function paint(color: string): MeshStandardMaterial {
  let material = materials.get(color);
  if (!material) {
    material = new MeshStandardMaterial({ color, flatShading: true, roughness: 0.85 });
    materials.set(color, material);
  }
  return material;
}

type Place = { at?: [number, number, number]; turn?: [number, number, number]; scale?: [number, number, number] };

function part(geometry: BufferGeometry, color: string, { at, turn, scale }: Place = {}): Mesh {
  const mesh = new Mesh(geometry, paint(color));
  if (at) mesh.position.set(...at);
  if (turn) mesh.rotation.set(...turn);
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function group(...children: Object3D[]): Group {
  const g = new Group();
  if (children.length > 0) g.add(...children);
  return g;
}

const tube = (top: number, bottom: number, height: number, sides = 12) =>
  new CylinderGeometry(top, bottom, height, sides);
const dome = (radius: number) => new SphereGeometry(radius, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);

/** Hats sit with their brim at y = 0, on a head 0.6 wide. */
const HATS: Partial<Record<ItemId, () => Group>> = {
  'wool-cap': () =>
    group(
      part(dome(0.655), '#3b7f8a', { at: [0, 0.02, 0], scale: [1, 0.95, 1] }),
      part(tube(0.665, 0.665, 0.2, 14), '#2c626b', { at: [0, 0.02, 0] }),
      part(new SphereGeometry(0.15, 7, 5), '#f4f1e6', { at: [0, 0.7, 0] }),
    ),
  'party-hat': () =>
    group(
      part(new ConeGeometry(0.42, 1.0, 12), '#e0559a', { at: [0, 0.68, 0] }),
      part(tube(0.2, 0.29, 0.2, 12), '#ffd35c', { at: [0, 0.68, 0] }),
      part(new SphereGeometry(0.13, 7, 5), '#ffd35c', { at: [0, 1.2, 0] }),
    ),
  'straw-hat': () =>
    group(
      part(tube(0.45, 0.6, 0.42), '#e8c56b', { at: [0, 0.23, 0] }),
      part(tube(0.605, 0.625, 0.12), '#c2503c', { at: [0, 0.08, 0] }),
      part(tube(1.02, 1.06, 0.06, 18), '#e8c56b'),
    ),
  'rain-hat': () =>
    group(
      part(dome(0.64), '#ffc93c', { at: [0, 0.1, 0], scale: [1, 0.85, 1] }),
      part(tube(0.64, 1.0, 0.24, 16), '#ffc93c'),
    ),
  'captains-cap': () =>
    group(
      part(tube(0.8, 0.64, 0.3, 16), '#f4f1e6', { at: [0, 0.34, 0] }),
      part(tube(0.64, 0.64, 0.22, 16), '#20304f', { at: [0, 0.1, 0] }),
      part(tube(0.42, 0.5, 0.05, 14), '#14203a', { at: [0, -0.02, 0.45], turn: [0.2, 0, 0] }),
      part(new SphereGeometry(0.11, 8, 6), '#f0b73a', { at: [0, 0.24, 0.66], scale: [1, 1.1, 0.5] }),
    ),
  'top-hat': () =>
    group(
      part(tube(0.62, 0.55, 0.85, 16), '#3a2a52', { at: [0, 0.45, 0] }),
      part(tube(0.57, 0.575, 0.15, 16), '#d9a63a', { at: [0, 0.13, 0] }),
      part(tube(0.92, 0.92, 0.06, 18), '#3a2a52'),
      part(new ConeGeometry(0.13, 0.95, 6), '#e4572e', { at: [0.55, 0.62, 0.1], turn: [0, 0, -0.35], scale: [1, 1, 0.35] }),
    ),
};

interface Top {
  body: () => Group;
  /** Hangs down from the shoulder at y = 0. */
  sleeve: () => Group;
}

const sleeve = (color: string) => () => group(part(tube(0.15, 0.2, 0.78, 8), color, { at: [0, -0.39, 0] }));

/** Tops stand on the waist at y = 0 and reach the neck at y = 1.15. */
const plainTop = (color: string): Top => ({
  body: () => group(part(tube(0.44, 0.62, 1.2), color, { at: [0, 0.55, 0] })),
  sleeve: sleeve(color),
});

const TOPS: Partial<Record<ItemId, Top>> = {
  'sailor-shirt': {
    body: () => {
      const width = (y: number) => 0.6 - (y / 1.15) * 0.15;
      const stripes = [0.12, 0.38, 0.64].map((y) =>
        part(tube(width(y + 0.1) + 0.015, width(y) + 0.015, 0.1), '#2d5d9f', { at: [0, y + 0.05, 0] }),
      );
      return group(
        part(tube(0.45, 0.6, 1.15), '#f4f1e6', { at: [0, 0.575, 0] }),
        ...stripes,
        part(tube(0.4, 0.62, 0.22, 4), '#2d5d9f', { at: [0, 1.04, 0], turn: [0, Math.PI / 4, 0] }),
        part(new ConeGeometry(0.12, 0.34, 4), '#d2452f', { at: [0, 0.86, 0.52], turn: [Math.PI - 0.12, 0, 0], scale: [1, 1, 0.5] }),
      );
    },
    sleeve: sleeve('#f4f1e6'),
  },
  'puffy-vest': {
    body: () => {
      const rolls = [0.1, 0.36, 0.62, 0.86].map((y, i) =>
        part(new SphereGeometry(0.66 - i * 0.045, 12, 6), '#ee7f35', { at: [0, y + 0.08, 0], scale: [1, 0.3, 0.92] }),
      );
      return group(
        part(tube(0.42, 0.55, 1.15), '#e9e2cf', { at: [0, 0.575, 0] }),
        ...rolls,
        part(new BoxGeometry(0.05, 0.95, 0.06), '#7c3714', { at: [0, 0.52, 0.6], turn: [-0.13, 0, 0] }),
      );
    },
    sleeve: sleeve('#e9e2cf'),
  },
  'long-coat': {
    body: () => {
      const buttons = [0.15, 0.42, 0.69].flatMap((y) =>
        [-0.13, 0.13].map((x) => part(new SphereGeometry(0.05, 6, 5), '#f0b73a', { at: [x, y, 0.63 - y * 0.13] })),
      );
      return group(
        part(tube(0.48, 0.74, 1.55), '#26406b', { at: [0, 0.38, 0] }),
        part(new TorusGeometry(0.42, 0.11, 6, 12), '#1b2f52', { at: [0, 1.13, 0], turn: [Math.PI / 2, 0, 0] }),
        ...buttons,
      );
    },
    sleeve: () =>
      group(
        part(tube(0.17, 0.22, 0.78, 8), '#2b4877', { at: [0, -0.39, 0] }),
        part(tube(0.235, 0.235, 0.14, 8), '#f0b73a', { at: [0, -0.7, 0] }),
      ),
  },
};

/** Two legs, hanging from the hip at y = 0. */
const plainLegs = (color: string) =>
  group(...[-0.24, 0.24].map((x) => part(new BoxGeometry(0.4, 0.75, 0.42), color, { at: [x, -0.35, 0] })));

/** Held at the origin, which sits in their fist. */
const fishingRod = () =>
  group(
    part(tube(0.03, 0.06, 3.7, 6), '#8a5a36', { at: [0, 0.85, 0] }),
    part(tube(0.12, 0.12, 0.2, 10), '#4a4a4a', { at: [0, 0.2, 0.08], turn: [0, 0, Math.PI / 2] }),
  );

const HIP = 0.85;
const NECK = HIP + 1.12;

export interface Figure {
  object: Object3D;
  /** Changes one slot and leaves the rest alone. Null shows their own plain clothes. */
  wear(slot: Slot, item: ItemId | null): void;
  /** Something their activity puts in their hands. */
  carry(tool: FigureLook['tool']): void;
  setAsleep(asleep: boolean): void;
  /** Breathes and sways. Time is in seconds. */
  pose(time: number): void;
}

function createHead({ skin, hairColor }: Appearance) {
  const eyes = [-0.23, 0.23].map((x) => part(new SphereGeometry(0.075, 8, 6), '#1d1a19', { at: [x, 0.08, 0.55] }));
  const hair = group(
    part(dome(0.64), hairColor, { at: [0, 0.12, -0.05], turn: [-0.32, 0, 0], scale: [1.02, 0.95, 1.02] }),
  );
  // Under a hat only the back of the hair shows, so nothing pokes through the crown.
  const hairUnderHat = part(new SphereGeometry(0.62, 12, 8, 0, Math.PI, 0.9, 1.0), hairColor, { at: [0, 0.03, -0.05], turn: [0, Math.PI, 0] });
  const hatPeg = group();
  hatPeg.position.y = 0.3;
  const head = group(
    part(new SphereGeometry(0.6, 14, 10), skin, { scale: [1, 0.98, 1] }),
    ...eyes,
    part(new SphereGeometry(0.075, 7, 5), skin, { at: [0, -0.06, 0.61] }),
    part(new TorusGeometry(0.14, 0.022, 5, 10, Math.PI), '#4a2a1f', { at: [0, -0.16, 0.555], turn: [0.25, 0, Math.PI] }),
    hair,
    hairUnderHat,
    hatPeg,
  );
  const wearHat = (item: ItemId | null) => {
    const make = item ? HATS[item] : undefined;
    hatPeg.clear();
    if (make) hatPeg.add(make());
    hair.visible = !make;
    hairUnderHat.visible = !!make;
  };
  wearHat(null);
  return { head, eyes, wearHat };
}

export function createFigure(appearance: Appearance): Figure {
  const { skin } = appearance;
  const { head, eyes, wearHat } = createHead(appearance);

  const body = group();
  body.position.y = HIP;

  const arm = (side: -1 | 1) => {
    const sleevePeg = group();
    const a = group(sleevePeg, part(new SphereGeometry(0.15, 8, 6), skin, { at: [0, -0.86, 0] }));
    a.position.set(side * 0.44, NECK - 0.12, 0);
    return { arm: a, sleevePeg };
  };
  const right = arm(-1);
  const left = arm(1);
  const fist = group();
  fist.position.set(0, -0.86, 0.12);
  left.arm.add(fist);

  const legs = group();
  legs.position.y = HIP;
  const shoes = [-0.24, 0.24].map((x) => part(new BoxGeometry(0.44, 0.2, 0.62), '#33312e', { at: [x, 0.1, 0.08] }));

  const object = group(head, body, right.arm, left.arm, legs, ...shoes);
  let asleep = false;

  return {
    object,
    wear(slot, item) {
      if (slot === 'hat') wearHat(item);
      else if (slot === 'top') {
        const top = (item && TOPS[item]) || plainTop(appearance.topColor);
        body.clear().add(top.body());
        for (const { sleevePeg } of [left, right]) sleevePeg.clear().add(top.sleeve());
      } else if (slot === 'legs') {
        legs.clear().add(plainLegs(appearance.legsColor));
      }
    },
    carry(tool) {
      fist.clear();
      if (tool === 'fishing-rod') fist.add(fishingRod());
    },
    setAsleep(value) {
      asleep = value;
      for (const eye of eyes) eye.scale.set(value ? 1.5 : 1, value ? 0.18 : 1, 1);
    },
    pose(time) {
      const breath = Math.sin(time * (asleep ? 1.1 : 2));
      body.scale.set(1 + breath * 0.008, 1, 1 + breath * 0.012);
      head.position.y = NECK + 0.5 + breath * 0.014;
      head.rotation.set(asleep ? 0.22 + breath * 0.02 : 0, asleep ? 0 : Math.sin(time * 0.6) * 0.14, asleep ? 0.16 : 0);
      right.arm.rotation.set(0, 0, -0.24 - breath * 0.02);
      left.arm.rotation.set(-0.22, 0, 0.26 + breath * 0.02);
      // Keep whatever they hold upright while the arm moves.
      fist.rotation.set(0.22, 0, -0.34);
    },
  };
}

/** One item by itself, or null when there is no model for it. A null item is how they were born. */
export function createItem(slot: Slot, item: ItemId | null, appearance: Appearance): Object3D | null {
  if (slot === 'hat') return item ? (HATS[item]?.() ?? null) : createHead(appearance).head;
  if (slot === 'legs' && !item) return plainLegs(appearance.legsColor);
  const top = slot !== 'top' ? undefined : item ? TOPS[item] : plainTop(appearance.topColor);
  if (!top) return null;
  const arms = [-1, 1].map((side) => {
    const s = top.sleeve();
    s.position.set(side * 0.44, 1, 0);
    s.rotation.z = side * 0.3;
    return s;
  });
  return group(top.body(), ...arms);
}
