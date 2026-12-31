import { sheet } from './atlas';
import type { Vec3 } from '../../shared';
import { rowSeats, type Seat } from './seats';

const ON = sheet('cathedral');

/**
 * Crow Field and the Harvest Cathedral on it: a ruined cathedral without a roof, west of the town, with wheat growing where
 * the floor was and a giant scarecrow where the altar was. It is there all year round. Places in it are metres from the
 * starting line towards the scarecrow (`s`), and metres to the right of its middle (`u`) for somebody who looks at the scarecrow.
 */
export const CROW_FIELD = {
  name: 'The Harvest Cathedral',
  x: ON.x(-196),
  /** Where the starting line is. */
  z: ON.z(-3),
  /** From there to the post. */
  length: 58,
  /** From the middle to the hedges between the pillars. */
  half: 23.5,
  /** How far behind the line people can stand. */
  back: 20,
  /** How far the ground is level in front of the line, behind the post, and beyond the hedges. */
  front: 37, behind: 16, beside: 12.5,
} as const;

export const POST = { x: CROW_FIELD.x, z: CROW_FIELD.z - CROW_FIELD.length };

/** The scarecrow is so many times the size of its model. */
export const GIANT = 1.6;

export const onField = (s: number, u: number): Vec3 => ({ x: CROW_FIELD.x + u, y: 0, z: CROW_FIELD.z - s });

/** Just inside the front, where the ways through the building meet. */
export const INSIDE = onField(-20.6, 0);

// --- The building -----------------------------------------------------------

/** Pillars stand this far apart, in a row down either side of the field. The first bay begins at `from`. */
export const BAY = { from: -20, long: 9, count: 10 } as const;
/** Metres from the middle: the pillars, the first row of pews in the aisle, and the wall behind them. */
export const AISLE = { pillars: 24.6, pews: 29.7, wall: 34.3 } as const;
/** Where the front with its towers stands, and the wall with the round window. */
export const FRONT = { s: -22.4, towers: 27.2 }, ROSE = { s: 71.2, y: 21, r: 13 };
/** Heights: where the arches start, where the wall over them ends, and the top of the windows above that. */
export const STOREY = { springs: 9, arcade: 17.4, top: 30 } as const;

/** What is left of a bay. `south` and `north` have only kept that end of it. */
type Left = 'whole' | 'south' | 'north' | 'gone';
export interface Bay { arch: Left; upper: Left }
const bays = (arches: string, uppers: string): Bay[] => {
  const of = (c: string): Left => (c === '#' ? 'whole' : c === '/' ? 'south' : c === '\\' ? 'north' : 'gone');
  return Array.from({ length: BAY.count }, (_, i) => ({ arch: of(arches[i]), upper: of(uppers[i]) }));
};
/** From the front to the round window. It has kept most of itself at both ends. */
export const BAYS: Record<-1 | 1, Bay[]> = {
  [-1]: bays('#/ \\######', '/   \\#/ \\#'),
  1: bays('####/\\####', '##/    \\##'),
};
/** Metres from the line to the start of a bay. */
export const bayAt = (i: number) => BAY.from + i * BAY.long;
/** The bay that this is beside, as the metres to its middle. */
export const middleOfBay = (s: number) => bayAt(Math.min(BAY.count - 1, Math.max(1, Math.floor((s - BAY.from) / BAY.long)))) + BAY.long / 2;

/** Pews for the spectators, in every bay but the first, where people go in and out of the aisles. */
export const PEWS = { rows: 5, rise: 0.42, deep: 0.8, y: 0.35, wide: 8.2 };
export const pewSeats = (side: -1 | 1): Seat[] => Array.from({ length: BAY.count - 1 }, (_, i) => {
  const { x, z } = onField(bayAt(i + 1) + BAY.long / 2, side * (AISLE.pews + 0.12)), along = (n: number) => (i + n) / (BAY.count - 1);
  return rowSeats({ x, z, y: PEWS.y, yaw: (-side * Math.PI) / 2, wide: PEWS.wide, rows: PEWS.rows, rise: PEWS.rise, deep: PEWS.deep }).map((seat) => ({ ...seat, along: along(side > 0 ? 1 - seat.along! : seat.along!) }));
}).flat();

/** Where crows sit: on whatever is left of the walls. */
export function crowPerches(): Vec3[] {
  const out: Vec3[] = [], put = (s: number, u: number, y: number) => { const { x, z } = onField(s, u); out.push({ x, y, z }); };
  for (const side of [-1, 1] as const) BAYS[side].forEach(({ arch, upper }, i) => {
    const s = bayAt(i), u = side * AISLE.pillars, kept = (l: Left) => (l === 'whole' ? [1.4, 4.1, 5.3, 7.4] : l === 'south' ? [0.5] : l === 'north' ? [8.5] : []);
    if (upper !== 'gone') for (const d of kept(upper)) put(s + d, u, upper === 'whole' ? STOREY.top + 0.42 : STOREY.arcade + 11.1);
    if (upper === 'gone' && arch === 'whole') for (const d of [0.9, 3.1, 4.4, 6.6, 7.9]) put(s + d, u, STOREY.arcade + 0.32);
    if (arch === 'gone') put(s, u, STOREY.springs + 0.85);
  });
  // Along both edges of the gable over the round window.
  for (const side of [-1, 1]) for (const k of [0.2, 0.42, 0.66, 0.84]) put(ROSE.s, side * 24 * (1 - k), 27 + 20 * k);
  return out;
}
