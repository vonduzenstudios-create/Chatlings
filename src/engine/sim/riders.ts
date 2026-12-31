import { MODELS, SKY_RAY } from '../../models/catalogue';
import type { Vec3 } from '../../shared';
import type { Character } from './character';
import { between, type Rng } from './rng';
import { carAt, HALTS, OPEN_CARS, rideBetween, STOPS, TRAIN_CARS, trainAt, trainIn, TRAINS, type RailStop, type StopId } from './transit';
import { turnTo } from './turn';
import { NESTS } from '../wilds/nests';
import { flightTo, RAY_LINES, RAY_STOPS, RAY_WAITING, rayAt, rayIn, type RayLine, rayPlace, raysOn, type RayStop } from '../wilds/rays';
import { SEAT, WAITING, type World } from './world';

/** Taking the train, or a sky ray: people wait at a stop, get on, and are carried along to another one. */

export type LineId = 'rail' | RayLine;

export interface Ride {
  line: LineId;
  from: StopId;
  to: StopId;
  /** Walking to their place on the platform or waiting there, getting on, on board, or getting off. */
  phase: 'wait' | 'board' | 'aboard' | 'alight';
  /** Where they wait. */
  stand: Vec3;
  /** Which train or ray. */
  train: number;
  /** A seat in the open, or -1 for somewhere inside, out of sight. */
  seat: number;
  /** When they do the next thing: get on, or get off. */
  at: number;
}

/** Height of the rails' top, on which the wheels stand. */
export const RAIL_TOP = 0.2;
const CARRIAGE_SEATS = OPEN_CARS.flatMap((car) => MODELS.train_open_carriage.anchors.seat.map((s) => ({ car, ...s })));
const CLOSED = Array.from({ length: TRAIN_CARS - 1 }, (_, i) => i + 1).filter((car) => !OPEN_CARS.includes(car));
/** How fast people hurry on and off. */
const HURRY = 2.8;

/** Something that goes round between its stops, by a timetable that never changes. */
interface Line {
  stops: readonly StopId[];
  /** How many trains or rays there are, and the seats of each where people can be seen. */
  count: number;
  seats: number;
  /** Nobody sets off to board when fewer seconds than this are left. */
  needs: number;
  /** The one that stands at a stop. */
  standsAt(stop: StopId, time: number): number | null;
  now(time: number, i: number): { at: StopId | null; left: number };
  /** Seconds from leaving one stop until arriving at another. */
  ride(from: StopId, to: StopId): number;
  /** Where somebody is on board. Whoever is inside sits somewhere by their id. */
  seat(id: number, time: number, i: number, seat: number): Vec3 & { yaw: number };
  waits(stop: StopId, r: Rng): Vec3;
  getsOff(stop: StopId, c: Character, r: Rng): Vec3;
}

/** They walk up a wing that lies on the ground, and down again on the other side of the sea. */
const byRay = (line: RayLine): Line => ({
  stops: RAY_STOPS[line], count: raysOn(line), seats: SKY_RAY.seats.length, needs: 8,
  standsAt: (stop, time) => rayIn(stop as RayStop, time, line),
  now: (time, i) => rayAt(time, i, line),
  ride: (_from, to) => flightTo(line, to as RayStop),
  seat(_id, time, i, seat) {
    const ray = rayPlace(rayAt(time, i, line).s, line);
    return { ...seated({ ...ray, y: ray.y - RAIL_TOP }, seat < 0 ? SKY_RAY.howdah : SKY_RAY.seats[seat]), yaw: ray.yaw };
  },
  waits(stop, r) {
    const p = RAY_WAITING[stop as RayStop];
    return { x: between(r, p.x0, p.x1), y: p.y, z: p.z0 + Math.floor(r() * 5) * ((p.z1 - p.z0) / 4) };
  },
  getsOff(stop, c, r) {
    const p = RAY_WAITING[stop as RayStop];
    return { x: Math.max(p.x0, Math.min(p.x1, c.baseX + between(r, -3, 3))), y: p.y, z: NESTS[stop as RayStop].side > 0 ? p.z0 - 0.8 : p.z1 + 0.8 };
  },
});

const LINES: Record<LineId, Line> = {
  rail: {
    stops: STOPS, count: TRAINS, seats: CARRIAGE_SEATS.length, needs: 6,
    standsAt: (stop, time) => trainIn(stop as RailStop, time),
    now: trainAt,
    ride: (from, to) => rideBetween(from as RailStop, to as RailStop),
    seat(id, time, i, seat) {
      const s = seat < 0 ? { car: CLOSED[id % CLOSED.length], x: 0, y: 0.96 + SEAT, z: (id % 7) - 3 } : CARRIAGE_SEATS[seat];
      const car = carAt(trainAt(time, i).s, s.car);
      return { ...seated(car, s), yaw: car.yaw };
    },
    waits(stop, r) {
      const p = WAITING[stop as RailStop], back = 1.85 + Math.floor(r() * 3) * 0.55;
      // Three rows, clear of the bench and the edge.
      return { x: between(r, p.x0 + 0.8, p.x1 - 0.8), y: p.y, z: HALTS[stop as RailStop].side < 0 ? p.z0 + back : p.z1 - back };
    },
    getsOff(stop, c, r) {
      const p = WAITING[stop as RailStop];
      return { x: Math.max(p.x0 + 0.7, Math.min(p.x1 - 0.7, c.baseX + between(r, -1, 1))), y: p.y, z: HALTS[stop as RailStop].side < 0 ? p.z1 - 0.9 : p.z0 + 0.9 };
    },
  },
  ...(Object.fromEntries(RAY_LINES.map((line) => [line, byRay(line)])) as Record<RayLine, Line>),
};
const LINE_IDS = Object.keys(LINES) as LineId[];

/** Where a seat is in the world. The car stands on the rails, and leans with the slope. */
function seated(car: Vec3 & { yaw: number; climb: number }, s: Vec3): Vec3 {
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw);
  return { x: car.x + s.x * cos + s.z * sin, y: car.y + RAIL_TOP + s.y - SEAT + s.z * car.climb, z: car.z - s.x * sin + s.z * cos };
}

/** Where somebody in one of the seats that show is. */
export const seatedOn = (line: LineId, i: number, seat: number, time: number) => LINES[line].seat(0, time, i, seat);

export class Riders {
  /** Who sits where, on each train and each ray. */
  private seats = Object.fromEntries(LINE_IDS.map((id) => [id, Array.from({ length: LINES[id].count }, () => Array<Character | null>(LINES[id].seats).fill(null))])) as Record<LineId, (Character | null)[][]>;

  constructor(private world: World, private r: Rng) {}

  /** Has this person come to a stop, with the next stretch of their way going from there to another one? */
  private departs(c: Character): { line: LineId; from: StopId; to: StopId } | null {
    const { stops } = this.world;
    for (const line of LINE_IDS) {
      const from = LINES[line].stops.find((s) => stops[s] === c.lastNode);
      if (!from) continue;
      // The way may turn a corner on the platform, so the first point that lies elsewhere counts.
      const next = c.route.find((p) => p.node !== c.lastNode)?.node, to = LINES[line].stops.find((s) => s !== from && stops[s] === next);
      // Two lines leave from the roost, so it may be the other one.
      if (to) return { line, from, to };
    }
    return null;
  }

  /** Moves someone who is at a station or on a train. False if they are neither, and should walk. */
  travel(c: Character, dt: number, time: number): boolean {
    if (!c.ride) {
      const trip = this.departs(c);
      if (!trip) return false;
      c.ride = { ...trip, phase: 'wait', stand: LINES[trip.line].waits(trip.from, this.r), train: 0, seat: -1, at: 0 };
      [c.baseX, c.baseZ, c.offX, c.offZ, c.aside] = [c.x, c.z, 0, 0, 0];
    }
    const ride = c.ride, line = LINES[ride.line];
    c.queues = false;
    c.pace = 1;
    if (ride.phase === 'wait') this.wait(c, ride, dt, time);
    // Whoever has furthest to go runs, and jumps on at the last moment, because nobody catches up with a train that has left.
    const { at, left } = line.now(time, ride.train), missed = ride.phase === 'board' && at !== ride.from, seat = ride.phase === 'board' ? line.seat(c.id, time, ride.train, ride.seat) : null;
    if (seat && (this.go(c, seat, dt, Math.hypot(seat.x - c.baseX, seat.z - c.baseZ) / Math.max(0.3, left - 0.6)) || missed)) {
      ride.phase = 'aboard';
      // They get off one after another.
      ride.at = time + (missed ? 0 : left) + line.ride(ride.from, ride.to) + 0.3 + this.r() * 5;
    }
    if (ride.phase === 'aboard') {
      if (time < ride.at) this.carry(c, ride, time);
      else {
        // Should they have missed their stop, for example in the arena, then this takes them straight to it.
        if (line.now(time, ride.train).at !== ride.to) this.putOff(c);
        else {
          this.leaveSeat(c);
          ride.phase = 'alight';
          ride.stand = line.getsOff(ride.to, c, this.r);
        }
      }
    }
    if (c.ride && ride.phase === 'alight' && this.go(c, ride.stand, dt)) this.arrive(c);
    [c.x, c.y, c.z] = [c.baseX, c.baseY, c.baseZ];
    return true;
  }

  private wait(c: Character, ride: Ride, dt: number, time: number) {
    if (!this.go(c, ride.stand, dt)) return;
    c.moving = false;
    // Everybody looks at the rails.
    const line = LINES[ride.line], south = ride.line !== 'rail' || HALTS[ride.from as RailStop].side < 0;
    c.heading = turnTo(c.heading, (c.id % 5) * 0.25 - 0.5 + (south ? 0 : Math.PI), dt * 5);
    const train = line.standsAt(ride.from, time);
    // The cameras have yet to come to whoever won a medal, so they let trains go without them.
    if (train === null || (!c.asleep && c.finds.some((f) => f.medal))) { ride.at = 0; return; }
    if (!ride.at) ride.at = time + this.r() * 5;
    const { left } = line.now(time, train);
    if (time < ride.at || left < line.needs) return;
    ride.phase = 'board';
    ride.train = train;
    ride.seat = this.seats[ride.line][train].indexOf(null);
    if (ride.seat >= 0) this.seats[ride.line][train][ride.seat] = c;
  }

  /** Hurries towards a point. True once they are there. */
  private go(c: Character, to: Vec3, dt: number, atLeast = 0): boolean {
    const dx = to.x - c.baseX, dz = to.z - c.baseZ, d = Math.hypot(dx, dz), step = Math.max(HURRY, atLeast) * dt;
    c.moving = d > step;
    if (d <= step) {
      [c.baseX, c.baseY, c.baseZ] = [to.x, to.y, to.z];
      return true;
    }
    c.baseX += (dx / d) * step;
    c.baseZ += (dz / d) * step;
    // Up or down the step at the last moment.
    c.baseY += (to.y - c.baseY) * Math.min(1, step / Math.min(d, Math.max(step, d - 0.6)));
    c.heading = turnTo(c.heading, Math.atan2(dx, dz), dt * 8);
    return false;
  }

  private carry(c: Character, ride: Ride, time: number) {
    const p = LINES[ride.line].seat(c.id, time, ride.train, ride.seat);
    [c.baseX, c.baseY, c.baseZ, c.heading, c.moving] = [p.x, p.y, p.z, p.yaw, false];
  }

  private arrive(c: Character) {
    const node = this.world.stops[c.ride!.to];
    c.lastNode = node;
    c.ride = null;
    // The part of their way up to this platform is behind them.
    const here = c.route.findIndex((p) => p.node === node);
    while (here >= 0 && c.route[0].node !== node) c.route.shift();
    while (c.route[0]?.node === node && c.route.length > 1) c.route.shift();
  }

  private leaveSeat(c: Character) {
    const seats = this.seats[c.ride!.line][c.ride!.train], i = c.ride!.seat;
    if (i >= 0 && seats[i] === c) seats[i] = null;
  }

  /** Ends the ride at the station it goes to, or where they stand if they never got on. Where they are seen stays the same. */
  putOff(c: Character) {
    const { ride } = c;
    if (!ride) return;
    this.leaveSeat(c);
    if (ride.phase === 'wait') { c.ride = null; return; }
    const { x, y, z } = this.world.nodes[this.world.stops[ride.to]];
    [c.baseX, c.baseY, c.baseZ, c.offX, c.offZ] = [x, y, z, 0, 0];
    this.arrive(c);
  }

  /** The station from which somebody on a train can go on, or null if they can start walking from where they are. */
  nextStop(c: Character): number | null {
    return c.ride && c.ride.phase !== 'wait' ? this.world.stops[c.ride.to] : null;
  }
}

/** What the place is called for whoever is on board. */
export const ON_TRAIN = 'On the train', ON_RAY = 'On a sky ray';

/** Out of sight, in a closed carriage or the howdah of a ray. */
export const isHidden = ({ ride }: Character) => ride?.phase === 'aboard' && ride.seat < 0;
