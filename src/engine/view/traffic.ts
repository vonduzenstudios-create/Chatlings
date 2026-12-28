import type { Field } from '../../shared';
import type { BrawlStatus, Person, Pose } from '../feed';
import { RAIL_TOP } from '../sim/riders';
import { carAt, OPEN_CARS, TRAIN_CARS, trainAt, TRAINS } from '../sim/transit';
import { ROADS_X, ROADS_Z } from '../sim/world';
import { SEA_LEVEL } from './terrain';

/** The train, the bus, a few cars and boats. Only for show, so each page moves its own. */

interface Point { x: number; z: number }

const LANE = 1.25;
const CORNER = 3;
const PATIENCE = 14;
const KEEP_AWAY = 9;
const IN_THE_ROAD = new Set<Pose>(['guard', 'punch', 'kick', 'hit', 'down', 'out-cold', 'get-up', 'film', 'egg-on', 'sob', 'cheer']);

/** A closed drive along the right-hand lane through a list of junctions, with rounded corners. */
export function lanePath(junctions: Point[]): Point[] {
  const n = junctions.length;
  const dir = (i: number) => {
    const a = junctions[(i + n) % n], b = junctions[(i + 1) % n];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    return { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
  };
  const path: Point[] = [];
  for (let i = 0; i < n; i++) {
    const before = dir(i - 1), after = dir(i);
    // Streets meet at right angles, so the lane's corner is one lane-width along each street's right-hand side.
    const straight = before.x * after.x + before.z * after.z > 0.5;
    const right = straight ? { x: -after.z, z: after.x } : { x: -before.z - after.z, z: before.x + after.x };
    const c = { x: junctions[i].x + right.x * LANE, z: junctions[i].z + right.z * LANE };
    if (straight) { path.push(c); continue; }
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, a = (1 - t) ** 2 * CORNER, b = t ** 2 * CORNER;
      path.push({ x: c.x - before.x * a + after.x * b, z: c.z - before.z * a + after.z * b });
    }
  }
  return path;
}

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

  update(dt: number, people: readonly Person[], others: Vehicle[], brawls: readonly BrawlStatus[]) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const inTheWay = (x: number, z: number, margin: number) => {
      const dx = x - this.x, dz = z - this.z;
      const ahead = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx);
      return ahead > 0 && ahead < this.size / 2 + margin && across < 1.5;
    };
    const blocked = people.some((p) => p.visible && inTheWay(p.x, p.z, 3 + this.speed * 0.5)) || others.some((v) => v !== this && inTheWay(v.x, v.z, 5 + v.size / 2));
    // Stay back from a fight, so that the picture stays clear. Whoever is already too close drives on.
    const fight = brawls.some((b) => {
      const dx = b.x - this.x, dz = b.z - this.z, d = Math.hypot(dx, dz) - this.size / 2;
      return d < KEEP_AWAY + this.speed * 0.4 && d > KEEP_AWAY - 3 && dx * fx + dz * fz > 0;
    });
    // Nobody drives over whoever lost it either, however long it takes.
    this.waited = fight ? 0 : blocked && !people.some((p) => IN_THE_ROAD.has(p.pose) && inTheWay(p.x, p.z, 3 + this.speed * 0.5)) ? this.waited + dt : 0;
    const goal = fight || (blocked && this.waited < PATIENCE) ? 0 : this.top;
    this.speed += Math.max(-9 * dt, Math.min(2.2 * dt, goal - this.speed));
    this.along += this.speed * dt;
    this.locate();
    this.field.move(this.handle, { x: this.x, y: 0, z: this.z, yaw: this.yaw });
  }
}

export class Traffic {
  private trains: number[][] = [];
  private vehicles: Vehicle[] = [];

  private boats: { handle: number; x: number; z: number; speed: number; yaw: number }[] = [];

  constructor(private field: Field) {
    const boat = (model: string, x: number, z: number, speed: number, yaw: number) => this.boats.push({ handle: field.add(model, { x, y: SEA_LEVEL, z, yaw, seed: 3 }), x, z, speed, yaw });
    boat('fishing_boat', 52, 72, 0, 2.4);
    boat('fishing_boat', -20, 88, 1.1, Math.PI / 2);
    boat('rowboat', 41, 62, 0, 0.7);
    boat('ferry', -150, 128, 3.2, Math.PI / 2);
    for (let t = 0; t < TRAINS; t++) this.trains.push(Array.from({ length: TRAIN_CARS }, (_, i) =>
      field.add(!i ? 'train_engine' : OPEN_CARS.includes(i) ? 'train_open_carriage' : 'train_carriage', { x: 0, y: -50, z: 0, yaw: 0, seed: t, climb: 0 })));
    const j = (xi: number, zi: number) => ({ x: ROADS_X[xi], z: ROADS_Z[zi] });
    const loop = (x0: number, x1: number, z0: number, z1: number) => lanePath([j(x0, z0), j(x1, z0), j(x1, z1), j(x0, z1)]);
    const back = (x0: number, x1: number, z0: number, z1: number) => lanePath([j(x0, z0), j(x0, z1), j(x1, z1), j(x1, z0)]);
    this.vehicles.push(
      new Vehicle(field, loop(0, 4, 1, 3), 'bus', 7, 6, 0.1, 1),
      new Vehicle(field, back(0, 4, 0, 3), 'car', 3.6, 7.5, 0.3, 2),
      new Vehicle(field, back(1, 3, 0, 3), 'car', 3.6, 7, 0.7, 3),
      new Vehicle(field, loop(3, 4, 0, 2), 'car', 3.6, 7.8, 0.5, 4),
      new Vehicle(field, back(0, 1, 1, 3), 'car', 3.6, 7.2, 0.9, 5),
    );
  }

  /** The bus and the cars, for whoever wants to hear them. */
  get engines() { return this.vehicles.map(({ model, x, z, speed }) => ({ kind: model, x, z, speed })); }

  update(dt: number, time: number, people: readonly Person[], brawls: readonly BrawlStatus[]) {
    this.trains.forEach((cars, i) => {
      const { s } = trainAt(time, i);
      cars.forEach((h, k) => {
        const { x, y, z, yaw, climb } = carAt(s, k);
        this.field.move(h, { x, y: y + RAIL_TOP, z, yaw, climb });
      });
    });
    this.boats.forEach((b, i) => {
      // Out of sight on one side, back in on the other.
      const x = b.speed ? ((((b.x + b.speed * time + 260) % 520) + 520) % 520) - 260 : b.x;
      const y = SEA_LEVEL + Math.sin(time * 0.9 + i * 2) * 0.07;
      this.field.move(b.handle, { x, y, z: b.z, yaw: b.yaw + Math.sin(time * 0.3 + i) * 0.03 });
    });
    for (const v of this.vehicles) v.update(dt, people, this.vehicles, brawls);
  }
}
