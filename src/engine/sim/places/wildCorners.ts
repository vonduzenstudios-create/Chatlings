import { sheet } from '../atlas';
import type { ModelId } from '../../../models/catalogue';
import { GLADE, WILD_CORNERS, type Glade } from '../../wilds/land';
import { groundHeight } from '../land';
import { RAIL } from '../rail';
import { between, makeRng } from '../rng';
import type { PathNode } from '../world';
import { roundOf, standRound, type Tools } from './wilds';

/**
 * The wild corners of the mainland: a glade deep in the forest where mushrooms have come up overnight, and a shelf in the mountains
 * past the mine where crystals grow out of the rock. The same creatures live there as in Mumblewood and in Humming Hollow.
 */

type Sow = [model: ModelId, count: number, room: number, small: number, large: number];
const GROWS: Record<string, readonly Sow[]> = {
  forest: [['giant_mushroom', 14, 1.5, 0.25, 0.6], ['fern', 22, 0.6, 0.8, 1.3], ['flowers', 18, 0.4, 0.8, 1.3]],
  mine: [['crystal_spire', 15, 1.8, 0.35, 1.3], ['boulder', 7, 1.8, 0.5, 1], ['tree_moonwood', 4, 1.8, 0.8, 1.1], ['grass_tuft', 14, 0.4, 0.8, 1.3]],
};
const MINE = sheet('mine');
/** Where the path there leaves the others. */
const FROM: Record<string, { x: number; z: number }> = { forest: { x: -26, z: -102 }, mine: { x: MINE.x(85), z: MINE.z(-170) } };
const TAU = Math.PI * 2;

/** Whether somewhere has to stay free of the town's own trees. */
export const nearWildCorner = (x: number, z: number, room: number) => WILD_CORNERS.some((g) => Math.hypot(x - g.x, z - g.z) < edgeOf(g) + 5 + room);
const edgeOf = (g: Glade) => GLADE.edge * g.size;
/** Trees leave a wild corner alone, but the paths past it stay. */
export const inWildCorner = (x: number, z: number, room: number) => WILD_CORNERS.some((g) => Math.hypot(x - g.x, z - g.z) < edgeOf(g) - 0.5 + room);

export function buildWildCorners(tools: Tools & { nodes: readonly PathNode[]; trees: readonly { x: number; z: number }[] }) {
  const r = makeRng(23);
  for (const g of WILD_CORNERS) {
    const start = FROM[g.place!], near = tools.nodes.reduce((a, b) => (off(b, start) < off(a, start) ? b : a)), from = tools.nodes.indexOf(near);
    const round = roundOf(g, tools), first = round.reduce((a, b) => (off(tools.nodes[b], near) < off(tools.nodes[a], near) ? b : a)), end = tools.nodes[first];
    const steps = Math.ceil(off(near, end) / 6), way = Array.from({ length: steps + 1 }, (_, i) => {
      const x = near.x + ((end.x - near.x) * i) / steps, z = near.z + ((end.z - near.z) * i) / steps;
      return { x, y: groundHeight(x, z), z };
    });
    let last = from;
    for (const p of way.slice(1, -1)) { const n = tools.node(p.x, p.z, p.y); tools.link(last, n); last = n; }
    tools.link(last, first);
    tools.tracks.push({ points: way, width: 2 });
    standRound(g, round, near, tools.spots);

    const taken: { x: number; z: number; room: number }[] = [];
    const free = (x: number, z: number, room: number) => Math.hypot(x - g.x, z - g.z) > edgeOf(g) + room * 0.6 && way.every((p) => Math.hypot(p.x - x, p.z - z) > 2.6 + room) && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.room + room)
      && !RAIL.nearest(x, z, 3 + room) && tools.trees.every((t) => Math.hypot(t.x - x, t.z - z) > 1.2 + room)
      && !tools.tracks.some((t) => t.points.some((q, i) => i > 0 && fromLine({ x, z }, t.points[i - 1], q) < t.width / 2 + 0.4 + room));
    // A lamp on either side where the path comes in.
    const a = Math.atan2(near.x - g.x, near.z - g.z);
    for (const side of [-1, 1]) {
      const x = g.x + Math.sin(a + (side * 2.4) / edgeOf(g)) * edgeOf(g), z = g.z + Math.cos(a + (side * 2.4) / edgeOf(g)) * edgeOf(g);
      tools.put('orb_lamp', x, z, { y: groundHeight(x, z), yaw: 0 });
      taken.push({ x, z, room: 0.6 });
    }
    for (const [model, count, room, small, large] of GROWS[g.place!]) for (let tries = 0, n = 0; tries < count * 60 && n < count; tries++) {
      const angle = r() * TAU, d = edgeOf(g) + r() * r() * 9, x = g.x + Math.sin(angle) * d, z = g.z + Math.cos(angle) * d, scale = between(r, small, large), y = groundHeight(x, z);
      if (Math.abs(y - g.y) > 4 || !free(x, z, room * scale)) continue;
      taken.push({ x, z, room: room * scale });
      tools.put(model, x, z, { y: y - 0.05 * scale, yaw: r() * TAU, scale, seed: Math.floor(r() * 1e6) });
      n++;
    }
  }
}

/** How far a point is from the line between two others. */
function fromLine(p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}
const off = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
