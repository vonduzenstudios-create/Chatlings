import type { PlaceId, Vec3 } from '../../shared';
import { QUAY, SLIP } from '../sea/charts';
import { MOUNTAIN_Y } from './rail';

/** Level, empty ground set aside for places. What stands on each is up to its file in places/. */
export interface Plot {
  place: PlaceId;
  /** The middle of it, and its size along x and z. */
  x: number; z: number; w: number; d: number;
  /** Height of the ground people walk on. */
  y: number;
  /** Where the way in meets its edge. */
  gate: { x: number; z: number };
  /** Built out over the water, so the ground under it isn't level. */
  overWater?: true;
}

export const PLOTS = {
  forest: { place: 'forest', x: -20, z: -110, w: 70, d: 60, y: 0, gate: { x: -20, z: -80 } },
  mine: { place: 'mine', x: 80, z: -186, w: 34, d: 22, y: MOUNTAIN_Y, gate: { x: 80, z: -175 } },
  kitchen: { place: 'kitchen', x: 62, z: 13, w: 22, d: 18, y: 0, gate: { x: 62, z: 22 } },
  scrapyard: { place: 'scrapyard', x: -100, z: 14, w: 30, d: 26, y: 0, gate: { x: -85, z: 14 } },
  harbour: { place: 'harbour', x: 118, z: (QUAY.z0 + QUAY.z1) / 2, w: QUAY.x1 - QUAY.x0, d: QUAY.z1 - QUAY.z0, y: QUAY.y, gate: { x: 118, z: 48.3 }, overWater: true },
  shipyard: { place: 'shipyard', x: SLIP.x, z: 54.5, w: 38, d: 14, y: -0.3, gate: { x: SLIP.x, z: 47.6 }, overWater: true },
} as const satisfies Record<string, Plot>;

/** Where miners sleep, beside the mine. */
export const BOARDING_HOUSE: Vec3 = { x: 50, y: MOUNTAIN_Y, z: -181 };

export const isOn = (p: Plot, x: number, z: number, margin = 0) => Math.abs(x - p.x) < p.w / 2 + margin && Math.abs(z - p.z) < p.d / 2 + margin;
export const onPlot = (x: number, z: number, margin = 0) => Object.values(PLOTS).some((p) => isOn(p, x, z, margin));

const ALL = Object.values(PLOTS);
/** The plot that somebody is on, if any. */
export const plotAt = (x: number, z: number): Plot | undefined => ALL.find((p) => isOn(p, x, z));
