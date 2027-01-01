import type { ModelId } from '../../models/catalogue';
import type { Placement, Vec3 } from '../../shared';
import { ISLE } from './isle';
import { PLOTS } from './plots';
import type { ProjectId } from './projects';
import { beside, LIBRARY } from './square';

/** Where each of the town's projects stands, and what it is made of. The world, the pictures and the cameras all read it from here. */

/** One model of a project. It rises from the ground while the work goes from `from` to `to`, both 0 to 1. */
export interface Part extends Placement { model: ModelId; from: number; to: number }

/** A row of scaffolding: from its middle, along `yaw`, and as high as `top` in the end. */
export interface Scaffolding { x: number; z: number; y: number; yaw: number; bays: number; top: number }

export interface Site {
  /** The middle of it, and the way its front looks. */
  x: number; y: number; z: number;
  yaw: number;
  /** Roughly how high and how wide it gets, for the cameras. */
  h: number; r: number;
  parts: Part[];
  scaffolding: Scaffolding[];
  /** What lies around while people work here. */
  yard: { model: ModelId; x: number; z: number; yaw: number }[];
  plaque: Vec3 & { yaw: number };
}

let seed = 40;
const part = (model: ModelId, x: number, y: number, z: number, yaw = 0, from = 0, to = 1): Part => ({ model, x, y, z, yaw, scale: 1, seed: seed++, from, to });

// --- Guest house ------------------------------------------------------------

export const GUEST_HOUSE = { x: -75.5, z: 28.4, yaw: Math.PI };
/** Its front wall, seen from the street. */
const FRONT_Z = GUEST_HOUSE.z - 3.4;

// --- Footbridge -------------------------------------------------------------

/** Height of its deck. It runs along z, from the top of the ramp to the island. */
export const BRIDGE = { x: ISLE.x, y: 0.7, z0: 51, z1: 95, halfWidth: 1.1 };
const SPANS = 8, SPAN = (BRIDGE.z1 - BRIDGE.z0) / SPANS;
const BEACH = -0.3;

// --- Sky tower --------------------------------------------------------------

const SKY = PLOTS.skytower;
const BASE_H = 5, FLOOR_H = 3.4;
/** Higher than this nobody can see it from the ground anyway. */
export const MOST_FLOORS = 60;
/** How high the tower is when this many floors are done. */
export const towerHeight = (floors: number) => (floors < 1 ? 0 : BASE_H + (Math.min(MOST_FLOORS, floors) - 1) * FLOOR_H);
/** A floor of the sky tower, counted from 1. Above the highest one that is drawn, the work goes on at the top. */
export const towerFloor = (floor: number): Part => {
  const n = Math.min(MOST_FLOORS, floor);
  return { ...part(n > 1 ? 'sky_tower_floor' : 'sky_tower_base', SKY.x, towerHeight(n - 1), SKY.z, Math.PI / 2), seed: 900 + n * 7 };
};

const TOWER = { x: 91.6, z: 22.4 };
/** Around the library: metres to the right of its middle, seen from inside, and in front of it. */
const byLibrary = (right: number, out: number, turn = 0) => ({ ...beside(LIBRARY, right, out), yaw: LIBRARY.yaw + turn });

export const SITES: Record<ProjectId, Site> = {
  guesthouse: {
    ...GUEST_HOUSE, y: 0, h: 9.7, r: 8,
    parts: [part('boarding_house', GUEST_HOUSE.x, 0, GUEST_HOUSE.z, GUEST_HOUSE.yaw)],
    scaffolding: [{ x: GUEST_HOUSE.x, y: 0, z: FRONT_Z - 0.25, yaw: Math.PI, bays: 5, top: 6 }, { x: GUEST_HOUSE.x + 7.1, y: 0, z: GUEST_HOUSE.z, yaw: Math.PI / 2, bays: 2, top: 6 }, { x: GUEST_HOUSE.x - 7.1, y: 0, z: GUEST_HOUSE.z, yaw: -Math.PI / 2, bays: 2, top: 6 }],
    yard: [...[-81, -78.4, -75.8].map((x) => ({ model: 'trestle' as const, x, z: 21.9, yaw: 0 })), { model: 'log_pile', x: -83.3, z: 22.4, yaw: 0.2 }, { model: 'stone_blocks', x: -68.4, z: 23, yaw: 0.4 }],
    plaque: { x: -70.6, y: 0, z: 22.6, yaw: Math.PI },
  },
  footbridge: {
    x: BRIDGE.x, y: BEACH, z: 62, yaw: Math.PI, h: 5, r: 15,
    parts: [
      part('bridge_ramp', BRIDGE.x, BRIDGE.y, BRIDGE.z0 - 1.6, 0, 0, 0.12),
      ...Array.from({ length: SPANS }, (_, i) => part('bridge_span', BRIDGE.x, BRIDGE.y, BRIDGE.z0 + SPAN * (i + 0.5), 0, 0.12 + (i * 0.88) / SPANS, 0.12 + ((i + 1) * 0.88) / SPANS)),
    ],
    scaffolding: [],
    yard: [{ model: 'trestle', x: -113.4, z: 49.2, yaw: 0 }, { model: 'trestle', x: -102.6, z: 49.2, yaw: 0 }, { model: 'log_pile', x: -114.4, z: 46.4, yaw: 0.9 }, { model: 'stone_blocks', x: -116.6, z: 48.4, yaw: 0.3 }],
    plaque: { x: -104, y: BEACH, z: 51.9, yaw: Math.PI },
  },
  watchtower: {
    ...TOWER, y: 0, yaw: -Math.PI / 2, h: 9.5, r: 5,
    parts: [part('wall_tower', TOWER.x, 0, TOWER.z, 0, 0, 0.8), part('catapult', 91.8, 0, 28.4, 0, 0.8, 1)],
    scaffolding: [{ x: TOWER.x - 2.6, y: 0, z: TOWER.z, yaw: -Math.PI / 2, bays: 1, top: 6 }, { x: TOWER.x + 2.6, y: 0, z: TOWER.z, yaw: Math.PI / 2, bays: 1, top: 6 }],
    yard: [{ model: 'stone_blocks', x: 94.6, z: 26, yaw: 0.6 }, { model: 'log_pile', x: 88.2, z: 30.4, yaw: 0.2 }],
    plaque: { x: 88.6, y: 0, z: 27.6, yaw: -Math.PI / 2 },
  },
  library: {
    ...LIBRARY, y: 0, h: 8.6, r: 6.5,
    parts: [part('library', LIBRARY.x, 0, LIBRARY.z, LIBRARY.yaw)],
    scaffolding: [-3.6, 3.6].map((right) => ({ ...byLibrary(right, 2.9), y: 0, bays: 2, top: 5 })),
    yard: [{ model: 'trestle', ...byLibrary(-7.1, 1.3, Math.PI / 2) }, { model: 'trestle', ...byLibrary(7.3, 1.3, Math.PI / 2) }, { model: 'stone_blocks', ...byLibrary(7.5, -1.2, 0.4) }, { model: 'log_pile', ...byLibrary(-7.1, -1.2, 0.1) }],
    plaque: { y: 0, ...byLibrary(7.3, 2.6) },
  },
  skytower: {
    x: SKY.x, y: 0, z: SKY.z, yaw: Math.PI / 2, h: 14, r: 8,
    parts: [towerFloor(1)],
    scaffolding: [0, 1, 2, 3].map((i) => ({ x: SKY.x + Math.sin((i * Math.PI) / 2) * 5.6, y: 0, z: SKY.z + Math.cos((i * Math.PI) / 2) * 5.6, yaw: (i * Math.PI) / 2, bays: 3, top: 5 })),
    yard: [...[-6, -2, 2].map((z) => ({ model: 'trestle' as const, x: SKY.x + 8.8, z: SKY.z + z, yaw: Math.PI / 2 })), { model: 'log_pile', x: SKY.x + 8.6, z: SKY.z - 9, yaw: 0.3 }, { model: 'stone_blocks', x: SKY.x + 8.6, z: SKY.z - 7.6, yaw: 0 }, { model: 'stone_blocks', x: SKY.x - 8.6, z: SKY.z + 7, yaw: 0.9 }],
    plaque: { x: SKY.x + 9.4, y: 0, z: SKY.z + 8.6, yaw: Math.PI / 2 },
  },
};

/** How far along one part is when the whole project is this far, from 0 to 1. */
export const risen = ({ from, to }: Part, share: number) => Math.min(1, Math.max(0, (share - from) / (to - from)));

/** Everything that people and cameras have to keep out of, whether it is there yet or not. Nobody can be in the way when it rises. */
export const STANDING: Placement[] = [
  ...Object.values(SITES).flatMap(({ parts, yard, plaque }) => [...parts, ...yard.map((p) => ({ ...p, y: 0, scale: 1, seed: 0 })), { model: 'plaque', scale: 1, seed: 0, ...plaque }]),
];
