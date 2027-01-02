import { writeFileSync } from 'node:fs';
import { bareGround } from '../src/engine/sim/bareLand';
import { offCoast } from '../src/engine/sim/coast';
import { SETTLEMENTS } from '../src/engine/sim/country';
import { Curve } from '../src/engine/sim/curve';
import { PLOTS } from '../src/engine/sim/plots';
import { BUS_STOPS } from '../src/engine/coach/roads';

/**
 * Plans the railway and the country roads over the hills, and writes them into src/engine/sim/ways.ts. Run it after the coast, the hills or a
 * place has moved: npx tsx scripts/plan-ways.ts. Too slow to do every time the town starts.
 */

type P2 = readonly [x: number, z: number];
type P3 = [x: number, z: number, y: number];
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** The railway, seen on the map: one loop round the middle of the continent. Past each platform it runs straight. */
const RAIL: P2[] = [
  [-94, 35.5], [-60, 35.5], [-20, 35.5], [20, 35.5], [60, 35.5], [84, 35.5], [106, 31], [150, 18], [210, 6], [300, -20], [420, -46], [600, -40], [800, 0], [1000, 44], [1250, 74], [1500, 83],
  // Barleywick, and up into the mountains.
  [1760, 83], [1860, 83], [1885, 83], [1920, 83], [1960, 83], [1990, 81], [2070, 56], [2130, -10], [2150, -120], [2080, -300], [1950, -500], [1760, -740], [1560, -980], [1420, -1200], [1300, -1400], [1160, -1540], [1000, -1610],
  [900, -1624], [820, -1624], [790, -1624], [760, -1624], [720, -1624], [690, -1624], [600, -1612], [460, -1540], [280, -1420], [60, -1320], [-160, -1290], [-380, -1310], [-640, -1380], [-920, -1440], [-1220, -1500], [-1500, -1570], [-1760, -1640],
  // Round Haybury, past the Paint Works and Reed Mere to the dunes.
  [-2020, -1650], [-2250, -1590], [-2430, -1430], [-2540, -1200], [-2580, -940], [-2660, -700], [-2820, -520], [-3060, -450], [-3340, -470], [-3600, -480], [-3800, -400], [-3930, -240], [-4030, -40], [-4130, 170], [-4280, 340], [-4400, 540],
  [-4440, 780], [-4460, 1020], [-4470, 1220], [-4440, 1340], [-4380, 1400], [-4330, 1400], [-4290, 1400], [-4270, 1400], [-4230, 1400], [-4190, 1400], [-4090, 1392], [-3960, 1330], [-3840, 1190], [-3740, 1010], [-3650, 820], [-3560, 640], [-3450, 500],
  // Through the marsh, and home by Saltmere.
  [-3320, 446], [-3120, 438], [-2940, 420], [-2780, 410], [-2600, 398], [-2420, 350], [-2240, 290], [-2100, 262], [-2030, 261], [-1990, 261], [-1960, 261], [-1920, 261], [-1890, 261], [-1700, 250], [-1500, 230], [-1300, 200], [-1160, 150], [-1040, 96], [-850, 40], [-650, 0],
  [-480, -26], [-340, -52], [-235, -58], [-200, -66], [-172, -58], [-156, -38], [-148, -14], [-141, 6], [-122, 29],
];
/** Where the railway has to be level at some height: from, to, how high. */
const LEVELS: [near: P2, r: number, y: number][] = [[[0, 35], 250, 0], [[-170, -20], 90, 0], [[1920, 83], 70, 0], [[760, -1624], 90, 22], [[-4270, 1400], 60, 0], [[-1960, 261], 70, 0]];

/** Heights along a line: soft, never too steep, and over the water. */
function profile(points: { x: number; z: number }[], steps: number[], steepest: number, fixed: (number | null)[], soft: number, over: number): number[] {
  const n = points.length, ground = points.map(({ x, z }) => (offCoast(x, z) > -7 ? over : Math.max(0, bareGround(x, z) + 0.05)));
  let y = ground.map((g, i) => fixed[i] ?? g);
  const hold = (i: number, v: number) => fixed[i] ?? (offCoast(points[i].x, points[i].z) > -9 ? Math.max(v, over) : v);
  for (let k = 0; k < soft; k++) y = y.map((v, i) => (i && i < n - 1 ? hold(i, (y[i - 1] + 2 * v + y[i + 1]) / 4) : hold(i, v)));
  // Cut into the hills and fill the valleys, half of each, until it is nowhere too steep.
  for (let k = 0; k < 4000; k++) {
    let worst = 0;
    for (let i = 1; i < n; i++) {
      const most = steps[i] * steepest, d = y[i] - y[i - 1], far = Math.abs(d) - most;
      if (far <= 0.01) continue;
      worst = Math.max(worst, far);
      const a = hold(i - 1, y[i - 1] + (Math.sign(d) * far) / 2), b = hold(i, y[i] - (Math.sign(d) * far) / 2);
      [y[i - 1], y[i]] = [a, b];
    }
    if (worst < 0.02) break;
  }
  return y;
}

const railFlat = new Curve(RAIL.map(([x, z]) => ({ x, y: 0, z })), true), railSteps = Math.round(railFlat.length / 24);
const railAt = Array.from({ length: railSteps }, (_, i) => railFlat.at((railFlat.length * i) / railSteps));
const railY = profile(railAt, railAt.map(() => railFlat.length / railSteps), 0.05, railAt.map(({ x, z }) => LEVELS.find(([[lx, lz], r]) => Math.hypot(x - lx, z - lz) < r)?.[2] ?? null), 14, 3.4);
const railNear = (x: number, z: number, within: number) => { const n = railFlat.nearest(x, z, within); if (!n) return null; const i = (n.s / railFlat.length) * railSteps, a = Math.floor(i) % railSteps; return { ...n, y: railY[a] + (railY[(a + 1) % railSteps] - railY[a]) * (i % 1) }; };

// --- The roads ---------------------------------------------------------------

/** Where roads begin and end, apart from the settlements. */
const ENDS: Record<string, P2> = {
  west: [-262, 28], east: [262, 44], north: [36, -206], whalebay: [-1265, 376], crowfield: [-1545, -984], gauntlet: [-2664, 516], splatter: [-2994, -1102], deepend: [-4294, 1486], pool: [-4304, 1416], cookoff: [-4344, -258],
  canyon: [-4790, -1996], green: [2478, -733], park: [2030, 328], pit: [4142, -964], crownlift: [1506, -3770], cheeselift: [-1426, -3098], headland: [-54, -3640], minestation: [700, -1592], salt: [-1910, 316], barley: [1852, 136],
};
const NODES = [...Object.entries(ENDS).map(([name, [x, z]]) => ({ name, x, z })), ...SETTLEMENTS.filter((s) => s.id > 1).map((s) => ({ name: `s${s.id}`, x: s.x, z: s.z }))];

const SQUARE = 20, X0 = -6100, Z0 = -5000, W = Math.ceil(10900 / SQUARE), D = Math.ceil(6900 / SQUARE);
const at = (i: number, j: number) => ({ x: X0 + i * SQUARE, z: Z0 + j * SQUARE });
const height = new Float32Array(W * D), price = new Float32Array(W * D);
for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
  const { x, z } = at(i, j), k = j * W + i, off = offCoast(x, z);
  height[k] = Math.max(0, bareGround(x, z));
  // A river can be bridged where it is narrow. Lakes and the sea can't.
  let p = off > 17 ? 1e9 : off > -10 ? 9 : off > -34 ? 2.2 : 1;
  if (x > -236 && x < 256 && z > -204 && z < 80) p = 1e9;
  if (Object.values(PLOTS).some((q) => Math.abs(x - q.x) < q.w / 2 + 16 && Math.abs(z - q.z) < q.d / 2 + 16)) p = 1e9;
  if (Object.values(BUS_STOPS).some(({ stand }) => x > Math.min(stand.x, stand.end) - 12 && x < Math.max(stand.x, stand.end) + 12 && Math.abs(z - stand.z) < 12)) p = 1e9;
  const rail = p < 1e8 && railNear(x, z, 30);
  if (rail) p *= rail.d < 13 ? 5 : 2;
  // Round the houses, not through them. The street itself is straight for some way.
  price[k] = p;
}
const used = new Uint8Array(W * D), key = (x: number, z: number) => Math.round((z - Z0) / SQUARE) * W + Math.round((x - X0) / SQUARE);
const HOPS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]] as const;
function search(from: number, to: number, most = Infinity): { path: number[]; cost: number } | null {
  const cost = new Map<number, number>([[from, 0]]), back = new Map<number, number>(), heap: [number, number][] = [[0, from]], ti = to % W, tj = (to - ti) / W;
  const push = (e: [number, number]) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
  const done = new Set<number>();
  while (heap.length) {
    const [guess, k] = pop();
    if (guess > most) return null;
    if (k === to) { const path = [k]; let c = k; while (back.has(c)) path.push((c = back.get(c)!)); return { path: path.reverse(), cost: cost.get(k)! }; }
    if (done.has(k)) continue;
    done.add(k);
    const i = k % W, j = (k - i) / W;
    for (const [a, b] of HOPS) {
      const e = i + a, f = j + b;
      if (e < 0 || f < 0 || e >= W || f >= D) continue;
      const n = f * W + e, long = Math.hypot(a, b) * SQUARE, slope = Math.abs(height[n] - height[k]) / long, ends = n === to || k === from;
      let p = ends ? 1 : Math.max(price[n], price[k]);
      if (p >= 1e8) continue;
      if (Math.abs(a) + Math.abs(b) === 3) p = Math.max(p, price[j * W + e], price[f * W + i]);
      if (p >= 1e8) continue;
      const c = cost.get(k)! + long * p * (1 + (slope / 0.09) ** 2) * (used[n] && used[k] ? 0.34 : 1);
      if (c < (cost.get(n) ?? Infinity)) { cost.set(n, c); back.set(n, k); push([c + Math.hypot(e - ti, f - tj) * SQUARE * 0.34, n]); }
    }
  }
  return null;
}
// Ends stand in cells that may be closed: open a little ground round each of them.
for (const { x, z } of NODES) price[key(x, z)] = Math.min(price[key(x, z)], 1.5);

// Every pair of neighbours, the cheapest first, as long as they aren't joined yet. Then some more, where the way round would be long.
const pairs = NODES.flatMap((a, i) => NODES.slice(i + 1).map((b, j) => ({ i, j: i + 1 + j, d: Math.hypot(a.x - b.x, a.z - b.z) }))).filter((p) => p.d < 2300).sort((a, b) => a.d - b.d);
const team = NODES.map((_, i) => i), find = (i: number): number => (team[i] === i ? i : (team[i] = find(team[i])));
const priced = pairs.map((p) => ({ ...p, found: p.d < 1500 ? search(key(NODES[p.i].x, NODES[p.i].z), key(NODES[p.j].x, NODES[p.j].z), p.d * 5) : null }));
const edges = new Map<string, [number, number]>(), net = new Map<number, Set<number>>();
const lay = (path: number[]) => { for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]]; edges.set(a < b ? `${a} ${b}` : `${b} ${a}`, [a, b]); (net.get(a) ?? net.set(a, new Set()).get(a)!).add(b); (net.get(b) ?? net.set(b, new Set()).get(b)!).add(a); used[a] = used[b] = 1; } };
// These have to be short, whatever else there is: the cyclists take the first one.
for (const [a, b] of [['whalebay', 'west'], ['whalebay', 'salt'], ['east', 'barley'], ['salt', 'gauntlet']]) {
  const [i, j] = [a, b].map((n) => NODES.findIndex((o) => o.name === n));
  lay(search(key(NODES[i].x, NODES[i].z), key(NODES[j].x, NODES[j].z))!.path);
  team[find(i)] = find(j);
}
for (const p of priced.filter((q) => q.found).sort((a, b) => a.found!.cost - b.found!.cost)) {
  if (find(p.i) === find(p.j)) continue;
  lay(search(key(NODES[p.i].x, NODES[p.i].z), key(NODES[p.j].x, NODES[p.j].z))!.path);
  team[find(p.i)] = find(p.j);
}
for (const p of pairs) if (find(p.i) !== find(p.j)) { const f = search(key(NODES[p.i].x, NODES[p.i].z), key(NODES[p.j].x, NODES[p.j].z)); if (f) { lay(f.path); team[find(p.i)] = find(p.j); } }
const long = (a: number, b: number) => Math.hypot((a % W) - (b % W), Math.floor(a / W) - Math.floor(b / W)) * SQUARE;
const round_ = (from: number, to: number) => { const best = new Map([[from, 0]]), open = [from]; while (open.length) { open.sort((a, b) => best.get(b)! - best.get(a)!); const k = open.pop()!; if (k === to) return best.get(k)!; for (const n of net.get(k)!) { const c = best.get(k)! + long(k, n); if (c < (best.get(n) ?? Infinity)) { best.set(n, c); open.push(n); } } } return Infinity; };
for (const p of priced) if (p.found && p.d < 1400) {
  const [a, b] = [key(NODES[p.i].x, NODES[p.i].z), key(NODES[p.j].x, NODES[p.j].z)], direct = p.found.path.slice(1).reduce((s, k, i) => s + long(p.found!.path[i], k), 0);
  if (round_(a, b) > direct * 2.6 && p.found.cost < direct * 2.6) lay(search(a, b)!.path);
}
console.log('left over', NODES.filter((_, i) => find(i) !== find(0)).map((n) => n.name));

// From crossroads to crossroads.
const terminal = new Map(NODES.map((n) => [key(n.x, n.z), n])), isKnot = (k: number) => terminal.has(k) || net.get(k)!.size !== 2;
const place = (k: number): { x: number; z: number } => terminal.get(k) ?? at(k % W, Math.floor(k / W));
const roads: number[][] = [], seen = new Set<string>();
for (const k of net.keys()) if (isKnot(k)) for (const first of net.get(k)!) {
  const chain = [k];
  let [a, b] = [k, first];
  while (chain.push(b), !isKnot(b)) { const next = [...net.get(b)!].find((n) => n !== a)!; [a, b] = [b, next]; }
  const id = [chain[0], chain[1], chain.at(-2)!, chain.at(-1)!], same = [...id].reverse();
  if (seen.has(id.join()) || seen.has(same.join())) continue;
  seen.add(id.join());
  roads.push(chain);
}
/** Out of the stairs of the squares a soft line. */
const soften = (points: { x: number; z: number }[]) => { let p = points; for (let k = 0; k < 6; k++) p = p.map((q, i) => (i && i < p.length - 1 ? { x: (p[i - 1].x + 2 * q.x + p[i + 1].x) / 4, z: (p[i - 1].z + 2 * q.z + p[i + 1].z) / 4 } : q)); return p; };
const lines = roads.map((chain) => {
  const flat = new Curve(soften(chain.map(place)).map((p) => ({ ...p, y: 0 }))), n = Math.max(2, Math.round(flat.length / 13));
  return { from: chain[0], to: chain.at(-1)!, step: flat.length / n, points: Array.from({ length: n + 1 }, (_, i) => flat.at((flat.length * i) / n)) };
});
// Every crossroads lies at one height, and so do the crossings with the railway.
const knots = new Map<number, number>();
for (const l of lines) for (const k of [l.from, l.to]) if (!knots.has(k)) { const { x, z } = place(k), rail = railNear(x, z, 16); knots.set(k, rail ? rail.y : Math.max(offCoast(x, z) > -9 ? 2.6 : 0, bareGround(x, z) + 0.05)); }
const ROADS = lines.map(({ from, to, step, points }) => {
  const fixed = points.map(({ x, z }, i) => (i === 0 ? knots.get(from)! : i === points.length - 1 ? knots.get(to)! : railNear(x, z, 11)?.y ?? null));
  const y = profile(points, points.map(() => step), 0.13, fixed, 5, 2.6);
  // Fewer points are enough where it runs straight on.
  const keep = points.map((_, i) => i === 0 || i === points.length - 1 || i % 2 === 0 || fixed[i] !== null);
  return { a: terminal.get(from)?.name ?? null, b: terminal.get(to)?.name ?? null, points: points.map((p, i): P3 => [round(p.x), round(p.z), round(y[i], 2)]).filter((_, i) => keep[i]) };
});
const total = ROADS.reduce((s, r) => s + new Curve(r.points.map(([x, z, y]) => ({ x, y, z }))).length, 0);
console.log(ROADS.length, 'roads', Math.round(total), 'm, railway', Math.round(railFlat.length), 'm');
writeFileSync(new URL('../src/engine/sim/ways.ts', import.meta.url), `/** Written by scripts/plan-ways.ts, which has the plan. Don't change anything here by hand. */
type Point = readonly [x: number, z: number, y: number];

/** The railway, a closed loop. */
export const RAIL_WAY: readonly Point[] = ${JSON.stringify(railAt.map((p, i) => [round(p.x), round(p.z), round(railY[i], 2)]))};

/** The country roads, from crossroads to crossroads. At an end there may be a place, or a settlement: s and its number. */
export const ROAD_WAYS: readonly (readonly [from: string | null, to: string | null, points: readonly Point[]])[] = [
${ROADS.map((r) => `  ${JSON.stringify([r.a, r.b, r.points])},`).join('\n')}
];
`);
