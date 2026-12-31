import { MODELS } from '../../models/catalogue';
import type { Vec3 } from '../../shared';
import type { GameHost, GameRules, Player } from '../games/game';
import type { Character } from '../sim/character';
import { SEAT } from '../sim/world';
import { BUS_STOPS, FLEET, type BusStopId } from './roads';
import { busAt, openSide, planReturn, planTrip, type BusPlace, type Trip } from './trips';

/**
 * Takes people to an event out of town with the express, and home again. They walk to its station and get on, the first ones upstairs
 * where everybody can see them. Whoever is too late or too far away for that sits inside, out of sight, and gets off with the
 * others. However many come, there is always room for one more.
 */

/** Someone's journey. */
export interface BusRide {
  home: boolean;
  /** On foot to the door, on board, or on foot from the door to where they are going. */
  phase: 'walk' | 'aboard' | 'off';
  bus: number;
  /** One of the seats upstairs, or -1 for somewhere inside. */
  seat: number;
  /** When they get off. Infinity until they are there. */
  at: number;
}

/** Everybody is out this many seconds before the start, at the latest, and running to their place. */
export const BUS_TIMING = { early: 26, alights: 5, waits: 18 };
/** At So Long Canyon half of them have to go round by the arch. */
const FAR_WALK: Partial<Record<BusStopId, { early: number; waits: number }>> = {
  canyon: { early: 62, waits: 36 }, crown: { early: 52, waits: 36 }, green: { early: 34, waits: 20 }, deepend: { early: 39, waits: 24 }, cheese: { early: 32, waits: 40 }, cookoff: { early: 33, waits: 22 }, splatter: { early: 34, waits: 22 },
};
export const timingOf = (stop: BusStopId) => ({ ...BUS_TIMING, ...FAR_WALK[stop] });
/** How fast people walk to the station, as a multiple of their usual speed, and how fast they run from the bus in metres per second. */
const HASTE = 1.7, RUN = 5.2;
/** Whoever is short of time sprints, but no faster than this. */
const SPRINT = 7.6;
const SEATS = MODELS.express_car.anchors.seat;
const DOOR = MODELS.express_car.anchors.door[0];
export const ON_BUS = 'On the express';

/** A point on a bus, in the world. */
export function onBus(b: BusPlace, p: Vec3): Vec3 {
  const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  return { x: b.x + p.x * cos + p.z * sin, y: b.y + p.y + p.z * b.climb, z: b.z - p.x * sin + p.z * cos };
}

/** Where somebody upstairs is, or for seat -1 somebody inside. */
export function seatedOnBus(trip: Trip | null, bus: number, seat: number, time: number): Vec3 & { yaw: number } {
  const at = busAt(trip, bus, time), s = seat < 0 ? { x: 0, y: 1, z: 0 } : SEATS[seat];
  return { ...onBus(at, { x: s.x, y: s.y - SEAT, z: s.z }), yaw: at.yaw };
}

export class Buses {
  trip: Trip | null = null;
  /** Who sits where upstairs, on each bus. */
  private seats: (Player | null)[][] = [];
  private booked = 0;
  private aboard: number[] = [];
  private spread = 0;
  private start = 0;
  private inside: NonNullable<GameRules['way']> = () => [];

  constructor(private host: Pick<GameHost, 'time' | 'random' | 'send' | 'stride' | 'put' | 'wayTo' | 'world'>) {}

  /** Buses that get people to this stop in time for an event that starts at `start`. */
  open(stop: BusStopId, start: number, inside: GameRules['way'] = () => []) {
    this.inside = inside;
    this.start = start;
    this.trip = planTrip(stop, start - timingOf(stop).early);
    this.seats = Array.from({ length: FLEET }, () => SEATS.map(() => null));
    this.aboard = Array.from({ length: FLEET }, () => 0);
    this.booked = 0;
  }

  close() { this.trip = null; }

  private get name() { return BUS_STOPS[this.trip!.stop].name; }
  private get station() { return this.host.world.spots.busstation[0].node; }

  /** Can they walk to the bus before it leaves? */
  canCatch(c: Character) {
    return this.host.time < this.trip!.off - 3 && this.host.wayTo(c, this.station) / (c.walkSpeed * HASTE) < this.trip!.off - this.host.time - 3;
  }

  /** The first bus fills up first, so that a handful of people don't end up spread over three. */
  private book(): number {
    const i = this.booked++, bus = i < SEATS.length * FLEET ? Math.floor(i / SEATS.length) : i % FLEET;
    this.trip!.buses = Math.max(this.trip!.buses, bus + 1);
    return bus;
  }

  private doorOf(bus: number): Vec3 { const { time } = this.host; return onBus(busAt(this.trip, bus, time), { ...DOOR, x: DOOR.x * openSide(this.trip, time) }); }

  private begin(p: Player, home: boolean, bus: number, phase: BusRide['phase']) {
    p.bus = { home, phase, bus, seat: -1, at: Infinity };
    p.pose = 'stand';
    p.speed = 0;
  }

  /** Sends somebody to the station on foot. */
  walk(p: Player) {
    this.begin(p, false, this.book(), 'walk');
    p.doing = `on the way to the express to ${this.name}`;
    this.host.send(p, this.station, [this.doorOf(p.bus!.bus)], HASTE);
  }

  /** Has somebody step off the last bus, which is there already or on its way. */
  stepOff(p: Player, after: number) {
    const { trip } = this;
    this.begin(p, false, trip!.buses - 1, 'aboard');
    this.board(p, false);
    if (this.host.time >= trip!.there) p.bus!.at = this.host.time + after;
  }

  /** The event is over: the buses leave as soon as people have had the time to get to them. */
  leave() { if (this.trip!.leaves === null) planReturn(this.trip!, this.host.time + timingOf(this.trip!.stop).waits); }

  home(p: Player) {
    const { trip } = this;
    this.begin(p, true, this.spread++ % trip!.buses, 'walk');
    p.doing = 'running for the train home';
    p.place = '';
    p.visible = true;
    if (this.host.time < trip!.there) this.board(p, false);
    else this.run(p, [...[...BUS_STOPS[trip!.stop].way, ...this.past(p.c.x, p.c.z)].reverse(), this.doorOf(p.bus!.bus)], trip!.leaves! - this.host.time);
  }

  /** Runs there, as fast as it takes to be there in so many seconds. */
  private run(p: Player, way: Vec3[], within: number) {
    let long = 0, at: { x: number; z: number } = p.c;
    for (const to of way) { long += Math.hypot(to.x - at.x, to.z - at.z); at = to; }
    const pace = RUN * (0.92 + this.host.random() * 0.16);
    this.host.send(p, null, way, Math.min(SPRINT, Math.max(pace, long / Math.max(1, within - 1.5))) / p.c.walkSpeed);
  }

  private past(x: number, z: number): Vec3[] { return this.inside(x, z).map((at) => ({ y: 0, ...at })); }

  private board(p: Player, upstairs: boolean) {
    const b = p.bus!, row = this.seats[b.bus];
    b.phase = 'aboard';
    b.seat = upstairs ? row.indexOf(null) : -1;
    if (b.seat >= 0) row[b.seat] = p;
    this.aboard[b.bus]++;
    p.speed = 0;
    p.inTown = false;
    p.visible = b.seat >= 0;
    p.pose = 'sit';
    p.place = ON_BUS;
    p.doing = b.home ? 'on the express back to town' : `on the express to ${this.name}`;
    this.carry(p);
  }

  private carry(p: Player) {
    const { x, y, z, yaw } = seatedOnBus(this.trip, p.bus!.bus, p.bus!.seat, this.host.time);
    this.host.put(p, x, y, z, yaw);
  }

  /** Moves somebody on along their journey. True once it is over: they are at their place for the event, or back in town. */
  step(p: Player, dt: number): boolean {
    const b = p.bus!, { host } = this, trip = this.trip!, { time } = host;
    const leaves = b.home ? trip.leaves! : trip.off, arrives = b.home ? trip.back! : trip.there;
    switch (b.phase) {
      case 'walk': {
        const there = host.stride(p, dt);
        p.pose = p.speed > 2.8 ? 'run' : p.speed > 0 ? 'walk' : 'stand';
        if (there) this.board(p, true);
        // Everybody who isn't quite there yet when it leaves has jumped on just in time.
        else if (time >= leaves) this.board(p, false);
        return false;
      }
      case 'aboard': {
        if (time >= arrives && b.at === Infinity) b.at = arrives + 0.7 + host.random() * Math.min(BUS_TIMING.alights, 1 + this.aboard[b.bus] * 0.3);
        if (time < b.at) { this.carry(p); return false; }
        const row = this.seats[b.bus], door = this.doorOf(b.bus), out = { x: door.x + (host.random() - 0.5), y: door.y, z: door.z };
        if (row[b.seat] === p) row[b.seat] = null;
        this.aboard[b.bus]--;
        Object.assign(p, { visible: true, inTown: true, pose: 'run', place: '', doing: b.home ? 'back in town' : 'fresh off the train' });
        host.put(p, out.x, out.y, out.z, busAt(trip, b.bus, time).yaw - (openSide(trip, time) * Math.PI) / 2);
        b.phase = 'off';
        if (b.home) return true;
        const { x, y, z } = p.meet, way = BUS_STOPS[trip.stop].way.map((w) => ({ ...w, x: w.x + (host.random() - 0.5) * 3 }));
        this.run(p, [...way, ...this.past(x, z), { x, y, z }], this.start - time);
        return false;
      }
      case 'off': {
        const there = host.stride(p, dt);
        p.pose = p.speed > 2.8 ? 'run' : p.speed > 0 ? 'walk' : 'stand';
        if (!there) return false;
        p.speed = 0;
        p.c.heading = p.meet.heading;
        return true;
      }
    }
  }
}
