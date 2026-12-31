import type { Vec3 } from '../../shared';
import { sheet } from '../sim/atlas';
import { CAR_GAP, CARS, LAP_TIME, MARKS, partAt, passes, rolled, STATION, trackAt, type Frame, type Part } from './coaster';

/**
 * The three rides on Whirligig Pier: where everything that moves is at a given time, and who sits where.
 * Pure functions, like the trains', so every page can carry riders along smoothly from nothing but the number of their seat.
 */

export type RideId = 'coaster' | 'wheel' | 'carousel';
export const RIDE_IDS: RideId[] = ['coaster', 'wheel', 'carousel'];

const ON = sheet('pier');

/** The boards that everything stands on. The coaster goes out over the sea from here. */
export const DECK = { x0: ON.x(214), x1: ON.x(298), z0: ON.z(48), z1: ON.z(78), y: 0.5 };
export const WHEEL = { x: ON.x(256), y: 15.75, z: ON.z(70), r: 13, cabins: 16, /** From where a cabin hangs down to its floor. */ hangs: 2 };
export const CAROUSEL = { x: ON.x(228), z: ON.z(65.5), r: 5.4, /** Height of its floor. */ y: DECK.y + 0.3 };

/** A ride is made of units that come round to let people off and on, each in its turn: trains, cabins, or the carousel as a whole. */
export interface RideInfo {
  name: string;
  units: number;
  /** Seats in each unit. */
  seats: number;
  /** Seconds from one visit of a unit to its next, and how long it stays. */
  every: number; stays: number;
  /** Seconds into a visit from which people get on. Before that, others get off. */
  boards: number;
}
export const RIDES: Record<RideId, RideInfo> = {
  coaster: { name: 'the Sea Serpent', units: 2, seats: CARS * 4, every: 60, stays: 60 - LAP_TIME, boards: 7.5 },
  wheel: { name: 'the Ferris wheel', units: WHEEL.cabins, seats: 4, every: 80, stays: 5, boards: 2.1 },
  carousel: { name: 'the carousel', units: 1, seats: 22, every: 64, stays: 18, boards: 6 },
};

/** How many minutes it takes until this many people have had their turn. */
export const waitFor = (ride: RideId, people: number) => (people * RIDES[ride].every) / (RIDES[ride].units * RIDES[ride].seats * 60);

/** Which visit a unit is on or has just finished, and how far into it. A visit begins when the unit arrives. */
export function visitOf(ride: RideId, unit: number, time: number): { began: number; since: number } {
  const { every, units } = RIDES[ride], shift = (unit * every) / units, since = (((time + shift) % every) + every) % every;
  return { began: time - since, since };
}

// --- Directions -------------------------------------------------------------

/** How something is turned: first round the vertical, and then tilted over by so much, that way from its front. As in Field and Crowd. */
export interface Turned { yaw: number; tilt: number; tips: number }
export interface Held extends Vec3, Turned {}

/** Works out the turn from which way is on and which way is up. */
export function turned({ ahead: f, up: u }: Pick<Frame, 'ahead' | 'up'>): Turned {
  const tilt = Math.acos(Math.max(-1, Math.min(1, u.y)));
  if (tilt < 1e-3) return { yaw: Math.atan2(f.x, f.z), tilt: 0, tips: 0 };
  const way = Math.atan2(u.x, u.z), s = Math.sin(way), c = Math.cos(way);
  const across = f.x * c - f.z * s, along = f.x * s + f.z * c, tips = -Math.atan2(across, along * Math.cos(tilt) - f.y * Math.sin(tilt));
  return { yaw: way - tips, tilt, tips };
}

/** A point measured from the middle of a frame: to its left, up, and on. */
export function inFrame({ at, ahead: f, up: u }: Frame, x: number, y: number, z: number): Vec3 {
  const l = { x: u.y * f.z - u.z * f.y, y: u.z * f.x - u.x * f.z, z: u.x * f.y - u.y * f.x };
  return { x: at.x + l.x * x + u.x * y + f.x * z, y: at.y + l.y * x + u.y * y + f.y * z, z: at.z + l.z * x + u.z * y + f.z * z };
}

// --- The Sea Serpent --------------------------------------------------------

export interface TrainNow { s: number; v: number; part: Part }
export function serpentAt(time: number, train: number): TrainNow {
  const { stays } = RIDES.coaster, { since } = visitOf('coaster', train, time);
  const now = since < stays ? { s: 0, v: 0 } : rolled(since - stays);
  return { ...now, part: partAt(now.s) };
}
/** One car, counted from the front. */
export const carFrame = (s: number, car: number): Frame => trackAt(s + ((CARS - 1) / 2 - car) * CAR_GAP);
/** When the train that leaves at this time gets to a part of the track worth seeing. */
export const reaches = (leaves: number, mark: keyof typeof MARKS) => leaves + passes(MARKS[mark]);

/** Two rows of two in each car. A person's place is where their feet would be if they stood up from a seat of the usual height. */
const inCar = (seat: number) => ({ car: Math.floor(seat / 4), x: seat % 2 ? -0.37 : 0.37, y: 0.2, z: seat % 4 < 2 ? 0.55 : -0.62 });

// --- The Ferris wheel -------------------------------------------------------

/** Round the wheel: 0 is a cabin at the very bottom, and it moves on towards +x from there. */
export const cabinAngle = (time: number, cabin: number) => ((visitOf('wheel', cabin, time).since - RIDES.wheel.stays / 2) / RIDES.wheel.every) * Math.PI * 2;
/** Where a cabin hangs from. */
export function cabinAt(time: number, cabin: number): Vec3 & { swing: number } {
  const a = cabinAngle(time, cabin), { x, y, z, r } = WHEEL;
  return { x: x + Math.sin(a) * r, y: y - Math.cos(a) * r, z, swing: 0.045 * Math.sin(time * 1.1 + cabin * 2.4) * Math.min(1, Math.abs(Math.sin(a / 2)) * 3) };
}

// --- The carousel -----------------------------------------------------------

/** Whole turns, so that every horse stops where it started. */
const TURNS = 6, RAMP = 6;
/** How far round it is. The horses go up and down with this too, so they stop when it does. */
export function carouselAngle(time: number): number {
  const { every, stays } = RIDES.carousel, t = visitOf('carousel', 0, time).since - stays, all = every - stays;
  if (t <= 0) return 0;
  const full = all - RAMP, ramp = (u: number) => (u * u) / (2 * RAMP);
  return ((t < RAMP ? ramp(t) : t > full ? full - ramp(all - t) : t - RAMP / 2) / full) * TURNS * Math.PI * 2;
}
/** Horses in two rings. */
const OUTER = 14, INNER = RIDES.carousel.seats - OUTER;
export const horseSpot = (i: number) => (i < OUTER ? { r: 4.55, angle: (i / OUTER) * Math.PI * 2 } : { r: 3, angle: ((i - OUTER + 0.5) / INNER) * Math.PI * 2 });
/** The middle of a horse's saddle, and which way it looks. */
export function horseAt(time: number, i: number): Vec3 & { yaw: number } {
  const { r, angle } = horseSpot(i), round = carouselAngle(time), a = angle + round;
  return { x: CAROUSEL.x + Math.sin(a) * r, y: CAROUSEL.y + 1.02 + 0.2 * Math.sin(round * 3 + i * 2.2), z: CAROUSEL.z + Math.cos(a) * r, yaw: a + Math.PI / 2 };
}

// --- Seats ------------------------------------------------------------------

export interface Seat { ride: RideId; /** Counted through all units. */ seat: number }
export const unitOf = ({ ride, seat }: Seat) => Math.floor(seat / RIDES[ride].seats);

/** Where somebody in a seat is, and how they are turned. */
export function seatAt({ ride, seat }: Seat, time: number): Held {
  const unit = unitOf({ ride, seat }), k = seat % RIDES[ride].seats;
  if (ride === 'coaster') {
    const { car, x, y, z } = inCar(k), f = carFrame(serpentAt(time, unit).s, car);
    return { ...inFrame(f, x, y, z), ...turned(f) };
  }
  if (ride === 'wheel') {
    const p = cabinAt(time, unit), town = k < 2, side = k % 2 ? -0.4 : 0.4, yaw = town ? Math.PI : 0;
    // Back to back, two for the view of the town and two for the sea.
    return { x: p.x + side + Math.sin(p.swing) * WHEEL.hangs, y: p.y - WHEEL.hangs + 0.12, z: p.z + (town ? -0.2 : 0.2), yaw, tilt: 0, tips: 0 };
  }
  const h = horseAt(time, k);
  return { x: h.x, y: h.y - 0.45, z: h.z, yaw: h.yaw, tilt: 0, tips: 0 };
}

/** Where people wait beside the place that their seat comes to, and where they step off. */
export function platformOf({ ride, seat }: Seat): { on: Vec3; off: Vec3 } {
  const k = seat % RIDES[ride].seats, { y } = DECK;
  if (ride === 'coaster') {
    const { car, x, z } = inCar(k), px = STATION.stop + ((CARS - 1) / 2 - car) * CAR_GAP + z;
    return { on: { x: px, y, z: ON.z(x > 0 ? 77.2 : 76.4) }, off: { x: px, y, z: ON.z(78.5) } };
  }
  if (ride === 'wheel') return { on: { x: WHEEL.x + 0.1 + k * 0.62, y, z: WHEEL.z - 1.9 }, off: { x: WHEEL.x - 2.4 - (k % 2) * 0.7, y, z: WHEEL.z - 1.7 - Math.floor(k / 2) * 0.6 } };
  const { angle, r } = horseSpot(k), from = (far: number, a = angle) => ({ x: CAROUSEL.x + Math.sin(a) * far, y, z: CAROUSEL.z + Math.cos(a) * far });
  return { on: from(r > 4 ? 6.1 : 6.8), off: from(6.3, angle - 0.16) };
}

/** Where people go when they have stepped off, and then on with their day. */
export const EXITS: Record<RideId, Vec3[]> = {
  coaster: [ON.at(288.5, DECK.y, 78.4), ON.at(294.5, DECK.y, 75.5)],
  wheel: [ON.at(250.4, DECK.y, 66.5)],
  carousel: [ON.at(228, DECK.y, 57)],
};
