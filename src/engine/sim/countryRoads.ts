import type { Vec3 } from '../../shared';
import { SETTLEMENTS } from './country';
import { Curve, type Near } from './curve';
import { BULL_LANE, ROAD_CROSSING } from '../games/bulls/herd';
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
/** Level for this many metres on either side of the bulls' lane, and back at its own height after that many. */
const LEVEL = 9, BACK = 66;
/** A road that crosses the lane of the bulls comes down to it, because the lane has to get down to the Bullring right after. */
function downToTheBulls(line: Curve): Curve {
  const over = line.points.map((p) => ({ p, d: BULL_LANE.nearest(p.x, p.z, 3)?.d ?? Infinity })).reduce((a, b) => (b.d < a.d ? b : a));
  if (over.d === Infinity) return line;
  return new Curve(line.points.map(({ x, y, z, s }) => {
    const t = Math.min(1, Math.max(0, (Math.abs(s - over.p.s) - LEVEL) / (BACK - LEVEL)));
    return { x, y: ROAD_CROSSING + (y - ROAD_CROSSING) * t * t * (3 - 2 * t), z };
  }));
}
const BETWEEN: readonly Road[] = [
  { from: 'beachwest', to: 'west', line: curve(WEST_LANE) }, { from: 'beacheast', to: 'east', line: curve(EAST_LANE) },
  ...ROAD_WAYS.map(([from, to, points]) => ({ from, to, line: downToTheBulls(curve(points)) })),
];
/** Small towns and hamlets have a lane or two of their own, from their middle into the widest gaps between the roads. */
const VILLAGE_LANES: readonly Road[] = SETTLEMENTS.flatMap(({ id, x, z, y, size }) => {
  const name = `s${id}`, ways = BETWEEN.flatMap(({ from, to, line }) => [...(from === name ? [line.at(24)] : []), ...(to === name ? [line.at(line.length - 24)] : [])]).map((p) => Math.atan2(p.x - x, p.z - z));
  if (size === 1 || !ways.length) return [];
  const out: Road[] = [], long = size === 3 ? 62 : 38;
  for (let many = size === 3 ? 4 : 3; ways.length < many;) {
    ways.sort((a, b) => a - b);
    const gaps = ways.map((a, i) => ({ a, wide: (ways[(i + 1) % ways.length] - a + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2 })), { a, wide } = gaps.reduce((p, q) => (q.wide > p.wide ? q : p));
    const way = a + wide * 0.5, bend = ((id * 7 + ways.length * 3) % 5) / 5 - 0.4;
    out.push({ from: name, to: null, line: curve(Array.from({ length: 6 }, (_, i) => { const d = (long * i) / 5, q = way + bend * (i / 5) ** 1.5; return [x + Math.sin(q) * d, z + Math.cos(q) * d, y] as const; })) });
    ways.push(way);
  }
  return out;
});
export const ROADS: readonly Road[] = [...BETWEEN, ...VILLAGE_LANES];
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
