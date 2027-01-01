import { MODELS } from '../../models/catalogue';
import { isOn, type Plot, PLOTS } from '../sim/plots';

/**
 * The clinics, in different parts of town. Whoever dies in an event comes back at one of them, mostly the one that is nearest to
 * their home, so that a large crowd never ends up in one place. Medics carry their patients to the nearest one.
 * The first one, beside the square, is where medics practise. The others have a court in front with plenty of room.
 */

export interface ClinicSite {
  /** As on the stream. */
  name: string;
  plot: Plot;
  /** Which way the house looks, as in `Placement.yaw`. Only north, south, east or west. */
  yaw: number;
  /** In front of it, where people come back first. The others stand round this, up to so many metres away. */
  middle: { x: number; z: number };
  reach: number;
  /** Metres between two people who come back. */
  apart: number;
  /** How many come here, compared to the others. */
  share: number;
  /** For the colour of its roof. */
  seed: number;
  /** It has a court, rather than a yard with a fence. */
  court: boolean;
  /** Which side of the court the camera is on: 1 is the right, for somebody who looks at the front. */
  side: 1 | -1;
}

/** From the front of the house to the middle of its court, and how large that is. */
export const COURT = { off: 7.3, r: 6 };
/** From the edge of the plot to the back of the house. */
const BEHIND = 0.3;

/** Where the house stands on its plot: at the back of it, looking over the rest. */
export function houseAt({ plot, yaw }: Pick<ClinicSite, 'plot' | 'yaw'>): { x: number; z: number } {
  const sin = Math.round(Math.sin(yaw)), cos = Math.round(Math.cos(yaw)), { d } = MODELS.clinic;
  return { x: plot.x - sin * (plot.w / 2 - d / 2 - BEHIND), z: plot.z - cos * (plot.d / 2 - d / 2 - BEHIND) };
}

/** A point measured from the middle of the house: metres to the right of somebody who looks at its front, and out in front. */
export function fromHouse(site: Pick<ClinicSite, 'plot' | 'yaw'>, right: number, out: number): { x: number; z: number } {
  const { x, z } = houseAt(site), sin = Math.round(Math.sin(site.yaw)), cos = Math.round(Math.cos(site.yaw));
  return { x: x + right * cos + out * sin, z: z - right * sin + out * cos };
}

const withCourt = (name: string, plot: Plot, yaw: number, seed: number, side: 1 | -1 = 1): ClinicSite =>
  ({ name, plot, yaw, seed, middle: fromHouse({ plot, yaw }, 0, MODELS.clinic.d / 2 + COURT.off), reach: 22, apart: 1.5, share: 1, court: true, side });

export const CLINICS: readonly ClinicSite[] = [
  // Houses stand all round this one, so fewer come here.
  { name: 'The clinic', plot: PLOTS.clinic, yaw: Math.PI / 2, middle: PLOTS.clinic.gate, reach: 15, apart: 1.2, share: 0.5, seed: 0, court: false, side: 1 },
  withCourt('The windmill clinic', PLOTS.clinicWest, Math.PI / 2, 1),
  withCourt('The forest clinic', PLOTS.clinicNorth, 0, 2),
  // A palm tree stands on the other side.
  withCourt('The beach clinic', PLOTS.clinicBeach, Math.PI, 3, -1),
];

/** The number of the clinic that is nearest to a point. */
export const nearestClinic = ({ x, z }: { x: number; z: number }) =>
  CLINICS.reduce((best, { plot }, i) => (Math.hypot(plot.x - x, plot.z - z) < Math.hypot(CLINICS[best].plot.x - x, CLINICS[best].plot.z - z) ? i : best), 0);

/** The name of the clinic that this is the ground of. */
export const clinicAt = (x: number, z: number) => CLINICS.find(({ plot }) => isOn(plot, x, z))?.name;

/** In the middle of a sentence. */
export const midSentence = (name: string) => name[0].toLowerCase() + name.slice(1);
