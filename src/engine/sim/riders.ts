import { MODELS } from '../../models/catalogue';
import type { Vec3 } from '../../shared';
import type { Character } from './character';
import { between, type Rng } from './rng';
import { carAt, OPEN_CARS, RIDE, TRAIN_CARS, trainAt, trainIn, TRAINS, type StopId } from './transit';
import { turnTo } from './turn';
import { SEAT, WAITING, type World } from './world';

/** Taking the train: people wait on the platform, get on, and are carried along with it to the other station. */

export interface Ride {
  from: StopId;
  to: StopId;
  /** Walking to their place on the platform or waiting there, getting on, on board, or getting off. */
  phase: 'wait' | 'board' | 'aboard' | 'alight';
  /** Where they wait. */
  stand: Vec3;
  train: number;
  /** A seat in an open carriage, or -1 for somewhere inside a closed one. */
  seat: number;
  /** When they do the next thing: get on, or get off. */
  at: number;
}

/** Height of the rails' top, on which the wheels stand. */
export const RAIL_TOP = 0.2;
const SEATS = OPEN_CARS.flatMap((car) => MODELS.train_open_carriage.anchors.seat.map((s) => ({ car, ...s })));
const CLOSED = Array.from({ length: TRAIN_CARS - 1 }, (_, i) => i + 1).filter((car) => !OPEN_CARS.includes(car));
/** How fast people hurry on and off. */
const HURRY = 2.8;

/** Where somebody in one of the seats of an open carriage is. */
export const seatedOnTrain = (train: number, seat: number, time: number) => onTrain(train, SEATS[seat], time);

function onTrain(train: number, s: Vec3 & { car: number }, time: number): Vec3 & { yaw: number } {
  const car = carAt(trainAt(time, train).s, s.car), sin = Math.sin(car.yaw), cos = Math.cos(car.yaw);
  return { x: car.x + s.x * cos + s.z * sin, y: car.y + RAIL_TOP + s.y - SEAT + s.z * car.climb, z: car.z - s.x * sin + s.z * cos, yaw: car.yaw };
}

const inside = (c: Character) => ({ car: CLOSED[c.id % CLOSED.length], x: 0, y: 0.96 + SEAT, z: (c.id % 7) - 3 });

export class Riders {
  /** Who sits where, on each train. */
  private seats: (Character | null)[][] = Array.from({ length: TRAINS }, () => SEATS.map(() => null));

  constructor(private world: World, private r: Rng) {}

  /** Has this person come to a station, with the next stretch of their way going by train? */
  private departs(c: Character): { from: StopId; to: StopId } | null {
    const { town, mountain } = this.world.stops;
    // The way may turn a corner on the platform, so the first point that lies elsewhere counts.
    const next = c.route.find((p) => p.node !== c.lastNode)?.node;
    if (c.lastNode === town && next === mountain) return { from: 'town', to: 'mountain' };
    if (c.lastNode === mountain && next === town) return { from: 'mountain', to: 'town' };
    return null;
  }

  /** Moves someone who is at a station or on a train. False if they are neither, and should walk. */
  travel(c: Character, dt: number, time: number): boolean {
    if (!c.ride) {
      const trip = this.departs(c);
      if (!trip) return false;
      const p = WAITING[trip.from];
      // Three rows, clear of the bench and the edge.
      const stand = { x: between(this.r, p.x0 + 0.8, p.x1 - 0.8), y: p.y, z: p.z0 + 1.85 + Math.floor(this.r() * 3) * 0.55 };
      c.ride = { ...trip, phase: 'wait', stand, train: 0, seat: -1, at: 0 };
      [c.baseX, c.baseZ, c.offX, c.offZ, c.aside] = [c.x, c.z, 0, 0, 0];
    }
    const ride = c.ride;
    c.queues = false;
    c.pace = 1;
    if (ride.phase === 'wait') this.wait(c, ride, dt, time);
    if (ride.phase === 'board' && this.go(c, this.placeOn(c, ride, time), dt)) {
      ride.phase = 'aboard';
      // They get off one after another.
      ride.at = time + trainAt(time, ride.train).left + RIDE[ride.to] + 0.3 + this.r() * 5;
    }
    if (ride.phase === 'aboard') {
      if (time < ride.at) this.carry(c, ride, time);
      else {
        // Should they have missed their stop, for example in the arena, then this takes them straight to it.
        if (trainAt(time, ride.train).at !== ride.to) this.putOff(c);
        else {
          const p = WAITING[ride.to];
          this.leaveSeat(c);
          ride.phase = 'alight';
          ride.stand = { x: Math.max(p.x0 + 0.7, Math.min(p.x1 - 0.7, c.baseX + between(this.r, -1, 1))), y: p.y, z: p.z1 - 0.9 };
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
    c.heading = turnTo(c.heading, (c.id % 5) * 0.25 - 0.5, dt * 5);
    const train = trainIn(ride.from, time);
    // The cameras have yet to come to whoever won a medal, so they let trains go without them.
    if (train === null || (!c.asleep && c.finds.some((f) => f.medal))) { ride.at = 0; return; }
    if (!ride.at) ride.at = time + this.r() * 5;
    const { left } = trainAt(time, train);
    if (time < ride.at || left < 6) return;
    ride.phase = 'board';
    ride.train = train;
    ride.seat = this.seats[train].indexOf(null);
    if (ride.seat >= 0) this.seats[train][ride.seat] = c;
  }

  /** Hurries towards a point. True once they are there. */
  private go(c: Character, to: Vec3, dt: number): boolean {
    const dx = to.x - c.baseX, dz = to.z - c.baseZ, d = Math.hypot(dx, dz), step = HURRY * dt;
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

  private placeOn(c: Character, ride: Ride, time: number): Vec3 & { yaw: number } {
    return onTrain(ride.train, ride.seat < 0 ? inside(c) : SEATS[ride.seat], time);
  }

  private carry(c: Character, ride: Ride, time: number) {
    const p = this.placeOn(c, ride, time);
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
    const seats = this.seats[c.ride!.train], i = c.ride!.seat;
    if (i >= 0 && seats[i] === c) seats[i] = null;
  }

  /** Ends the ride at the station it goes to, or where they stand if they never got on. Where they are seen stays the same. */
  putOff(c: Character) {
    const { ride } = c;
    if (!ride) return;
    this.leaveSeat(c);
    if (ride.phase === 'wait') { c.ride = null; return; }
    const { x, y, z } = WAITING[ride.to] && this.world.nodes[this.world.stops[ride.to]];
    [c.baseX, c.baseY, c.baseZ, c.offX, c.offZ] = [x, y, z, 0, 0];
    this.arrive(c);
  }

  /** The station from which somebody on a train can go on, or null if they can start walking from where they are. */
  nextStop(c: Character): number | null {
    return c.ride && c.ride.phase !== 'wait' ? this.world.stops[c.ride.to] : null;
  }
}

/** What the place is called for whoever is on board. */
export const ON_TRAIN = 'On the train';

/** Out of sight, in a closed carriage. */
export const isHidden = ({ ride }: Character) => ride?.phase === 'aboard' && ride.seat < 0;
