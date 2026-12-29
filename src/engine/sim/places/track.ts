import { MODELS, type ModelId } from '../../../models/catalogue';
import type { Placement } from '../../../shared';
import { FOOTWAY, HURDLES, LAP, onTrack } from '../../run/track';
import { groundHeight } from '../land';
import { ROAD_END_Z } from '../streets';
import type { PathNode, Spot, Track } from '../world';

/** The running track: hurdles, the start by the beach, and a footway along the outside for whoever leaves in the middle of a lap. */

interface Tools {
  put(model: ModelId, x: number, z: number, more?: Partial<Placement>): void;
  node(x: number, z: number, y?: number): number;
  link(a: number, b: number, rough?: number): void;
  streetAt(x: number, z: number): number;
  nodes: PathNode[];
  placements: Placement[];
  /** The lanes to it join these. */
  tracks: Track[];
  spots: Spot[];
}

/** Metres between two points of the footway, more or less. */
const POINTS = 56;
/** Going along the track counts for this much more than it is, so that nobody takes it for a short cut. */
const DETOUR = 2.5;
/** Roughly where a lane between the gardens leads from the footway to the nearest street or path: the coast road, the north, the northwest and the forge. */
const WAYS_OUT = [76, 236, 337, 425];
/** How much room there is to be between such a lane and any house. */
const ELBOW_ROOM = 0.5;

export function buildTrack({ put, node, link, streetAt, nodes, placements, tracks, spots }: Tools): number[] {
  const model = (id: ModelId, s: number, u: number, turn = 0) => {
    const p = onTrack(s, u);
    put(id, p.x, p.z, { y: 0, yaw: p.heading + turn });
  };
  for (const h of HURDLES) for (const u of [-1.42, 0, 1.42]) model('hurdle', h, u);
  model('track_arch', 0, 0);

  const around = [...nodes].filter((n) => n && n.y < 0.2 && n.y > -0.4);
  const lap = Array.from({ length: POINTS }, (_, i) => {
    const p = onTrack((i / POINTS) * LAP, FOOTWAY);
    return node(p.x, p.z, p.z > 43 ? -0.05 : 0);
  });
  lap.forEach((n, i) => link(n, lap[(i + 1) % POINTS], DETOUR));
  const near = (to: { x: number; z: number }, among: readonly PathNode[]) => among.reduce((a, b) => (Math.hypot(b.x - to.x, b.z - to.z) < Math.hypot(a.x - to.x, a.z - to.z) ? b : a));
  const beside = lap.map((n) => nodes[n]);
  const join = (n: PathNode, rough?: number) => link(near(n, beside).id, n.id, rough);
  // The two streets to the beach, the path to the forest, and a few gaps between the houses.
  for (const x of [0, 24]) join(nodes[streetAt(x, ROAD_END_Z)]);
  join(near({ x: -18.5, z: -75 }, around));
  const houses = placements.filter((p) => MODELS[p.model as ModelId].solid);
  for (const s of WAYS_OUT) {
    const p = onTrack(s, 0), from = beside.filter((n) => Math.hypot(n.x - p.x, n.z - p.z) < 15);
    const ways = from.flatMap((a) => around.map((b) => ({ a, b, long: Math.hypot(a.x - b.x, a.z - b.z) }))).sort((v, w) => v.long - w.long);
    const way = ways.find(({ a, b }) => !houses.some((h) => isInTheWay(h, a, b)))!;
    link(way.a.id, way.b.id);
    if (way.long > 6) tracks.push({ points: [way.a, way.b].map(({ x, y, z }) => ({ x, y, z })), width: 1.6 });
  }

  // People warm up on the grass by the line, with the sea behind them, and look at whoever comes past.
  const palms = placements.filter((p) => p.z > 42 && p.z < 47);
  for (const z of [44.7, 45.6]) for (let i = 0; i < 26; i++) {
    // From the line outwards, to both sides.
    const x = 11 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.25 + (z > 45 ? 0.6 : 0);
    if (Math.abs(x) < 3.6 || Math.abs(x - 24) < 3.6 || palms.some((p) => Math.hypot(p.x - x, p.z - z) < 1)) continue;
    spots.push({ x, y: groundHeight(x, z) + 0.03, z, node: near({ x, z }, beside).id, heading: Math.PI, place: 'track' });
  }
  return lap;
}

/** Would somebody who walks straight from one to the other walk through this? */
function isInTheWay(h: Placement, a: { x: number; z: number }, b: { x: number; z: number }) {
  const { w, d } = MODELS[h.model as ModelId], sin = Math.sin(h.yaw), cos = Math.cos(h.yaw), steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.4);
  if (Math.min(Math.hypot(a.x - h.x, a.z - h.z), Math.hypot(b.x - h.x, b.z - h.z)) > steps * 0.4 + w + d) return false;
  for (let i = 0; i <= steps; i++) {
    const x = a.x + ((b.x - a.x) * i) / (steps || 1) - h.x, z = a.z + ((b.z - a.z) * i) / (steps || 1) - h.z;
    if (Math.abs(x * cos - z * sin) < w / 2 + ELBOW_ROOM && Math.abs(x * sin + z * cos) < d / 2 + ELBOW_ROOM) return true;
  }
  return false;
}
