import { downhill } from '../../arena/royale/land';
import { MODELS, type ModelId } from '../../../models/catalogue';
import type { BiomeId, Placement } from '../../../shared';
import { CAMP, facing, type Glade, GLADES, gladesOf, OASIS, POOLS, roomAt, roundGlade, TRAILS, WILDS, biomeAt, VOLCANO, wildsHeight, wildsShoreAt } from '../../wilds/land';
import { groundHeight } from '../land';
import { between, makeRng, pick } from '../rng';
import type { Spot, Track, World } from '../world';

/** The Wilds: the rangers' camp, the trails, the glades and everything that grows there. */

export interface Tools {
  put(model: ModelId, x: number, z: number, more?: Partial<Placement>): void;
  node(x: number, z: number, y?: number): number;
  link(a: number, b: number): void;
  tracks: Track[];
  spots: World['spots'];
  /** Every glade that magic creatures live in. */
  glades: Glade[];
}

const TAU = Math.PI * 2;

export function buildWilds(tools: Tools) {
  // Luck of its own, so that it changes nothing in town.
  const r = makeRng(5);
  scenery((model, x, z, more) => tools.put(model, x, z, { yaw: 0, seed: Math.floor(r() * 1e6), ...more }));
  ways(tools);
}

function ways(tools: Tools) {
  const { node, link, tracks } = tools;
  // A ring round the camp. The trails leave from the odd points of it.
  const ring = Array.from({ length: 12 }, (_, i) => node(CAMP.x + Math.sin((i / 12) * TAU) * CAMP.ring, CAMP.z + Math.cos((i / 12) * TAU) * CAMP.ring, CAMP.y));
  ring.forEach((n, i) => link(n, ring[(i + 1) % 12]));
  tracks.push({ points: Array.from({ length: 49 }, (_, i) => ({ x: CAMP.x + Math.sin((i / 48) * TAU) * CAMP.ring, y: CAMP.y, z: CAMP.z + Math.cos((i / 48) * TAU) * CAMP.ring })), width: 2.6 });

  const rounds = GLADES.map((g) => roundOf(g, { node, link }));
  for (const { from, to, points } of TRAILS) {
    const start = points[0], end = points[points.length - 1];
    const a = from === null ? ring[(Math.round(Math.atan2(start.x - CAMP.x, start.z - CAMP.z) / (TAU / 12)) + 12) % 12] : rounds[from][facing(GLADES[from], end)], b = rounds[to][facing(GLADES[to], start)];
    const between_ = points.slice(1, -1).map((p) => node(p.x, p.z, wildsHeight(p.x, p.z) + 0.05));
    [a, ...between_, b].forEach((n, i, all) => i && link(all[i - 1], n));
    tracks.push({ points: points.map((p, i) => (i && i < points.length - 1 ? { ...p, y: wildsHeight(p.x, p.z) + 0.05 } : p)), width: 2.2 });
  }

  // Matthew wants no island just for finding creatures. So this one has a single home, near the end of the bridge, like any other piece of wild country.
  const [home] = gladesOf('mumblewood');
  settle(tools, home, rounds[home.id], CAMP);
}

/** Creatures live here from now on. `round` is the path round it, and people arrive from `from`. */
export function settle({ glades, spots }: Pick<Tools, 'glades' | 'spots'>, glade: Glade, round: readonly number[], from: { x: number; z: number }) {
  const k = facing(glade, from), g = { ...glade, id: glades.length, node: round[k] };
  glades.push(g);
  standRound(g, round, from, spots);
}

/** Path nodes round a glade. */
export function roundOf(g: Glade, { node, link }: Pick<Tools, 'node' | 'link'>): number[] {
  const round = Array.from({ length: 8 }, (_, k) => { const p = roundGlade(g, k); return node(p.x, p.z, groundHeight(p.x, p.z)); });
  round.forEach((n, k) => link(n, round[(k + 1) % 8]));
  return round;
}

/** Room to stand round a glade, facing in. The best places are on the side where people arrive, with their friends beside them. */
function standRound(g: Glade, round: readonly number[], from: { x: number; z: number }, spots: World['spots']) {
  const way = Math.atan2(from.x - g.x, from.z - g.z), here: (Spot & { off: number })[] = [];
  [13.2 * g.size, 13.2 * g.size + 1.3].forEach((d, row) => {
    const n = Math.floor((d * TAU) / 1.35);
    for (let i = 0; i < n; i++) {
      const a = ((i + row / 2) / n) * TAU, k = Math.round(a / (TAU / 8)) % 8;
      // The ways in from the ring stay free.
      if (Math.abs(Math.sin(a - (k * TAU) / 8)) * d < 0.9) continue;
      const x = g.x + Math.sin(a) * d, z = g.z + Math.cos(a) * d;
      here.push({ x, y: groundHeight(x, z), z, node: round[k], heading: a + Math.PI, place: g.biome, glade: g.id, off: Math.abs(Math.atan2(Math.sin(a - way), Math.cos(a - way))) * 13 + row * 9 });
    }
  });
  here.sort((a, b) => a.off - b.off);
  spots[g.biome].push(...here.map(({ off: _, ...s }) => s));
}

type Sow = [model: ModelId, count: number, room: number, small: number, large: number];
const GROWS: Record<BiomeId, readonly Sow[]> = {
  mumblewood: [['giant_mushroom', 58, 3, 0.55, 1.7], ['tree_moonwood', 44, 2.4, 0.9, 1.6], ['tree_forest_oak', 26, 2.8, 0.9, 1.5], ['log_long', 10, 2, 0.9, 1.4], ['fern', 90, 0.8, 0.8, 1.6], ['flowers', 60, 0.3, 0.9, 1.5]],
  brrrlands: [['snow_fir', 88, 2.6, 0.7, 1.6], ['ice_spire', 40, 2.6, 0.4, 1.5], ['boulder', 16, 2.6, 0.5, 1]],
  grumble: [['ember_rock', 62, 2.8, 0.5, 1.8], ['burnt_tree', 46, 2.2, 0.8, 1.6], ['lava_pool', 15, 4.4, 0.6, 1.1]],
  gloop: [['mangrove', 42, 4, 0.7, 1.35], ['tree_dead', 26, 1.6, 0.9, 1.7], ['giant_mushroom', 16, 1.8, 0.25, 0.55], ['reeds', 130, 0.7, 0.9, 1.7], ['fern', 30, 0.8, 0.8, 1.3]],
  sizzle: [['cactus', 62, 2, 0.7, 1.7], ['red_rock', 34, 2.8, 0.4, 1.3], ['tree_dead', 12, 1.6, 0.9, 1.5], ['grass_tuft', 50, 0.4, 0.8, 1.5]],
  hollow: [['crystal_spire', 92, 2.2, 0.35, 1.9], ['boulder', 18, 2.6, 0.5, 1.1], ['tree_moonwood', 16, 2.4, 0.8, 1.2]],
};

function scenery(put: Tools['put']) {
  const r = makeRng(97), taken: { x: number; z: number; room: number }[] = [];
  const steep = (x: number, z: number) => Math.hypot(wildsHeight(x + 2, z) - wildsHeight(x - 2, z), wildsHeight(x, z + 2) - wildsHeight(x, z - 2)) / 4;
  const free = (x: number, z: number, room: number) => roomAt(x, z) > room && taken.every((t) => Math.abs(t.x - x) > t.room + room || Math.abs(t.z - z) > t.room + room || Math.hypot(t.x - x, t.z - z) > t.room + room);
  const stand = (model: ModelId, x: number, z: number, room: number, scale = 1, yaw = r() * 7, sinks = 0.05, more: Partial<Placement> = {}) => {
    taken.push({ x, z, room });
    put(model, x, z, { y: wildsHeight(x, z) - sinks * scale, yaw, scale, ...more });
  };

  // Landmarks first, because they need the most room.
  const landmark = (biome: BiomeId, model: ModelId, room: number, scale: number, n = 1) => {
    for (let tries = 0, k = 0; tries < 3000 && k < n; tries++) {
      const a = r() * TAU, d = 60 + r() * 140, x = WILDS.x + Math.sin(a) * d, z = WILDS.z + Math.cos(a) * d;
      // Close enough to a glade or a trail to be seen from there.
      if (biomeAt(x, z) !== biome || steep(x, z) > 0.3 || wildsHeight(x, z) < 1 || !free(x, z, room) || roomAt(x, z) > room + 9) continue;
      stand(model, x, z, room, scale, r() * 7, 0.25);
      k++;
    }
  };
  landmark('sizzle', 'beast_bones', 8, 1.1);
  landmark('sizzle', 'rock_arch', 9, 1);
  landmark('mumblewood', 'giant_mushroom', 6, 3, 3);
  landmark('hollow', 'crystal_spire', 4.5, 3.4, 4);
  landmark('brrrlands', 'ice_spire', 4.5, 2.6, 3);
  landmark('gloop', 'mangrove', 6, 2, 2);
  landmark('grumble', 'ember_rock', 5, 2.8, 3);

  // Lava in the crater, and streams of it down the side that faces the camp.
  const vx = WILDS.x + VOLCANO.x, vz = WILDS.z + VOLCANO.z;
  put('lava_pool', vx, vz, { y: wildsHeight(vx, vz) - 0.6, scale: 3 });
  for (let i = 0; i < 24; i++) {
    const a = [-1.57, -0.7, -2.5][i % 3] + Math.sin(i * 0.8) * 0.1, d = 13 + Math.floor(i / 3) * 5, x = vx + Math.sin(a) * d, z = vz + Math.cos(a) * d;
    if (roomAt(x, z) > 5) stand('lava_pool', x, z, 2, 0.8, r() * 7, -0.25, downhill(wildsHeight, x, z));
  }
  // Water draws a crowd.
  for (const p of POOLS) {
    const dry = p === OASIS;
    for (let i = 0; i < (dry ? 22 : 9); i++) {
      const a = r() * TAU, d = p.r * (dry ? 1.1 + r() * 0.6 : 0.75 + r() * 0.35), x = WILDS.x + p.x + Math.sin(a) * d, z = WILDS.z + p.z + Math.cos(a) * d;
      if (free(x, z, dry ? 1.4 : 0.4)) stand(dry ? (i % 3 ? 'tree_palm' : 'fern') : 'reeds', x, z, dry ? 1.2 : 0.4, 0.9 + r() * 0.6);
    }
  }
  // The camp: huts with their backs to the woods, between the ways out, and a fire to sit by.
  for (const [a, model, scale] of [[0, 'ray_arch', 1], [1.05, 'ranger_hut', 1], [2.09, 'ranger_hut', 0.86], [3.14, 'ranger_hut', 1.08], [4.19, 'ranger_hut', 0.9], [5.24, 'war_camp', 0.8]] as const) {
    const d = a ? 34 : 31.5;
    put(model, CAMP.x + Math.sin(a) * d, CAMP.z + Math.cos(a) * d, { y: CAMP.y, yaw: a + Math.PI, scale });
  }
  for (let i = 0; i < 12; i++) put('orb_lamp', CAMP.x + Math.sin(((i + 0.5) / 12) * TAU) * 30.2, CAMP.z + Math.cos(((i + 0.5) / 12) * TAU) * 30.2, { y: CAMP.y });
  for (const [x, z] of [[-17, 21], [17.5, 20.5]]) {
    put('campfire', CAMP.x + x, CAMP.z + z, { y: CAMP.y });
    for (const [dx, dz, yaw] of [[-1.8, 0, Math.PI / 2], [1.8, 0, -Math.PI / 2], [0, -1.8, 0]]) put('log', CAMP.x + x + dx, CAMP.z + z + dz, { y: CAMP.y, yaw });
  }
  for (const [m, x, z] of [['crate', 24.6, 15], ['crate', 25.4, 14], ['barrel', 24, 13.6], ['crate', -24.4, 14.6], ['barrel', -25.2, 13.4], ['hay', -23.6, -15], ['hay', 23.4, -16]] as const) put(m, CAMP.x + x, CAMP.z + z, { y: CAMP.y, yaw: r() * 6 });
  // Lamps along the trails, now on one side and now on the other.
  for (const { points } of TRAILS) for (let i = 2; i < points.length - 1; i += 3) {
    const p = points[i], q = points[i + 1], d = Math.hypot(q.x - p.x, q.z - p.z), side = i % 2 ? 1.9 : -1.9;
    const x = p.x + ((q.z - p.z) / d) * side, z = p.z - ((q.x - p.x) / d) * side;
    put('orb_lamp', x, z, { y: wildsHeight(x, z) });
    taken.push({ x, z, room: 0.6 });
  }

  // Thickest round the glades and along the trails, where people see it from close by.
  for (const [biome, sows] of Object.entries(GROWS) as [BiomeId, readonly Sow[]][]) for (const [model, count, room, small, large] of sows) {
    for (let tries = 0, n = 0; tries < count * 60 && n < count * 1.25; tries++) {
      const a = r() * TAU, d = CAMP.r + Math.sqrt(r()) * (wildsShoreAt(a) * 0.86 - CAMP.r), x = WILDS.x + Math.sin(a) * d, z = WILDS.z + Math.cos(a) * d, scale = small + (large - small) * r() ** 1.6;
      if (biomeAt(x, z) !== biome) continue;
      const y = wildsHeight(x, z), k = room * Math.max(0.6, scale), near = roomAt(x, z);
      if (y < (model === 'mangrove' || model === 'reeds' ? 0 : 0.6) || r() > Math.max(0.12, 1 - near / 34) || steep(x, z) > (model === 'crystal_spire' || model === 'ice_spire' ? 1.1 : 0.7) || !free(x, z, k)) continue;
      // Leaning trunks and wide roots reach further than the room they take from each other.
      if (near < k + MODELS[model].w * scale * 0.18) continue;
      stand(model, x, z, k, scale);
      n++;
    }
  }
  // The beach all round.
  const washed: Partial<Record<BiomeId, readonly ModelId[]>> = { brrrlands: ['ice_spire', 'boulder'], grumble: ['ember_rock'], hollow: ['crystal_spire', 'tree_palm'], gloop: ['tree_dead', 'reeds'] };
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * TAU + r() * 0.05, d = wildsShoreAt(a) * (0.86 + r() * 0.07), x = WILDS.x + Math.sin(a) * d, z = WILDS.z + Math.cos(a) * d;
    if (free(x, z, 2) && steep(x, z) < 0.6 && wildsHeight(x, z) > 0.2) stand(pick(r, washed[biomeAt(x, z)] ?? ['tree_palm']), x, z, 2, between(r, 0.8, 1.4));
  }
}

