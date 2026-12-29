import { MODELS } from '../../models/catalogue';
import type { Vec3 } from '../../shared';
import type { GameHost, Player } from '../games/game';
import type { Character } from '../sim/character';
import { CROWN, onWay, STEPS } from '../sim/crown';
import { ASIDE, beside, cabinAt, nextCabin, RIDE, SPAN } from './line';

/**
 * Takes people up to an event at the Frozen Crown, and down again. They walk to the lower station, wait on the platform and get
 * into the next cabin. Eight stand where everybody can see them, and the others are further inside. Whoever is too far away to
 * catch it in time gets off at the top with the others, all the same.
 */

/** Someone's journey. */
export interface LiftRide {
  home: boolean;
  /** On foot to the platform, waiting there, in a cabin, or on foot from the platform. */
  phase: 'walk' | 'wait' | 'aboard' | 'off';
  cabin: number;
  /** One of the places by the railing, or -1 for somewhere inside. */
  seat: number;
  /** When they get into the cabin, and when they get off. */
  on: number;
  off: number;
}

/**
 * Seconds before the start: the last cabin that gets people there in time leaves, those who can't catch one begin to get off at the
 * top, and the last of them do.
 */
export const LIFT_TIMING = { leaves: 46, there: 32, last: 25 };
/** How fast people walk to the station, as a multiple of their usual speed, and how fast they run at the top in metres per second. */
const HASTE = 1.7, RUN = 5.8;
/** Seconds that it takes to step into a cabin that is going past, or out of it. */
const STEPS_IN = 1.2;
const SEATS = MODELS.cable_cabin.anchors.seat;
export const ON_LIFT = 'In the cable car';

/** Where people walk at the upper station and beside the lake, on their right going up. */
const up = (random: () => number): Vec3[] => {
  const side = (random() - 0.5) * 2;
  return [beside(SPAN + 5.2, 5.4 + side * 0.8), onWay(94.5, -2.2 + side * 2.4, CROWN.terrace + 0.05), onWay(STEPS.top + 0.2, side * 5.2, CROWN.terrace + 0.05), onWay(STEPS.foot - 0.4, side * 5.6)];
};
const down = (random: () => number): Vec3[] => {
  const side = (random() - 0.5) * 2;
  return [onWay(STEPS.foot - 0.4, side * 5.6), onWay(STEPS.top + 0.2, side * 5.2, CROWN.terrace + 0.05), onWay(94.5, 2.2 + side * 2.4, CROWN.terrace + 0.05), beside(SPAN + 5.2, -5.4 + side * 0.8)];
};

export class Lift {
  /** When the event starts that people go up for. */
  private start = 0;
  /** Who stands where in the cabins that are on their way, by the moment that people got in. */
  private seats = new Map<string, (Player | null)[]>();

  constructor(private host: Pick<GameHost, 'time' | 'random' | 'send' | 'stride' | 'put' | 'wayTo' | 'world'>) {}

  open(start: number) {
    this.start = start;
    this.seats.clear();
  }

  private get station() { return this.host.world.spots.cablecar[0].node; }

  /** When those who couldn't catch it get off at the top. */
  get there() { return this.start - LIFT_TIMING.there; }
  /** Whether somebody who steps off now can still be at their place in time. */
  get inTime() { return this.host.time < this.start - LIFT_TIMING.last; }

  canCatch(c: Character) { return this.host.wayTo(c, this.station) / (c.walkSpeed * HASTE) < this.start - LIFT_TIMING.leaves - 4 - this.host.time; }

  private begin(p: Player, home: boolean, phase: LiftRide['phase']) {
    p.lift = { home, phase, cabin: 0, seat: -1, on: Infinity, off: Infinity };
    p.pose = 'stand';
    p.speed = 0;
  }

  /** Somewhere on the platform, clear of the cabins. */
  private platform(home: boolean): Vec3 {
    const { random } = this.host, t = random() * 7.4 - 3.2, out = ASIDE + 1.9 + random() * 2.3;
    return home ? beside(SPAN - t, -out) : beside(t, out);
  }

  /** Sends somebody to the lower station on foot. */
  walk(p: Player) {
    this.begin(p, false, 'walk');
    p.doing = 'on the way to the cable car';
    this.host.send(p, this.station, [beside(-6.4, 5.4), this.platform(false)], HASTE);
  }

  /** Has somebody get off at the top in a moment. */
  stepOff(p: Player, after: number) {
    this.begin(p, false, 'aboard');
    p.lift!.off = this.host.time + after;
    this.hide(p);
  }

  /** The event is over, and somebody runs for the next cabin down. */
  home(p: Player) {
    this.begin(p, true, 'walk');
    p.doing = 'on the way back to the cable car';
    p.place = '';
    p.visible = true;
    this.host.send(p, null, [...down(this.host.random), this.platform(true)], (RUN / p.c.walkSpeed) * (0.8 + this.host.random() * 0.3));
  }

  /** Puts somebody down in front of the lower station, wherever they are. */
  bring(p: Player) {
    const { x, y, z } = beside(-7 - this.host.random() * 2, (this.host.random() - 0.5) * 8);
    this.host.put(p, x, y, z);
    p.lift = null;
  }

  private hide(p: Player) {
    Object.assign(p, { visible: false, speed: 0, inTown: false, place: ON_LIFT, pose: 'stand', doing: 'in the cable car to the Frozen Crown' });
    this.host.put(p, ...xyz(beside(SPAN - 2, ASIDE)));
  }

  /** Takes a place in the next cabin that passes. */
  private book(p: Player) {
    const l = p.lift!, way = l.home ? 'down' : 'up', { cabin, at } = nextCabin(way, this.host.time + STEPS_IN + 0.1);
    l.phase = 'wait';
    [l.cabin, l.on, l.off] = [cabin, at, at + RIDE[way]];
    const key = `${way}${at.toFixed(1)}`;
    if (!this.seats.has(key)) {
      if (this.seats.size > 60) this.seats.delete(this.seats.keys().next().value!);
      this.seats.set(key, SEATS.map(() => null));
    }
    const row = this.seats.get(key)!;
    l.seat = row.indexOf(null);
    if (l.seat >= 0) row[l.seat] = p;
  }

  /** Where somebody stands in their cabin. */
  private inside(l: LiftRide): Vec3 & { yaw: number } {
    const at = cabinAt(l.cabin, this.host.time), s = l.seat < 0 ? { x: 0, z: 0 } : SEATS[l.seat], sin = Math.sin(at.yaw), cos = Math.cos(at.yaw);
    // They look out over the railing.
    return { x: at.x + s.x * cos + s.z * sin, y: at.y, z: at.z - s.x * sin + s.z * cos, yaw: at.yaw + Math.atan2(s.x, s.z) };
  }

  /** Moves somebody on along their journey. True once it is over: they are at their place for the event, or back in town. */
  step(p: Player, dt: number): boolean {
    const l = p.lift!, { host } = this, { time } = host, { c } = p;
    switch (l.phase) {
      case 'walk': {
        const there = host.stride(p, dt);
        p.pose = p.speed > 2.8 ? 'run' : p.speed > 0 ? 'walk' : 'stand';
        if (there) {
          p.speed = 0;
          p.doing = 'waiting for the next cabin';
          this.book(p);
        } else if (!l.home && time > this.start - LIFT_TIMING.leaves + 6) this.stepOff(p, Math.max(0, this.there - time) + host.random() * 5);
        return false;
      }
      case 'wait': {
        const left = l.on - time;
        if (left > STEPS_IN) { p.pose = 'stand'; return false; }
        const to = this.inside(l), k = Math.min(1, dt / Math.max(dt, left));
        p.pose = 'walk';
        p.speed = 2;
        p.inTown = false;
        host.put(p, c.x + (to.x - c.x) * k, c.y + (to.y - c.y) * k, c.z + (to.z - c.z) * k, Math.atan2(to.x - c.x, to.z - c.z));
        if (left > dt) return false;
        l.phase = 'aboard';
        Object.assign(p, { speed: 0, place: ON_LIFT, visible: l.seat >= 0, doing: l.home ? 'in the cable car back to town' : 'in the cable car to the Frozen Crown' });
        return false;
      }
      case 'aboard': {
        if (time < l.off) {
          if (l.on === Infinity) return false;
          const { x, y, z, yaw } = this.inside(l);
          p.pose = Math.sin(time * 0.6 + c.id * 2.4) > 0.8 ? 'cheer' : 'stand';
          host.put(p, x, y, z, yaw);
          return false;
        }
        const t = 1 + host.random() * 3.4, out = ASIDE + 1.9 + host.random() * 1.6;
        const step = l.home ? beside(t, -out) : beside(SPAN - t, out);
        if (l.seat < 0) host.put(p, ...xyz(l.home ? beside(2.2, -ASIDE - 1.4) : beside(SPAN - 2.2, ASIDE + 1.4)));
        Object.assign(p, { visible: true, inTown: true, place: '', doing: l.home ? 'back in town' : 'on the way to the ice' });
        l.phase = 'off';
        if (l.home) host.send(p, null, [step, beside(-6.8, -4.6 - host.random() * 1.6)], 1.3);
        else host.send(p, null, [step, ...up(host.random), p.meet], (RUN / c.walkSpeed) * (0.92 + host.random() * 0.16));
        return false;
      }
      case 'off': {
        // Whoever got stuck in the crowd makes up for it on the ice.
        if (!l.home) c.hurry = Math.max(c.hurry, Math.min(10, (1.25 * Math.hypot(p.meet.x - c.x, p.meet.z - c.z)) / Math.max(1, this.start - 3 - time)) / c.walkSpeed);
        const there = host.stride(p, dt);
        p.pose = p.speed > 2.8 ? 'run' : p.speed > 0 ? 'walk' : 'stand';
        if (!there) return false;
        p.speed = 0;
        if (!l.home) c.heading = p.meet.heading;
        return true;
      }
    }
  }
}

const xyz = ({ x, y, z }: Vec3): [number, number, number] => [x, y, z];
