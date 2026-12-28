import type { Point } from '../../brawl/ground';
import { between, makeRng } from '../../sim/rng';
import { SHORE_Z } from '../../sim/world';

/**
 * The frozen bay: a round field of floes west of the pier, and the shelf of ice that joins it to the beach
 * until the game begins. The rules and the pictures both make it from the same two numbers.
 */

/** Height that people stand at on the ice, and how thick it is. */
export const ICE_TOP = -0.1;
export const ICE_DEPTH = 0.62;
/** From the middle of one floe to the next. */
const SPACING = 3.4;
/** The field never comes nearer to the pier than this, which leaves the ducks their corner of the bay. */
const EAST = 11;
/** The end of the field nearest the beach. The anglers who wade out stand in front of it. */
const NEAR = 59.5;
/** Where the shelf begins. */
export const SHELF_FROM = SHORE_Z + 0.5;
const MOST_FLOES = 950;

export interface Floe extends Point {
  i: number;
  /** Its outline, measured from its middle, going round one way. */
  corners: Point[];
  /** Floes that share a side with it. */
  links: number[];
  /** Floes with one other in between: a leap away. */
  leaps: number[];
  /** Metres from its middle to its nearest side. */
  room: number;
  /** Part of the shelf, which gives way as the game begins. */
  shelf: boolean;
}

export const floesFor = (players: number) => Math.min(MOST_FLOES, Math.round(26 + players * 0.55));

/** Moves the corners of a floe apart from its neighbours'. */
const SEAM = 0.05;

export class IceField {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly floes: Floe[] = [];
  /** The first ones are the field. The shelf comes after them. */
  readonly count: number;
  private cells = new Map<number, number[]>();

  constructor(readonly seed: number, readonly players: number) {
    const random = makeRng(seed);
    const area = SPACING * SPACING * Math.sqrt(0.75);
    this.r = Math.sqrt((floesFor(players) * area) / Math.PI);
    this.x = EAST - this.r;
    this.z = NEAR + this.r;
    const field: Point[] = [], shelf: Point[] = [];
    const turn = between(random, 0, Math.PI * 2);
    const rows = Math.ceil((this.r + 8) / (SPACING * Math.sqrt(0.75)));
    for (let j = -rows; j <= rows; j++) for (let i = -rows; i <= rows; i++) {
      const x = this.x + (i + (j & 1) / 2) * SPACING + between(random, -0.75, 0.75);
      const z = this.z + j * SPACING * Math.sqrt(0.75) + between(random, -0.75, 0.75);
      const a = Math.atan2(x - this.x, z - this.z), d = Math.hypot(x - this.x, z - this.z);
      if (d < this.r * (1 + 0.05 * Math.sin(3 * a + turn) + 0.03 * Math.sin(7 * a))) field.push({ x, z });
      else if (z < this.z && z > SHELF_FROM + 1 && Math.abs(x - this.x) < this.r + 1.5) shelf.push({ x, z });
    }
    this.count = field.length;
    const all = [...field, ...shelf];
    all.forEach((p, i) => {
      const key = keyOf(p.x, p.z);
      this.cells.set(key, [...(this.cells.get(key) ?? []), i]);
    });
    all.forEach((_, i) => this.floes.push(this.cut(all, i, i >= field.length, random)));
    // A side that is only just too short for one of the two counts for neither, and the shelf doesn't last.
    for (const f of this.floes) f.links = f.links.filter((l) => !this.floes[l].shelf && this.floes[l].links.includes(f.i));
    for (const f of this.floes) {
      const near = new Set(f.links);
      f.leaps = [...new Set(f.links.flatMap((l) => this.floes[l].links))]
        .filter((o) => o !== f.i && !near.has(o) && !this.floes[o].shelf && Math.hypot(this.floes[o].x - f.x, this.floes[o].z - f.z) < SPACING * 2.2);
    }
  }

  /** Everything nearer to this floe's middle than to any other's. */
  private cut(all: Point[], i: number, shelf: boolean, random: () => number): Floe {
    const { x, z } = all[i];
    // Floes at the rim have no neighbour to stop them, so they end in a ragged edge of their own.
    let corners: (Point & { with: number })[] = Array.from({ length: 11 }, (_, k) => {
      const a = (k / 11) * Math.PI * 2, d = between(random, 2, 2.6);
      return { x: Math.sin(a) * d, z: Math.max(Math.cos(a) * d, SHELF_FROM - z), with: -1 };
    });
    for (const o of this.near(x, z)) {
      if (o === i) continue;
      const nx = all[o].x - x, nz = all[o].z - z, l = Math.hypot(nx, nz), half = l / 2 - SEAM;
      if (l > 5.4) continue;
      const beyond = (p: Point) => (p.x * nx + p.z * nz) / l - half;
      const next: typeof corners = [];
      corners.forEach((a, k) => {
        const b = corners[(k + 1) % corners.length], da = beyond(a), db = beyond(b);
        // Each corner carries the neighbour behind the side that starts at it.
        if (da <= 0) next.push(a);
        if (da <= 0 !== db <= 0) {
          const t = da / (da - db);
          next.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, with: da <= 0 ? o : a.with });
        }
      });
      corners = next;
    }
    const links = new Set<number>();
    let room = Infinity;
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % corners.length], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (a.with >= 0 && l > 0.6) links.add(a.with);
      if (l > 0.05) room = Math.min(room, Math.abs(a.x * b.z - a.z * b.x) / l);
    });
    return { i, x, z, corners: corners.map((c) => ({ x: c.x, z: c.z })), links: [...links], leaps: [], room, shelf };
  }

  /** Numbers of the floes whose middles are within about 6 m. */
  private near(x: number, z: number): number[] {
    const out: number[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...(this.cells.get(keyOf(x + i * CELL, z + j * CELL)) ?? []));
    return out;
  }

  /** The floe here, whether or not it is still in one piece. Null in open water. */
  at(x: number, z: number): Floe | null {
    let best: Floe | null = null, bestD = 2.4;
    for (const i of this.near(x, z)) {
      const f = this.floes[i], d = Math.hypot(f.x - x, f.z - z);
      if (d < bestD) [best, bestD] = [f, d];
    }
    return best;
  }
}

const CELL = 6;
const keyOf = (x: number, z: number) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);

let latest: IceField | null = null;
/** The field for these numbers. Keeps the latest one, because everybody asks for the same. */
export const iceField = (seed: number, players: number) => (latest?.seed === seed && latest.players === players ? latest : (latest = new IceField(seed, players)));

/** The point on a floe's edge that is nearest to somewhere, and the way out from it. */
export function edgeOf(f: Floe, x: number, z: number): Point & { outX: number; outZ: number } {
  let best = { x: f.x, z: f.z, outX: 0, outZ: 1 }, bestD = Infinity;
  f.corners.forEach((a, k) => {
    const b = f.corners[(k + 1) % f.corners.length], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    if (l < 0.05) return;
    const t = Math.min(0.85, Math.max(0.15, ((x - f.x - a.x) * dx + (z - f.z - a.z) * dz) / (l * l)));
    const px = f.x + a.x + dx * t, pz = f.z + a.z + dz * t, d = Math.hypot(px - x, pz - z);
    // Whichever of the two normals points away from the middle.
    const side = Math.sign(a.x * dz - a.z * dx) || 1;
    if (d < bestD) [best, bestD] = [{ x: px, z: pz, outX: (side * dz) / l, outZ: (-side * dx) / l }, d];
  });
  return best;
}

/** What the cameras, the pictures and the sound are told about the ice. */
export interface IceFacts {
  /** For `iceField`. */
  seed: number;
  players: number;
  /** One character for each floe of the field: 9 is sound, 0 is about to go, and x has gone. */
  health: string;
  /** Floes that give way soon or gave way a moment ago, with the game time that they do. The first cracks show a second earlier. */
  breaks: [floe: number, at: number][];
  /** Game times that the frost starts to spread from the beach, and that the shelf gives way. */
  freezesAt: number;
  shelfGoesAt: number;
  /** A crack that runs right across the field from one end to the other. */
  bolt: { at: number; x0: number; z0: number; x1: number; z1: number } | null;
  /** Everybody who is still on the ice is in this circle. */
  hold: { x: number; z: number; r: number };
}

/** Seconds that the frost takes to cover the bay, and that a floe takes to give way once it starts. */
export const FREEZES_FOR = 4;
export const GIVES_WAY = 1.1;
/** Metres per second that a bolt runs. */
export const BOLT_SPEED = 34;
