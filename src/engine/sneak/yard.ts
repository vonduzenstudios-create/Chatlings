import { MODELS, type ModelId } from '../../models/catalogue';
import { PLOTS, type Plot } from '../sim/plots';

/**
 * The plan of the scrapyard: what stands where, where people hide, and the ways past the dog.
 * Written down as seen from the gate, with the gate at the bottom: +x is right, +z is towards the gate.
 */

export type Point = { x: number; z: number };

/** The yard's size, from side to side and from the gate to the back. */
export const YARD_WIDTH = 26, YARD_DEPTH = 30;

interface Thing extends Point { model: ModelId; yaw?: number; scale?: number }

/** Somewhere to hide, with room for a few behind it. */
interface CoverPlan extends Thing { /** Reads after "hiding behind". */ name: string }

const QUARTER = Math.PI / 2;

/** Four ways to the heap. The two outer ones are longer, the two inner ones pass right under the dog's nose. */
const LANES: CoverPlan[][] = [
  [
    { x: -6.2, z: 7, model: 'tyre_stack', name: 'a stack of tyres' },
    { x: -9.6, z: 2.6, model: 'wrecked_car', name: 'a wrecked car' },
    { x: -10.2, z: -4, model: 'barrel', scale: 1.35, name: 'a barrel' },
    { x: -7.4, z: -8.4, model: 'tyre_stack', name: 'a stack of tyres' },
  ],
  [
    { x: -2.6, z: 5.6, model: 'crate', scale: 1.3, name: 'a crate' },
    { x: -4.8, z: 1.4, model: 'barrel', scale: 1.35, name: 'a barrel' },
    { x: -5, z: -4.4, model: 'crate', scale: 1.3, name: 'a crate' },
  ],
  [
    { x: 2.8, z: 6.4, model: 'barrel', scale: 1.35, name: 'a barrel' },
    { x: 4.9, z: 1.8, model: 'tyre_stack', name: 'a stack of tyres' },
    { x: 4.8, z: -4.6, model: 'barrel', scale: 1.35, name: 'a barrel' },
  ],
  [
    { x: 6.6, z: 7.2, model: 'crate', scale: 1.3, name: 'a crate' },
    { x: 9.9, z: 3.4, model: 'tyre_stack', name: 'a stack of tyres' },
    { x: 9.7, z: -3, model: 'wrecked_car', name: 'a wrecked car' },
    { x: 7.6, z: -8.8, model: 'crate', scale: 1.3, name: 'a crate' },
  ],
];
/** Is this one of the ways right past the dog? */
export const isInner = (lane: number) => lane === 1 || lane === 2;

const DOG: Point = { x: 0, z: -1.4 };
/** Room that the dog takes up. */
const DOG_SIZE = { w: 3, d: 4 };
const KENNEL: Thing = { x: 0, z: -5.6, model: 'dog_house' };
const HEAP: Thing = { x: 0, z: -11.6, model: 'scrap_heap' };
/** Where people stand to pick through the heap: on its left for the ways on the left, and so on. */
const PICKS = [-1, 1].map((side) => [-10.6, -12.2, -9.4].map((z, i) => ({ x: side * (3.8 + (i === 2 ? 0.5 : 0)), z })));

/** Beyond this line, on the side of the gate, the chain doesn't reach and nobody has to be quiet. */
const LINE = 9.4;
/** How far apart people stand behind the same thing. */
const BESIDE = [0, 0.75, -0.75];
/** Half the width of a person. */
const BODY = 0.32;
const SKIN = 0.02;

export interface Cover { name: string; /** Where to crouch, best place first. */ spots: Point[] }
export interface Lane { covers: Cover[]; picks: Point[] }
interface Box { x0: number; x1: number; z0: number; z1: number }

export interface YardPlan {
  /** Everything that stands still, for the town's list of placements. */
  things: { model: ModelId; x: number; z: number; yaw: number; scale: number }[];
  dog: Point & { yaw: number };
  lanes: Lane[];
  /** Where people set out from and come back to. */
  start: Point;
  /** Places to stand and wait for a turn. */
  waits: (Point & { heading: number })[];
  /** The way that someone who looks into the yard from the gate faces. */
  inwards: number;
  /** How far past the line someone is, in metres. Below 0 they are safe. */
  depthOf(p: Point): number;
  /** From the yard's own directions to the town's. */
  toWorld(p: Point): Point;
  /** A way between two points that doesn't go through anything. Ends with `to`. */
  way(from: Point, to: Point): Point[];
}

export function planYard(plot: Pick<Plot, 'x' | 'z' | 'gate'>): YardPlan {
  // The gate decides which way round the yard lies. It always lies square to the compass.
  const yaw = Math.round(Math.atan2(plot.gate.x - plot.x, plot.gate.z - plot.z) / QUARTER) * QUARTER;
  const c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));
  const toWorld = ({ x, z }: Point): Point => ({ x: plot.x + x * c + z * s, z: plot.z - x * s + z * c });
  const boxes: Box[] = [];
  const block = (p: Point, w: number, d: number) => {
    const at = toWorld(p), hx = (c ? w : d) / 2 + BODY, hz = (c ? d : w) / 2 + BODY;
    boxes.push({ x0: at.x - hx, x1: at.x + hx, z0: at.z - hz, z1: at.z + hz });
  };
  const things: YardPlan['things'] = [];
  const put = (t: Thing, solid = true) => {
    const { w, d } = MODELS[t.model], k = t.scale ?? 1;
    things.push({ model: t.model, ...toWorld(t), yaw: yaw + (t.yaw ?? 0), scale: k });
    if (solid) block(t, w * k, d * k);
  };

  put({ x: 0, z: 0, model: 'yard_ground' }, false);
  block(DOG, DOG_SIZE.w, DOG_SIZE.d);
  put(KENNEL);
  put(HEAP);
  const lanes = LANES.map((covers, i) => ({
    covers: covers.map((t) => {
      put(t);
      return { name: t.name, spots: hidingPlaces(t).map(toWorld) };
    }),
    picks: PICKS[i < 2 ? 0 : 1].map(toWorld),
  }));

  // Fence panels all round, except for the gate.
  const w = YARD_WIDTH / 2, d = YARD_DEPTH / 2, panel = MODELS.scrap_fence.w;
  const gap = MODELS.yard_gate.w / 2;
  put({ x: 0, z: d - 0.2, model: 'yard_gate' }, false);
  const run = (from: number, to: number, at: (v: number) => Thing) => {
    const count = Math.max(1, Math.round((to - from) / panel)), step = (to - from) / count;
    for (let i = 0; i < count; i++) put({ ...at(from + step * (i + 0.5)), scale: step / panel }, false);
  };
  for (const side of [-1, 1]) {
    run(gap, w, (v) => ({ x: side * v, z: d - 0.2, model: 'scrap_fence' }));
    run(-d, d - 0.2, (v) => ({ x: side * w, z: v, model: 'scrap_fence', yaw: -side * QUARTER }));
  }
  run(-w, w, (v) => ({ x: v, z: -d, model: 'scrap_fence' }));
  // Odds and ends in the corners, out of everybody's way.
  for (const t of [
    { x: -11.4, z: -13, model: 'tyre_stack' }, { x: -10.2, z: -13.6, model: 'tyre_stack' }, { x: 11.4, z: -13.2, model: 'barrel' }, { x: 10.5, z: -13.7, model: 'crate' },
    { x: 7.2, z: -13.4, model: 'log_pile' }, { x: -12.1, z: 9, model: 'barrel' }, { x: 12, z: 9.4, model: 'crate' },
  ] satisfies Thing[]) put(t);

  const waits: YardPlan['waits'] = [];
  [11, 12.3, 13.6].forEach((z, row) => {
    for (let i = 0; i < 8; i++) for (const side of [-1, 1]) waits.push({ ...toWorld({ x: side * (2 + i * 1.3 + (row % 2) * 0.6), z }), heading: yaw + Math.PI });
  });

  const depthOf = (p: Point) => LINE - ((p.x - plot.x) * s + (p.z - plot.z) * c);
  return { things, dog: { ...toWorld(DOG), yaw }, lanes, start: toWorld({ x: 0, z: 10.2 }), waits, inwards: yaw + Math.PI, depthOf, toWorld, way: (from, to) => wayRound(boxes, from, to) };
}

/** The yard in the town. */
export const YARD = planYard(PLOTS.scrapyard);

/** Behind a thing, on the side that the dog can't see. */
function hidingPlaces(t: CoverPlan): Point[] {
  const { w, d } = MODELS[t.model], k = t.scale ?? 1;
  const away = { x: t.x - DOG.x, z: t.z - DOG.z }, length = Math.hypot(away.x, away.z);
  const x = away.x / length, z = away.z / length;
  const touches = (p: Point) => Math.abs(p.x - t.x) < (w * k) / 2 + BODY + SKIN && Math.abs(p.z - t.z) < (d * k) / 2 + BODY + SKIN;
  return BESIDE.map((side) => {
    const p = { x: t.x - z * side, z: t.z + x * side };
    while (touches(p)) { p.x += x * 0.05; p.z += z * 0.05; }
    return p;
  });
}

/** Does the straight line between two points go through a box? Touching the edge doesn't count. */
function crosses(b: Box, p: Point, q: Point): boolean {
  let t0 = 0, t1 = 1;
  for (const [o, d, lo, hi] of [[p.x, q.x - p.x, b.x0 + SKIN, b.x1 - SKIN], [p.z, q.z - p.z, b.z0 + SKIN, b.z1 - SKIN]]) {
    if (Math.abs(d) < 1e-9) {
      if (o <= lo || o >= hi) return false;
      continue;
    }
    const a = (lo - o) / d, e = (hi - o) / d;
    t0 = Math.max(t0, Math.min(a, e));
    t1 = Math.min(t1, Math.max(a, e));
  }
  return t0 < t1;
}

/** The shortest way from corner to corner. A box that someone already stands in, or wants to stand in, doesn't stop them. */
function wayRound(all: Box[], from: Point, to: Point): Point[] {
  const inside = (b: Box, p: Point) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1;
  const boxes = all.filter((b) => !inside(b, from) && !inside(b, to));
  const clear = (p: Point, q: Point) => !boxes.some((b) => crosses(b, p, q));
  if (clear(from, to)) return [to];
  const points = [from, to, ...boxes.flatMap((b) => [{ x: b.x0, z: b.z0 }, { x: b.x1, z: b.z0 }, { x: b.x0, z: b.z1 }, { x: b.x1, z: b.z1 }]).filter((p) => !boxes.some((b) => inside(b, p)))];
  const cost = points.map(() => Infinity), before = points.map(() => -1), done = points.map(() => false);
  cost[0] = 0;
  for (;;) {
    let at = -1;
    for (let i = 0; i < points.length; i++) if (!done[i] && cost[i] < Infinity && (at < 0 || cost[i] < cost[at])) at = i;
    // Walled in on all sides, which the plan doesn't allow: go straight there.
    if (at < 0) return [to];
    if (at === 1) break;
    done[at] = true;
    for (let i = 0; i < points.length; i++) {
      const c = cost[at] + Math.hypot(points[i].x - points[at].x, points[i].z - points[at].z);
      if (!done[i] && c < cost[i] && clear(points[at], points[i])) [cost[i], before[i]] = [c, at];
    }
  }
  const way: Point[] = [];
  for (let i = 1; i > 0; i = before[i]) way.unshift(points[i]);
  return way;
}
