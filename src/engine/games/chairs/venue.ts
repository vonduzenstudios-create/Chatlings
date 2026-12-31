import { sheet } from '../../sim/atlas';
import type { Vec3 } from '../../../shared';
import { makeRng } from '../../sim/rng';
import { arcSeats } from '../../sim/seats';

/**
 * The Grand Gramophone: a record player as large as a village, with a record that people dance on, a horn as tall as a
 * church tower, a shell of ribs behind it and tiers of seats round the front. This file has its measurements, so that the rules,
 * the cameras, the models and the pictures agree. Unless it says otherwise, x and z are measured from the middle of the record and
 * y from the lawn. The front is +z, towards the buses. No three.js, and nothing about the map: plots.ts reads it.
 */

const ON = sheet('gramophone');

/** The middle of the record, in the world. */
export const HALL = { x: ON.x(294), z: ON.z(-56) };
/** The land that it stands on, in the world. */
export const GROUNDS = { x: HALL.x, z: HALL.z - 2, w: 100, d: 112 };

/** The wooden case. Its corners are round, those in front much more so. */
export const CASE = { half: 31, front: 31, back: -45, top: 6, corner: 18, behind: 9 };
/** The terrace in front of the case, and the steps up to it, which are piano keys. */
export const TERRACE = { half: 13.5, to: 38 };
export const STEPS = { half: 10, from: 38, count: 20, run: 0.5 };
export const STEPS_END = STEPS.from + STEPS.count * STEPS.run;

/** Radius of the record, and of the label in the middle of it, which is the floor that people dance on. In a big crowd the label spreads out. */
export const RECORD = 27, LABEL = 9;
/** Height of the label's floor: while nobody plays, and once the record has gone up. The record itself lies this much lower. */
export const LYING = 6.3, PLAYING = 8, LIP = 0.22;

/** The horn: its foot, the middle of its mouth, the radius of the mouth, and how far it looks up. */
export const HORN = { foot: { x: 0, y: CASE.top, z: -38 }, mouth: { x: 0, y: 29.5, z: -22 }, r: 14, up: 0.34 };
/** A point inside the horn, `deep` metres behind the middle of its mouth. */
export const inHorn = (deep: number): Vec3 => ({ x: 0, y: HORN.mouth.y - Math.sin(HORN.up) * deep, z: HORN.mouth.z - Math.cos(HORN.up) * deep });

/** The shell of ribs behind the horn: a fan of panels that lean forward at the top. */
export const SHELL = { r: 46, z: -57, leans: 13, ribs: 12, from: -1.5, to: 1.5 };
/** `turn` is the angle from straight up, and `out` goes from 0 at its foot to 1 at the rim. */
export function shellAt(turn: number, out: number): Vec3 {
  const panel = ((turn - SHELL.from) / (SHELL.to - SHELL.from)) * SHELL.ribs, bulge = Math.abs(Math.sin(panel * Math.PI));
  const r = SHELL.r * out * (1 + 0.055 * bulge * out * out);
  return { x: Math.sin(turn) * r, y: Math.cos(turn) * r, z: SHELL.z + SHELL.leans * out ** 2.4 - 1.5 * bulge * out };
}

/** The tone arm turns on a tower at the back, on the right. */
export const ARM = { x: 25, z: -30, y: CASE.top + 5, long: 36, /** How far its needle hangs below the pivot. */ hangs: 3.2 };
/** Which way the arm points when its needle is this far from the middle of the record. */
export function armYaw(r: number): number {
  const away = Math.hypot(ARM.x, ARM.z), cos = (away ** 2 + ARM.long ** 2 - r ** 2) / (2 * away * ARM.long);
  return Math.atan2(-ARM.x, -ARM.z) + Math.acos(Math.min(1, Math.max(-1, cos)));
}
/** The needle itself, this far from the middle. */
export function needleAt(r: number) {
  const yaw = armYaw(r);
  return { x: ARM.x + Math.sin(yaw) * ARM.long, z: ARM.z + Math.cos(yaw) * ARM.long };
}
/** Beside the record, on its rest. */
export const ARM_RESTS = 0.11;

export const CRANK = { x: CASE.half, y: 4.3, z: -16 };

/** The tiers of seats: two wings, each from `from` to `to`, on either side of the steps. Angles are measured from the front. */
export const TIERS = { r: 39.5, y: 6.5, rows: 12, rise: 0.45, deep: 0.9, from: 0.36, to: 1.5, bays: 8 };
export const TIERS_END = TIERS.r + (TIERS.rows - 0.5) * TIERS.deep;
/** Radius of the way along the front of the seats. */
const AISLE = TIERS.r - 0.3;

/** A place in the stalls, in the world: where to sit, on the edge of the step behind, and where to stand up. */
export interface Stall { x: number; y: number; z: number; yaw: number; row: number; stand: { x: number; z: number } }

/** Seats of one row, or of several, in the world. */
export const rowsOf = (from: number, to: number) => ([-1, 1] as const).flatMap((side) => arcSeats({
  x: HALL.x, z: HALL.z, r: TIERS.r + from * TIERS.deep, y: TIERS.y + from * TIERS.rise, rows: to - from, rise: TIERS.rise, deep: TIERS.deep,
  from: side < 0 ? -TIERS.to : TIERS.from, to: side < 0 ? -TIERS.from : TIERS.to,
}));

/** All of them in the order that those who are out get them: row by row from the front, and anywhere in a row. */
export const STALLS: Stall[] = Array.from({ length: TIERS.rows - 1 }, (_, row) => {
  const r = makeRng(row + 71);
  return rowsOf(row, row + 1).map((s) => ({ s, at: r() })).sort((a, b) => a.at - b.at).map(({ s }): Stall => {
    const back = 0.6, sin = Math.sin(s.yaw), cos = Math.cos(s.yaw);
    return { x: s.x - sin * back, y: s.y, z: s.z - cos * back, yaw: s.yaw, row, stand: { x: s.x, z: s.z } };
  });
}).flat();

/**
 * Rows that fill up with players in a game of this many, in the groups that the spectators sit in. The first row is always kept
 * for them. A group makes room before anybody lands in it.
 */
export const GROUPS = [[1, 3], [3, 6], [6, 9], [9, TIERS.rows]] as const;
const FILLED = GROUPS.map(([from]) => STALLS.filter((s) => s.row < from).length);
export const makesRoom = (group: number, out: number) => out > FILLED[group];

/** What people walk past between the gate and a spot in here: up the steps, and along the front of the seats if it is one of those. In the world. */
export function wayTo(x: number, z: number): Vec3[] {
  const dx = x - HALL.x, dz = z - HALL.z, r = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
  // Out in front, on the lawn.
  if (dz > STEPS_END - 1) return [];
  // Everybody has a line of their own up the steps, whatever way they are going.
  const line = Math.sin(x * 12.9 + z * 7.7) * (STEPS.half - 1.2);
  const at = (px: number, y: number, pz: number): Vec3 => ({ x: HALL.x + px, y, z: HALL.z + pz });
  const steps = [at(line, 0, STEPS_END + 0.4), at(line, CASE.top, STEPS.from - 0.3)];
  if (r < CASE.half + 1) return steps;
  const side = Math.sign(a) || 1, along: Vec3[] = [at(side * (TERRACE.half - 0.8), CASE.top, TERRACE.to - 1.6)];
  for (let turn = TIERS.from + 0.02; turn < Math.abs(a); turn += 0.16) along.push(at(Math.sin(side * turn) * AISLE, TIERS.y, Math.cos(turn) * AISLE));
  along.push(at(Math.sin(a) * AISLE, TIERS.y, Math.cos(a) * AISLE));
  return [...steps, ...along];
}
