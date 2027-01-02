import { inBullring, RING } from '../games/bulls/ring';
import { EAST, inStadium } from '../run/stadium';
import { QUAY } from '../sea/charts';
import { MODELS, type ModelId } from '../../models/catalogue';
import type { Placement } from '../../shared';
import { fromLine } from '../sim/curve';
import { offCoast } from '../sim/coast';
import { groundHeight, lerp } from '../sim/land';
import { onQuay, PLOTS } from '../sim/plots';
import { bridgeAt } from '../bridges/plan';
import { ISLE, isleAt } from '../sim/isle';
import { RAIL } from '../sim/rail';
import { BRIDGE, STANDING } from '../sim/sites';
import { DOJO } from '../sim/square';
import { inSquare, onCape, onPlatform, onStreet, PIER, sandHeight, SQUARE, type World } from '../sim/world';

/** Where people can stand and walk when they leave the paths, which only happens around a fight. */

export type Point = { x: number; z: number };

const CELL = 0.5;
const X0 = -130, Z0 = -224, X1 = 182, Z1 = 118;
const COLUMNS = Math.ceil((X1 - X0) / CELL), ROWS = Math.ceil((Z1 - Z0) / CELL);
/** Half the width of a person. */
const BODY = 0.35;
/** Highest step anyone takes without stairs. */
const STEP = 0.3;
/** How far from where they were someone may be squeezed in behind a counter or on a bench. */
const TIGHT = 0.75;

/** Low enough to step over, high enough to walk under, or ground to walk on. */
const NO_OBSTACLE = new Set<string>(['pier', 'platform', 'grass_tuft', 'flowers', 'shell', 'bunting', 'banner', 'yard_ground', 'clinic_court', 'helix_court', 'duck_court', 'cheese_court', 'prayer_candles', 'quay', 'harbour_quay', 'jetty', 'slipway', 'hurdle', 'stadium_bay', 'stadium_stairs', 'stadium_end', 'stadium_west', 'stadium_west_stairs', 'stadium_west_end', 'stadium_gate', 'finish_arch', 'flame_tower', 'ring_bay', 'bull_gate', 'bridge_span', 'bridge_ramp', 'bay_deck', 'bay_ramp', 'bay_whale', 'bay_stand', 'bay_arch', 'bike_arch', 'penny_farthing', 'gladiator_piece', 'gladiator_gate']);
const TRUNK = 0.5;
/** People walk through the middle of these: half as wide as this. */
const THROUGH: Record<string, number> = { arcade_gate: 1.9 };
const ROUND = new Set<string>(['monument', 'fountain', 'side_fountain', 'statue_column']);
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** What stands on the edge of the pier. It is part of the pier's own model. */
const PIER_Z = (PIER.z0 + PIER.z1) / 2;
const PIER_LAMPS = [-8, 1, 10].map((z) => ({ x: PIER.x + 1.86, z: PIER_Z + z }));
const PIER_POSTS = [-8.4, -4.2, 0, 4.2, 8.4, 12.6].flatMap((z) => [-1.8, 1.8].map((x) => ({ x: PIER.x + x, z: PIER_Z + z })));
/** How close to one of those a line of sight may pass. */
const SLIM = 0.25;

export class Ground {
  private solid = new Uint8Array(COLUMNS * ROWS);
  /** Heights in the middle of each cell, worked out when first asked for. The land never changes. NaN: not asked for yet. Infinity: nobody can stand there. */
  private heights = new Float64Array(COLUMNS * ROWS).fill(NaN);

  constructor(world: Pick<World, 'placements'>) {
    // Where the town builds together, the ground is kept free from the start.
    for (const p of [...world.placements, ...STANDING]) if (!NO_OBSTACLE.has(p.model)) this.block(p);
    // The stadium and the Bullring know best where their walls are.
    this.fill(EAST.x, EAST.z, 58, (x, z) => inStadium(x, z, BODY));
    this.fill(RING.x, RING.z, 34, (x, z) => inBullring(x, z, BODY));
  }

  private fill(x: number, z: number, reach: number, solid: (x: number, z: number) => boolean) {
    for (let i = Math.floor((x - reach - X0) / CELL); i < (x + reach - X0) / CELL; i++) for (let j = Math.floor((z - reach - Z0) / CELL); j < (z + reach - Z0) / CELL; j++)
      if (solid(X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL)) this.solid[j * COLUMNS + i] = 1;
  }

  private block(p: Placement) {
    const { w, d } = MODELS[p.model as ModelId];
    // Only a trunk or a mast reaches the ground.
    const tree = p.model.startsWith('tree_') || p.model === 'string_lights' || p.model === 'square_lights' || p.model === 'candelabra';
    const round = ROUND.has(p.model);
    const through = THROUGH[p.model] ?? 0;
    const halfW = tree ? TRUNK : (w / 2) * p.scale, halfD = tree ? TRUNK : (d / 2) * p.scale;
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), reach = Math.hypot(halfW, halfD) + BODY;
    for (let i = Math.max(0, Math.floor((p.x - reach - X0) / CELL)); i <= Math.min(COLUMNS - 1, (p.x + reach - X0) / CELL); i++)
      for (let j = Math.max(0, Math.floor((p.z - reach - Z0) / CELL)); j <= Math.min(ROWS - 1, (p.z + reach - Z0) / CELL); j++) {
        const dx = X0 + (i + 0.5) * CELL - p.x, dz = Z0 + (j + 0.5) * CELL - p.z;
        // Half a cell more, so that a wall is never thinner than it looks.
        const over = BODY + CELL / 2;
        if (tree || round ? Math.hypot(dx, dz) < halfW + BODY : Math.abs(dx * cos - dz * sin) < halfW + over && Math.abs(dx * cos - dz * sin) >= through - (through && over) && Math.abs(dx * sin + dz * cos) < halfD + over) this.solid[j * COLUMNS + i] = 1;
      }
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

  /** Height in the middle of a cell, or Infinity where nobody can stand. */
  private inCell(column: number, row: number): number {
    if (column < 0 || column >= COLUMNS || row < 0 || row >= ROWS) return Infinity;
    const k = row * COLUMNS + column, known = this.heights[k];
    if (known === known) return known;
    return (this.heights[k] = this.at(X0 + (column + 0.5) * CELL, Z0 + (row + 0.5) * CELL) ?? Infinity);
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
    const start = nearest(goal, (k) => k >= 0 && this.inCell(k % COLUMNS, Math.floor(k / COLUMNS)) < Infinity);
    if (start < 0) return () => null;
    const next = new Map<number, number>([[start, -1]]);
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
      const k = queue[head], column = k % COLUMNS, row = Math.floor(k / COLUMNS), y = this.inCell(column, row);
      for (const [dx, dz] of NEIGHBOURS) {
        const n = k + dz * COLUMNS + dx, to = this.inCell(column + dx, row + dz);
        if (to === Infinity || Math.abs(to - y) > STEP || next.has(n)) continue;
        const { x, z } = centre(n);
        if (Math.hypot(x - goal.x, z - goal.z) > within) continue;
        // No squeezing diagonally between two corners.
        if (dx && dz && (this.inCell(column + dx, row) === Infinity || this.inCell(column, row + dz) === Infinity)) continue;
        next.set(n, k);
        queue.push(n);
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
  if (z > 47.8 && Math.abs(x - ISLE.x) < 20) {
    const beside = Math.abs(x - BRIDGE.x);
    if (z > BRIDGE.z0 - 0.5 && z < BRIDGE.z1 && beside < BRIDGE.halfWidth + BODY) return beside < BRIDGE.halfWidth - BODY ? BRIDGE.y : null;
    const isle = isleAt(x, z);
    if (isle !== null && isle > -0.45) return isle;
  }
  // The deck of a bridge, up to its walls. At the ends people step off it anywhere.
  const over = bridgeAt(x, z, 0.9);
  if (over && over.s > 0 && over.s < over.bridge.length) return Math.abs(over.side) < over.bridge.half - BODY ? over.bridge.deck(over.s) : null;
  // The level middle of town, where nearly everybody is.
  if (z < 28 && z > -109 && Math.abs(x) < 80) return inSquare(x, z) ? SQUARE.y : Math.abs(x - DOJO.x) < 9.5 && z > DOJO.z + 3 && z < DOJO.z + 16 ? 0.05 : 0;
  if (x > QUAY.x0 - BODY && x < QUAY.x1 + BODY && z > QUAY.z0 - BODY) return x > QUAY.x0 + BODY && x < QUAY.x1 - BODY && z < QUAY.z1 - BODY ? QUAY.y : null;
  // The deck of the trade post. Only its north side is low enough to step onto.
  if (onQuay(x, z, BODY) && z > PLOTS.depot.gate.z) return onQuay(x, Math.max(z, PLOTS.depot.z), -BODY) ? PLOTS.depot.y : null;
  if (offCoast(x, z) > 2 || (z < 40 && RAIL.nearest(x, z, 2.6))) return null;
  // The edge of a platform is too high to step on or off.
  if (onPlatform(x, z, BODY)) return onPlatform(x, z, -BODY)?.y ?? null;
  if (z < 26) return groundHeight(x, z) + 0.05;
  const down = Math.min(1, Math.max(0, (z - 42) / 4));
  const sand = sandHeight(x, z, -0.3 * down * down * (3 - 2 * down)), cape = onCape(x);
  return cape ? lerp(sand, groundHeight(x, z) + 0.05, cape) : sand;
}

/** In the way of cars. */
export const onRoad = (x: number, z: number) => onStreet(x, z);
