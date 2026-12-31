import type { Vec3 } from '../../shared';
import { Curve, type Near } from './curve';
import { ROAD_WAYS } from './ways';

/** The country roads, from the edge of town to every small town, farm and event place on the mainland. They were planned by scripts/plan-ways.ts. */

type At = readonly [x: number, z: number, y?: number];
const curve = (points: readonly At[]) => new Curve(points.map(([x, z, y = 0]) => ({ x, y, z })));

/** On foot, from either end of the beach to where the roads begin. */
export const TO_WEST_ROAD = [[-76, 46.6], [-90, 46.2], [-103, 45.4], [-117, 43], [-131, 40.2], [-146, 39]] as const;
export const TO_EAST_ROAD = [[86, 45.6], [94, 43], [101, 42.4], [109, 43]] as const;
/** The first piece in the west, and the one in the east past the trade post and the harbour. */
const WEST_LANE: At[] = [[-162, 37], [-176, 41.2], [-205, 44], [-235, 38], [-262, 28]], EAST_LANE: At[] = [[115.5, 38], [130, 46], [150, 53], [178, 57], [222, 56.5], [246, 51], [262, 44]];

export interface Road { /** Where it begins and ends, if there is a place: see scripts/plan-ways.ts. Settlements are s and their number. */ from: string | null; to: string | null; line: Curve }
export const ROADS: readonly Road[] = [
  { from: 'beachwest', to: 'west', line: curve(WEST_LANE) }, { from: 'beacheast', to: 'east', line: curve(EAST_LANE) },
  ...ROAD_WAYS.map(([from, to, points]) => ({ from, to, line: curve(points) })),
];
/** Half the width of a road out of town. */
export const ROADSIDE = 2.6;

/** Which roads come near each square of a coarse grid, because the land asks for millions of places. */
const CELL = 48, near = new Map<number, Curve[]>();
const keyOf = (i: number, j: number) => i * 65_536 + j;
for (const { line } of ROADS) {
  let last = NaN;
  for (const { x, z } of line.points) for (let i = Math.floor((x - 30) / CELL); i <= Math.floor((x + 30) / CELL); i++) for (let j = Math.floor((z - 30) / CELL); j <= Math.floor((z + 30) / CELL); j++) {
    const key = keyOf(i, j);
    if (key === last) continue;
    last = key;
    const there = near.get(key);
    if (!there) near.set(key, [line]); else if (there[there.length - 1] !== line) there.push(line);
  }
}
/** The nearest point of a country road, or null. Up to 30 metres away. */
export function roadAt(x: number, z: number, within: number): Near | null {
  let best: Near | null = null;
  for (const line of near.get(keyOf(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) best = line.nearest(x, z, best ? best.d : within) ?? best;
  return best;
}

/** Points along the roads from one place to another, on the shortest way. Empty if there is none. */
export function alongRoads(from: string, to: string): Vec3[] {
  const spot = ({ x, z }: Vec3) => `${x.toFixed(0)} ${z.toFixed(0)}`, ends = ROADS.map(({ line }) => [spot(line.points[0]), spot(line.points[line.points.length - 1])] as const);
  const startOf = (name: string) => { const i = ROADS.findIndex((r) => r.from === name || r.to === name); return i < 0 ? null : ends[i][ROADS[i].from === name ? 0 : 1]; };
  const start = startOf(from), goal = startOf(to);
  if (!start || !goal) return [];
  const best = new Map([[start, { cost: 0, by: -1, before: '' }]]), open = new Set([start]);
  while (open.size) {
    const here = [...open].reduce((a, b) => (best.get(b)!.cost < best.get(a)!.cost ? b : a));
    open.delete(here);
    if (here === goal) break;
    ends.forEach(([a, b], i) => {
      if (a !== here && b !== here) return;
      const next = a === here ? b : a, cost = best.get(here)!.cost + ROADS[i].line.length;
      if (cost < (best.get(next)?.cost ?? Infinity)) { best.set(next, { cost, by: i, before: here }); open.add(next); }
    });
  }
  const out: Vec3[] = [];
  for (let at = goal; best.get(at) && best.get(at)!.by >= 0; at = best.get(at)!.before) {
    const { by, before } = best.get(at)!, { points } = ROADS[by].line, piece = ends[by][0] === before ? points : [...points].reverse();
    out.unshift(...piece);
  }
  return out;
}
