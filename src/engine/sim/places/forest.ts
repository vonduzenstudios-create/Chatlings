import type { ModelId } from '../../../models/catalogue';
import { trackAt } from '../../run/track';
import { PLOTS } from '../plots';
import { between, pick } from '../rng';
import type { Blocker } from '../world';
import { WOODS, type TreePlan, type WoodId } from '../woodland';
import type { BuildPlace } from './kit';
import { inWildCorner } from './wildCorners';

/**
 * The forest north of town: a clearing with a sawmill just inside the gate, trails through the trees, and one giant
 * old tree in a glade at the far end. Common trees grow near the clearing, rare ones deeper in.
 */

interface Point { x: number; z: number }

/** The trails, as fractions of the plot: from west to east, and from the gate to the far end. */
const MAIN: [number, number][] = [[0.5, 0], [0.5, 0.12], [0.5, 0.25], [0.42, 0.37], [0.55, 0.49], [0.45, 0.6], [0.5, 0.7]];
const WEST: [number, number][] = [[0.5, 0.25], [0.35, 0.29], [0.21, 0.4], [0.15, 0.55], [0.25, 0.68], [0.45, 0.6]];
const EAST: [number, number][] = [[0.5, 0.25], [0.66, 0.29], [0.8, 0.38], [0.86, 0.52], [0.74, 0.62], [0.55, 0.49]];
const GLADE = { u: 0.5, v: 0.84, r: 9.5 };
const CLEARING = { v: 0.25, half: 13 };
/** The foot of the giant tree. */
export const ELDER = { x: PLOTS.forest.x + PLOTS.forest.w * (GLADE.u - 0.5), z: PLOTS.forest.z + PLOTS.forest.d * (0.5 - GLADE.v) };
/** Which way the giant tree falls, and the strip that is kept free for it. */
const ELDER_FALLS = Math.PI / 2, ELDER_LANE = { length: 24, half: 4.5 };
/** Where a camera can stand to see its face and all of its fall. Nothing tall grows between here and there. */
const SEAT = { x: ELDER.x + 7, z: ELDER.z + 19 };

/** Share of the forest that each kind makes up, from the clearing to the far end. */
const MIX: [WoodId, number][] = [['pine', 0.4], ['birch', 0.2], ['oak', 0.15], ['maple', 0.11], ['yew', 0.08], ['moonwood', 0.06]];

/** Half the width of someone walking between the trunks. */
const BODY = 0.45;
/** From someone's middle to where their axe bites. */
const REACH = 0.72;
/** The same from the middle of the giant tree, whose roots spread between people's feet. */
const ELDER_REACH = 2.7;

/** Many times quicker than Math.hypot, which matters with this many trees. */
const long = (x: number, z: number) => Math.sqrt(x * x + z * z);
const distance = (a: Point, b: Point) => long(a.x - b.x, a.z - b.z);
/** How far a point is from the line between two others. */
function fromLine(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return long(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

/** Points along a smooth curve through a list of others, a few metres apart. Leaves out the first. */
function curve(through: Point[]): Point[] {
  const out: Point[] = [];
  for (let i = 1; i < through.length; i++) {
    const [p0, p1, p2, p3] = [through[Math.max(0, i - 2)], through[i - 1], through[i], through[Math.min(through.length - 1, i + 1)]];
    const steps = Math.ceil(distance(p1, p2) / 4);
    const along = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
    for (let k = 1; k <= steps; k++) out.push({ x: along(p0.x, p1.x, p2.x, p3.x, k / steps), z: along(p0.z, p1.z, p2.z, p3.z, k / steps) });
  }
  return out;
}

export const buildForest: BuildPlace = (b, plot, gate) => {
  const { r, put } = b;
  const x0 = plot.x - plot.w / 2, x1 = plot.x + plot.w / 2, z0 = plot.z - plot.d / 2, z1 = plot.z + plot.d / 2;
  const at = ([u, v]: [number, number]): Point => ({ x: x0 + plot.w * u, z: z1 - plot.d * v });

  const stops: (Point & { node: number })[] = [{ ...at(MAIN[0]), node: gate }];
  const trails: [Point, Point][] = [];
  const nearest = (p: Point) => stops.reduce((x, y) => (distance(y, p) < distance(x, p) ? y : x));
  /** A trail that starts from the nearest one there is already. */
  const trail = (points: Point[], width: number) => {
    const from = nearest(points[0]), through = curve([from, ...points.slice(1)]);
    const nodes = b.track(from.node, through, width);
    through.forEach((p, i) => {
      trails.push([i ? through[i - 1] : from, p]);
      stops.push({ ...p, node: nodes[i] });
    });
    return nodes;
  };
  trail(MAIN.map(at), 2.4);
  for (const side of [WEST, EAST]) {
    const points = side.map(at);
    // It joins the main trail again at the end.
    const last = points[points.length - 1] = nearest(points[points.length - 1]);
    const { node } = last as (typeof stops)[0];
    b.link(trail(points, 1.8).at(-1)!, node);
  }
  const glade: Point = ELDER;
  const ring = Array.from({ length: 13 }, (_, i) => ({ x: glade.x + Math.sin((i / 12) * Math.PI * 2) * 5.6, z: glade.z + Math.cos((i / 12) * Math.PI * 2) * 5.6 }));
  const round = trail([at(MAIN[MAIN.length - 1]), ...ring], 1.8);
  b.link(round.at(-1)!, nearest(ring[0]).node);

  const plant = (wood: WoodId, p: Point, yaw: number): TreePlan => {
    const { scale } = WOODS[wood];
    return b.tree({ wood, x: p.x, y: plot.y - 0.05, z: p.z, yaw, faces: wood === 'elder' ? 0 : yaw, scale: wood === 'elder' ? scale : scale * between(r, 0.88, 1.14), seed: Math.floor(r() * 1e6), spots: [] });
  };

  // The giant one, with room all round it except where it comes down.
  const elder = plant('elder', glade, ELDER_FALLS);
  for (let i = 0; i < 24; i++) {
    const a = ELDER_FALLS + Math.PI + ((i - 11.5) / 24) * Math.PI * 2 * 0.7;
    const d = ELDER_REACH;
    const p = { x: glade.x + Math.sin(a) * d, z: glade.z + Math.cos(a) * d };
    elder.spots.push(b.spot({ ...p, node: nearest(p).node, heading: a + Math.PI, tree: elder.id }));
  }

  // Scatter the others wherever there is room, then hand out the kinds by how deep in they stand.
  const inClearing = (p: Point) => z1 - p.z < plot.d * CLEARING.v + 1.5 && Math.abs(p.x - plot.x) < CLEARING.half;
  const inLane = (p: Point) => fromLine(p, glade, { x: glade.x + Math.sin(ELDER_FALLS) * ELDER_LANE.length, z: glade.z + Math.cos(ELDER_FALLS) * ELDER_LANE.length }) < ELDER_LANE.half;
  const inPicture = (p: Point) => {
    // Going east from the tree to where its top lands, every line from the seat has to be open.
    for (let k = 0; k <= 1; k += 0.1) if (fromLine(p, SEAT, { x: glade.x - 2 + k * 18, z: glade.z }) < 2.6) return true;
    return false;
  };
  const places: Point[] = [];
  for (let tries = 0; tries < 6000 && places.length < 230; tries++) {
    const p = { x: between(r, x0 + 1, x1 - 1), z: between(r, z0 + 1, z1 - 1) };
    if (inClearing(p) || inLane(p) || inPicture(p) || distance(p, glade) < GLADE.r) continue;
    // Where the magic creatures live.
    if (inWildCorner(p.x, p.z, 0)) continue;
    // Nothing should come down on the running track.
    if (trackAt(p.x, p.z, 8)) continue;
    if (places.some((o) => distance(o, p) < 4.5) || trails.some(([a, c]) => fromLine(p, a, c) < 2.1)) continue;
    places.push(p);
  }
  // Trees that people can walk up to from a trail are for cutting. The rest fill the forest out.
  const inTheWay = (p: Point, a: Point, c: Point) => places.some((o) => o !== p && fromLine(o, a, c) < BODY + 0.3);
  const found = places.map((p) => ({
    p, depth: (z1 - p.z) / plot.d + (r() - 0.5) * 0.45,
    from: stops.filter((s) => distance(s, p) < 14).sort((a, c) => distance(a, p) - distance(c, p)).find((s) => !inTheWay(p, s, p)),
  })).sort((a, c) => a.depth - c.depth);
  for (const some of [found.filter((f) => f.from), found.filter((f) => !f.from)]) some.forEach(({ p, from }, i) => {
    let share = 0;
    const [wood] = MIX.find(([, part]) => (share += part) > (i + 0.5) / some.length) ?? MIX[0];
    if (!from) { plant(wood, p, r() * Math.PI * 2); return; }
    const towards = Math.atan2(from.x - p.x, from.z - p.z);
    // It falls away from the trail, and people chop at it from the side of the trail.
    const t = plant(wood, p, towards + Math.PI + between(r, -0.35, 0.35));
    const d = WOODS[wood].trunk * (t.scale / WOODS[wood].scale) + REACH;
    for (const side of [0, 0.95, -0.95, 1.85, -1.85]) {
      const s = { x: p.x + Math.sin(towards + side) * d, z: p.z + Math.cos(towards + side) * d };
      if (!inTheWay(p, from, s)) t.spots.push(b.spot({ ...s, node: from.node, heading: towards + side + Math.PI, tree: t.id }));
    }
  });

  // The clearing: a sawmill on one side, chopping blocks on the other.
  const yard = nearest(at(MAIN[1]));
  put('sawmill', yard.x - 8, yard.z - 0.5, { yaw: Math.PI / 2 });
  for (const [dx, dz] of [[-4, 5.6], [-6, 5.8], [-8, 5.5]]) put('log_pile', yard.x + dx, yard.z + dz, { yaw: between(r, -0.1, 0.1) });
  put('handcart', yard.x - 3.4, yard.z - 5.4, { yaw: 0.5 });
  put('sign', yard.x + 2.6, yard.z + 6.6);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
    const x = yard.x + 3.6 + i * 2.3 + (row % 2) * 0.6, z = yard.z - 5 + row * 2.7;
    put('stump', x, z, { yaw: r() * 6 });
    // Side by side with the block in front of them, facing the trail.
    b.spot({ x, z: z - 0.95, node: yard.node, heading: 0 });
  }
  put('log_pile', yard.x + 12, yard.z + 5.4, { yaw: Math.PI / 2 });

  // Undergrowth.
  for (let i = 0; i < 170; i++) {
    const p = { x: between(r, x0, x1), z: between(r, z0, z1) };
    if (inClearing(p) || inWildCorner(p.x, p.z, 0.5) || distance(p, glade) < 6.6 || trails.some(([a, c]) => fromLine(p, a, c) < 1.5) || places.some((t) => distance(t, p) < 1.6) || trackAt(p.x, p.z, 5)) continue;
    put(pick(r, ['bush', 'grass_tuft', 'grass_tuft', 'flowers', 'rock', 'stump', 'log'] as const), p.x, p.z, { yaw: r() * 6, scale: between(r, 0.7, 1.1) });
  }
};

/** What a camera can't look through: a slim trunk, and a crown that starts above people's heads. */
export function treeBlockers(trees: readonly TreePlan[], size: (model: ModelId) => { w: number; h: number }): Blocker[] {
  return trees.flatMap((t) => {
    const { model, trunk, crown } = WOODS[t.wood];
    const { w, h } = size(model), half = (w * t.scale) / 2;
    return [
      { x0: t.x - trunk, x1: t.x + trunk, z0: t.z - trunk, z1: t.z + trunk, h: t.y + crown },
      { x0: t.x - half, x1: t.x + half, z0: t.z - half, z1: t.z + half, from: t.y + crown, h: t.y + h * t.scale },
    ];
  });
}
