import { MODELS, type ModelId } from '../../models/catalogue';
import type { Placement } from '../../shared';
import { PIER, PLATFORM, RAIL_Z, ROAD_END_Z, ROAD_WIDTH, ROADS_X, ROADS_Z, sandHeight, SHORE_Z, type World } from '../sim/world';

/** Where people can stand and walk when they leave the paths, which only happens around a fight. */

export type Point = { x: number; z: number };

const CELL = 0.5;
const X0 = -74, Z0 = -53, X1 = 74, Z1 = 72;
const COLUMNS = Math.ceil((X1 - X0) / CELL), ROWS = Math.ceil((Z1 - Z0) / CELL);
/** Half the width of a person. */
const BODY = 0.35;
/** Highest step anyone takes without stairs. */
const STEP = 0.3;
/** How far from where they were someone may be squeezed in behind a counter or on a bench. */
const TIGHT = 0.75;

/** Low enough to step over, high enough to walk under, or ground to walk on. */
const NO_OBSTACLE = new Set<string>(['pier', 'platform', 'grass_tuft', 'flowers', 'shell', 'bunting', 'banner', 'yard_ground']);
const TRUNK = 0.5;
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** What stands on the edge of the pier. It is part of the pier's own model. */
const PIER_Z = (PIER.z0 + PIER.z1) / 2;
const PIER_LAMPS = [-8, 1, 10].map((z) => ({ x: PIER.x + 1.86, z: PIER_Z + z }));
const PIER_POSTS = [-8.4, -4.2, 0, 4.2, 8.4, 12.6].flatMap((z) => [-1.8, 1.8].map((x) => ({ x: PIER.x + x, z: PIER_Z + z })));
/** How close to one of those a line of sight may pass. */
const SLIM = 0.25;

/** How far a point is from the line between two others. */
export function fromLine(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

export class Ground {
  private solid = new Uint8Array(COLUMNS * ROWS);

  constructor(world: Pick<World, 'placements'>) {
    for (const p of world.placements) if (!NO_OBSTACLE.has(p.model)) this.block(p);
  }

  private block(p: Placement) {
    const { w, d } = MODELS[p.model as ModelId];
    const s = Math.abs(Math.sin(p.yaw)), c = Math.abs(Math.cos(p.yaw));
    const tree = p.model.startsWith('tree_');
    const halfX = (tree ? TRUNK : ((w * c + d * s) / 2) * p.scale) + BODY;
    const halfZ = (tree ? TRUNK : ((w * s + d * c) / 2) * p.scale) + BODY;
    for (let i = Math.floor((p.x - halfX - X0) / CELL); i <= (p.x + halfX - X0) / CELL; i++)
      for (let j = Math.floor((p.z - halfZ - Z0) / CELL); j <= (p.z + halfZ - Z0) / CELL; j++)
        if (i >= 0 && j >= 0 && i < COLUMNS && j < ROWS) this.solid[j * COLUMNS + i] = 1;
  }

  /** Does something stand here? Lamps and benches count, water doesn't. */
  isTaken({ x, z }: Point): boolean {
    if (x <= X0 || x >= X1 || z <= Z0 || z >= Z1) return false;
    return this.solid[Math.floor((z - Z0) / CELL) * COLUMNS + Math.floor((x - X0) / CELL)] === 1;
  }

  /** Does nothing at all stand between a camera and someone, not even a lamp or a bench? `low` includes the posts of the pier, which only hide legs. */
  inView(who: Point, camera: Point, low = true): boolean {
    if ([...PIER_LAMPS, ...(low ? PIER_POSTS : [])].some((p) => fromLine(p, who, camera) < SLIM)) return false;
    const steps = Math.ceil(Math.hypot(camera.x - who.x, camera.z - who.z) / 0.4);
    // Whatever is within arm's reach of them can't hide them.
    for (let k = 2; k <= steps; k++) if (this.isTaken({ x: who.x + ((camera.x - who.x) * k) / steps, z: who.z + ((camera.z - who.z) * k) / steps })) return false;
    return true;
  }

  /** Height of the ground, or null where nobody can stand. */
  at(x: number, z: number): number | null {
    return x <= X0 || x >= X1 || z <= Z0 || z >= Z1 || this.isTaken({ x, z }) ? null : height(x, z);
  }

  /**
   * Ways to a point from everywhere within some metres of it. Works them all out in one go,
   * so that it costs the same for a hundred people as for one.
   */
  waysTo(goal: Point, within: number): (from: Point) => Point[] | null {
    const cell = (p: Point) => Math.floor((p.z - Z0) / CELL) * COLUMNS + Math.floor((p.x - X0) / CELL);
    const centre = (k: number) => ({ x: X0 + ((k % COLUMNS) + 0.5) * CELL, z: Z0 + (Math.floor(k / COLUMNS) + 0.5) * CELL });
    /** The nearest good cell. From behind a counter or on a bench, people step out first. */
    const nearest = (p: Point, good: (k: number) => boolean) => {
      const at = cell(p);
      if (good(at)) return at;
      let best = -1, bestD = 1.3;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const k = at + j * COLUMNS + i, c = centre(k), d = Math.hypot(c.x - p.x, c.z - p.z);
        if (d < bestD && good(k)) [best, bestD] = [k, d];
      }
      return best;
    };
    const start = nearest(goal, (k) => this.at(centre(k).x, centre(k).z) !== null);
    if (start < 0) return () => null;
    const next = new Map<number, number>([[start, -1]]);
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
      const k = queue[head], here = centre(k), y = this.at(here.x, here.z);
      for (const [dx, dz] of NEIGHBOURS) {
        const p = { x: here.x + dx * CELL, z: here.z + dz * CELL }, to = this.at(p.x, p.z);
        if (to === null || y === null || Math.abs(to - y) > STEP || next.has(cell(p)) || Math.hypot(p.x - goal.x, p.z - goal.z) > within) continue;
        // No squeezing diagonally between two corners.
        if (dx && dz && (this.at(p.x, here.z) === null || this.at(here.x, p.z) === null)) continue;
        next.set(cell(p), k);
        queue.push(cell(p));
      }
    }
    return (from) => {
      let k = nearest(from, (c) => next.has(c));
      if (k < 0) return null;
      const way: Point[] = [];
      for (; k >= 0; k = next.get(k)!) way.push(centre(k));
      return way;
    };
  }

  /** Cuts the corners off a way, starting from where someone stands. */
  straighten(from: Point, way: Point[]): Point[] {
    const out: Point[] = [];
    for (let i = 0, at = from; i < way.length; i++) {
      let far = i;
      for (let j = way.length - 1; j > i; j--) if (this.clear(at, way[j])) { far = j; break; }
      out.push((at = way[(i = far)]));
    }
    return out;
  }

  /** Can someone walk straight from where they are to a point? */
  clear(from: Point, to: Point): boolean {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.ceil(length / 0.3);
    let before = height(from.x, from.z);
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
      const now = t * length < TIGHT ? height(x, z) : this.at(x, z);
      if (now === null || (before !== null && Math.abs(now - before) > STEP)) return false;
      before = now;
    }
    return true;
  }
}

/** The lie of the land without the things standing on it. The heights match those of the paths. */
function height(x: number, z: number): number | null {
  const besidePier = Math.abs(x - PIER.x);
  if (z > PIER.z0 && besidePier < PIER.halfWidth + BODY) return besidePier < PIER.halfWidth - BODY && z < PIER.z1 - BODY ? 0.5 : null;
  if (z > SHORE_Z + 2 || Math.abs(z - RAIL_Z) < 2.6) return null;
  const { x0, x1, z0, z1, y } = PLATFORM;
  if (x > x0 - BODY && x < x1 + BODY && z > z0 - BODY && z < z1 + BODY) return x > x0 + BODY && x < x1 - BODY && z > z0 + BODY && z < z1 - BODY ? y : null;
  if (x > 4.25 && x < 19.75 && z > 4.25 && z < 21.75) return 0.1;
  if (x > 26.5 && x < 45.5 && z > 9 && z < 22) return 0.05;
  const down = Math.min(1, Math.max(0, (z - 42) / 4));
  return sandHeight(z, -0.3 * down * down * (3 - 2 * down));
}

/** In the way of cars. */
export function onRoad(x: number, z: number): boolean {
  const near = (v: number) => (at: number) => Math.abs(at - v) < ROAD_WIDTH / 2;
  return z < ROAD_END_Z && (ROADS_Z.some(near(z)) || (ROADS_X.some(near(x)) && z < ROADS_Z[ROADS_Z.length - 1] + ROAD_WIDTH / 2) || (x > -3 && [0, 24].some(near(x))));
}
