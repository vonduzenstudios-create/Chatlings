import { MODELS, type ModelId } from '../../../models/catalogue';
import { BIOME_IDS, LIVES_IN, type BiomeId, type Landscape, type Placement } from '../../../shared';
import { bridgeAt } from '../../bridges/plan';
import { roadAt, ROADSIDE } from '../countryRoads';
import { GLADE, WILD_CORNERS, type Glade } from '../../wilds/land';
import { onNest } from '../../wilds/nests';
import { offCoast } from '../coast';
import { fromLine } from '../curve';
import { groundHeight } from '../land';
import { landscapeAt, regionAt } from '../landscapes';
import { waysTo } from '../paths';
import { onPlot } from '../plots';
import { RAIL } from '../rail';
import { between, makeRng } from '../rng';
import type { PathNode, Track } from '../world';
import { roundOf, settle, type Tools } from './wilds';

/**
 * Where magic creatures live on the mainland. Nobody writes down where that is: `findHomes` looks for quiet, level spots in wild
 * country of the right kind, a short walk off the paths that are there. So when the land, the roads or the stations change, the
 * homes move along by themselves. Only the two corners right by the forest and the mine were chosen by hand.
 */

type Point = { x: number; z: number };
const TAU = Math.PI * 2;
const off = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const edgeOf = (g: { size: number }) => GLADE.edge * g.size;

/** Homes for the creatures of each landscape on the mainland, if there is room for so many, counting those chosen by hand. */
const HOMES = 3;
/** How large they are, the best first, next to a glade in the Wilds. */
const SIZES = [0.85, 0.6, 0.5];
/** How far off a path the middle of one lies, in metres. */
const OFF_PATH = [42, 215];
/** Two homes with the same creatures are at least this far apart, and any two at least this far. */
const APART = { same: 450, any: 110 };
/** They keep this far from anything built. */
const QUIET = 26;
/** Ground that is higher or lower than the middle by more than this is no place for a home, and paths are never steeper than this. */
const LEVEL = 2, STEEP = 0.5;
/** Paths are looked at once for every square of the first size, and the country round them once for every square of the second. */
const SQUARE = 36, PATCH = 16;

const heightOf = (x: number, z: number) => groundHeight(x, z) + 0.05;

/** Quiet, level, and the right country as far as the edge. */
function suits(x: number, z: number, size: number, wild: readonly Landscape[]): boolean {
  const here = (px: number, pz: number) => { const l = landscapeAt(px, pz); return l !== null && wild.includes(l); };
  if (!here(x, z)) return false;
  const y = groundHeight(x, z), edge = GLADE.edge * size;
  if (y < -0.2 || onNest(x, z, 18 + edge) || onPlot(x, z, QUIET + edge) || roadAt(x, z, ROADSIDE + 9 + edge) || RAIL.nearest(x, z, 12 + edge) || bridgeAt(x, z, 12 + edge)) return false;
  for (const [far, most] of [[0.45, LEVEL * 0.6], [0.95, LEVEL]]) for (let k = 0; k < 8; k++) {
    const px = x + Math.sin((k * TAU) / 8) * edge * far, pz = z + Math.cos((k * TAU) / 8) * edge * far;
    if (Math.abs(groundHeight(px, pz) - y) > most || offCoast(px, pz) > -5) return false;
    if (far > 0.9 && !here(px, pz)) return false;
  }
  return true;
}

/** Points on the way from a path to the edge of a home, or null if nobody could walk there. */
function wayIn(from: PathNode, to: Point, size: number): Point[] | null {
  const d = off(from, to), long = d - 17.2 * size, steps = Math.max(2, Math.ceil(long / 6)), bend = Math.min(5, d * 0.05) * (from.id % 2 ? 1 : -1);
  const way: Point[] = [];
  let last = from.y;
  for (let i = 0; i <= steps; i++) {
    const t = ((i / steps) * long) / d, aside = Math.sin((i / steps) * Math.PI) * bend, x = from.x + (to.x - from.x) * t + ((to.z - from.z) / d) * aside, z = from.z + (to.z - from.z) * t - ((to.x - from.x) / d) * aside, y = heightOf(x, z);
    if (i && (Math.abs(y - last) > STEEP * (long / steps) || offCoast(x, z) > -4 || onPlot(x, z, 3) || RAIL.nearest(x, z, 5) || (i > 1 && roadAt(x, z, ROADSIDE + 1)))) return null;
    last = y;
    way.push({ x, z });
  }
  return way;
}

interface Home { glade: Glade; way: Point[]; from: number }

/** Looks for homes near the paths, those that are quickest to get to from `town` first. `placements` is what stands there already. */
function findHomes(nodes: readonly PathNode[], town: number, placements: readonly Placement[]): Home[] {
  const { length } = waysTo(nodes, town), starts = new Map<string, PathNode>();
  for (const n of nodes) {
    // Not from indoors, a bridge, a platform or somewhere that nobody gets to on foot or by train.
    if (length[n.id] === Infinity || Math.abs(n.y - heightOf(n.x, n.z)) > 0.35 || bridgeAt(n.x, n.z, 2) || !landscapeAt(n.x, n.z)) continue;
    const key = `${Math.floor(n.x / SQUARE)} ${Math.floor(n.z / SQUARE)}`, other = starts.get(key);
    if (!other || length[n.id] < length[other.id]) starts.set(key, n);
  }
  const near = [...starts.values()].sort((a, b) => length[a.id] - length[b.id]), found: Home[] = [], taken: { glade: Point & { biome: BiomeId } }[] = WILD_CORNERS.map((glade) => ({ glade }));
  /** All the country within reach, and roughly how far it is from town. */
  const patches = new Map<number, Point & { cost: number }>(), [nearest, furthest] = OFF_PATH;
  for (const n of near) for (let i = Math.floor((n.x - furthest) / PATCH); i <= (n.x + furthest) / PATCH; i++) for (let j = Math.floor((n.z - furthest) / PATCH); j <= (n.z + furthest) / PATCH; j++) {
    // Not in rows.
    const x = (i + 0.5 + 0.3 * Math.sin(i * 12.9 + j * 78.2)) * PATCH, z = (j + 0.5 + 0.3 * Math.sin(i * 39.3 + j * 11.1)) * PATCH, d = Math.hypot(x - n.x, z - n.z), cost = length[n.id] + d;
    if (d < nearest || d > furthest) continue;
    const key = i * 65_536 + j, before = patches.get(key);
    if (!before) patches.set(key, { x, z, cost }); else if (cost < before.cost) before.cost = cost;
  }
  const country = new Map<Landscape, Point[]>();
  for (const p of [...patches.values()].sort((a, b) => a.cost - b.cost)) {
    const land = landscapeAt(p.x, p.z);
    if (land && !country.get(land)?.push(p)) country.set(land, [p]);
  }
  const free = (p: Point, room: number) => nodes.every((n) => Math.abs(n.x - p.x) > room || Math.abs(n.z - p.z) > room || off(n, p) > room) && placements.every((o) => Math.abs(o.x - p.x) > room || Math.abs(o.z - p.z) > room);
  for (let round = 0; round < HOMES; round++) for (const biome of BIOME_IDS) {
    if (taken.filter((h) => h.glade.biome === biome).length > round) continue;
    const home = firstHome(biome);
    if (!home) continue;
    found.push(home);
    taken.push(home);
  }
  return found;

  function firstHome(biome: BiomeId): Home | null {
    const wild = LIVES_IN[biome];
    for (const land of wild) for (const { x, z } of country.get(land) ?? []) {
      if (taken.some((h) => off(h.glade, { x, z }) < (h.glade.biome === biome ? APART.same : APART.any))) continue;
      const size = SIZES.find((s) => suits(x, z, s, wild) && free({ x, z }, edgeOf({ size: s }) + 6));
      if (!size) continue;
      const starts = near.filter((n) => off(n, { x, z }) < furthest).sort((a, b) => length[a.id] + off(a, { x, z }) - length[b.id] - off(b, { x, z }));
      for (const from of starts.slice(0, 4)) {
        const way = wayIn(from, { x, z }, size);
        if (!way) continue;
        const where = regionAt(x, z);
        return { glade: { id: -1, biome, x, z, y: heightOf(x, z), size, where, title: where[0].toUpperCase() + where.slice(1), land }, way, from: from.id };
      }
    }
    return null;
  }
}

// --- Building them ------------------------------------------------------------

type Sow = [model: ModelId, count: number, room: number, small: number, large: number];
/** What grows round a home, so that everybody can see from afar that it is no ordinary clearing. */
const GROWS: Record<Landscape, readonly Sow[]> = {
  forest: [['giant_mushroom', 14, 1.5, 0.25, 0.6], ['fern', 22, 0.6, 0.8, 1.3], ['flowers', 18, 0.4, 0.8, 1.3]],
  mountains: [['crystal_spire', 15, 1.8, 0.35, 1.3], ['boulder', 7, 1.8, 0.5, 1], ['tree_moonwood', 4, 1.8, 0.8, 1.1], ['grass_tuft', 14, 0.4, 0.8, 1.3]],
  snow: [['ice_spire', 13, 2, 0.35, 1.1], ['snow_fir', 14, 2.2, 0.6, 1.2], ['boulder', 6, 1.8, 0.5, 0.9]],
  redrock: [['ember_rock', 14, 2, 0.4, 1.2], ['burnt_tree', 9, 1.8, 0.7, 1.2], ['red_rock', 7, 2, 0.4, 1]],
  sand: [['cactus', 14, 1.6, 0.7, 1.4], ['red_rock', 5, 2, 0.3, 0.7], ['tree_palm', 5, 1.6, 0.8, 1.2], ['grass_tuft', 18, 0.4, 0.8, 1.4]],
  marsh: [['reeds', 32, 0.6, 0.9, 1.5], ['tree_dead', 9, 1.5, 0.8, 1.3], ['mangrove', 5, 3, 0.6, 0.9], ['giant_mushroom', 6, 1.4, 0.2, 0.4]],
  moor: [['crystal_spire', 9, 1.8, 0.3, 0.9], ['boulder', 10, 1.8, 0.5, 1.1], ['tree_dead', 5, 1.5, 0.8, 1.2], ['fern', 18, 0.6, 0.8, 1.2]],
  fields: [['flowers', 26, 0.4, 0.8, 1.3], ['grass_tuft', 20, 0.4, 0.8, 1.3], ['bush', 8, 1, 0.8, 1.2]],
  meadow: [['flowers', 26, 0.4, 0.8, 1.3], ['grass_tuft', 20, 0.4, 0.8, 1.3], ['bush', 8, 1, 0.8, 1.2]],
};
/** Whether somewhere has to stay free of the town's own trees. */
export const nearWildCorner = (x: number, z: number, room: number) => WILD_CORNERS.some((g) => off(g, { x, z }) < edgeOf(g) + 5 + room);
/** Trees leave a wild corner alone, but the paths past it stay. */
export const inWildCorner = (x: number, z: number, room: number) => WILD_CORNERS.some((g) => off(g, { x, z }) < edgeOf(g) - 0.5 + room);

type More = Tools & { nodes: PathNode[]; trees: readonly Point[]; placements: readonly Placement[] };

/** The two that were chosen by hand. */
export function buildWildCorners(tools: More) {
  for (const g of WILD_CORNERS) {
    const start = g.from!, near = tools.nodes.reduce((a, b) => (off(b, start) < off(a, start) ? b : a)), d = off(near, g), long = d - 17.2 * g.size, steps = Math.ceil(long / 6);
    build(tools, g, near.id, Array.from({ length: steps + 1 }, (_, i) => ({ x: near.x + ((g.x - near.x) * i * long) / steps / d, z: near.z + ((g.z - near.z) * i * long) / steps / d })));
  }
}

/** What was found last. The land is always the same, so whoever makes a second world need not look again. */
let known: { about: string; homes: Home[] } | null = null;
/** All the others. This has to come before whatever is planted in the hills, so that the trees leave them free. */
export function buildHomes(tools: More, town: number) {
  const about = `${tools.nodes.length} ${tools.placements.length} ${town}`;
  if (known?.about !== about) known = { about, homes: findHomes(tools.nodes, town, tools.placements) };
  for (const { glade, way, from } of known.homes) build(tools, { ...glade }, from, way);
}

function build(tools: More, g: Glade, from: number, line: readonly Point[]) {
  const { nodes, trees, tracks } = tools, r = makeRng(Math.round(g.x * 7 + g.z * 13) >>> 0), near = nodes[from];
  const round = roundOf(g, tools), first = round.reduce((a, b) => (off(nodes[b], near) < off(nodes[a], near) ? b : a)), end = nodes[first];
  const way = [...line.slice(0, -1), end].map(({ x, z }, i) => ({ x, y: i ? heightOf(x, z) : near.y, z }));
  let last = from;
  for (const p of way.slice(1, -1)) { const n = tools.node(p.x, p.z, p.y); tools.link(last, n); last = n; }
  tools.link(last, first);
  const track: Track = { points: way, width: 2 };
  tracks.push(track);
  settle(tools, g, round, near);

  const taken: (Point & { room: number })[] = [], edge = edgeOf(g), reach = edge + 14;
  const close = <T extends Point>(list: readonly T[]) => list.filter((p) => off(p, g) < reach + 6), woods = close(trees), things = close(tools.placements);
  const pieces = tracks.flatMap((t) => t.points.slice(1).map((b, i) => ({ a: t.points[i], b, half: t.width / 2 }))).filter(({ a, b }) => fromLine(g, a, b) < reach + 4);
  const free = (x: number, z: number, room: number) => off(g, { x, z }) > edge + room * 0.6 && taken.every((t) => off(t, { x, z }) > t.room + room) && !RAIL.nearest(x, z, 3 + room) && woods.every((t) => off(t, { x, z }) > 1.2 + room)
    && things.every((o) => off(o, { x, z }) > MODELS[o.model as ModelId].w * o.scale * 0.5 + room) && pieces.every(({ a, b, half }) => fromLine({ x, z }, a, b) > half + 0.4 + room);
  // A lamp on either side where the path comes in.
  const a = Math.atan2(end.x - g.x, end.z - g.z);
  for (const side of [-1, 1]) {
    const x = g.x + Math.sin(a + (side * 2.4) / edge) * edge, z = g.z + Math.cos(a + (side * 2.4) / edge) * edge;
    tools.put('orb_lamp', x, z, { y: heightOf(x, z), yaw: 0 });
    taken.push({ x, z, room: 0.6 });
  }
  for (const [model, count, room, small, large] of GROWS[g.land ?? 'meadow']) for (let tries = 0, n = 0, many = count * Math.max(1, g.size * 1.5); tries < count * 60 && n < many; tries++) {
    const angle = r() * TAU, d = edge + r() * r() * 11, x = g.x + Math.sin(angle) * d, z = g.z + Math.cos(angle) * d, scale = between(r, small, large), y = groundHeight(x, z);
    if (Math.abs(y - g.y) > 4 || y < -0.3 || !free(x, z, room * scale)) continue;
    taken.push({ x, z, room: room * scale });
    tools.put(model, x, z, { y: y - 0.05 * scale, yaw: r() * TAU, scale, seed: Math.floor(r() * 1e6) });
    n++;
  }
}
