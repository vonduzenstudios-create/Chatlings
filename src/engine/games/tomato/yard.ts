import type { Vec3 } from '../../../shared';
import type { Ground, Point } from '../../brawl/ground';
import { FOUNTAIN, SQUARE } from '../../sim/world';
import type { FightKind } from './kinds';

/**
 * Where everything of the tomato fight is in the town square: the heaps, the lorries that bring them, the way of the
 * giant tomato, and the fountain. The rules, the cameras and the pictures all work it out from the same few numbers.
 */

/** The middle of the fight. */
export const YARD = { x: FOUNTAIN.x, y: SQUARE.y, z: FOUNTAIN.z };
/** From the middle: the step round the water, the wall between them, and how near to it people fight. */
export const FOUNT = { step: 6.28, stepY: YARD.y + 0.45, wall: 6, water: 5, waterY: YARD.y + 0.52, surface: YARD.y + 0.78, edge: 7.2 };
/** A heap at its largest. */
export const HEAP = { x: 12.4, r: 2.3, h: 1.65 };

export const at = (angle: number, r: number): Point => ({ x: YARD.x + Math.sin(angle) * r, z: YARD.z + Math.cos(angle) * r });
export const angleOf = (p: Point) => Math.atan2(p.x - YARD.x, p.z - YARD.z);
export const fromMiddle = (p: Point) => Math.hypot(p.x - YARD.x, p.z - YARD.z);
/** The shortest way round from one angle to another. */
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const soft = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };

// --- Lorries ----------------------------------------------------------------

/** `side` is -1 for the west gate and 1 for the east one. `at` is the game time that it begins to tip. In summer `tomatoes` are water balloons, and in winter snowballs. */
export interface Lorry { side: -1 | 1; at: number; load: 'tomatoes' | 'giant' }

/** Seconds from when a lorry comes round the corner until it tips. */
export const ARRIVES = 5.4;
/** Seconds after `at`: when the load slides out, when all of it has, when it drives off, and when it is gone. */
export const POURS: [number, number] = [0.45, 2.3];
const LEAVES = 3, GONE = 7.6;
/** Its middle while it tips, and how far behind that its load comes down. */
const TIPS_AT = 16.7;
const STREET = { x: 24, z: 26, from: 44 };
export const TIPPED = 0.95;

export interface LorryPlace extends Point { yaw: number; /** Radians that the bed is tipped. */ tilt: number; /** 1 full, 0 empty. */ load: number; speed: number }

/** Up the street, a handbrake turn, and backwards into the square. Null while it is nowhere to be seen. */
export function lorryAt({ side, at }: Lorry, time: number): LorryPlace | null {
  const t = time - at;
  if (t < -ARRIVES || t > GONE) return null;
  const tilt = TIPPED * (soft(t / 0.9) - soft((t - LEAVES + 0.4) / 1.4)), load = 1 - soft((t - POURS[0]) / (POURS[1] - POURS[0]));
  const north = Math.PI, out = side * (Math.PI / 2);
  const place = (x: number, z: number, yaw: number, speed: number): LorryPlace => ({ x: side * x, z, yaw, tilt, load, speed });
  /** Along the southern street, round the corner and up beside the square. `s` is metres from where it is first seen. */
  const street = (s: number, away: boolean): LorryPlace => {
    const first = STREET.from - STREET.x, round = 3, d = s - (first - round);
    const turn = clamp(d / (round * 1.57)), a = (turn * Math.PI) / 2;
    const x = d < 0 ? STREET.from - s : STREET.x + round * (1 - Math.sin(a)), z = d < 0 ? STREET.z : STREET.z - round * (1 - Math.cos(a)) - Math.max(0, d - round * 1.57);
    const into = -side * (Math.PI / 2), yaw = into + turnTo(into, north) * turn;
    return place(x, z, away ? yaw + Math.PI : yaw, away ? 9 : 11);
  };
  const long = STREET.from - STREET.x - 3 + 3 * 1.57 + (STREET.z - 3 - YARD.z);
  const comes = 3.2, skids = 0.55;
  if (t < 0) {
    const k = t + ARRIVES;
    // It brakes hard at the end of the street.
    if (k < comes) { const u = k / comes; return street(long * (u < 0.8 ? u * 1.12 : 0.896 + 0.104 * (1 - (1 - (u - 0.8) / 0.2) ** 2)), false); }
    if (k < comes + skids) return place(STREET.x, YARD.z, north + turnTo(north, out) * soft((k - comes) / skids), 4);
    const back = soft((k - comes - skids) / (ARRIVES - comes - skids));
    return place(STREET.x + (TIPS_AT - STREET.x) * back, YARD.z, out, back > 0 && back < 1 ? -4.5 : 0);
  }
  if (t < LEAVES) return place(TIPS_AT + Math.sin(clamp(t / 0.4) * Math.PI) * 0.12, YARD.z, out, 0);
  const k = t - LEAVES;
  if (k < 1.3) return place(TIPS_AT + (STREET.x - TIPS_AT) * (k / 1.3) ** 1.6, YARD.z, out, 6);
  // Turns south on the spot, tyres squealing, and is off.
  if (k < 1.7) return place(STREET.x, YARD.z, out + turnTo(out, 0) * soft((k - 1.3) / 0.4), 4);
  return street(Math.max(0, long - (k - 1.7) * 13), true);
}

/** How much of its load a lorry has added to its heap, from 0 to 1. */
export const heaped = (l: Lorry, time: number) => (l.load === 'giant' ? 0 : soft((time - l.at - POURS[0]) / (POURS[1] - POURS[0])));
export const heapOf = (side: number): Point => ({ x: side * HEAP.x, z: YARD.z });

// --- The giant tomato ---------------------------------------------------------

/** Rolls out of a lorry and round the monument, until it bursts in the south. */
export interface Giant { side: -1 | 1; /** Which way round: 1 turns towards the east when it is in the south. */ way: -1 | 1; laps: number; /** When it hits the ground and rolls. */ at: number; burstsAt: number }

export const GIANT = { r: 1.75, ring: 8.75 };
/** Metres per second once it is rolling. */
const ROLLS = 8.2, STARTS = 1.1;

export function makeGiant(side: -1 | 1, way: -1 | 1, at: number): Giant {
  // It ends where the most people can see it, after at least three quarters of a lap.
  const from = side * (Math.PI / 2);
  let sweep = way > 0 ? -from : from;
  while (sweep < Math.PI * 1.3) sweep += Math.PI * 2;
  return { side, way, laps: sweep / (Math.PI * 2), at, burstsAt: at + RUN_UP / 4.1 + STARTS * 0.5 + (sweep * GIANT.ring) / ROLLS };
}
/** From the lorry to the ring. */
const RUN_UP = HEAP.x + 0.6 - GIANT.ring;

export interface GiantPlace extends Vec3 { yaw: number; roll: number; angle: number; /** Metres rolled on the ring, below 0 before it is there. */ s: number; speed: number }

/** Null before it has left the lorry and after it has burst. */
export function giantAt(g: Giant, time: number): GiantPlace | null {
  const t = time - g.at;
  if (t < 0 || time >= g.burstsAt) return null;
  const from = g.side * (Math.PI / 2), before = RUN_UP / 4.1, y = YARD.y + GIANT.r;
  if (t < before) {
    const d = 4.1 * t;
    return { x: g.side * (HEAP.x + 0.6 - d), y: y + Math.max(0, 1.1 * (1 - t / 0.35) ** 2 * Number(t < 0.35)), z: YARD.z, yaw: -g.side * (Math.PI / 2), roll: d / GIANT.r, angle: from, s: d - RUN_UP, speed: 4.1 };
  }
  // It has to pick up speed first.
  const k = t - before, s = k < STARTS ? (ROLLS * k * k) / (2 * STARTS) : ROLLS * (k - STARTS / 2);
  const angle = from + (g.way * s) / GIANT.ring, p = at(angle, GIANT.ring);
  return { ...p, y: y + Math.abs(Math.sin(s * 0.55)) * 0.22, yaw: angle + g.way * (Math.PI / 2), roll: (RUN_UP + s) / GIANT.r, angle, s, speed: ROLLS };
}

// --- Cleaning up ---------------------------------------------------------------

/** The fountain washes everything clean again. How far out its water has come, so many seconds after it began. */
export const WASHES = { reach: 34, takes: 4.2, after: 0.7 };
export const washedTo = (since: number) => (since < WASHES.after ? 0 : WASHES.reach * clamp((since - WASHES.after) / WASHES.takes) ** 1.25);

// --- Standing and running about -------------------------------------------------

const APART = 0.84;
/** Every place where somebody can stand, in even rows, and the ways between them. */
export class Field {
  readonly places: Point[] = [];
  /** The same, in the order in which people gather: near the fountain, on the side of the sea. */
  readonly waits: Point[];
  /** Where those sit who are out: at the edge, the outermost first. */
  readonly sides: Point[];

  constructor(private ground: Ground) {
    for (let row = 0; SQUARE.z0 + 0.6 + row * APART < SQUARE.z1 - 0.5; row++) for (let x = SQUARE.x0 + 0.6 + (row % 2) * (APART / 2); x < SQUARE.x1 - 0.6; x += APART) {
      const p = { x, z: SQUARE.z0 + 0.6 + row * APART };
      if (this.free(p)) this.places.push(p);
    }
    // Clear of where the lorries come in, and of where they tip.
    const open = this.places.filter((p) => !(Math.abs(p.z - YARD.z) < 1.8 && Math.abs(p.x) > 8.6) && Math.hypot(Math.abs(p.x) - HEAP.x, p.z - YARD.z) > HEAP.r + 1);
    const late = new Map(open.map((p, i) => [p, Math.abs(fromMiddle(p) - 9.4) + (p.z < YARD.z ? 2.4 : 0) + ((i * 0.618) % 1) * 1.6]));
    this.sides = open.filter((p) => fromMiddle(p) > 12.6).sort((a, b) => fromMiddle(b) - fromMiddle(a));
    this.waits = open.sort((a, b) => late.get(a)! - late.get(b)!);
  }

  free(p: Point) { return p.x > SQUARE.x0 + 0.4 && p.x < SQUARE.x1 - 0.4 && p.z > SQUARE.z0 + 0.4 && p.z < SQUARE.z1 - 0.4 && fromMiddle(p) > FOUNT.edge - 0.1 && !this.ground.isTaken(p); }

  clear(a: Point, b: Point) {
    const long = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(long / 0.45);
    for (let k = 1; k <= steps; k++) if (!this.free({ x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps }) && (k * long) / steps > 0.8) return false;
    return true;
  }

  /** Straight there, or else round the fountain. */
  route(a: Point, b: Point): Point[] {
    if (this.clear(a, b)) return [b];
    const from = angleOf(a), turn = turnTo(from, angleOf(b)), steps = Math.ceil(Math.abs(turn) / 0.4);
    const way = Array.from({ length: steps + 1 }, (_, k) => at(from + (turn * k) / Math.max(1, steps), 8.8));
    // No further round than needed.
    let first = 0;
    for (let k = way.length - 1; k > 0; k--) if (this.clear(a, way[k])) { first = k; break; }
    const last = way.findIndex((p, k) => k >= first && this.clear(p, b));
    return [...way.slice(first, last < 0 ? undefined : last + 1), b];
  }
}

/** Is the monument in the middle in the way of a throw? */
export function blocked(a: Point, b: Point): boolean {
  const dx = b.x - a.x, dz = b.z - a.z, k = clamp(((YARD.x - a.x) * dx + (YARD.z - a.z) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(a.x + dx * k - YARD.x, a.z + dz * k - YARD.z) < 3.1;
}

/** What the page needs to draw and film it. Everything else follows from the time. */
export interface TomatoFacts {
  kind: FightKind;
  lorries: Lorry[];
  /** How much is left of the heaps, from 0 to 1, on top of what the lorries have just brought. */
  supply: number;
  giant: Giant | null;
  /** Game time that throwing began. */
  from: number | null;
  /** Splats on the ground so far. */
  splats: number;
  /** How red the fountain is, from 0 to 1. Only tomatoes do that. */
  soup: number;
  washAt: number | null;
  /** Where those are who are still in it. */
  hold: { x: number; z: number; r: number };
}
