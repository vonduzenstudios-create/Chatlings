import { MODELS } from '../../models/catalogue';
import type { Vec3 } from '../../shared';
import type { GameHost, Player } from '../games/game';
import type { Character } from '../sim/character';
import { byHill, HILL, hillHeight, LANDING } from '../sim/cheeseHill';
import { CROWN, onWay, STEPS } from '../sim/crown';
import { groundHeight } from '../sim/land';
import { ASIDE, LINES, type CableLine, type LineId } from './line';

/**
 * Takes people up to an event on a mountain, and down again if it ends up there. They walk to the lower station, wait on the platform and get
 * into the next cabin. Eight stand where everybody can see them, and the others are further inside. Whoever is too far away to
 * catch it in time gets off at the top with the others, all the same.
 */

/** Someone's journey. */
export interface LiftRide {
  line: LineId;
  home: boolean;
  /** On foot to the platform, waiting there, in a cabin, or on foot from the platform. */
  phase: 'walk' | 'wait' | 'aboard' | 'off';
  cabin: number;
  /** One of the places by the railing, or -1 for somewhere inside. */
  seat: number;
  /** When they get into the cabin, and when they get off. */
  on: number;
  off: number;
  /** Too late for all of that: they come out of the door at the top. */
  late?: true;
}

/** Seconds before the start: those who can't catch a cabin in time begin to get off at the top, and the last of them do. */
export const LIFT_TIMING = { there: 32, last: 25 };
/** Seconds before the start that the last cabin leaves which gets people there in time. */
export const lastCabin = (id: LineId) => LIFT_TIMING.there + LINES[id].ride.up;
/** How fast people walk to the station, as a multiple of their usual speed, and how fast they run at the top in metres per second. */
const HASTE = 1.7, RUN = 5.8;
/** Seconds that it takes to step into a cabin that is going past, or out of it. */
const STEPS_IN = 1.2;
const SEATS = MODELS.cable_cabin.anchors.seat;
export const ON_LIFT = 'In the cable car';

/** What is different about each line: what it is called on screen, and where people walk at the top, on their right going up. */
interface Route {
  /** Where people stand and wait for it, in the list of spots. */
  from: 'cablecar' | 'cheeselift';
  to: string;
  off: string;
  up(random: () => number): Vec3[];
  /** The way back to the upper station. Without it, people go home on foot from wherever the event leaves them. */
  down?(random: () => number): Vec3[];
  /** A door that those who are later than the last cabin come running out of. Without it, they come down from the sky. */
  door?: Vec3;
}
const aside = (random: () => number) => (random() - 0.5) * 2;
export const ROUTES: Record<LineId, Route> = {
  crown: {
    from: 'cablecar', to: 'the Frozen Crown', off: 'on the way to the ice',
    up(random) {
      const side = aside(random);
      return [LINES.crown.beside(LINES.crown.span + 5.2, 5.4 + side * 0.8), onWay(94.5, -2.2 + side * 2.4, CROWN.terrace + 0.05), onWay(STEPS.top + 0.2, side * 5.2, CROWN.terrace + 0.05), onWay(STEPS.foot - 0.4, side * 5.6)];
    },
    down(random) {
      const side = aside(random);
      return [onWay(STEPS.foot - 0.4, side * 5.6), onWay(STEPS.top + 0.2, side * 5.2, CROWN.terrace + 0.05), onWay(94.5, 2.2 + side * 2.4, CROWN.terrace + 0.05), LINES.crown.beside(LINES.crown.span + 5.2, -5.4 + side * 0.8)];
    },
  },
  cheese: {
    from: 'cheeselift', to: HILL.name, off: 'on the way to the castle gate',
    // Between the keep and the tower, into the castle yard.
    up(random) {
      const side = aside(random), yard = (s: number, u: number) => { const p = byHill(s, u); return { ...p, y: groundHeight(p.x, p.z) + 0.05 }; };
      return [LINES.cheese.beside(LINES.cheese.span + 5.2, 4.6 + side * 1.2), yard(-42.5 + side * 1.6, -15.5), yard(-34 + side * 1.4, -10.6 - side)];
    },
    // Back up the grass, through the castle gate and between the tower and the keep.
    down(random) {
      const side = aside(random), on = (s: number, u: number) => { const p = byHill(s, u); return { x: p.x, y: hillHeight(s, u), z: p.z }; }, yard = (s: number, u: number) => { const p = byHill(s, u); return { ...p, y: groundHeight(p.x, p.z) + 0.05 }; };
      return [...Array.from({ length: 27 }, (_, i) => on(HILL.finish - 4 - i * 6.6, side * 5)), on(-6, side * 3), yard(-14, side * 2), yard(-28, -6 - side), yard(-34 + side * 1.4, -10.6 - side), yard(-42.5 + side * 1.6, -15.5), LINES.cheese.beside(LINES.cheese.span + 5.2, -4.6 - side * 1.2)];
    },
    door: { ...byHill(-34.4, 0), y: LANDING.y + 0.05 },
  },
};

/** Where somebody stands in a cabin. For seat -1 that is in the middle of it. */
export function standsInCabin(line: LineId, cabin: number, seat: number, time: number): Vec3 & { yaw: number } {
  const at = LINES[line].cabinAt(cabin, time), s = seat < 0 ? { x: 0, z: 0 } : SEATS[seat], sin = Math.sin(at.yaw), cos = Math.cos(at.yaw);
  // They look out over the railing.
  return { x: at.x + s.x * cos + s.z * sin, y: at.y, z: at.z - s.x * sin + s.z * cos, yaw: at.yaw + Math.atan2(s.x, s.z) };
}

export class Lift {
  /** When the event starts that people go up for. */
  private start = 0;
  /** The line that takes them there. */
  private id: LineId = 'crown';
  private line: CableLine = LINES.crown;
  private route: Route = ROUTES.crown;
  /** Who stands where in the cabins that are on their way, by the moment that people got in. */
  private seats = new Map<string, (Player | null)[]>();

  constructor(private host: Pick<GameHost, 'time' | 'random' | 'send' | 'stride' | 'put' | 'wayTo' | 'world'>) {}

  open(id: LineId, start: number) {
    [this.id, this.line, this.route] = [id, LINES[id], ROUTES[id]];
    this.start = start;
    this.seats.clear();
  }

  private get station() { return this.host.world.spots[this.route.from][0].node; }

  /** When those who couldn't catch it get off at the top. */
  get there() { return this.start - LIFT_TIMING.there; }
  /** Whether somebody who steps off now can still be at their place in time. */
  get inTime() { return this.host.time < this.start - LIFT_TIMING.last; }

  /** Whether people come back down with it. */
  get takesHome() { return !!this.route.down; }
  get hasDoor() { return !!this.route.door; }

  canCatch(c: Character) { return this.host.wayTo(c, this.station) / (c.walkSpeed * HASTE) < this.start - lastCabin(this.id) - 4 - this.host.time; }

  private begin(p: Player, home: boolean, phase: LiftRide['phase']) {
    p.lift = { line: this.id, home, phase, cabin: 0, seat: -1, on: Infinity, off: Infinity };
    p.pose = 'stand';
    p.speed = 0;
  }

  /** Somewhere on the platform, clear of the cabins. */
  private platform(home: boolean): Vec3 {
    const { random } = this.host, { line } = this, t = random() * 7.4 - 3.2, out = ASIDE + 1.9 + random() * 2.3;
    return home ? line.beside(line.span - t, -out) : line.beside(t, out);
  }

  /** Sends somebody to the lower station on foot. */
  walk(p: Player) {
    this.begin(p, false, 'walk');
    p.doing = 'on the way to the cable car';
    this.host.send(p, this.station, [this.line.beside(-6.4, 5.4), this.platform(false)], HASTE);
  }

  /** Has somebody get off at the top in a moment. */
  stepOff(p: Player, after: number) {
    this.begin(p, false, 'aboard');
    p.lift!.off = this.host.time + after;
    this.hide(p);
  }

  /** For those who come after the last cabin. */
  comeOut(p: Player, after: number) {
    this.stepOff(p, after);
    p.lift!.late = true;
  }

  /** The event is over, and somebody runs for the next cabin down. */
  home(p: Player) {
    this.begin(p, true, 'walk');
    p.doing = 'on the way back to the cable car';
    p.place = '';
    p.visible = true;
    this.host.send(p, null, [...this.route.down!(this.host.random), this.platform(true)], (RUN / p.c.walkSpeed) * (0.8 + this.host.random() * 0.3));
  }

  /** Puts somebody down in front of the lower station, wherever they are. */
  bring(p: Player) {
    const { x, y, z } = this.line.beside(-7 - this.host.random() * 2, (this.host.random() - 0.5) * 8);
    this.host.put(p, x, y, z);
    p.lift = null;
  }

  private hide(p: Player) {
    Object.assign(p, { visible: false, speed: 0, inTown: false, place: ON_LIFT, pose: 'stand', doing: `in the cable car to ${this.route.to}` });
    this.host.put(p, ...xyz(this.line.beside(this.line.span - 2, ASIDE)));
  }

  /** Takes a place in the next cabin that passes. */
  private book(p: Player) {
    const l = p.lift!, way = l.home ? 'down' : 'up', { cabin, at } = this.line.nextCabin(way, this.host.time + STEPS_IN + 0.1);
    l.phase = 'wait';
    [l.cabin, l.on, l.off] = [cabin, at, at + this.line.ride[way]];
    const key = `${way}${at.toFixed(1)}`;
    if (!this.seats.has(key)) {
      if (this.seats.size > 60) this.seats.delete(this.seats.keys().next().value!);
      this.seats.set(key, SEATS.map(() => null));
    }
    const row = this.seats.get(key)!;
    l.seat = row.indexOf(null);
    if (l.seat >= 0) row[l.seat] = p;
  }

  private inside(l: LiftRide) { return standsInCabin(l.line, l.cabin, l.seat, this.host.time); }

  /** Moves somebody on along their journey. True once it is over: they are at their place for the event, or back in town. */
  step(p: Player, dt: number): boolean {
    const l = p.lift!, { host, line, route } = this, { time } = host, { c } = p;
    switch (l.phase) {
      case 'walk': {
        const there = host.stride(p, dt);
        p.pose = p.speed > 2.8 ? 'run' : p.speed > 0 ? 'walk' : 'stand';
        if (there) {
          p.speed = 0;
          p.doing = 'waiting for the next cabin';
          this.book(p);
        } else if (!l.home && time > this.start - lastCabin(this.id) + 6) this.stepOff(p, Math.max(0, this.there - time) + host.random() * 5);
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
        Object.assign(p, { speed: 0, place: ON_LIFT, visible: l.seat >= 0, doing: l.home ? 'in the cable car back to town' : `in the cable car to ${this.route.to}` });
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
        if (l.late) {
          host.put(p, ...xyz(route.door!));
          Object.assign(p, { visible: true, place: '', doing: route.off });
          l.phase = 'off';
          host.send(p, null, [p.meet], (RUN / c.walkSpeed) * (0.95 + host.random() * 0.4));
          return false;
        }
        const t = 1 + host.random() * 3.4, out = ASIDE + 1.9 + host.random() * 1.6;
        const step = l.home ? line.beside(t, -out) : line.beside(line.span - t, out);
        if (l.seat < 0) host.put(p, ...xyz(l.home ? line.beside(2.2, -ASIDE - 1.4) : line.beside(line.span - 2.2, ASIDE + 1.4)));
        Object.assign(p, { visible: true, inTown: true, place: '', doing: l.home ? 'back in town' : route.off });
        l.phase = 'off';
        if (l.home) host.send(p, null, [step, line.beside(-6.8, -4.6 - host.random() * 1.6)], 1.3);
        else host.send(p, null, [step, ...route.up(host.random), p.meet], (RUN / c.walkSpeed) * (0.92 + host.random() * 0.16));
        return false;
      }
      case 'off': {
        // Whoever got stuck in the crowd makes up for it now.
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
