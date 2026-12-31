import { ISLAND } from '../../arena/island';
import { BRIDGE_PARTS, hasStatues } from '../../bridges/pieces';
import { type Bridge, BRIDGES, onBridge, PIER, piersOf, TO_COLOSSEUM } from '../../bridges/plan';
import { Curve } from '../curve';
import { BRIDGE_TRAILS, facing, GLADES, wildsHeight } from '../../wilds/land';
import type { Placement } from '../../../shared';
import type { PathNode } from '../world';
import type { Tools } from './wilds';

/** The bridges to Arena Island and to the Wilds: how people get onto them, over them and on from there, and where they stop to look. */

/** Metres between two points of the path over a bridge. Closer together than anybody could notice that the deck is curved. */
const STEP = 5;

/** The path over a bridge, from its beginning to its end. */
function over(b: Bridge, { node, link, nodes }: Pick<Tools, 'node' | 'link'> & { nodes: PathNode[] }): number[] {
  const n = Math.ceil(b.length / STEP), made = Array.from({ length: n + 1 }, (_, i) => { const p = onBridge(b, (b.length * i) / n); return node(p.x, p.z, p.y); });
  made.forEach((m, i) => { nodes[m].wide = b.half - 0.75; if (i) link(made[i - 1], m); });
  return made;
}

/** `town` and `hills` are the path nodes on the mainland where the two bridges are joined on. Gives the nodes at both ends of the bridge to the Wilds, the mainland's first. */
export function buildBridges(tools: Tools & { nodes: PathNode[]; placements: Placement[] }, town: readonly number[], hills: readonly number[]): [number, number] {
  const { node, link, nodes, spots, placements } = tools, { gladiator, wobbly } = BRIDGES;
  placements.push(...BRIDGE_PARTS);

  const stone = over(gladiator, tools), at = (s: number) => stone[Math.round((s / gladiator.length) * (stone.length - 1))];
  // They turn onto it on the level sand in front. At the end itself, those on the outside would cut the corner through the first metres of the slope.
  const foot = onBridge(gladiator, -3.2), step = node(foot.x, foot.z, gladiator.from.y);
  nodes[step].wide = gladiator.half - 0.75;
  link(step, stone[0]);
  for (const n of town) link(n, step);
  // On to the Colosseum. The avenue is level.
  const { x, z } = ISLAND, gate = z - 166, y = (px: number, pz: number) => ISLAND.heightAt(px, pz) + 0.05;
  const avenue: { x: number; z: number }[] = [...TO_COLOSSEUM];
  for (let pz = avenue.at(-1)!.z + 6; pz < gate; pz += 6) avenue.push({ x, z: pz });
  const path = new Curve([gladiator.to, ...TO_COLOSSEUM].map((p) => ({ x: p.x, y: 0, z: p.z })));
  tools.tracks.push({ points: Array.from({ length: Math.ceil(path.length / 2) + 1 }, (_, i) => { const p = path.at(i * 2); return { x: p.x, y: Math.max(...[-3, 0, 3].flatMap((dx) => [-3, 0, 3].map((dz) => y(p.x + dx, p.z + dz)))) + 0.03, z: p.z }; }), width: 4 });
  let last = stone.at(-1)!;
  for (const p of avenue) { const n = node(p.x, p.z, y(p.x, p.z)); link(last, n); last = n; }
  // In front of the gate, in small groups, looking up at it or at each other.
  for (let i = 0; i < 27; i++) {
    const group = Math.floor(i / 3), gx = x + ((group * 7) % 9 - 4) * 2.6, gz = gate + 1.5 + (group % 3) * 3.2, a = (i % 3) * 2.1 + group;
    const px = gx + Math.sin(a) * 0.75, pz = gz + Math.cos(a) * 0.75;
    spots.colosseum.push({ x: px, y: y(px, pz), z: pz, node: last, heading: group % 2 ? a + Math.PI : 0, place: 'colosseum' });
  }
  // On the balconies, at the wall, looking out to sea. The middle of the bridge is the best place.
  const views = piersOf(gladiator).flatMap((s, i) => (i && i < gladiator.pieces && !hasStatues(i) ? [s] : [])).sort((a, b) => Math.abs(a - gladiator.length / 2) - Math.abs(b - gladiator.length / 2));
  for (const s of views) for (const side of [-1, 1]) for (const along of [-0.65, 0.65, 0]) {
    const p = onBridge(gladiator, s + along, side * (gladiator.half + 0.7 + PIER.balcony - (along ? 1 : 1.75)));
    spots.gladiator.push({ x: p.x, y: gladiator.deck(s), z: p.z, node: at(s), heading: gladiator.yaw + (side * Math.PI) / 2 + along * 0.5, place: 'gladiator' });
  }

  const ropes = over(wobbly, tools);
  for (const n of hills) link(n, ropes[0]);
  // From the far end a trail goes off to either side.
  for (const { to, points } of BRIDGE_TRAILS) {
    const g = GLADES[to], end = points.at(-1)!;
    // Its last point is one of those round the glade, where the other trails arrive as well.
    const round = nodes.find((n) => n && Math.hypot(n.x - end.x, n.z - end.z) < 0.05 && facing(g, n) === facing(g, end))!.id;
    let last = ropes.at(-1)!;
    for (const p of points.slice(0, -1)) { const n = node(p.x, p.z, wildsHeight(p.x, p.z) + 0.05); link(last, n); last = n; }
    link(last, round);
    tools.tracks.push({ points: [onBridge(wobbly, wobbly.length), ...points].map((p) => ({ x: p.x, y: wildsHeight(p.x, p.z) + 0.05, z: p.z })), width: 2.2 });
  }
  return [ropes[0], ropes.at(-1)!];
}
