import { BEAST, type BeastClip } from '../../../models/catalogue';
import { FOUNTAIN, RAIL_Z, sandHeight } from '../../sim/world';

/**
 * How the beast moves, for the rules, the cameras and the pictures alike. It walks up the middle of town, along x = 0,
 * from the sea to the monument. Everything it does is an act with a beginning and an end in game time,
 * so wherever it is asked, the answer is the same.
 */

export interface Stand { x: number; z: number; yaw: number }

export interface Act {
  clip: BeastClip;
  /** Game times. */
  at: number;
  until: number;
  from: Stand;
  to: Stand;
  /** How fast the clip plays. */
  pace: number;
}

/** Where it comes up out of the water, and where its nose touches the monument. */
export const START_Z = 64, END_Z = FOUNTAIN.z + FOUNTAIN.r + 11.15;
export const NORTH = Math.PI;
export const MONUMENT = FOUNTAIN;

/** Metres that it still has to go. */
export const wayLeft = (z: number) => Math.max(0, z - END_Z);

export interface BeastFacts {
  /** What it is doing now, and what it has already made up its mind to do next. */
  acts: Act[];
  health: number;
  most: number;
  /** Game time that it leaves the town: up into the sky after losing, down into the sea after winning. */
  leaves: number | null;
  /** Whoever stands on its head after it has fallen. */
  champion: number | null;
  /** The town couldn't stop it. */
  lost: boolean;
  /** Whoever struck the last blow. */
  finisher: string | null;
  /** Game time that the train ran into it. */
  train: number | null;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** The act that is on. */
export function actAt(acts: readonly Act[], time: number): Act {
  let now = acts[0];
  for (const a of acts) if (a.at <= time) now = a;
  return now;
}

export interface Placed extends Stand { y: number }

/** Where it stands, on the seabed or on the ground. */
export function beastAt(acts: readonly Act[], time: number): Placed {
  const { at, until, from, to } = actAt(acts, time);
  const k = Math.min(1, Math.max(0, (time - at) / (until - at)));
  const z = mix(from.z, to.z, k);
  // Its fists are in front of it and its feet behind.
  return { x: mix(from.x, to.x, k), y: (sandOrStreet(z - 3.4) + sandOrStreet(z + 5.3)) / 2, z, yaw: mix(from.yaw, to.yaw, k) };
}

const sandOrStreet = (z: number) => (z > 52 ? sandHeight(MONUMENT.x, z) : z > 42 ? -0.3 * Math.min(1, (z - 42) / 4) : 0);

/** From the beast's own measures, with +z in front of it, to a place in town. */
export function toWorld(b: Stand, x: number, z: number) {
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
  return { x: b.x + x * c + z * s, z: b.z - x * s + z * c };
}
export function toBeast(b: Stand, x: number, z: number) {
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw), dx = x - b.x, dz = z - b.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** Its fists and feet, where people can get at it. */
export const LIMBS = [{ x: 5, z: 3.5 }, { x: -5, z: 3.5 }, { x: 3, z: -4.7 }, { x: -3, z: -4.7 }] as const;
export const LIMB_R = 1.75;

/** Room to stand on its back, best first: beside the lighthouse, by the boat, and right behind its head. */
export const BACK = [
  { x: 0, y: 13.3, z: 4 }, { x: 2.9, y: 13, z: 2.6 }, { x: -2.9, y: 13, z: 3 }, { x: 0.2, y: 14.2, z: 0.4 },
  { x: 1.5, y: 13.05, z: 4.1 }, { x: -0.1, y: 14.25, z: -1.6 }, { x: 3.4, y: 13.25, z: 0.8 }, { x: -1.4, y: 13.05, z: 4.1 },
] as const;
/** The top of its skull once it lies on the ground. */
export const FALLEN_HEAD = { x: -1.3, y: 7.5, z: 6.4 };

/** Does a train on the line run into one of its limbs here? */
export const isOnTheRails = (z: number) => LIMBS.some((l) => Math.abs(z - l.z - RAIL_Z) < LIMB_R + 1.1);

/** The blow in an act that lands: when, and where in the beast's own measures. */
export function blowOf(a: Act) {
  const hits = BEAST.clips[a.clip].hits;
  return hits ? { time: a.at + hits.time / a.pace, ...hits.at, radius: hits.radius } : null;
}
