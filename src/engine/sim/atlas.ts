import type { Vec3 } from '../../shared';

/**
 * Where on the mainland each place lies. Every place was measured on a sheet of its own, as one rigid piece, and this says how far
 * its sheet is moved, in metres along x and z. So a whole place, with everything that stands on it and every camera that looks at it,
 * moves when its line here changes. The coast, the roads and the railway have to follow: see coast.ts, coach/roads.ts and rail.ts.
 * The town itself, with the forest and the stadium, never moves. Nothing in here imports anything, so everybody can read it.
 *
 * Two places for events are never neighbours: atlas.test.ts keeps them far apart.
 */
const SHEETS = {
  bullring: [-130, -96],
  /** The deck, the whale and the swim. The bike yard stays at the edge of town. */
  whalebay: [-260, 0],
  saltmere: [-225, 60],
  cathedral: [-404, -225],
  cheese: [-760, -370],
  wallop: [-614, -100],
  deepend: [-868, 170],
  paintworks: [-940, -270],
  gorgon: [-1216, 135],
  /** All of the red land, with the long arm in the north-west and the foot in the south-west. */
  canyon: [-1490, -260],
  barleywick: [290, -10],
  pier: [300, 0],
  gramophone: [606, -74],
  mine: [260, -130],
  crown: [520, -404],
  depot: [36, 0],
  /** With the shipyard beside it. */
  harbour: [60, 16],
  lighthouse: [121, 46],
  pit: [970, -336],
  /** Last Laugh Island, in the south-western sea. */
  laugh: [-240, 420],
} as const satisfies Record<string, readonly [number, number]>;
export type Sheet = keyof typeof SHEETS;

/** Turns places on a sheet into places in the world. */
export function sheet(name: Sheet) {
  const [dx, dz] = SHEETS[name];
  return {
    dx, dz,
    x: (x: number) => x + dx,
    z: (z: number) => z + dz,
    /** A point in the air. */
    at: (x: number, y: number, z: number): Vec3 => ({ x: x + dx, y, z: z + dz }),
    /** A list of points as x and z, with anything that follows left as it is. */
    line: <T extends readonly [x: number, z: number, ...rest: unknown[]]>(points: readonly T[]) => points.map(([x, z, ...rest]) => [x + dx, z + dz, ...rest] as unknown as { -readonly [K in keyof T]: T[K] extends number ? number : T[K] }),
  };
}
