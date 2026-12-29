import type { PlaceId, Vec3 } from '../../shared';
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
}

export const PLOTS = {
  forest: { place: 'forest', x: -20, z: -110, w: 70, d: 60, y: 0, gate: { x: -20, z: -80 } },
  mine: { place: 'mine', x: 80, z: -186, w: 34, d: 22, y: MOUNTAIN_Y, gate: { x: 80, z: -175 } },
  kitchen: { place: 'kitchen', x: 62, z: 13, w: 22, d: 18, y: 0, gate: { x: 62, z: 22 } },
  clinic: { place: 'clinic', x: -34, z: 13.5, w: 12, d: 16, y: 0, gate: { x: -28, z: 13.5 } },
  scrapyard: { place: 'scrapyard', x: -100, z: 14, w: 30, d: 26, y: 0, gate: { x: -85, z: 14 } },
} as const satisfies Record<string, Plot>;

/** Where miners sleep, beside the mine. */
export const BOARDING_HOUSE: Vec3 = { x: 50, y: MOUNTAIN_Y, z: -181 };

export const isOn = (p: Plot, x: number, z: number, margin = 0) => Math.abs(x - p.x) < p.w / 2 + margin && Math.abs(z - p.z) < p.d / 2 + margin;
export const onPlot = (x: number, z: number, margin = 0) => Object.values(PLOTS).some((p) => isOn(p, x, z, margin));

const ALL = Object.values(PLOTS);
/** The plot that somebody is on, if any. */
export const plotAt = (x: number, z: number): Plot | undefined => ALL.find((p) => isOn(p, x, z));
