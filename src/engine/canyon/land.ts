import { sheet } from '../sim/atlas';

import { CANYON_ROAD, CANYON_STAND } from './road';

/** Half the width of the ridge that the track to the top lies on. */
const ROADSIDE = 2.6;

/**
 * So Long Canyon, the red rock country west of the Gorgon's Kitchen, where the tug of war is held: a table land high above the sea, cut in two
 * by a river. In one place two noses of rock come so close together that a rope reaches from one to the other. No three.js in here: feet,
 * cameras and pictures all go by the same numbers.
 *
 * Places on the field are given as `along`, metres to the east of the middle of the gap, and `across`, metres to the south of it.
 */

/** The bends and bumps below were drawn on the sheet, so they are worked out from there. */
const ON = sheet('canyon');

export const CANYON = {
  x: ON.x(-760), z: ON.z(-130),
  /** How high people stand up there, and half the way from one edge to the other. */
  top: 64, half: 12,
  /** The noses are this wide to either side of the rope. Beyond them the canyon opens up. */
  nose: 22,
  /** The sand beside the river, and half the width of the water. */
  bank: 0.25, river: 4.4,
  /** The land itself, up to where the sea or the hills begin. */
  x0: ON.x(-1000), x1: ON.x(-576), z0: ON.z(-420), z1: ON.z(41.5),
} as const;

/** A bridge that wind and water made, to the south of the field. `half` is the half that people walk on. */
export const ARCH = { z: CANYON.z + 52, half: 2.7, rise: 1.6, rim: 22 };

export const toWorld = (along: number, across: number) => ({ x: CANYON.x + along, z: CANYON.z + across });
export const toField = (x: number, z: number) => ({ along: x - CANYON.x, across: z - CANYON.z });

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Rock lies in layers, so every slope is a flight of cliffs and ledges: how far in, and how high, from 0 to 1. */
export const LEDGES = [[0, 0], [0.1, 0.2], [0.3, 0.235], [0.38, 0.46], [0.57, 0.495], [0.63, 0.72], [0.83, 0.755], [0.92, 0.985], [1, 1]] as const;
export function ledge(s: number): number {
  if (s <= 0) return 0;
  for (let i = 1; i < LEDGES.length; i++) if (s <= LEDGES[i][0]) return mix(LEDGES[i - 1][1], LEDGES[i][1], (s - LEDGES[i - 1][0]) / (LEDGES[i][0] - LEDGES[i - 1][0]));
  return 1;
}

/** How far the edge is from the line of the river, on one side of it: -1 is the west. */
export function rimAt(side: number, z: number): number {
  const off = z - CANYON.z, far = Math.abs(off), v = z - ON.dz;
  const wide = 47 + 11 * Math.sin(v * 0.023 + (side > 0 ? 1 : 3.4)) + 6 * Math.sin(v * 0.061 + side) + 2.2 * Math.sin(v * 0.17 + side * 2);
  // The arch stands on two shoulders. The one in the east is long, and that is where the buses turn round.
  const shoulder = side > 0 ? smooth(30, 38, off) * (1 - smooth(94, 108, off)) : smooth(38, 46, off) * (1 - smooth(58, 68, off));
  return mix(mix(wide, ARCH.rim, shoulder), CANYON.half, 1 - smooth(CANYON.nose, CANYON.nose + 13, far));
}
/** How far the river wanders from a straight line. Not where people pull and cross. */
export const bendAt = (z: number) => { const off = z - CANYON.z; return 30 * Math.sin((off - 90) * 0.017) * smooth(95, 170, off) + 34 * Math.sin((off + 60) * 0.015) * smooth(60, 150, -off); };
/** How far the foot of the wall is from the middle of the river. */
export const footAt = (side: number, z: number) => { const rim = rimAt(side, z); return Math.min(rim - 2.6, mix(9.4, 15 + 3 * Math.sin((z - ON.dz) * 0.05 + side * 2), smooth(14, 30, rim))); };

/** Where the table land ends, in the west and in the east. The road comes up in the south-east. */
export const OUTER = {
  run: 34,
  west: (z: number) => ON.x(-940) - 22 * Math.cos((z - CANYON.z) * 0.022) + 12 * Math.sin((z - ON.dz) * 0.03) + 5 * Math.sin((z - ON.dz) * 0.09),
  east: (z: number) => ON.x(-612) + 9 * Math.sin((z - ON.dz) * 0.035 + 2) + 4 * Math.sin((z - ON.dz) * 0.1),
  south: (x: number) => ON.z(39) - 24 * smooth(-610, -650, x - ON.dx) * smooth(-690, -650, x - ON.dx) + 1.5 * Math.sin((x - ON.dx) * 0.12),
  north: (x: number) => ON.z(-396) - 16 * Math.cos((x - CANYON.x) * 0.028) + 6 * Math.sin((x - ON.dx) * 0.05),
};

/** The bottom of the canyon: the bed of the river, and sand on both sides. */
const floor = (o: number) => mix(-2.6, CANYON.bank, smooth(CANYON.river - 2.6, CANYON.river + 1.4, o));

/** Is somebody here on the bridge of rock? */
export const onArch = (x: number, z: number) => Math.abs(z - ARCH.z) < ARCH.half + 0.4 && Math.abs(x - CANYON.x) < ARCH.rim + 2;
/** How high people stand on it. */
export const archTop = (x: number) => CANYON.top + ARCH.rise * (1 - Math.min(1, Math.abs(x - CANYON.x) / (ARCH.rim + 1)) ** 2);

/** The ground is drawn a little lower than people stand, as everywhere. */
const BELOW = 0.05;

/** Height of the rock itself, without the arch. `land` is what was there before. */
export function mesaHeight(x: number, z: number, land: number): number {
  const o = x - CANYON.x - bendAt(z), side = o < 0 ? -1 : 1, foot = footAt(side, z), rim = rimAt(side, z), d = Math.abs(o);
  // The sea comes in at both ends.
  if (d <= foot) return z > OUTER.south(x) || z < OUTER.north(x) ? Math.min(floor(d), land) : floor(d);
  const outside = Math.min(x - OUTER.west(z), OUTER.east(z) - x, OUTER.south(x) - z, z - OUTER.north(x)) / OUTER.run;
  return outside <= 0 ? land : Math.max(land, CANYON.top * Math.min(ledge((d - foot) / (rim - foot)), ledge(outside)) - BELOW);
}

/** The land above and below, all but the arch. */
export function canyonHeight(x: number, z: number, land: number): number {
  if (x > CANYON.x1 + 170 || x < CANYON.x0 - 40 || z < CANYON.z0 - 30 || z > CANYON.z1 + 50) return land;
  let h = x < CANYON.x1 ? mesaHeight(x, z, land) : land;
  // The road goes up on a ridge of rubble until it reaches the rock.
  const road = CANYON_ROAD.nearest(x, z, 46);
  if (road) h = Math.max(h, road.y - Math.max(0, road.d - ROADSIDE - 2) * 0.58);
  return h;
}

/** How far south of the field people walk along the edge between the arch and their nose of rock, and how far apart from one another. */
const RIM_WALK = [54, 50, 46, 42, 38, 34, 30, 26, 22, 18], ABREAST = 5;
type Step = { x: number; y: number; z: number };

/** On foot from one place on the table land to another, without a step too far: along the edge, and over the arch if the other place is on the other side. */
export function route(from: { x: number; z: number }, to: { x: number; z: number }): Step[] {
  const a = toField(from.x, from.z), b = toField(to.x, to.z), sides = [a.along < 0 ? -1 : 1, b.along < 0 ? -1 : 1], y = CANYON.top;
  // Everybody keeps a line of their own.
  const lane = Math.abs(b.along * 7.3 + b.across * 3.1) % 1, narrow = (lane - 0.5) * ARCH.half * 1.4;
  const along = (side: number, a0: number, b0: number) => RIM_WALK.filter((d) => d < a0 && d > b0).map((d) => {
    const { x, z } = toWorld(side * (rimAt(side, CANYON.z + d) + 5.5 + lane * ABREAST), d);
    return { x, y, z };
  });
  if (sides[0] === sides[1]) return a.across > b.across ? along(sides[0], a.across, b.across) : along(sides[0], b.across, a.across).reverse();
  const over = [-1, -0.5, 0, 0.5, 1].map((k) => { const x = CANYON.x + sides[1] * k * (ARCH.rim + 5); return { x, y: Math.abs(k) === 1 ? y : archTop(x), z: ARCH.z + narrow }; });
  return [...along(sides[0], ARCH.z - CANYON.z, a.across).reverse(), ...over, ...along(sides[1], ARCH.z - CANYON.z, b.across)];
}

/** The way from the buses to a place on the field, and the same one home. */
export const wayTo = (x: number, z: number): Step[] => route(CANYON_STAND, { x, z });
