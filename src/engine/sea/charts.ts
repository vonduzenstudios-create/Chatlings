import { sheet } from '../sim/atlas';
import type { Vec3 } from '../../shared';
import { HULLS, type ShipType } from '../../models/ships/hulls';
import { shoreOf } from '../sim/shores';
import { continentOf, OPEN_SEA } from '../explore/continents';

/**
 * Charts of the sea: the two harbours, the island overseas and the courses that ships sail between them.
 * No three.js in here, because the town, the cameras and the pictures all go by the same charts.
 */

export const SEA_LEVEL = -0.5;

const ON = sheet('harbour');

/** The quay on the town's side, and the jetties that stick out from it. */
export const QUAY = { x0: ON.x(94), x1: ON.x(142), z0: ON.z(47.5), z1: ON.z(60), y: 0.5 };
export const JETTIES = [ON.x(104), ON.x(130)];
export const JETTY = { half: 2, z1: ON.z(89) };
/** The harbour overseas is the same one in a mirror, and this far to the south. This is where the mirror stands. */
const MIRROR = 714;
export const mirrored = (x: number) => 2 * MIRROR - x;
export const OVERSEAS = 1290;

/** Where ships are built, with its slip into the water. The hull lies along the shore, its bow to the east. */
export const SLIP = { x: ON.x(162), z0: ON.z(49.6), x0: ON.x(145), x1: ON.x(179), z1: ON.z(64), y: -0.1 };

/** The island overseas, out in the southern sea. */
export const FARHAVEN = { x: mirrored(ON.x(118)), z: ON.z(9) + OVERSEAS, r: 47 };
export const FARHAVEN_NAME = 'Farhaven';

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How far Farhaven's water's edge is from its middle, in a direction. The harbour in the south needs it where it is. Behind it the land runs out into a long horn. */
export const FAR_SHORE = shoreOf(FARHAVEN.r, 0.4, [[2.1, 1.25, 0.3], [2.6, 0.3, 0.5], [3.6, 0.1, 0.4], [4.4, 0.55, 0.26]]);
export const farShoreAt = FAR_SHORE.at;

/** Height of the ground on Farhaven, or -Infinity away from it. */
export function farHeight(x: number, z: number): number {
  const dx = x - FARHAVEN.x, dz = z - FARHAVEN.z, d = Math.hypot(dx, dz);
  if (d > FAR_SHORE.most * 1.5) return -Infinity;
  const k = d / farShoreAt(Math.atan2(dx, dz));
  // A green hill in the north, and level ground behind the harbour.
  const hill = 9 * (1 - smooth(4, 26, Math.hypot(dx + 6, dz + 20)));
  return -0.35 + (0.8 + hill) * (1 - smooth(0.74, 0.96, k)) - 6 * smooth(0.94, 1.4, k);
}
export const onFarhaven = (x: number, z: number) => Math.abs(x - FARHAVEN.x) < 120 && Math.abs(z - FARHAVEN.z) < 120;

/** Berths are numbered from the open sea inwards: 0 is the one in the east at home, and the one in the west overseas. */
export const BERTHS = 4;
export type Port = 'home' | 'far';
const BERTH_Z = ON.z(73);
const GAP = 0.7;
/** The x of a berth at home, and which side of the ship the jetty is on: 1 is towards +x. */
export function berthAt(port: Port, berth: number, type: ShipType): { x: number; z: number; jetty: number; side: 1 | -1 } {
  const j = berth < 2 ? JETTIES[1] : JETTIES[0], east = berth % 2 === 0;
  const x = j + (east ? 1 : -1) * (JETTY.half + GAP + HULLS[type].beam / 2);
  return port === 'home' ? { x, z: BERTH_Z, jetty: j, side: east ? -1 : 1 } : { x: mirrored(x), z: BERTH_Z + OVERSEAS, jetty: mirrored(j), side: east ? 1 : -1 };
}
/** Each berth has a lane of its own across the sea. */
export const laneOf = (berth: number) => ON.z(140) + 20 * berth;

export interface CoursePoint { x: number; y: number; z: number; yaw: number; s: number }

/** A way to sail. `yaw` is where the bow points, which is backwards when a ship backs out of its berth. */
export class Course {
  readonly points: CoursePoint[] = [];
  readonly length: number;
  constructor(points: Omit<CoursePoint, 's'>[]) {
    let s = 0;
    points.forEach((p, i) => {
      if (i) s += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
      this.points.push({ ...p, s });
    });
    this.length = s;
  }

  at(s: number): CoursePoint {
    const { points } = this;
    let lo = 0, hi = points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (points[mid].s <= s) lo = mid;
      else hi = mid;
    }
    const a = points[lo], b = points[hi], t = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1)));
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + turn * t, s };
  }
}

/** Draws a line of straight pieces and bends, like a pen that is always pointing somewhere. */
class Pen {
  points: Omit<CoursePoint, 's'>[] = [];
  constructor(private x: number, private z: number, private heading: number, private backwards = false) { this.dot(); }
  private dot() { this.points.push({ x: this.x, y: 0, z: this.z, yaw: this.heading + (this.backwards ? Math.PI : 0) }); }
  straight(length: number) {
    const steps = Math.max(1, Math.ceil(length / 3));
    for (let i = 0; i < steps; i++) {
      this.x += (Math.sin(this.heading) * length) / steps;
      this.z += (Math.cos(this.heading) * length) / steps;
      this.dot();
    }
    return this;
  }
  /** Radians to turn: above 0 is to the left. */
  bend(turn: number, radius: number) {
    const steps = Math.max(2, Math.ceil((Math.abs(turn) * radius) / 2)), d = turn / steps, chord = 2 * radius * Math.sin(Math.abs(d) / 2);
    for (let i = 0; i < steps; i++) {
      this.x += Math.sin(this.heading + d / 2) * chord;
      this.z += Math.cos(this.heading + d / 2) * chord;
      this.heading += d;
      this.dot();
    }
    return this;
  }
  /** Over to another lane while sailing along x. */
  shift(dz: number, along: number) {
    const { x, z } = this, dir = Math.sign(Math.sin(this.heading)), steps = Math.ceil(along / 3);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      this.x = x + dir * along * t;
      this.z = z + dz * smooth(0, 1, t);
      this.heading = Math.atan2(dir * along, dz * 6 * t * (1 - t));
      this.dot();
    }
    return this;
  }
  at() { return { x: this.x, z: this.z }; }
}

/**
 * The parts of a ship's life that it moves in. A ship waits at the end of one until it starts on the next.
 * `slide` is off the slip into the water, and `maiden` from there round into its first berth.
 * `beyond`, `open-sea` and `homeward` are for explorers, and so are `in` and `out` with the numbers of a continent and of the
 * site where they land. Between those a ship is further out than anybody could watch, so it goes from the end of one to the start of the next at once.
 */
export type Leg = 'slide' | 'maiden' | 'leave-home' | 'sail-out' | 'leave-far' | 'sail-home' | 'beyond' | 'open-sea' | 'homeward' | `${'in' | 'out'} ${number} ${number}`;

const BACK_OUT = 24, TURN_IN = 26;
const HALF_TURN = Math.PI / 2;

function leaveHome(type: ShipType, berth: number) {
  const { x, z } = berthAt('home', berth, type);
  // Straight back until the bow is clear of the jetties, then round.
  return new Pen(x, z, 0, true).straight(JETTY.z1 + HULLS[type].length / 2 - z).bend(-HALF_TURN, BACK_OUT);
}

function intoBerth(pen: Pen, type: ShipType, berth: number) {
  const { x, z } = berthAt('home', berth, type);
  pen.straight(Math.max(0.1, pen.at().x - x - TURN_IN)).bend(-HALF_TURN, TURN_IN);
  return pen.straight(pen.at().z - z);
}

const flipped = (points: Omit<CoursePoint, 's'>[]) => points.map((p) => ({ ...p, x: mirrored(p.x), z: p.z + OVERSEAS, yaw: -p.yaw }));

/** Between these two the ships cross over to the lanes of the other harbour, each one beside the others all the way. */
const CROSS = { from: ON.x(265), to: mirrored(ON.x(265)) - 60 };
const crossesFrom = (berth: number) => CROSS.from + 20 * (BERTHS - 1 - berth);

/** From overseas to the berth at home. */
function sailHome(type: ShipType, berth: number) {
  const from = leaveHome(type, berth).at(), lane = laneOf(berth), start = crossesFrom(berth) + CROSS.to - CROSS.from;
  const pen = new Pen(mirrored(from.x), from.z + OVERSEAS, -HALF_TURN).shift(lane - from.z, 84);
  return intoBerth(pen.straight(Math.max(0.1, pen.at().x - start)).shift(-OVERSEAS, CROSS.to - CROSS.from), type, berth).points;
}
/** From the harbour at home to a berth overseas. */
function sailOut(type: ShipType, berth: number) {
  const from = leaveHome(type, berth).at(), to = berthAt('far', berth, type);
  const pen = new Pen(from.x, from.z, HALF_TURN).shift(laneOf(berth) - from.z, 84);
  pen.straight(Math.max(0.1, crossesFrom(berth) - pen.at().x)).shift(OVERSEAS, CROSS.to - CROSS.from);
  pen.straight(Math.max(0.1, to.x - TURN_IN - pen.at().x)).bend(HALF_TURN, TURN_IN);
  return pen.straight(pen.at().z - to.z).points;
}

/** Sideways down the slip, faster and faster, until it floats. */
function slide(type: ShipType) {
  const { beam, draft } = HULLS[type], z = SLIP.z0 + beam / 2, out = SLIP.z1 + 7 + beam / 2 - z;
  return Array.from({ length: 21 }, (_, i) => {
    const t = i / 20, edge = smooth(0.35, 0.75, t);
    // It dips a little too deep at first.
    return { x: SLIP.x, y: (SLIP.y + draft - SEA_LEVEL) * (1 - edge) - 0.55 * Math.sin(Math.min(1, Math.max(0, (t - 0.55) / 0.45)) * Math.PI), z: z + out * t, yaw: HALF_TURN };
  });
}

const courses = new Map<string, Course>();
/** The same course for everybody who asks, so it is enough to tell someone the type, the berth and the leg. */
export function courseOf(leg: Leg, type: ShipType, berth: number): Course {
  const key = `${leg} ${type} ${berth}`;
  let course = courses.get(key);
  if (course) return course;
  switch (leg) {
    case 'slide': course = new Course(slide(type)); break;
    case 'maiden': {
      const { x, z } = slide(type).at(-1)!, lane = laneOf(berth);
      // On to the east, and round by the south into the harbour. A wider turn would end up in the rollercoaster.
      const wide = Math.min(30, (lane - z) / 2);
      const pen = new Pen(x, z, HALF_TURN).straight(16).bend(-HALF_TURN, wide).straight(Math.max(0.1, lane - z - 2 * wide)).bend(-HALF_TURN, wide);
      course = new Course(intoBerth(pen, type, berth).points);
      break;
    }
    case 'leave-home': course = new Course(leaveHome(type, berth).points); break;
    case 'leave-far': course = new Course(flipped(leaveHome(type, berth).points)); break;
    case 'sail-home': course = new Course(sailHome(type, berth)); break;
    case 'sail-out': course = new Course(sailOut(type, berth)); break;
    // East between the pier and the other lanes, and then south, past Arena Island into the mist.
    case 'beyond': {
      const from = leaveHome(type, berth).at(), pen = new Pen(from.x, from.z, HALF_TURN).shift(laneOf(berth) - from.z, 84);
      course = new Course(pen.straight(Math.max(1, ON.x(250) - pen.at().x)).bend(-1.25, 90).straight(130).points);
      break;
    }
    case 'homeward': course = new Course(intoBerth(new Pen(ON.x(400), laneOf(berth) + 190, Math.PI).straight(120).bend(HALF_TURN, 70), type, berth).points); break;
    case 'open-sea': course = new Course(new Pen(OPEN_SEA.x, OPEN_SEA.z, HALF_TURN).straight(280).points); break;
    default: {
      const [way, land, site] = leg.split(' '), landing = continentOf(Number(land)).sites[Number(site)].landing!;
      course = new Course(way === 'in' ? landing.arrive : landing.depart);
    }
  }
  courses.set(key, course);
  return course;
}

/** The deck, the bow and everything else on a ship, in the ship's own terms: x to its left when facing the bow, y up from the water, z towards the bow. */
export interface Attitude extends Vec3 { yaw: number; pitch: number; roll: number }

/** From a point on a ship to the same point in the world. */
export function onShip({ x, y, z, yaw, pitch, roll }: Attitude, p: Vec3): Vec3 {
  const sr = Math.sin(roll), cr = Math.cos(roll), sp = Math.sin(pitch), cp = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
  const x1 = p.x * cr - p.y * sr, y1 = p.x * sr + p.y * cr, y2 = y1 * cp - p.z * sp, z2 = y1 * sp + p.z * cp;
  return { x: x + x1 * cy + z2 * sy, y: y + y2, z: z - x1 * sy + z2 * cy };
}

/** From a point in the world to the same point on a ship, for a ship that lies level. */
export function fromWorld({ x, y, z, yaw }: Attitude, p: Vec3): Vec3 {
  const dx = p.x - x, dz = p.z - z, s = Math.sin(yaw), c = Math.cos(yaw);
  return { x: dx * c - dz * s, y: p.y - y, z: dx * s + dz * c };
}
