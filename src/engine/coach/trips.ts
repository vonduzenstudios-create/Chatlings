import type { Vec3 } from '../../shared';
import type { Curve } from '../sim/curve';
import { LINES_TO } from './express';
import { BUS_STOPS, FLEET, PITCH, ROW, STATION, type BusStopId } from './roads';

/** When the express is where. Pure functions of the time, like the trains, so the cameras can plan ahead. */

/** The express takes people to an event out of town, waits there, and brings everybody back. */
export interface Trip {
  stop: BusStopId;
  /** How many cars go. The others stay at the station. */
  buses: number;
  /** When they set off, and when they are there. */
  off: number;
  there: number;
  /** When they set off for home, and when they are back. Null until that is known. */
  leaves: number | null;
  back: number | null;
}

/** Metres per second at most, and how hard it pulls and brakes. */
const FASTEST = 90, PULL = 4.5;
/** How fast a bend may push people sideways. The track leans over a lot. */
const SIDEWAYS = 17;

/** One line, driven by a whole train. Distances are those of its nose. The way home is the same, backwards. */
class Drive {
  readonly seconds: number;
  private times: number[] = [];
  private speeds: number[] = [];
  private from: number;

  /** `lead` is how far along the nose stands before it sets off. */
  constructor(readonly way: Curve, lead: number) {
    const { points, length } = way;
    this.from = lead;
    const limit = points.map((p) => {
      const a = way.at(p.s - 12), b = way.at(p.s + 12);
      const bend = Math.abs(((b.heading - a.heading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) / 24;
      return Math.min(FASTEST, Math.sqrt(SIDEWAYS / Math.max(bend, 1e-4)));
    });
    // The cars further back go as fast as the first one, so it takes care for them as well.
    this.speeds = points.map((p, i) => {
      let v = limit[i];
      for (let k = i; k >= 0 && points[k].s > p.s - ROW; k--) v = Math.min(v, limit[k] * 1.1);
      return p.s <= lead ? 0 : v;
    });
    const v = this.speeds;
    v[v.length - 1] = 0;
    for (let i = 1; i < v.length; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * PULL * (points[i].s - Math.max(lead, points[i - 1].s))) || 0);
    for (let i = v.length - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * PULL * (points[i + 1].s - points[i].s)));
    let t = 0;
    points.forEach((p, i) => {
      if (i && p.s > lead) t += (2 * (p.s - Math.max(lead, points[i - 1].s))) / (v[i] + v[i - 1] || 1);
      this.times.push(t);
    });
    this.seconds = t;
    if (length <= lead) throw new Error('A line has to be longer than a train');
  }

/** How far the nose has come some seconds after setting off, and how fast it goes. */
  at(t: number): { s: number; v: number } {
    const { points } = this.way, { times, speeds } = this;
    if (t <= 0) return { s: this.from, v: 0 };
    if (t >= this.seconds) return { s: this.way.length, v: 0 };
    let lo = 0, hi = times.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
    // Evenly faster or slower from one point to the next.
    const u = t - times[lo], all = times[hi] - times[lo], v = speeds[lo] + ((speeds[hi] - speeds[lo]) * u) / all;
    return { s: Math.max(this.from, points[lo].s) + ((speeds[lo] + v) / 2) * u, v };
  }
}

const NOSE_TO_MIDDLE = 4.4;
/** The nose of a train that leaves for the east. The same cars stand there, whichever way it goes. */
const FAR_NOSE = STATION.x + 2 * NOSE_TO_MIDDLE + (FLEET - 1) * PITCH;
export const DRIVES = Object.fromEntries((Object.keys(BUS_STOPS) as BusStopId[]).map((id) => {
  const way = LINES_TO[id];
  return [id, new Drive(way, way.nearest(goesWest(id) ? STATION.x : FAR_NOSE, STATION.z, 2)!.s)];
})) as Record<BusStopId, Drive>;

/** Which way a train to this stop leaves the station in town. */
export function goesWest(stop: BusStopId): boolean { const { points } = LINES_TO[stop]; return points[points.length >> 1].x < STATION.x; }

/** A trip that gets people there by some moment. */
export function planTrip(stop: BusStopId, by: number): Trip {
  const { seconds } = DRIVES[stop];
  return { stop, buses: 1, off: by - seconds, there: by, leaves: null, back: null };
}

/** They leave for home at this moment. */
export function planReturn(trip: Trip, from: number) {
  trip.leaves = from;
  trip.back = from + DRIVES[trip.stop].seconds;
}

export interface BusPlace extends Vec3 {
  /** The way its nose looks. Going home it runs backwards. */
  yaw: number;
  /** How much it climbs for every metre forwards. */
  climb: number;
  /** Metres per second. */
  speed: number;
}

const on = (way: Curve, s: number, speed: number): BusPlace => {
  const front = way.at(s - NOSE_TO_MIDDLE + 2.4), rear = way.at(s - NOSE_TO_MIDDLE - 2.4);
  return { x: (front.x + rear.x) / 2, y: (front.y + rear.y) / 2, z: (front.z + rear.z) / 2, yaw: Math.atan2(front.x - rear.x, front.z - rear.z), climb: (front.y - rear.y) / 4.8, speed };
};

/** Where one of the cars is. The first is number 0. */
export function busAt(trip: Trip | null, bus: number, time: number): BusPlace {
  // Those that go to the east stand the other way round.
  const west = !trip || (trip.back !== null && time >= trip.back) || goesWest(trip.stop);
  if (!trip || bus >= trip.buses || time < trip.off || (trip.back !== null && time >= trip.back)) {
    const back = bus * PITCH + NOSE_TO_MIDDLE;
    return { x: west ? STATION.x + back : FAR_NOSE - back, y: STATION.y, z: STATION.z, yaw: west ? -Math.PI / 2 : Math.PI / 2, climb: 0, speed: 0 };
  }
  const drive = DRIVES[trip.stop], home = trip.leaves !== null && time >= trip.leaves;
  const { s, v } = drive.at(home ? trip.back! - time : time - trip.off);
  return on(drive.way, s - bus * PITCH, v);
}

/** The side of the doors that open: 1 is the right of somebody who looks ahead, -1 the left. */
export function openSide(trip: Trip | null, time: number): 1 | -1 {
  if (!trip || time < trip.off || (trip.back !== null && time >= trip.back - 1)) return !trip || goesWest(trip.stop) ? 1 : -1;
  return BUS_STOPS[trip.stop].door;
}

export const busesAt = (trip: Trip | null, time: number) => Array.from({ length: FLEET }, (_, i) => busAt(trip, i, time));
