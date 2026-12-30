import { angleOf, KITCHEN, lengthOf, outOf, polar, route, wrap, DOORS, type Point } from './kitchen';

/**
 * Where Gorgon Ramsay is and where he looks, and where the porters are with their carts. The game plans every step and
 * every glare ahead, so that the rules, the cameras, the sound and the pictures all work it out from the same few numbers.
 */

/** A moment on his way: game time, and where he is by then. */
export type Step = [at: number, x: number, z: number];
/** One sweep of his eyes. From `from` on his snakes hiss. His eyes burn from `hit` until `until`, while he turns his head from `a` to `b`. */
export interface Glare { from: number; hit: number; until: number; a: number; b: number }
/** A cart on its way to fetch somebody: which porter, by which door, whom, where to, and when it leaves, is there, turns round, and is back. */
export interface Haul { n: number; door: 0 | 1; who: number[]; x: number; z: number; out: number; there: number; back: number; home: number }

export interface CookoffFacts {
  /** How many serving counters are open, and how many dishes each has had. */
  dishes: number[];
  walk: Step[];
  glares: Glare[];
  /** How far his eyes reach. */
  range: number;
  /** While somebody's shiny pan has turned him to stone himself. */
  stone: [from: number, until: number] | null;
  hauls: Haul[];
  /** Three cooks of the best team show their dishes at the end: when he tastes whose, and what he makes of it. */
  tastes: Taste[];
  /** The team that has won, once time is up. Before that -1. */
  won: number;
  /** Who has been turned to stone in this glare. */
  hits: number;
  /** When it all began, when the cooking begins and when it is over. */
  began: number; cook: number; ends: number;
}
export interface Taste { id: number; at: number; dish: string; verdict: string }

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const soft = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** Half of how wide his glare is, in radians, and how high above the ground his eyes are. */
export const HALF = 0.34, EYES = 4.35;
/** Seconds of hissing before a glare, and of the lid opening before he is to be seen. */
export const HISS = 1.35;
/** How long his tail is, from the middle of his body. */
export const TAIL = 8.4;
/** Where he stands on the stage. */
export const THRONE: Point = { x: KITCHEN.x, z: KITCHEN.z - 1.2 };

/** The stage is a step up, with a ramp round it. */
export const floorAt = (x: number, z: number) => KITCHEN.high * clamp((KITCHEN.stage + 1.5 - Math.hypot(x - KITCHEN.x, z - KITCHEN.z)) / 1.5);

/** Where he is on his way at any time. Before and after it he stands at the ends of it. */
export function stepAt(walk: readonly Step[], time: number): Point {
  if (!walk.length) return THRONE;
  if (time <= walk[0][0]) return { x: walk[0][1], z: walk[0][2] };
  for (let i = 1; i < walk.length; i++) {
    const [t1, x1, z1] = walk[i], [t0, x0, z0] = walk[i - 1];
    if (time > t1) continue;
    const k = t1 > t0 ? (time - t0) / (t1 - t0) : 1;
    return { x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k };
  }
  const last = walk[walk.length - 1];
  return { x: last[1], z: last[2] };
}

/** Which way he is going, or was going when he last did. */
function headingAt(walk: readonly Step[], time: number): number {
  const a = stepAt(walk, time - 0.35), b = stepAt(walk, time + 0.35);
  if (Math.hypot(b.x - a.x, b.z - a.z) > 0.15) return Math.atan2(b.x - a.x, b.z - a.z);
  let yaw = 0;
  for (let i = 1; i < walk.length && walk[i - 1][0] <= time; i++) {
    const dx = walk[i][1] - walk[i - 1][1], dz = walk[i][2] - walk[i - 1][2];
    if (Math.hypot(dx, dz) > 0.05) yaw = Math.atan2(dx, dz);
  }
  return yaw;
}

export interface ChefPose {
  x: number; y: number; z: number;
  /** Which way his body faces, and his eyes. */
  yaw: number; look: number;
  /** Metres per second. */
  speed: number;
  /** 0 to 1: his snakes are up and hissing, and his eyes burn. */
  hiss: number; burn: number;
  /** 0 to 1: how much of him is stone. */
  stone: number;
  /** 0 to 1: how far he bends down to a dish. */
  bow: number;
}

type Moves = Pick<CookoffFacts, 'walk' | 'glares' | 'stone' | 'tastes'>;
export const glareAt = (f: Pick<CookoffFacts, 'glares'>, time: number) => f.glares.find((g) => time >= g.from && time < g.until + 0.6) ?? null;
/** Where the middle of a glare points to by then. */
export const sweepAt = (g: Glare, time: number) => g.a + wrap(g.b - g.a) * clamp((time - g.hit) / (g.until - g.hit));

export function chefAt(f: Moves, time: number): ChefPose {
  const { x, z } = stepAt(f.walk, time), next = stepAt(f.walk, time + 0.1), g = glareAt(f, time);
  let yaw = headingAt(f.walk, time), look = yaw, hiss = 0, burn = 0, bow = 0;
  if (g) {
    const k = soft((time - g.from) / 0.7) * (1 - soft((time - g.until) / 0.6)), middle = g.a + wrap(g.b - g.a) / 2;
    look = yaw + wrap(sweepAt(g, time) - yaw) * k;
    yaw += wrap(middle - yaw) * k;
    hiss = k;
    burn = soft((time - g.hit + 0.08) / 0.16) * (1 - soft((time - g.until) / 0.15));
  }
  if (f.tastes.length) {
    // He faces the cooks, and whoever else is watching.
    yaw = look = yaw * (1 - soft((time - f.tastes[0].at + 1.8) / 0.7));
    for (const t of f.tastes) bow = Math.max(bow, soft((time - t.at + 0.6) / 0.6) * (1 - soft((time - t.at - 0.7) / 0.5)));
  }
  const s = f.stone, stone = s ? soft((time - s[0]) / 0.5) * (1 - soft((time - s[1]) / 0.6)) : 0;
  return { x, y: floorAt(x, z), z, yaw, look, speed: Math.hypot(next.x - x, next.z - z) / 0.1, hiss, burn, stone, bow };
}

/** Is this within his glare? What stands in the way is another question. */
export function inGlare(g: Glare, chef: Point, range: number, time: number, p: Point, slack = 0): boolean {
  if (time < g.hit || time > g.until) return false;
  const far = Math.hypot(p.x - chef.x, p.z - chef.z);
  return far < range + slack && Math.abs(wrap(Math.atan2(p.x - chef.x, p.z - chef.z) - sweepAt(g, time))) < HALF + slack / Math.max(3, far);
}
/** When his glare gets to somebody who stands there. Null if it never does. */
export function hitsAt(g: Glare, chef: Point, range: number, p: Point): number | null {
  if (Math.hypot(p.x - chef.x, p.z - chef.z) > range) return null;
  const by = wrap(g.b - g.a), off = wrap(Math.atan2(p.x - chef.x, p.z - chef.z) - g.a) * Math.sign(by || 1) - HALF;
  if (off < -2 * HALF || off > Math.abs(by)) return null;
  return g.hit + (g.until - g.hit) * clamp(off / Math.abs(by || 1));
}

// --- The carts ------------------------------------------------------------------

/** Metres per second, on the way there and with somebody heavy on board. */
export const CART = { empty: 6, full: 4.2, lifts: 1.5 };
/** The dishwashers go through the wall and up to the walk behind it. */
export const WASH = { from: KITCHEN.wall - 1, to: KITCHEN.walk + 0.6 };

const ways = new Map<string, Point[]>();
/** From the far end of a dishwasher to somebody on the floor. */
export function cartWay(door: 0 | 1, to: Point): Point[] {
  const key = `${door}|${to.x.toFixed(1)}|${to.z.toFixed(1)}`;
  let way = ways.get(key);
  if (!way) {
    if (ways.size > 200) ways.clear();
    const inside = polar(33.7, DOORS[door]), goal = { x: +to.x.toFixed(1), z: +to.z.toFixed(1) };
    way = [polar(WASH.to, DOORS[door]), inside, ...route(inside, goal)];
    // It stops right in front of them.
    const last = way[way.length - 1], before = way[way.length - 2], d = Math.hypot(last.x - before.x, last.z - before.z) || 1, k = Math.max(0, d - 0.9) / d;
    way[way.length - 1] = { x: before.x + (last.x - before.x) * k, z: before.z + (last.z - before.z) * k };
    ways.set(key, way);
  }
  return way;
}
export const cartLength = (door: 0 | 1, to: Point) => { const way = cartWay(door, to); return lengthOf(way[0], way.slice(1)); };

export interface CartPose { x: number; y: number; z: number; yaw: number; speed: number; full: boolean; /** 0 to 1: how far everybody on it has been through the wash. */ washed: number }
const rise = (r: number) => KITCHEN.up * clamp((r - KITCHEN.wall) / (KITCHEN.walk - KITCHEN.wall));

export function cartAt(h: Haul, time: number): CartPose | null {
  if (time < h.out || time > h.home) return null;
  const way = cartWay(h.door, h), total = lengthOf(way[0], way.slice(1)), full = time > h.back;
  const k = time < h.there ? (time - h.out) / (h.there - h.out) : full ? 1 - (time - h.back) / (h.home - h.back) : 1;
  let left = k * total, p = way[0], yaw = 0;
  for (let i = 1; i < way.length; i++) {
    const q = way[i], d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < 1e-3) continue;
    yaw = Math.atan2(q.x - p.x, q.z - p.z);
    if (left <= d || i === way.length - 1) { p = { x: p.x + (q.x - p.x) * Math.min(1, left / d), z: p.z + (q.z - p.z) * Math.min(1, left / d) }; break; }
    left -= d;
    p = q;
  }
  // It turns round on the spot while they are lifted on.
  yaw += Math.PI * soft((time - h.there) / Math.max(0.1, h.back - h.there));
  const r = outOf(p);
  return { ...p, y: rise(r), yaw, speed: time < h.there ? CART.empty : full ? CART.full : 0, full, washed: full ? clamp((r - WASH.from - 1) / (WASH.to - WASH.from - 2.5)) : 0 };
}
/** Where the k-th of `of` statues stands on a cart. */
export function onCart(c: CartPose, k: number, of: number): { x: number; y: number; z: number } {
  const along = of === 1 ? 0 : (k - (of - 1) / 2) * -0.8;
  return { x: c.x + Math.sin(c.yaw) * along, y: c.y + 0.42, z: c.z + Math.cos(c.yaw) * along };
}
export { angleOf };
