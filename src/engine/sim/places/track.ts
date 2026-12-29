import type { ModelId } from '../../../models/catalogue';
import type { Placement } from '../../../shared';
import { FOOTWAY, HURDLES, LAP, onTrack } from '../../run/track';
import { groundHeight } from '../land';
import { ROAD_END_Z } from '../streets';
import type { PathNode, Spot } from '../world';

/** The running track: hurdles, the start by the beach, and a footway along the outside for whoever leaves in the middle of a lap. */

interface Tools {
  put(model: ModelId, x: number, z: number, more?: Partial<Placement>): void;
  node(x: number, z: number, y?: number): number;
  link(a: number, b: number, rough?: number): void;
  streetAt(x: number, z: number): number;
  nodes: PathNode[];
  placements: Placement[];
  spots: Spot[];
}

/** Metres between two points of the footway, more or less. */
const POINTS = 56;
/** Going along the track counts for this much more than it is, so that nobody takes it for a short cut. */
const DETOUR = 2.5;
/** Where a lane between the gardens leads from the footway to the nearest street, front door or path. */
const WAYS_OUT = [98, 230, 345];

export function buildTrack({ put, node, link, streetAt, nodes, placements, spots }: Tools): number[] {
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
  for (const s of WAYS_OUT) { const p = onTrack(s, 0); join(near(p, around)); }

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
