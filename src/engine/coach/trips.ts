import type { Vec3 } from '../../shared';
import type { Curve } from '../sim/curve';
import { trainNear } from '../sim/transit';
import { BUS_STOPS, FLEET, PITCH, railCrossings, ROW, STATION, trackCrossings, type BusCrossing, type BusStopId } from './roads';

/** When the buses are where. Pure functions of the time, like the trains, so the cameras can plan ahead. */

/** The buses take people to an event out of town, wait there, and bring everybody back. */
export interface Trip {
  stop: BusStopId;
  /** How many buses go. The others stay at the station. */
  buses: number;
  /** When they set off, and when they are there. */
  off: number;
  there: number;
  /** When they set off for home, and when they are back. Null until that is known. */
  leaves: number | null;
  back: number | null;
}

/** Metres per second in town and on the open road, and how hard they pull and brake. */
const IN_TOWN = 11, OPEN_ROAD = 19, PULL = 2.6;
/** How fast a bend may push people sideways. */
const SIDEWAYS = 6;
const inTown = (x: number, z: number) => x > -84 && x < 92 && z < 40;

/** One way, driven by a whole row of buses. Distances are those of the first nose. */
class Drive {
  readonly seconds: number;
  readonly rails: BusCrossing[];
  readonly tracks: BusCrossing[];
  private times: number[] = [];
  private speeds: number[] = [];
  private from: number;

  /** `lead` is how far along the first nose stands before it sets off. */
  constructor(readonly way: Curve, lead: number) {
    this.rails = railCrossings(way);
    this.tracks = trackCrossings(way);
    const { points, length } = way;
    this.from = lead;
    const limit = points.map((p) => {
      const a = way.at(p.s - 3), b = way.at(p.s + 3);
      const bend = Math.abs(((b.heading - a.heading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) / 6;
      return Math.min(inTown(p.x, p.z) ? IN_TOWN : OPEN_ROAD, Math.sqrt(SIDEWAYS / Math.max(bend, 1e-4)));
    });
    // The buses further back go as fast as the first one, so it takes care for them as well.
    this.speeds = points.map((p, i) => {
      let v = limit[i];
      for (let k = i; k >= 0 && points[k].s > p.s - ROW; k--) v = Math.min(v, limit[k] * 1.25);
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
    if (length <= lead) throw new Error('A way for buses has to be longer than their row');
  }

  /** How far the first nose has come some seconds after setting off, and how fast it goes. */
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

  /** When the first nose has come this far, in seconds after setting off. */
  when(s: number): number {
    const i = Math.max(1, this.way.points.findIndex((p) => p.s >= s)), a = this.way.points[i - 1], b = this.way.points[i];
    return this.times[i - 1] + ((this.times[i] - this.times[i - 1]) * (s - a.s)) / (b.s - a.s);
  }
}

const NOSE_TO_MIDDLE = 4.4;
/** On the way back the row stands a little way behind the start of the line. */
export const DRIVES = Object.fromEntries(Object.entries(BUS_STOPS).map(([id, { out, back, stand }]) => [id, {
  out: new Drive(out, out.nearest(STATION.x, STATION.z, 2)!.s),
  back: new Drive(back, back.nearest(stand.x, stand.z, 2)!.s),
}])) as Record<BusStopId, { out: Drive; back: Drive }>;

/** Would they meet a train if they set off now? They keep clear of it by some seconds on either side. */
function meetsTrain(drive: Drive, off: number): boolean {
  return drive.rails.some(({ s, at }) => {
    const until = off + drive.when(Math.min(drive.way.length, s + ROW + 5));
    for (let t = off + drive.when(s - 5) - 2; t < until; t++) if (trainNear(at, 6, t, 1)) return true;
    return false;
  });
}

/** The best time to set off between two moments: the last on the way out, the first on the way home. */
function setOff(drive: Drive, from: number, to: number, late: boolean): number {
  for (let k = 0; k <= to - from; k++) {
    const t = late ? to - k : from + k;
    if (!meetsTrain(drive, t)) return t;
  }
  return late ? to : from;
}

/** A trip that gets people there by some moment. */
export function planTrip(stop: BusStopId, by: number): Trip {
  const { out } = DRIVES[stop], to = by - out.seconds, off = setOff(out, to - 24, to, true);
  return { stop, buses: 1, off, there: off + out.seconds, leaves: null, back: null };
}

/** They leave for home at this moment, or as soon after as the trains allow. */
export function planReturn(trip: Trip, from: number) {
  const { back } = DRIVES[trip.stop];
  trip.leaves = setOff(back, from, from + 24, false);
  trip.back = trip.leaves + back.seconds;
}

export interface BusPlace extends Vec3 {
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

/** Where one of the buses is. The first is number 0. */
export function busAt(trip: Trip | null, bus: number, time: number): BusPlace {
  if (!trip || bus >= trip.buses || time < trip.off || (trip.back !== null && time >= trip.back)) {
    return { x: STATION.x + bus * PITCH + NOSE_TO_MIDDLE, y: 0, z: STATION.z, yaw: -Math.PI / 2, climb: 0, speed: 0 };
  }
  const { out, back } = DRIVES[trip.stop];
  const home = trip.leaves !== null && time >= trip.leaves, drive = home ? back : out;
  const { s, v } = drive.at(time - (home ? trip.leaves! : trip.off));
  return on(drive.way, s - bus * PITCH, v);
}

export const busesAt = (trip: Trip | null, time: number) => Array.from({ length: FLEET }, (_, i) => busAt(trip, i, time));

/** Where the running track is closed for buses, now or within some seconds: metres along the track. */
export function trackClosedAt(trip: Trip | null, time: number, seconds: number): number[] {
  if (!trip) return [];
  const { out, back } = DRIVES[trip.stop];
  return ([[out, trip.off], [back, trip.leaves]] as const).flatMap(([drive, off]) => (off === null ? [] : drive.tracks.filter(({ s }) =>
    time + seconds > off + drive.when(s - 5) && time < off + drive.when(Math.min(drive.way.length, s + trip.buses * PITCH + 4))).map(({ at }) => at)));
}
