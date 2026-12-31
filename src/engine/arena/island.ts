import type { Placement } from '../../shared';
import { MODELS, type ModelId } from '../../models/catalogue';
import { makeRng, pick } from '../sim/rng';
import { shoreOf } from '../sim/shores';
import { fromLine } from '../sim/curve';
import { banked, BRIDGES, TO_COLOSSEUM } from '../bridges/plan';
import type { Blocker } from '../sim/world';
import { AVENUE, buildColosseum, FLOOR } from './colosseum';
import type { Grounds } from './venues';

/**
 * The arena island, out at sea south of the town. It is always there, and never changes. The colosseum takes up the middle of
 * it, with woods and a beach around that. Battles are fought on its floor, a bare circle of dirt with room
 * for thousands. No three.js in here: the battle and the pictures share this plan.
 */

export const ISLAND_NAME = 'The Colosseum';
/** The middle of the island, and how far it reaches. Room for the sea, the fog and the cameras is made for this size. */
const MIDDLE = { x: -40, z: 478 }, SIZE = 250;
/** Things grow on the grass, this share of the way to the shore at most. */
const GRASS = 0.805;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How far from the middle a weapon stand can be with its back against the wall. */
export const AT_THE_WALL = FLOOR.r - 1.6;

/** Something people walk round. */
export interface Obstacle { x: number; z: number; r: number }

const CELL = 4;

/** The end of the bridge from the town, and the path from there to the avenue. Nothing grows on it. */
const WAY = [BRIDGES.gladiator.from, BRIDGES.gladiator.to, ...TO_COLOSSEUM];
const onTheWay = (x: number, z: number, room: number) => WAY.some((p, i) => i > 0 && fromLine({ x, z }, WAY[i - 1], p) < room + (i === 1 ? 7 : 3));

/** Something round to keep a camera out of. */
export interface Bulk { x: number; z: number; r: number; /** Height of its top. */ top: number; /** Low enough to rise over it. Around anything else, a camera has to go. */ low: boolean }

const BULKY = new Set<ModelId>(['boulder', 'rock', 'bush', 'tree_pine', 'tree_oak', 'tree_palm', 'fire_bowl']);

/** A broad top, a long, fat arm in the south-east and a bay beside it. */
export const ISLAND_SHORE = shoreOf(SIZE, 2.6, [[0.7, 0.74, 0.27], [1.02, 0.14, 0.4], [-0.02, -0.15, 0.26], [-0.72, 0.13, 0.3], [-1.5, -0.08, 0.3], [2.35, -0.17, 0.5], [3.95, 0.1, 0.5], [1.75, -0.12, 0.25]]);

export class Island implements Grounds {
  readonly name = ISLAND_NAME;
  readonly x = MIDDLE.x;
  readonly z = MIDDLE.z;
  readonly r = SIZE;
  readonly placements: Placement[] = [];
  readonly obstacles: Obstacle[] = [];
  /** Things that a camera can't look through. */
  readonly blockers: Blocker[] = [];
  /** Everything large enough to fill the picture when a camera gets too close to it. */
  readonly bulky: Bulk[] = [];
  /** How far the floor of the colosseum reaches from the middle. */
  readonly floor = FLOOR.r;
  /** Squares of ground are numbered row by row, `side` to a row. */
  readonly cell = CELL;
  readonly side: number;
  private bumpy: Obstacle[][];

  constructor(private seed = 11) {
    this.side = Math.ceil((this.r * 2.2) / CELL);
    this.grow();
    const { side, obstacles } = this;
    this.bumpy = Array.from({ length: side * side }, () => []);
    for (const o of obstacles) {
      const cells = new Set<number>();
      const reach = o.r + 1;
      for (let dx = -reach; dx <= reach; dx += reach / 2) for (let dz = -reach; dz <= reach; dz += reach / 2) cells.add(this.cellOf(o.x + dx, o.z + dz));
      for (const c of cells) this.bumpy[c].push(o);
    }
  }

  /** How far the water's edge is from the middle, in a direction. */
  shoreAt(angle: number) { return ISLAND_SHORE.at(angle); }

  /** Height of the ground, or -Infinity away from the island. */
  heightAt(x: number, z: number): number {
    const dx = x - this.x, dz = z - this.z;
    const d = Math.hypot(dx, dz);
    if (d > ISLAND_SHORE.most * 1.5) return -Infinity;
    const k = d / this.shoreAt(Math.atan2(dx, dz));
    let land = 1.55 + 0.45 * Math.sin(dx * 0.11 + 0.6) * Math.cos(dz * 0.09) + 0.25 * Math.sin(dx * 0.05 - dz * 0.13);
    // Level under the colosseum and along the avenue.
    const level = Math.max(1 - smooth(FLOOR.level, FLOOR.level + 14, d), dz < 0 ? 1 - smooth(AVENUE.half + 2, AVENUE.half + 9, Math.abs(dx)) : 0);
    land += (FLOOR.y - land) * level;
    const h = -0.35 + (land + 0.35) * (1 - smooth(0.78, 0.98, k)) - 6 * smooth(0.96, 1.4, k);
    // Out in deep water the bridge is none of the island's business, least of all its other end.
    return h > -4 ? banked(x, z, h) : h;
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

  /** The wall round the floor is solid. */
  keepIn(at: { x: number; z: number }) {
    const dx = at.x - this.x, dz = at.z - this.z, d = Math.hypot(dx, dz);
    if (d <= this.floor) return;
    at.x = this.x + (dx * this.floor) / d;
    at.z = this.z + (dz * this.floor) / d;
  }

  /** There is nowhere to hide on the floor. */
  hidesNear(): { x: number; z: number }[] { return []; }

  private grow() {
    const r = makeRng(this.seed);
    const { placements, obstacles, blockers, bulky } = this;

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
    /** Something solid that people walk round. */
    const stand = (model: ModelId, x: number, z: number, size: number, scale = 1, yaw?: number) => {
      put(model, x, z, scale, yaw);
      obstacles.push({ x, z, r: size * scale });
    };
    // Fires on both sides of every gate. The rest of the floor is empty.
    for (let k = 0; k < 4; k++) for (const side of [-1, 1]) { const a = (k * Math.PI) / 2 + side * 0.085; stand('fire_bowl', this.x + Math.sin(a) * (FLOOR.r - 2.2), this.z + Math.cos(a) * (FLOOR.r - 2.2), 1.2, 1, a); }

    const ring = buildColosseum(this.x, this.z, (x, z) => this.heightAt(x, z));
    placements.push(...ring.placements);
    blockers.push(...ring.blockers);
    bulky.push(...ring.bulky);

    // Outside the walls: woods and rocks down to the beach.
    const giants = ring.bulky.filter((b) => b.r > 5);
    const outside = (x: number, z: number, room: number) => free(x, z, room) && !onTheWay(x, z, room) && giants.every((g) => Math.hypot(g.x - x, g.z - z) > g.r + room + 2) && (z > this.z || Math.abs(x - this.x) > 15 + room);
    const edge = () => { const a = r() * Math.PI * 2, d = 153 + Math.sqrt(r()) * (this.shoreAt(a) * GRASS - 153); return { x: this.x + Math.sin(a) * d, z: this.z + Math.cos(a) * d }; };
    for (let i = 0; i < 90; i++) {
      const c = edge();
      if (!outside(c.x, c.z, 5)) continue;
      const kind = pick(r, ['tree_pine', 'tree_oak'] as const);
      for (let k = 0; k < 4 + Math.floor(r() * 5); k++) {
        const x = c.x + (r() - 0.5) * 11, z = c.z + (r() - 0.5) * 11;
        if (outside(x, z, 1.4)) stand(r() < 0.8 ? kind : 'tree_oak', x, z, 0.55, 1 + r() * 0.8);
      }
    }
    for (let i = 0; i < 60; i++) { const { x, z } = edge(); if (outside(x, z, 3)) stand('boulder', x, z, 1.75, 0.6 + r() * 0.9); }
    for (let i = 0; i < 180; i++) { const { x, z } = edge(); if (outside(x, z, 0.8)) put(pick(r, ['bush', 'grass_tuft', 'flowers', 'rock'] as const), x, z, 0.7 + r() * 0.7); }
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2 + r() * 0.05, d = this.shoreAt(a) * (0.86 + r() * 0.06);
      const x = this.x + Math.sin(a) * d, z = this.z + Math.cos(a) * d;
      if ((z > this.z || Math.abs(x - this.x) > 12) && !onTheWay(x, z, 2)) put(r() < 0.65 ? 'tree_palm' : 'rock', x, z, 0.9 + r() * 0.4);
    }
  }
}

/** There is one, and everybody shares it. */
export const ISLAND = new Island();
