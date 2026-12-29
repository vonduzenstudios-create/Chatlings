import type { Placement } from '../../shared';
import { MODELS, type ModelId } from '../../models/catalogue';
import { between, makeRng, pick, type Rng } from '../sim/rng';
import type { Blocker } from '../sim/world';
import { AVENUE, buildColosseum, FLOOR, PLAZA, ROAD, type Land } from './colosseum';
import type { Circle } from './storm';
import type { Grounds } from './venues';

/**
 * The arena island, out at sea south of the town. It is always there, and never changes. The colosseum takes up the middle of
 * it, with woods and a beach around that. Battles are fought on its floor, which has room for thousands: small ones on another
 * part of it each time, so the landscape differs. No three.js in here: the battle and the pictures share this plan.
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

/** How far from the middle people land, and so how large the first safe circle is. */
export const battleRadius = (entered: number) => Math.min(LARGEST, 26 + 3.4 * Math.sqrt(entered));
/** The storm begins a little outside of that, and still in front of the wall. */
export const LARGEST = FLOOR.r - 7;

/** Something people walk round. */
export interface Obstacle { x: number; z: number; r: number }

interface Hill { x: number; z: number; r: number; h: number }

const CELL = 4;

/** Something round to keep a camera out of. */
export interface Bulk { x: number; z: number; r: number; /** Height of its top. */ top: number; /** Low enough to rise over it. Around anything else, a camera has to go. */ low: boolean }

const BULKY = new Set<ModelId>(['ruin', 'boulder', 'rock', 'bush', 'barricade', 'tree_pine', 'tree_oak', 'tree_palm', 'champion_statue', 'arena_column', 'arena_urn', 'giant_helmet', 'ice_spire', 'ember_rock', 'fire_bowl', 'volcano']);

export class Island implements Grounds {
  readonly name = ISLAND_NAME;
  readonly x = MIDDLE.x;
  readonly z = MIDDLE.z;
  readonly grass: number;
  readonly r = SIZE;
  readonly placements: Placement[] = [];
  readonly obstacles: Obstacle[] = [];
  /** Places to crouch out of sight: beside a bush, or behind a boulder. */
  readonly hides: { x: number; z: number }[] = [];
  /** Things that a camera can't look through. */
  readonly blockers: Blocker[] = [];
  /** Everything large enough to fill the picture when a camera gets too close to it. */
  readonly bulky: Bulk[] = [];
  readonly hills: Hill[] = [];
  /** Hills are counted from the middle, and so is this. */
  readonly floor = FLOOR.r;
  /** Squares of ground are numbered row by row, `side` to a row. */
  readonly cell = CELL;
  readonly side: number;
  private bumpy: Obstacle[][];
  private quiet: { x: number; z: number }[][];

  constructor(private seed = 11) {
    this.grass = this.r * GRASS;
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
    // Level under the colosseum and along the avenue.
    const level = Math.max(1 - smooth(FLOOR.level, FLOOR.level + 14, d), dz < 0 ? 1 - smooth(AVENUE.half + 2, AVENUE.half + 9, Math.abs(dx)) : 0);
    land += (FLOOR.y - land) * level;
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

  /** The wall round the floor is solid. */
  keepIn(at: { x: number; z: number }) {
    const dx = at.x - this.x, dz = at.z - this.z, d = Math.hypot(dx, dz);
    if (d <= this.floor) return;
    at.x = this.x + (dx * this.floor) / d;
    at.z = this.z + (dz * this.floor) / d;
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
    const off = (h: { x: number; z: number }) => [Math.abs(h.x - this.x), Math.abs(h.z - this.z)];

    // Mounds on the floor, clear of the roads and the wall. They come first, because everything stands on them.
    for (let i = 0; i < 200 && hills.length < 11; i++) {
      const a = r() * Math.PI * 2, d = 26 + r() * 56;
      const hill = { x: this.x + Math.sin(a) * d, z: this.z + Math.cos(a) * d, r: between(r, 12, 19), h: between(r, 1.3, 2.8) };
      if (Math.min(...off(hill)) < hill.r + ROAD || d + hill.r > FLOOR.r - 3 || hills.some((h) => Math.hypot(h.x - hill.x, h.z - hill.z) < h.r + hill.r)) continue;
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
    /** Something solid that people walk round. */
    const stand = (model: ModelId, x: number, z: number, size: number, scale = 1, yaw?: number) => {
      put(model, x, z, scale, yaw);
      obstacles.push({ x, z, r: size * scale });
    };
    /** Room to crouch on the side away from the middle, or anywhere next to it. */
    const hideBy = (x: number, z: number, away: number, a = Math.atan2(x - this.x, z - this.z)) => hides.push({ x: x + Math.sin(a) * away, z: z + Math.cos(a) * away });
    /** Tries for places in one of the landscapes, off the roads, with some room around each. */
    const scatter = (land: Land, tries: number, room: number, place: (x: number, z: number) => void, from = PLAZA + 4) => {
      for (let i = 0; i < tries; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(from * from + r() * ((FLOOR.r - 5) ** 2 - from * from)), dx = Math.abs(Math.sin(a) * d), dz = Math.abs(Math.cos(a) * d);
        if (Math.min(dx, dz) < ROAD + room * 0.6 + 0.6) continue;
        const [kx, kz] = QUARTER[land], x = this.x + dx * kx, z = this.z + dz * kz;
        if (d + room < FLOOR.r - 1.5 && free(x, z, room)) place(x, z);
      }
    };

    // The statue every fighter wants to stand under, with fires around it.
    put('champion_statue', this.x, this.z, 2.1, 0);
    obstacles.push({ x: this.x, z: this.z, r: 2.9 });
    blockers.push({ x0: this.x - 2, x1: this.x + 2, z0: this.z - 2, z1: this.z + 2, h: this.heightAt(this.x, this.z) + 10 });
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; stand('fire_bowl', this.x + Math.sin(a) * (PLAZA - 1.6), this.z + Math.cos(a) * (PLAZA - 1.6), 1.2); }
    // Broken columns along the roads, thicker towards the gates.
    for (let k = 0; k < 4; k++) for (let d = 26; d < 92; d += 13) for (const side of [-1, 1]) {
      if (r() < 0.25) continue;
      const s = Math.sin((k * Math.PI) / 2), c = Math.cos((k * Math.PI) / 2), out = side * (ROAD + 2.2);
      const x = this.x + s * d + c * out, z = this.z + c * d - s * out;
      stand('arena_column', x, z, 1.15);
      if (r() < 0.5) hideBy(x, z, 1.8, r() * 7);
    }

    // One large thing in each landscape, to tell them apart from far away.
    const landmark = (land: Land, model: ModelId, scale: number, size: number) => {
      const [kx, kz] = QUARTER[land], x = this.x + kx * 40, z = this.z + kz * 40;
      stand(model, x, z, size, scale);
      for (let k = 0; k < 6; k++) hideBy(x, z, size * scale + 0.8, k);
    };
    landmark('wilds', 'tree_oak', 3.6, 0.42);
    landmark('frost', 'ice_spire', 2.3, 1.5);
    landmark('ashes', 'volcano', 1, 6.3);

    // The Sands: bones, a helmet that a giant lost, and urns large enough to hide behind.
    scatter('sands', 14, 9.5, (x, z) => {
      if (placements.some((p) => p.model === 'beast_bones')) return;
      const yaw = r() * 7, s = Math.sin(yaw), c = Math.cos(yaw);
      put('beast_bones', x, z, 1, yaw);
      obstacles.push({ x: x + s * 6.8, z: z + c * 6.8, r: 1.9 });
      for (const [k, i] of [[-1, 0], [1, 0], [-1, 1], [1, 1], [-1, 3], [1, 3]]) { const px = k * 3.4, pz = 3.6 - i * 1.65; obstacles.push({ x: x + s * pz + c * px, z: z + c * pz - s * px, r: 0.45 }); hides.push({ x: x + s * pz + c * px * 0.65, z: z + c * pz - s * px * 0.65 }); }
      blockers.push({ x0: x - 5, x1: x + 5, z0: z - 5, z1: z + 5, h: 8, open: true });
      bulky.push({ x, z, r: 5, top: this.heightAt(x, z) + 7, low: false });
    }, 35);
    scatter('sands', 8, 6, (x, z) => { if (placements.filter((p) => p.model === 'giant_helmet').length < 2) { stand('giant_helmet', x, z, 3); for (const a of [0, 2, 4]) hideBy(x, z, 3.8, a); } });
    scatter('sands', 55, 3.4, (x, z) => { for (let k = 0; k < 2; k++) { const px = x + k * 1.6, pz = z + r(); stand('arena_urn', px, pz, 0.85); } hideBy(x, z, 1.6); });
    scatter('sands', 9, 3.4, (x, z) => stand('barricade', x, z, 1.1));
    scatter('sands', 14, 4, (x, z) => stand('tree_palm', x, z, 0.55, between(r, 1, 1.5)));

    // The Wilds: woods with clearings to fight and film in, and what is left of old towers.
    scatter('wilds', 6, 8, (x, z) => {
      if (placements.filter((p) => p.model === 'ruin').length >= 2) return;
      stand('ruin', x, z, 2.6);
      const half = 1.9, y = this.heightAt(x, z);
      blockers.push({ x0: x - half, x1: x + half, z0: z - half, z1: z + half, h: y + 2.6 });
      for (let k = 0; k < 3; k++) hideBy(x, z, 3.3, k * 2.1);
    });
    scatter('wilds', 26, 6.5, (cx, cz) => {
      const kind = pick(r, ['tree_oak', 'tree_oak', 'tree_palm'] as const);
      for (let k = 0; k < 3 + Math.floor(r() * 3); k++) {
        const x = cx + (r() - 0.5) * 8, z = cz + (r() - 0.5) * 8;
        if (free(x, z, 1.6) && Math.min(...off({ x, z })) > ROAD + 1.5) stand(kind, x, z, 0.5, 0.9 + r() * 0.7);
      }
    });
    scatter('wilds', 60, 1.6, (x, z) => { put('bush', x, z, 1 + r() * 0.6); hideBy(x, z, 0.55, r() * 7); });
    scatter('wilds', 90, 0.4, (x, z) => put(pick(r, ['grass_tuft', 'grass_tuft', 'flowers', 'stump'] as const), x, z, 0.6 + r() * 0.6));

    // The Frost: spires of ice between dark firs.
    scatter('frost', 60, 4.2, (x, z) => { const scale = 0.6 + r() * 0.95; stand('ice_spire', x, z, 1.5, scale); hideBy(x, z, 1.5 * scale + 0.7); });
    scatter('frost', 24, 5, (cx, cz) => {
      for (let k = 0; k < 3; k++) {
        const x = cx + (r() - 0.5) * 7, z = cz + (r() - 0.5) * 7;
        if (free(x, z, 1.6) && Math.min(...off({ x, z })) > ROAD + 1.5) stand('tree_pine', x, z, 0.5, 0.9 + r() * 0.6);
      }
    });
    scatter('frost', 26, 2.4, (x, z) => { const scale = 0.5 + r() * 0.3; stand('boulder', x, z, 1.75, scale); hideBy(x, z, 1.75 * scale + 0.7); });

    // The Ashes: black rocks with fire in their cracks, and pools of it.
    scatter('ashes', 20, 5.5, (x, z) => { if (placements.filter((p) => p.model === 'lava_pool').length < 7) stand('lava_pool', x, z, 3.3); });
    scatter('ashes', 75, 3.8, (x, z) => { const scale = 0.65 + r() * 1.1; stand('ember_rock', x, z, 1.45, scale); hideBy(x, z, 1.45 * scale + 0.7); });
    scatter('ashes', 12, 3.4, (x, z) => stand('barricade', x, z, 1.1));
    scatter('ashes', 24, 1.6, (x, z) => { stand('ember_rock', x, z, 1.45, 0.35 + r() * 0.15); hideBy(x, z, 1.1); });
    scatter('ashes', 30, 0.5, (x, z) => put('stump', x, z, 0.5 + r() * 0.5));

    const ring = buildColosseum(this.x, this.z, (x, z) => this.heightAt(x, z));
    placements.push(...ring.placements);
    blockers.push(...ring.blockers);
    bulky.push(...ring.bulky);

    // Outside the walls: woods and rocks down to the beach.
    const giants = ring.bulky.filter((b) => b.r > 5);
    const outside = (x: number, z: number, room: number) => free(x, z, room) && giants.every((g) => Math.hypot(g.x - x, g.z - z) > g.r + room + 2) && (z > this.z || Math.abs(x - this.x) > 15 + room);
    const edge = () => { const a = r() * Math.PI * 2, d = 153 + r() * (this.grass - 153); return { x: this.x + Math.sin(a) * d, z: this.z + Math.cos(a) * d }; };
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
      if (z > this.z || Math.abs(x - this.x) > 12) put(r() < 0.65 ? 'tree_palm' : 'rock', x, z, 0.9 + r() * 0.4);
    }
  }
}

const QUARTER: Record<Land, readonly [number, number]> = { wilds: [1, 1], sands: [1, -1], frost: [-1, -1], ashes: [-1, 1] };

/** There is one, and everybody shares it. */
export const ISLAND = new Island();

/** The part of the floor that a battle is fought on. */
export function fieldFor(random: Rng, entered: number): Circle {
  const r = battleRadius(entered), far = Math.max(0, LARGEST - r);
  let x = ISLAND.x, z = ISLAND.z;
  for (let tries = 0; tries < 40; tries++) {
    const a = random() * Math.PI * 2, d = Math.sqrt(random()) * far;
    x = ISLAND.x + Math.sin(a) * d;
    z = ISLAND.z + Math.cos(a) * d;
    // Room in the middle for the racks and the first rush.
    if (ISLAND.isClear(x, z, 5.5)) break;
  }
  return { x, z, r };
}
