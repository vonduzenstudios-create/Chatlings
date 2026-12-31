import { sheet } from '../sim/atlas';
import type { PlaceId } from '../../shared/layout';
import type { BiomeId, Landscape } from '../../shared/mobs';
import { royaleHeight } from '../arena/royale/land';

/** The glades in wild country, where people and magic creatures meet. See sim/places/mobHomes.ts for how most of them are found. No three.js in here. */

const TAU = Math.PI * 2;

/** An open place where people and magic creatures meet. Those that creatures live in are in `World.glades`. */
export interface Glade {
  /** Its number in `World.glades`. In the lists below, only where it is in them. */
  id: number; biome: BiomeId; x: number; z: number; y: number;
  /** How large it is: 1 is one with room for `GLADE.edge` metres to every side. */
  size: number;
  /** Where it is, in the middle of a sentence and by itself, and the place that it is next to. */
  where: string; title: string; place?: PlaceId;
  /** On Last Laugh Island. */
  isle?: boolean;
  /** Where the path there leaves the others, if somebody chose that. */
  from?: { x: number; z: number };
  /** What grows round it. */
  land?: Landscape;
  /** The path node where people arrive, and on which side of it that is, as an angle. */
  node?: number; side?: number;
}
/** Creatures roam this far from the middle of a glade, and nothing grows within `edge` metres of it. */
export const GLADE = { roam: 11, edge: 19 };
const MINE = sheet('mine'), LAUGH = sheet('laugh');
/** Two homes of magic creatures on the mainland that were chosen by hand, close to where people work. All the others find themselves: see sim/places/mobHomes.ts. */
export const WILD_CORNERS: readonly Glade[] = [
  { id: 0, biome: 'mumblewood', x: -34, z: -107.5, y: 0, size: 0.5, where: 'the forest', title: 'The forest', place: 'forest', from: { x: -26, z: -102 }, land: 'forest' },
  { id: 1, biome: 'hollow', x: MINE.x(113), z: MINE.z(-185), y: 22, size: 0.88, where: 'the mountains', title: 'Up in the mountains', place: 'mine', from: { x: MINE.x(85), z: MINE.z(-170) }, land: 'mountains' },
];
/** Open places on Last Laugh Island, for when nobody fights there. Nothing was built there. */
export const ISLE_GLADES: readonly Glade[] = ([
  ['sizzle', -692, 444, 'the Red Ravines', 'The Red Ravines'], ['brrrlands', -600, 396, 'Coldshoulder', 'Coldshoulder'], ['mumblewood', -500, 500, 'Tanglewood', 'Tanglewood'],
  ['grumble', -932, 344, 'the Embers', 'The Embers'], ['gloop', -920, 388, 'the Glum Marsh', 'The Glum Marsh'],
] as const).map(([biome, x, z, where, title], i) => ({ id: WILD_CORNERS.length + i, biome, x: LAUGH.x(x), z: LAUGH.z(z), y: royaleHeight(LAUGH.x(x), LAUGH.z(z)), size: 0.5, where, title: `${title}, Last Laugh Island`, isle: true }));
/** Is this on Last Laugh Island, or in the sea around it? */
export const onLaughIsland = (x: number, z: number) => x < LAUGH.x(-380) && x > LAUGH.x(-1180) && z > LAUGH.z(190) && z < LAUGH.z(990);

/** Eight points round a glade where people walk, by angle: 0 is south. */
export const ROUND = 17.2;
export const roundGlade = (g: Glade, k: number) => ({ x: g.x + Math.sin((k * TAU) / 8) * ROUND * g.size, z: g.z + Math.cos((k * TAU) / 8) * ROUND * g.size });
/** The point round a glade that is nearest to somewhere. */
export const facing = (g: Glade, p: { x: number; z: number }) => (Math.round(Math.atan2(p.x - g.x, p.z - g.z) / (TAU / 8)) + 8) % 8;
