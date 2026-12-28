import type { Placement } from '../../shared';
import { MODELS, type ModelId } from '../../models/catalogue';
import { between, makeRng, pick } from '../sim/rng';
import type { Blocker } from '../sim/world';

/**
 * The arena island, out at sea south of the town. Every battle gets one of its own: the more people enter,
 * the bigger it is, and the woods, hills and ruins are never in the same places twice.
 * No three.js in here: the battle and the pictures share this plan.
 */

export const ISLAND_NAME = 'Arena island';
/** The middle of every island is on this line, and its north shore stays about this far south of the town. */
const MIDDLE_X = -40;
const NORTH_SHORE = 228;
const SMALLEST = 72;
/** Room for the sea, the fog and the cameras is made for this size. */
export const LARGEST = 250;
/** People fight on the grass, this share of the way to the shore at most. */
const GRASS = 0.805;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const onIsland = (z: number) => z > 180;

/** How far from the middle people land, and so how large the first safe circle is. */
export const battleRadius = (entered: number) => Math.min(LARGEST * GRASS - 3, 26 + 3.4 * Math.sqrt(entered));
/** How large an island that many people need. In steps, so that a few people more or less don't matter. */
export const islandSize = (entered: number) => Math.min(LARGEST, Math.max(SMALLEST, Math.ceil((battleRadius(entered) + 3) / GRASS / 6) * 6));

/** Something people walk round. */
export interface Obstacle { x: number; z: number; r: number }

interface Hill { x: number; z: number; r: number; h: number }

const CELL = 4;

/** Something round to keep a camera out of. */
export interface Bulk { x: number; z: number; r: number; /** Height of its top. */ top: number; /** Low enough to rise over it. Around anything else, a camera has to go. */ low: boolean }

const BULKY = new Set<ModelId>(['ruin', 'boulder', 'rock', 'bush', 'barricade', 'tree_pine', 'tree_oak', 'tree_palm', 'champion_statue']);

export class Island {
  readonly x = MIDDLE_X;
  readonly z: number;
  readonly grass: number;
  readonly placements: Placement[] = [];
  readonly obstacles: Obstacle[] = [];
  /** Places to crouch out of sight: beside a bush, or behind a boulder. */
  readonly hides: { x: number; z: number }[] = [];
  /** Things that a camera can't look through. */
  readonly blockers: Blocker[] = [];
  /** Everything large enough to fill the picture when a camera gets too close to it. */
  readonly bulky: Bulk[] = [];
  readonly hills: Hill[] = [];
  /** Squares of ground are numbered row by row, `side` to a row. */
  readonly cell = CELL;
  readonly side: number;
  private bumpy: Obstacle[][];
  private quiet: { x: number; z: number }[][];

  constructor(readonly r: number, readonly seed: number) {
    this.z = NORTH_SHORE + r;
    this.grass = r * GRASS;
    this.side = Math.ceil((r * 2.2) / CELL);
    this.grow();
    const { side, obstacles } = this;
    this.bumpy = Array.from({ length: side * side }, () => []);
    for (const o of obstacles) {
      const cells = new Set<number>();
      const reach = o.r + 1;
      for (let dx = -reach; dx <= reach; dx += reach / 2) for (let dz = -reach; dz <= reach; dz += reach / 2) cells.add(this.cellOf(o.x + dx, o.z + dz));
      for (const c of cells) this.bumpy[c].push(o);
    }
    this.quiet = Array.from({ length: side * side }, () => []);
    for (const h of this.hides) this.quiet[this.cellOf(h.x, h.z)].push(h);
  }

  /** How far the water's edge is from the middle, in a direction. The sea's shader in view/terrain.ts repeats this. */
  shoreAt(angle: number) { return this.r * (1 + 0.05 * Math.sin(3 * angle + 1) + 0.035 * Math.sin(5 * angle)); }

  /** Height of the ground, or -Infinity away from the island. */
  heightAt(x: number, z: number): number {
    const dx = x - this.x, dz = z - this.z;
    const d = Math.hypot(dx, dz);
    if (d > this.r * 1.5) return -Infinity;
    const k = d / this.shoreAt(Math.atan2(dx, dz));
    let land = 1.55 + 0.45 * Math.sin(dx * 0.11 + 0.6) * Math.cos(dz * 0.09) + 0.25 * Math.sin(dx * 0.05 - dz * 0.13);
    for (const h of this.hills) {
      const away = Math.hypot(x - h.x, z - h.z);
      if (away < h.r) land += h.h * (1 - smooth(0, h.r, away));
    }
    return -0.35 + (land + 0.35) * (1 - smooth(0.78, 0.98, k)) - 6 * smooth(0.96, 1.4, k);
  }

  cellOf(x: number, z: number): number {
    const { side } = this;
    const i = Math.min(side - 1, Math.max(0, Math.floor((x - this.x) / CELL + side / 2)));
    const j = Math.min(side - 1, Math.max(0, Math.floor((z - this.z) / CELL + side / 2)));
    return j * side + i;
  }

  /** What someone standing here could bump into. */
  near(x: number, z: number): Obstacle[] { return this.bumpy[this.cellOf(x, z)]; }

  /** Is there nothing but air here, with this much room to spare? */
  isClear(x: number, z: number, room: number) { return this.near(x, z).every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + room); }

  /** Could something fly straight from one place to another without hitting a tree or a rock? */
  clearLine(a: { x: number; z: number }, b: { x: number; z: number }): boolean {
    const length = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(length / 0.8);
    for (let k = 1; k < steps; k++) if (!this.isClear(a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps, -0.1)) return false;
    return true;
  }

  /** Hiding places within some metres. */
  hidesNear(at: { x: number; z: number }, reach: number): { x: number; z: number }[] {
    const { side, quiet } = this;
    const span = Math.ceil(reach / CELL), home = this.cellOf(at.x, at.z), i0 = home % side, j0 = Math.floor(home / side);
    const out: { x: number; z: number }[] = [];
    for (let j = Math.max(0, j0 - span); j <= Math.min(side - 1, j0 + span); j++)
      for (let i = Math.max(0, i0 - span); i <= Math.min(side - 1, i0 + span); i++) out.push(...quiet[j * side + i]);
    return out;
  }

  private grow() {
    const r = makeRng(this.seed);
    const { placements, obstacles, hides, blockers, bulky, hills } = this;
    /** How many times more of everything than on the smallest island. */
    const much = (this.r / SMALLEST) ** 2;

    // Low hills, away from the statue. They come first, because everything stands on them.
    for (let i = 0; i < 4 * much; i++) {
      const a = r() * Math.PI * 2, d = 30 + Math.sqrt(r()) * (this.grass - 34);
      const hill = { x: this.x + Math.sin(a) * d, z: this.z + Math.cos(a) * d, r: between(r, 15, 23), h: between(r, 1.6, 3.4) };
      if (hills.some((h) => Math.hypot(h.x - hill.x, h.z - hill.z) < h.r + hill.r)) continue;
      hills.push(hill);
      // The top part hides what is behind it. Anyone who stands inside this box stands higher than it.
      const half = hill.r * 0.3;
      blockers.push({ x0: hill.x - half, x1: hill.x + half, z0: hill.z - half, z1: hill.z + half, h: 1 + hill.h * 0.55 });
    }

    const free = (x: number, z: number, room: number) => obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + room);
    const put = (model: ModelId, x: number, z: number, scale = 1, yaw = r() * Math.PI * 2) => {
      placements.push({ model, x, y: this.heightAt(x, z) - 0.04, z, yaw, scale, seed: Math.floor(r() * 1e6) });
      const m = MODELS[model];
      const half = (Math.max(m.w, m.d) * scale) / 2 + 0.2, top = this.heightAt(x, z) + m.h * scale;
      if (BULKY.has(model)) {
        const low = m.h * scale < 1.7, room = half + (low ? 0 : 0.8);
        bulky.push({ x, z, r: half - 0.2, top, low });
        blockers.push({ x0: x - room, x1: x + room, z0: z - room, z1: z + room, h: top, open: true });
      }
      if (!m.solid) return;
      blockers.push({ x0: x - half, x1: x + half, z0: z - half, z1: z + half, h: top });
    };
    /** A random point on the grass, at least `from` metres from the middle. */
    const spot = (from: number, to = this.grass) => {
      const a = r() * Math.PI * 2, d = Math.sqrt(from * from + r() * (to * to - from * from));
      return { x: this.x + Math.sin(a) * d, z: this.z + Math.cos(a) * d };
    };

    // The statue every fighter wants to stand under.
    put('champion_statue', this.x, this.z, 1, 0);
    obstacles.push({ x: this.x, z: this.z, r: 1.7 });
    blockers.push({ x0: this.x - 1, x1: this.x + 1, z0: this.z - 1, z1: this.z + 1, h: this.heightAt(this.x, this.z) + 5 });

    // What is left of old towers.
    for (let i = 0; i < 2 * much; i++) {
      const { x, z } = spot(20, this.grass - 5);
      if (!free(x, z, 9)) continue;
      put('ruin', x, z);
      obstacles.push({ x, z, r: 2.6 });
      const half = 1.9, y = this.heightAt(x, z);
      blockers.push({ x0: x - half, x1: x + half, z0: z - half, z1: z + half, h: y + 2.6 });
      for (let k = 0; k < 3; k++) {
        const a = r() * Math.PI * 2;
        hides.push({ x: x + Math.sin(a) * 3.3, z: z + Math.cos(a) * 3.3 });
      }
    }

    // Woods in clumps, so there are clearings to fight and film in.
    for (let i = 0; i < 17 * much; i++) {
      const c = spot(15);
      if (!free(c.x, c.z, 7)) continue;
      const kind = pick(r, ['tree_pine', 'tree_oak'] as const);
      for (let k = 0; k < 3 + Math.floor(r() * 4); k++) {
        const x = c.x + (r() - 0.5) * 8, z = c.z + (r() - 0.5) * 8;
        if (!free(x, z, 1.6)) continue;
        put(r() < 0.8 ? kind : 'tree_oak', x, z, 0.85 + r() * 0.5);
        obstacles.push({ x, z, r: 0.55 });
      }
    }
    for (let i = 0; i < 22 * much; i++) {
      const { x, z } = spot(9);
      if (!free(x, z, 3.2)) continue;
      const scale = 0.55 + r() * 0.45;
      put('boulder', x, z, scale);
      obstacles.push({ x, z, r: 1.75 * scale });
      // Behind it, seen from the middle.
      const out = Math.atan2(x - this.x, z - this.z);
      hides.push({ x: x + Math.sin(out) * (1.75 * scale + 0.7), z: z + Math.cos(out) * (1.75 * scale + 0.7) });
    }
    for (let i = 0; i < 46 * much; i++) {
      const { x, z } = spot(8);
      if (!free(x, z, 1.4)) continue;
      put('bush', x, z, 1 + r() * 0.5);
      const a = r() * Math.PI * 2;
      hides.push({ x: x + Math.sin(a) * 0.55, z: z + Math.cos(a) * 0.55 });
    }
    for (let i = 0; i < 6 * much; i++) {
      const { x, z } = spot(16);
      if (!free(x, z, 3)) continue;
      put('barricade', x, z);
      obstacles.push({ x, z, r: 1.1 });
    }
    for (let i = 0; i < 130 * much; i++) {
      const { x, z } = spot(3);
      if (free(x, z, 0.4)) put(pick(r, ['grass_tuft', 'grass_tuft', 'flowers', 'stump', 'rock'] as const), x, z, 0.5 + r() * 0.5);
    }
    const palms = Math.round(26 * (this.r / SMALLEST));
    for (let i = 0; i < palms; i++) {
      const a = (i / palms) * Math.PI * 2 + r() * 0.15, d = this.shoreAt(a) * (0.86 + r() * 0.06);
      const x = this.x + Math.sin(a) * d, z = this.z + Math.cos(a) * d;
      put(r() < 0.65 ? 'tree_palm' : 'rock', x, z, 0.9 + r() * 0.4);
    }
  }
}

let latest: Island[] = [];
/** The same size and seed always give the same island, so it is enough to tell someone those two numbers. */
export function islandOf({ r, seed }: { r: number; seed: number }): Island {
  let island = latest.find((i) => i.r === r && i.seed === seed);
  if (!island) latest = [(island = new Island(r, seed)), ...latest].slice(0, 3);
  return island;
}
/** The one that lies there until the first battle. */
export const FIRST_ISLAND = { r: SMALLEST, seed: 11 };
