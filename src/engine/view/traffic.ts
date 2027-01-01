import type { Passer } from '../camera/passing';
import { isFistPose } from '../fight/moves';
import type { Field } from '../../shared';
import type { BrawlStatus, Person, Pose } from '../feed';
import { busesAt, type BusPlace, type Trip } from '../coach/trips';
import { FLEET, PITCH } from '../coach/roads';
import { RAIL_TOP } from '../sim/riders';
import { carAt, OPEN_CARS, TRAIN_CARS, trainAt, TRAINS } from '../sim/transit';
import { STREETS, type Corner } from '../sim/streets';
import { RAY_LINES, rayAt, type RayLine, rayPlace, raysOn } from '../wilds/rays';
import { throughArch } from '../bridges/plan';
import { SEA_LEVEL } from './terrain';
import { afloat } from './water';

/** The train, the bus, the sky rays, a few cars and boats. Only for show, so each page moves its own. */

interface Point { x: number; z: number }

const LANE = 1.25;
/** How much of the way before and after a corner goes into turning. */
const CORNER = 4.5;
const PATIENCE = 14;
/** Their size at the waterline. */
const BOATS: Record<string, { long: number; wide: number }> = { rowboat: { long: 3.6, wide: 1.4 }, fishing_boat: { long: 7.4, wide: 2.7 }, ferry: { long: 17.6, wide: 5.8 } };
/** How far boats go along the coast. */
const WEST = -125, EAST = 78;
const KEEP_AWAY = 9;
const IN_THE_ROAD = new Set<Pose>(['down', 'out-cold', 'get-up', 'film', 'egg-on', 'sob', 'cheer']);

/** A closed drive along the right-hand lane, from corner to corner through the streets, and round again. */
export function drive(...corners: Corner[]): Point[] {
  const path: Point[] = [];
  const legs = corners.map((from, i) => {
    const to = corners[(i + 1) % corners.length];
    const street = STREETS.find((s) => (s.from === from && s.to === to) || (s.from === to && s.to === from));
    if (!street) throw new Error(`No street from ${from} to ${to}`);
    const { line } = street, back = street.to === from;
    /** In the lane, some metres after setting off. */
    return { length: line.length, at: (s: number): Point => {
      const p = line.at(back ? line.length - s : s), side = back ? -LANE : LANE;
      return { x: p.x - Math.cos(p.heading) * side, z: p.z + Math.sin(p.heading) * side };
    } };
  });
  legs.forEach((leg, i) => {
    for (let s = CORNER; s < leg.length - CORNER; s += 1.5) path.push(leg.at(s));
    // Round the corner into the next street, bending towards where the two lanes would meet.
    const next = legs[(i + 1) % legs.length], a = leg.at(leg.length - CORNER), b = next.at(CORNER), c = leg.at(leg.length), d = next.at(0);
    const bend = { x: (c.x + d.x) / 2, z: (c.z + d.z) / 2 };
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, u = (1 - t) ** 2, v = 2 * t * (1 - t), w = t ** 2;
      path.push({ x: a.x * u + bend.x * v + b.x * w, z: a.z * u + bend.z * v + b.z * w });
    }
  });
  return path;
}

/** The long loop that a fishing boat makes off the pier, between the island in the west and the harbour in the east. */
const TRAWLS = { x: 0, z: 92, along: 36, across: 8, speed: 1.1 };

class Vehicle {
  private lengths: number[] = [];
  private total = 0;
  private along: number;
  speed = 0;
  private waited = 0;
  private handle: number;
  x = 0; z = 0; yaw = 0;

  constructor(private field: Field, private path: Point[], readonly model: 'bus' | 'car', private size: number, private top: number, start: number, seed: number) {
    path.forEach((p, i) => {
      this.lengths.push(this.total);
      const q = path[(i + 1) % path.length];
      this.total += Math.hypot(q.x - p.x, q.z - p.z);
    });
    this.along = start * this.total;
    this.locate();
    this.handle = field.add(model, { x: this.x, y: 0, z: this.z, yaw: this.yaw, seed });
  }

  private pointAt(s: number): Point {
    s = ((s % this.total) + this.total) % this.total;
    let i = this.lengths.findIndex((l) => l > s) - 1;
    if (i < 0) i = this.path.length - 1;
    const p = this.path[i], q = this.path[(i + 1) % this.path.length];
    const d = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const t = (s - this.lengths[i]) / d;
    return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t };
  }

  /** Sit on the path by both axles, which turns the body smoothly through corners. */
  private locate() {
    const front = this.pointAt(this.along + this.size * 0.3), back = this.pointAt(this.along - this.size * 0.3);
    this.x = (front.x + back.x) / 2;
    this.z = (front.z + back.z) / 2;
    this.yaw = Math.atan2(front.x - back.x, front.z - back.z);
  }

  /** Where it is, and everywhere it can get to in some seconds. */
  ahead(seconds: number): Passer[] {
    const out: Passer[] = [], { model, size } = this;
    for (let s = 0; s <= this.top * seconds; s += size) {
      const front = this.pointAt(this.along + s + size * 0.3), back = this.pointAt(this.along + s - size * 0.3);
      out.push({ model, x: (front.x + back.x) / 2, z: (front.z + back.z) / 2, yaw: Math.atan2(front.x - back.x, front.z - back.z) });
    }
    return out;
  }

  /** Out of sight, until it drives on. */
  park() { this.field.move(this.handle, { x: this.x, y: -50, z: this.z, yaw: this.yaw }); }

  update(dt: number, people: readonly Person[], others: Vehicle[], brawls: readonly BrawlStatus[], buses: readonly BusPlace[]) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const inTheWay = (x: number, z: number, margin: number) => {
      const dx = x - this.x, dz = z - this.z;
      const ahead = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx);
      return ahead > 0 && ahead < this.size / 2 + margin && across < 1.5;
    };
    const blocked = people.some((p) => p.visible && inTheWay(p.x, p.z, 3 + this.speed * 0.5)) || others.some((v) => v !== this && inTheWay(v.x, v.z, 5 + v.size / 2))
      || buses.some((b) => b.speed > 0 && inTheWay(b.x, b.z, 6 + PITCH / 2));
    // With a row of buses right behind, nobody dawdles.
    const chased = buses.some((b) => {
      const dx = this.x - b.x, dz = this.z - b.z, behind = dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw);
      return b.speed > 0 && behind > 0 && behind < 26 && Math.abs(dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw)) < 2;
    });
    // Stay back from a fight, so that the picture stays clear. Whoever is already too close drives on.
    const fight = brawls.some((b) => {
      const dx = b.x - this.x, dz = b.z - this.z, d = Math.hypot(dx, dz) - this.size / 2;
      return d < KEEP_AWAY + this.speed * 0.4 && d > KEEP_AWAY - 3 && dx * fx + dz * fz > 0;
    });
    // Nobody drives over whoever lost it either, however long it takes.
    this.waited = fight ? 0 : blocked && !people.some((p) => (IN_THE_ROAD.has(p.pose) || isFistPose(p.pose)) && inTheWay(p.x, p.z, 3 + this.speed * 0.5)) ? this.waited + dt : 0;
    const goal = chased ? this.top * 1.8 : fight || (blocked && this.waited < PATIENCE) ? 0 : this.top;
    this.speed += Math.max(-9 * dt, Math.min(2.2 * dt, goal - this.speed));
    this.along += this.speed * dt;
    this.locate();
    this.field.move(this.handle, { x: this.x, y: 0, z: this.z, yaw: this.yaw });
  }
}

/** Out of sight. */
const AWAY = { x: 0, y: -50, z: 0, yaw: 0, climb: 0 };

export class Traffic {
  private trains: number[][] = [];
  private vehicles: Vehicle[] = [];
  private rays: { line: RayLine; i: number; handle: number }[];

  /** The buses to events out of town. */
  private coaches: number[];
  private running: BusPlace[] = [];

  private boats: { model: string; handle: number; x: number; z: number; speed: number; yaw: number }[] = [];
  private trawler: number;
  /** No cars or buses while the streets belong to the bulls, or to lorries full of tomatoes. */
  private closed = false;

  constructor(private field: Field) {
    const boat = (model: string, x: number, z: number, speed: number, yaw: number) => this.boats.push({ model, handle: field.add(model, { x, y: SEA_LEVEL, z, yaw, seed: 3 }), x, z, speed, yaw });
    this.coaches = Array.from({ length: FLEET }, () => field.add('express_car', { x: 0, y: -50, z: 0, yaw: 0, seed: 4, climb: 0 }));
    boat('fishing_boat', 14, 73, 0, 2.4);
    this.trawler = field.add('fishing_boat', { x: 0, y: -50, z: 0, yaw: 0, seed: 3 });
    boat('rowboat', 38, 60, 0, 0.7);
    // Through one of the arches of the bridge to Arena Island.
    boat('ferry', -150, throughArch(152), 3.2, Math.PI / 2);
    for (let t = 0; t < TRAINS; t++) this.trains.push(Array.from({ length: TRAIN_CARS }, (_, i) =>
      field.add(!i ? 'train_engine' : OPEN_CARS.includes(i) ? 'train_open_carriage' : 'train_carriage', { x: 0, y: -50, z: 0, yaw: 0, seed: t, climb: 0 })));
    this.rays = RAY_LINES.flatMap((line, k) => Array.from({ length: raysOn(line) }, (_, i) => ({ line, i, handle: field.add('sky_ray', { ...AWAY, seed: k * 2 + i }) })));
    this.vehicles.push(
      // Along the shore and round the whole town.
      new Vehicle(field, drive('west', 'station', 'south', 'dojo', 'east', 'farEast', 'hillEast', 'hallEast', 'hall', 'hallWest', 'hillWest', 'farWest'), 'bus', 7, 6, 0.1, 1),
      new Vehicle(field, drive('north', 'hillWest', 'farWest', 'squareWest', 'station', 'south', 'dojo', 'squareEast', 'east', 'farEast', 'bend'), 'car', 3.6, 7.5, 0.3, 2),
      new Vehicle(field, drive('hall', 'north', 'bend', 'hillEast', 'hallEast'), 'car', 3.6, 7, 0.7, 3),
      new Vehicle(field, drive('squareEast', 'dojo', 'south', 'station', 'squareWest', 'hallWest', 'hall', 'hallEast'), 'car', 3.6, 7.8, 0.5, 4),
      new Vehicle(field, drive('station', 'west', 'farWest', 'hillWest', 'hallWest', 'squareWest'), 'car', 3.6, 7.2, 0.9, 5),
    );
  }

  /** The buses that are moving and the cars, for whoever wants to hear them. */
  get engines() {
    return [
      ...(this.closed ? [] : this.vehicles.map(({ model, x, z, speed }) => ({ kind: model, x, z, speed }))),
      ...this.running.filter((b) => b.speed > 0).map(({ x, z, speed }) => ({ kind: 'bus' as const, x, z, speed })),
    ];
  }

  /** For the cameras: what drives in the streets, now and in the next seconds. */
  ahead(seconds: number): Passer[] { return this.closed ? [] : this.vehicles.flatMap((v) => v.ahead(seconds)); }

  update(dt: number, time: number, people: readonly Person[], brawls: readonly BrawlStatus[], trip: Trip | null, closed = false, battle = false) {
    this.running = busesAt(trip, time);
    this.running.forEach((b, i) => this.field.move(this.coaches[i], b));
    this.trains.forEach((cars, i) => {
      const { s } = trainAt(time, i);
      cars.forEach((h, k) => {
        const { x, y, z, yaw, climb } = carAt(s, k);
        this.field.move(h, { x, y: y + RAIL_TOP, z, yaw, climb });
      });
    });
    // Nobody flies to Last Laugh Island while there is a battle on it.
    for (const { line, i, handle } of this.rays) this.field.move(handle, line === 'laugh' && battle ? AWAY : rayPlace(rayAt(time, i, line).s, line));
    this.boats.forEach((b, i) => {
      // Up and down the coast, turning slowly at both ends. There is a cape in the west, and the bridge to Arena Island in the east.
      const far = b.speed ? (((b.x - WEST + b.speed * time) % (2 * (EAST - WEST))) + 2 * (EAST - WEST)) % (2 * (EAST - WEST)) : 0, back = far > EAST - WEST;
      const x = b.speed ? (back ? 2 * EAST - WEST - far : WEST + far) : b.x, turned = b.speed ? Math.min(1, (back ? far - (EAST - WEST) : far) / 14) : 1;
      const yaw = b.yaw + (back ? Math.PI * turned : -Math.PI * (1 - turned)) * Number(b.speed > 0);
      const y = SEA_LEVEL + Math.sin(time * 0.9 + i * 2) * 0.07;
      this.field.move(b.handle, { x, y, z: b.z, yaw: yaw + Math.sin(time * 0.3 + i) * 0.03 });
      const { long, wide } = BOATS[b.model];
      afloat.add(x, b.z, long, wide, yaw, b.speed * (turned === 1 ? 1 : 0.4));
    });
    const round = (time * TRAWLS.speed) / TRAWLS.along;
    const x = TRAWLS.x + Math.sin(round) * TRAWLS.along, z = TRAWLS.z + Math.cos(round) * TRAWLS.across, yaw = Math.atan2(Math.cos(round) * TRAWLS.along, -Math.sin(round) * TRAWLS.across);
    this.field.move(this.trawler, { x, y: SEA_LEVEL + Math.sin(time * 0.9 + 2) * 0.07, z, yaw });
    afloat.add(x, z, BOATS.fishing_boat.long, BOATS.fishing_boat.wide, yaw, TRAWLS.speed);
    if (closed && !this.closed) for (const v of this.vehicles) v.park();
    this.closed = closed;
    if (!closed) for (const v of this.vehicles) v.update(dt, people, this.vehicles, brawls, this.running);
  }
}
