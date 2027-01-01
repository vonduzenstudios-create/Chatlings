import type { Placement } from '../../../shared';
import { MODELS, type ModelId } from '../../../models/catalogue';
import { SOLIDS } from '../../../models/solids';
import { between, makeRng, pick } from '../../sim/rng';
import { turned } from '../../sim/turned';
import type { Blocker } from '../../sim/world';
import type { Bulk, Obstacle } from '../island';
import { biomeAt, type Biome, CELL, CORNERS, cornerX, cornerZ, downhill, GATES, heights, HORN, ICE_LAKE, PEAK, POOLS, ROYALE, royaleHeight, ROYALE_SHORE, royaleShoreAt, SIDE, VOLCANO } from './land';
import { WALK } from './walk';

/**
 * Everything that stands on Last Laugh Island: woods to get lost in, things to hide behind, a landmark in every landscape, and
 * camps with good weapons that people run for. It is always the same. No three.js in here.
 */

interface Spot { x: number; z: number }

/** Things large enough to fill the picture when a camera gets too close. */
const BULKY = new Set<ModelId>(['laughing_head', 'cactus', 'giant_mushroom', 'mangrove', 'snow_fir', 'burnt_tree', 'boulder', 'red_rock', 'rock', 'bush', 'fern', 'ice_spire', 'ember_rock', 'tree_tall_pine', 'tree_forest_oak', 'tree_moonwood', 'tree_yew', 'tree_oak', 'tree_birch', 'tree_palm', 'tree_dead', 'windmill', 'barricade', 'ruin']);
/** What people bump into, in metres from the middle at normal size. */
const TRUNK: Partial<Record<ModelId, number>> = {
  tree_tall_pine: 0.45, tree_forest_oak: 0.6, tree_moonwood: 0.5, tree_yew: 0.7, tree_oak: 0.35, tree_birch: 0.35, tree_palm: 0.45, tree_dead: 0.35,
  cactus: 0.6, giant_mushroom: 0.9, mangrove: 1.7, snow_fir: 0.6, burnt_tree: 0.55, boulder: 1.75, red_rock: 1.75, ice_spire: 1.5, ember_rock: 1.45, lava_pool: 3.3, barricade: 1.1, windmill: 3.6, well: 1.2, ruin: 2.6,
};
/** Room to crouch out of sight next to these. */
const COVER = new Set<ModelId>(['bush', 'fern', 'boulder', 'red_rock', 'ice_spire', 'ember_rock', 'barricade', 'tree_yew', 'giant_mushroom', 'reeds', 'hay']);

export class RoyalePlan {
  readonly placements: Placement[] = [];
  readonly obstacles: Obstacle[] = [];
  readonly hides: Spot[] = [];
  readonly blockers: Blocker[] = [];
  readonly bulky: Bulk[] = [];
  /** Where people head for: camps with racks of weapons. Fights break out here first. */
  readonly camps: Spot[] = [];
  /** Things that a way leads round rather than through. */
  readonly large: Obstacle[] = [];
  private bumpy: Obstacle[][] = Array.from({ length: SIDE * SIDE }, () => []);
  private quiet: Spot[][] = Array.from({ length: SIDE * SIDE }, () => []);
  private r = makeRng(47);

  constructor() {
    this.landmarks();
    this.grow();
    for (const h of this.hides) this.quiet[WALK.cellOf(h.x, h.z)].push(h);
    this.clear(ROYALE.x + ICE_LAKE.x, ROYALE.z + ICE_LAKE.z, 20);
    this.cliffs();
    this.large.push(...this.obstacles.filter((o) => o.r > 1.2));
  }

  /** Takes away what has grown here. The sky rays land on the ice of the lake. */
  private clear(x: number, z: number, room: number) {
    const drop = <T extends Spot>(list: T[]) => { const kept = list.filter((o) => Math.hypot(o.x - x, o.z - z) > room); list.splice(0, list.length, ...kept); };
    for (const list of [this.placements, this.obstacles, this.hides, this.bulky, ...this.bumpy, ...this.quiet]) drop<Spot>(list);
    const kept = this.blockers.filter((b) => Math.hypot((b.x0 + b.x1) / 2 - x, (b.z0 + b.z1) / 2 - z) > room);
    this.blockers.splice(0, this.blockers.length, ...kept);
  }

  /** What someone standing here could bump into. */
  near(x: number, z: number): Obstacle[] { return this.bumpy[WALK.cellOf(x, z)]; }
  isClear(x: number, z: number, room: number) { return WALK.openAt(x, z) && this.near(x, z).every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + room); }

  hidesNear(at: Spot, reach: number): Spot[] {
    const span = Math.ceil(reach / CELL), home = WALK.cellOf(at.x, at.z), i0 = home % SIDE, j0 = Math.floor(home / SIDE), out: Spot[] = [];
    for (let j = Math.max(0, j0 - span); j <= Math.min(SIDE - 1, j0 + span); j++) for (let i = Math.max(0, i0 - span); i <= Math.min(SIDE - 1, i0 + span); i++) out.push(...this.quiet[j * SIDE + i]);
    return out;
  }

  private block(o: Obstacle) {
    this.obstacles.push(o);
    const cells = new Set<number>(), reach = o.r + 1.2;
    for (let dx = -reach; dx <= reach; dx += reach / 3) for (let dz = -reach; dz <= reach; dz += reach / 3) cells.add(WALK.cellOf(o.x + dx, o.z + dz));
    for (const c of cells) this.bumpy[c].push(o);
  }

  private put(model: ModelId, x: number, z: number, scale = 1, yaw = this.r() * 7, y = royaleHeight(x, z) - 0.05) {
    const { r } = this, m = MODELS[model], trunk = TRUNK[model];
    this.placements.push({ model, x, y, z, yaw, scale, seed: Math.floor(r() * 1e6) });
    if (trunk) this.block({ x, z, r: trunk * scale });
    if (BULKY.has(model)) {
      const half = (Math.max(m.w, m.d) * scale) / 2, top = y + m.h * scale, low = m.h * scale < 1.7;
      // Cameras may fly under the crowns of tall trees, but not into them.
      const thin = trunk && m.h * scale > 6 ? Math.max(trunk * scale + 0.4, half * (model === 'snow_fir' ? 0.85 : 0.6)) : half, room = thin + (low ? 0.2 : 0.8);
      this.bulky.push({ x, z, r: thin, top, low });
      this.blockers.push({ x0: x - room, x1: x + room, z0: z - room, z1: z + room, h: top, open: true });
      // Nobody can be seen through a crown.
      for (const [x0, x1, y0, y1, z0, z1] of SOLIDS[model] ?? []) this.blockers.push(turned(this.placements.at(-1)!, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y1, y0));
      if (trunk && trunk * scale > 1.2) { const k = trunk * scale; this.blockers.push({ x0: x - k, x1: x + k, z0: z - k, z1: z + k, h: top }); }
    }
    if (COVER.has(model)) {
      const a = r() * 7, d = (trunk ? trunk * scale + 0.75 : 0.5);
      const h = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d };
      if (WALK.openAt(h.x, h.z)) this.hides.push(h);
    }
  }

  private free(x: number, z: number, room: number) { return this.isClear(x, z, room) && [[room, 0], [-room, 0], [0, room], [0, -room]].every(([a, b]) => this.isClear(x + a, z + b, 0.3)); }

  /** Tries for places in a landscape, as far from everything else as asked. */
  private scatter(biome: Biome, tries: number, room: number, place: (x: number, z: number) => void, most = Infinity) {
    const { r } = this;
    for (let i = 0, n = 0; i < tries && n < most; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * ROYALE.r * 0.9, x = ROYALE.x + Math.sin(a) * d, z = ROYALE.z + Math.cos(a) * d;
      if (biomeAt(x, z) !== biome || royaleHeight(x, z) < 0.35 || !this.free(x, z, room)) continue;
      place(x, z);
      n++;
    }
  }

  private landmarks() {
    const { r } = this, px = ROYALE.x + PEAK.x, pz = ROYALE.z + PEAK.z;
    /** Walls of a thing that isn't round, as a row of round ones. */
    const row = (x: number, z: number, yaw: number, from: [number, number], to: [number, number], size: number) => {
      const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (size * 1.5)), sin = Math.sin(yaw), cos = Math.cos(yaw);
      for (let i = 0; i <= n; i++) { const u = from[0] + ((to[0] - from[0]) * i) / n, v = from[1] + ((to[1] - from[1]) * i) / n; this.block({ x: x + u * cos + v * sin, z: z + v * cos - u * sin, r: size }); }
    };
    const box = (x: number, z: number, half: number, top: number) => { this.blockers.push({ x0: x - half, x1: x + half, z0: z - half, z1: z + half, h: top }); };

    // The big head laughs at the town. Small ones along the shore laugh at the sea.
    this.put('laughing_head', px, pz, 1, 2.2);
    this.block({ x: px, z: pz, r: 6.8 });
    box(px, pz, 5, royaleHeight(px, pz) + 17);
    for (let i = 0; i < 9; i++) {
      const a = 0.3 + (i / 9) * Math.PI * 2, d = royaleShoreAt(a) * 0.885, x = ROYALE.x + Math.sin(a) * d, z = ROYALE.z + Math.cos(a) * d, k = i % 3 ? 0.34 : 0.52;
      this.put('laughing_head', x, z, k, a);
      this.block({ x, z, r: 6.8 * k });
      box(x, z, 4.6 * k, royaleHeight(x, z) + 17 * k);
    }

    // Arches over the ways into the red rocks.
    GATES.forEach((a, i) => {
      if (i % 2) return;
      // Where the wall is, at this angle, after all its bends: the narrowest open place nearby.
      let best = { x: px, z: pz, score: Infinity };
      for (let d = 100; d < 160; d += 2) for (let b = a - 0.24; b <= a + 0.24; b += 0.02) {
        const x = px + Math.sin(b) * d, z = pz + Math.cos(b) * d;
        if (!WALK.openAt(x, z)) continue;
        const wall = (side: number) => { for (let k = 2; k < 26; k += 1) if (royaleHeight(x + Math.cos(b) * side * k, z - Math.sin(b) * side * k) > royaleHeight(x, z) + 5) return k; return 40; };
        const left = wall(-1), right = wall(1), score = Math.abs(left + right - 19) + Math.abs(left - right) * 2;
        if (score < best.score) best = { x, z, score };
      }
      if (best.score > 9) return;
      const yaw = Math.atan2(best.x - px, best.z - pz);
      this.put('rock_arch', best.x, best.z, 1, yaw);
      for (const k of [-1, 1]) { const x = best.x + Math.cos(yaw) * k * 8, z = best.z - Math.sin(yaw) * k * 8; this.block({ x, z, r: 2.8 }); box(x, z, 2.2, royaleHeight(best.x, best.z) + 10); this.bulky.push({ x, z, r: 2.9, top: royaleHeight(best.x, best.z) + 12, low: false }); }
    });

    // The wreck on the southern beach.
    const wa = -0.05, wd = royaleShoreAt(wa) * 0.9, wx = ROYALE.x + Math.sin(wa) * wd, wz = ROYALE.z + Math.cos(wa) * wd;
    this.put('shipwreck', wx, wz, 1.25, 1.25);
    row(wx, wz, 1.25, [-4.2, -11], [-4.2, 9], 1); row(wx, wz, 1.25, [4.2, -11], [4.2, -1], 1);
    for (const [u, v] of [[-2, -4], [1, 3], [-1, 7], [6, 2], [-7, -3]]) this.hides.push({ x: wx + u * Math.cos(1.25) + v * Math.sin(1.25), z: wz + v * Math.cos(1.25) - u * Math.sin(1.25) });
    box(wx, wz, 4.5, royaleHeight(wx, wz) + 5);
    this.bulky.push({ x: wx, z: wz, r: 11, top: 13, low: false });

    // Lava in the crater, and streams of it down the side.
    const vx = ROYALE.x + VOLCANO.x, vz = ROYALE.z + VOLCANO.z;
    this.placements.push({ model: 'lava_pool', x: vx, y: royaleHeight(vx, vz) - 0.6, z: vz, yaw: 0, scale: 2.9, seed: 3 });
    for (let i = 0; i < 26; i++) { const a = [0.5, 2.6, 4.6][i % 3] + Math.sin(i * 0.8) * 0.12, d = 13 + Math.floor(i / 3) * 5.2, x = vx + Math.sin(a) * d, z = vz + Math.cos(a) * d; this.put('lava_pool', x, z, 0.75, r() * 6, royaleHeight(x, z) + 0.2); Object.assign(this.placements[this.placements.length - 1], downhill(royaleHeight, x, z)); }
    // A ring of ice round the lake in the snow, and spires up the Horn.
    const ix = ROYALE.x + ICE_LAKE.x, iz = ROYALE.z + ICE_LAKE.z;
    for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2 + r() * 0.2, d = ICE_LAKE.r + 5 + r() * 4, x = ix + Math.sin(a) * d, z = iz + Math.cos(a) * d; if (this.free(x, z, 2.5)) this.put('ice_spire', x, z, 0.9 + r() * 0.8); }
    for (let i = 0; i < 9; i++) { const a = i * 0.7, d = 9 + i * 4, x = ROYALE.x + HORN.x + Math.sin(a) * d, z = ROYALE.z + HORN.z + Math.cos(a) * d; this.placements.push({ model: 'ice_spire', x, y: royaleHeight(x, z) - 1.5, z, yaw: a, scale: 1.5, seed: i }); }
    // Bones of something that had less to laugh about.
    this.scatter('dunes', 500, 11, (x, z) => this.bones(x, z), 2);
    this.scatter('canyon', 900, 7, (x, z) => this.bones(x, z, 0.8), 1);

    // The village that nobody lives in any more.
    this.scatter('hamlet', 900, 6.5, (x, z) => {
      const yaw = Math.round(r() * 4) * (Math.PI / 2) + 0.3 + (r() - 0.5) * 0.4;
      this.put('hollow_house', x, z, 1.15, yaw);
      this.large.push({ x, z, r: 4.2 });
      const w = 3.5 * 1.15, d = 3.2 * 1.15;
      row(x, z, yaw, [-w, -d], [w, -d], 0.45); row(x, z, yaw, [-w, -d], [-w, d], 0.45); row(x, z, yaw, [-w, d], [-1.6, d], 0.45); row(x, z, yaw, [1.6, d], [w, d], 0.45); row(x, z, yaw, [w, -d], [w, -0.5], 0.45);
      const y = royaleHeight(x, z);
      box(x - Math.sin(yaw) * d, z - Math.cos(yaw) * d, 1.6, y + 3.4);
      box(x - Math.cos(yaw) * w, z + Math.sin(yaw) * w, 1.4, y + 3);
      this.bulky.push({ x, z, r: 4.3, top: y + 4, low: false });
      for (const [u, v] of [[-2, 1.6], [2.2, -2], [w + 1.1, 1.4], [-w - 1.1, 0]]) this.hides.push({ x: x + u * Math.cos(yaw) + v * Math.sin(yaw), z: z + v * Math.cos(yaw) - u * Math.sin(yaw) });
    }, 17);
    this.scatter('hamlet', 400, 8, (x, z) => { this.put('windmill', x, z, 1.5, 0.6); box(x, z, 4, royaleHeight(x, z) + 17); }, 1);
    this.scatter('hamlet', 300, 4, (x, z) => this.put('well', x, z, 1.2), 2);

    // Camps: two or three to a landscape, one on the mountain, never close together.
    for (const biome of ['peak', 'canyon', 'canyon', 'canyon', 'dunes', 'dunes', 'tangle', 'tangle', 'tangle', 'frost', 'frost', 'ember', 'ember', 'mire', 'mire', 'hamlet', 'hamlet'] as Biome[])
      this.scatter(biome, 900, biome === 'peak' ? 5 : 6.2, (x, z) => {
        const yaw = r() * 7;
        this.put('war_camp', x, z, 1, yaw);
        this.camps.push({ x, z });
        for (const [u, v, k] of [[-2.9, -1.4, 1.8], [2.7, -1.9, 1.8], [0, -3.2, 0.9]]) { const ox = x + u * Math.cos(yaw) + v * Math.sin(yaw), oz = z + v * Math.cos(yaw) - u * Math.sin(yaw); this.block({ x: ox, z: oz, r: k }); this.bulky.push({ x: ox, z: oz, r: k + 0.3, top: royaleHeight(x, z) + 2.7, low: false }); }
      }, 1);
  }

  private bones(x: number, z: number, k = 1) {
    const yaw = this.r() * 7, s = Math.sin(yaw) * k, c = Math.cos(yaw) * k;
    this.put('beast_bones', x, z, k, yaw);
    this.block({ x: x + s * 6.8, z: z + c * 6.8, r: 1.9 * k });
    for (const i of [0, 1, 3]) for (const side of [-3.4, 3.4]) { const v = 3.6 - i * 1.65; this.block({ x: x + s * v + c * side, z: z + c * v - s * side, r: 0.45 * k }); this.hides.push({ x: x + s * v + c * side * 0.6, z: z + c * v - s * side * 0.6 }); }
    this.bulky.push({ x, z, r: 5 * k, top: royaleHeight(x, z) + 7 * k, low: false });
  }

  private grow() {
    const { r } = this;
    /** A group of trees, with somewhere to crouch under some of them. */
    const grove = (kinds: readonly ModelId[], count: number, wide: number, apart: number, small: number, large: number) => (cx: number, cz: number) => {
      for (let i = 0; i < count; i++) {
        const x = cx + (r() - 0.5) * wide, z = cz + (r() - 0.5) * wide;
        if (this.isClear(x, z, apart) && royaleHeight(x, z) > 0.4) this.put(pick(r, kinds), x, z, between(r, small, large));
      }
    };
    // Tanglewood: as thick as people can still get through, with a few glades of giant mushrooms.
    this.scatter('tangle', 260, 7, (x, z) => { for (let k = 0; k < 6; k++) { const a = k * 1.05, d = 3.5 + r() * 4; if (this.isClear(x + Math.sin(a) * d, z + Math.cos(a) * d, 1.4)) this.put('giant_mushroom', x + Math.sin(a) * d, z + Math.cos(a) * d, 0.55 + r() * 0.6); } }, 6);
    this.scatter('tangle', 900, 2.4, grove(['tree_tall_pine', 'tree_tall_pine', 'tree_forest_oak', 'tree_tall_pine', 'tree_yew'], 9, 19, 1.9, 0.95, 1.55), 135);
    this.scatter('tangle', 300, 1.5, (x, z) => this.put('tree_moonwood', x, z, 1 + r() * 0.3), 26);
    this.scatter('tangle', 1500, 0.7, (x, z) => { this.put('fern', x, z, 0.9 + r() * 0.6); if (r() < 0.6) this.put('fern', x + 1.3, z + (r() - 0.5), 0.7 + r() * 0.5); }, 290);
    this.scatter('tangle', 500, 1.6, (x, z) => { this.put('log_long', x, z, 1 + r() * 0.5); this.hides.push({ x, z: z + 0.9 }); }, 40);

    this.scatter('frost', 700, 2.6, grove(['snow_fir'], 5, 15, 2, 0.8, 1.45), 74);
    this.scatter('frost', 400, 3.4, (x, z) => this.put('ice_spire', x, z, 0.5 + r() * 0.75), 42);
    this.scatter('frost', 300, 3, (x, z) => this.put('boulder', x, z, 0.5 + r() * 0.5), 34);

    this.scatter('dunes', 400, 3, (x, z) => this.put('cactus', x, z, 0.8 + r() * 0.7), 95);
    const oasis = POOLS[0];
    for (let i = 0; i < 26; i++) { const a = i * 2.4, d = oasis.r + 2 + r() * 11, x = ROYALE.x + oasis.x + Math.sin(a) * d, z = ROYALE.z + oasis.z + Math.cos(a) * d; if (this.isClear(x, z, 1.4)) this.put(i % 3 ? 'tree_palm' : 'bush', x, z, i % 3 ? 1.1 + r() * 0.6 : 1.3); }
    this.scatter('dunes', 300, 3, (x, z) => this.put('red_rock', x, z, 0.5 + r() * 0.6), 40);
    this.scatter('dunes', 300, 1, (x, z) => this.put('tree_dead', x, z, 0.9 + r() * 0.7), 24);

    this.scatter('ember', 500, 3.2, (x, z) => this.put('ember_rock', x, z, 0.6 + r() * 1.2), 95);
    this.scatter('ember', 500, 2.6, grove(['burnt_tree'], 4, 13, 2, 0.8, 1.5), 50);
    this.scatter('ember', 300, 5.5, (x, z) => this.put('lava_pool', x, z, 0.8 + r() * 0.4), 17);
    this.scatter('ember', 300, 2, (x, z) => this.put('barricade', x, z), 16);

    this.scatter('mire', 900, 2.7, grove(['mangrove', 'mangrove', 'tree_dead'], 3, 14, 2.2, 0.8, 1.35), 78);
    this.scatter('mire', 900, 0.8, (x, z) => { for (let k = 0; k < 3; k++) this.put('reeds', x + (r() - 0.5) * 2, z + (r() - 0.5) * 2, 0.9 + r() * 0.6); }, 130);
    for (const p of POOLS.slice(1)) for (let k = 0; k < 9; k++) { const a = r() * 7, d = p.r * (0.86 + r() * 0.2); this.put('reeds', ROYALE.x + p.x + Math.sin(a) * d, ROYALE.z + p.z + Math.cos(a) * d, 1 + r() * 0.5); }
    this.scatter('mire', 300, 2.5, (x, z) => this.put('giant_mushroom', x, z, 0.35 + r() * 0.35), 16);

    this.scatter('hamlet', 400, 3, grove(['tree_oak', 'tree_oak', 'tree_birch'], 4, 13, 2, 1.1, 1.8), 48);
    this.scatter('hamlet', 400, 1.2, (x, z) => { this.put('hay', x, z, 1 + r() * 0.3); this.block({ x, z, r: 0.7 }); }, 34);
    this.scatter('hamlet', 400, 1, (x, z) => this.put('bush', x, z, 1 + r() * 0.7), 60);
    this.scatter('hamlet', 300, 1.6, (x, z) => { const yaw = r() * 3; for (let k = 0; k < 4; k++) if (r() < 0.8) this.put('fence', x + Math.cos(yaw) * k * 2, z - Math.sin(yaw) * k * 2, 1, yaw); }, 26);
    this.scatter('hamlet', 600, 0.3, (x, z) => this.put(pick(r, ['grass_tuft', 'flowers', 'pumpkin'] as const), x, z, 0.8 + r() * 0.7), 150);

    this.scatter('canyon', 700, 2.6, (x, z) => this.put('red_rock', x, z, 0.45 + r() * 0.5), 46);
    this.scatter('canyon', 500, 1.8, (x, z) => this.put('cactus', x, z, 0.7 + r() * 0.5), 34);
    this.scatter('canyon', 500, 1, (x, z) => this.put('bush', x, z, 0.8 + r() * 0.6), 44);
    this.scatter('canyon', 300, 2.4, (x, z) => this.put('barricade', x, z), 14);
    this.scatter('peak', 700, 2.2, (x, z) => this.put('boulder', x, z, 0.4 + r() * 0.4), 24);
    this.scatter('peak', 500, 1.6, (x, z) => this.put('snow_fir', x, z, 0.7 + r() * 0.4), 26);
    this.scatter('peak', 300, 1, (x, z) => this.put('bush', x, z, 0.9 + r() * 0.5), 20);

    // Loose rocks at the foot of the cliffs, which are nothing but large triangles otherwise.
    for (let c = 0; c < SIDE * SIDE; c++) {
      if (!WALK.free[c] || r() > 0.12) continue;
      const i = c % SIDE, j = Math.floor(c / SIDE), at = WALK.middleOf(c), wall = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => !WALK.open(i + a, j + b) && royaleHeight(at.x + a * CELL, at.z + b * CELL) > royaleHeight(at.x, at.z) + 2);
      const x = at.x + (wall?.[0] ?? 0) * 1.1, z = at.z + (wall?.[1] ?? 0) * 1.1, biome = biomeAt(x, z);
      if (wall && royaleHeight(x, z) > 1 && this.isClear(x, z, 1.1)) this.put(biome === 'ember' ? 'ember_rock' : biome === 'canyon' || biome === 'dunes' ? 'red_rock' : 'boulder', x, z, 0.35 + r() * 0.35);
    }
    // Palms along the beach.
    for (let i = 0; i < 130; i++) {
      const a = (i / 130) * Math.PI * 2 + r() * 0.04, d = royaleShoreAt(a) * (0.86 + r() * 0.07), x = ROYALE.x + Math.sin(a) * d, z = ROYALE.z + Math.cos(a) * d, b = biomeAt(x, z);
      if (this.free(x, z, 2)) this.put(b === 'frost' ? 'ice_spire' : b === 'ember' ? 'ember_rock' : b === 'mire' ? 'tree_dead' : 'tree_palm', x, z, 0.9 + r() * 0.5);
    }
    // Woods where the island runs out to sea, beyond the landscapes.
    for (let i = 0; i < 900; i++) {
      const a = r() * Math.PI * 2, most = royaleShoreAt(a) * 0.84, d = 300 + r() * (ROYALE_SHORE.most - 300);
      if (d > most) continue;
      const x = ROYALE.x + Math.sin(a) * d, z = ROYALE.z + Math.cos(a) * d, b = biomeAt(x, z), scale = 0.9 + r() * 0.8;
      if (!this.free(x, z, 2)) continue;
      this.put(b === 'mire' ? 'tree_dead' : b === 'dunes' ? (r() < 0.5 ? 'tree_palm' : r() < 0.4 ? 'red_rock' : 'bush') : r() < 0.6 ? 'tree_oak' : 'tree_pine', x, z, scale);
      this.block({ x, z, r: 0.5 * scale });
    }
  }

  /** The land itself hides things from the cameras. Its cliffs, as boxes: squares of about the same height side by side make one. */
  private cliffs() {
    const STEP = 3, level = new Int16Array(SIDE * SIDE), done = new Uint8Array(SIDE * SIDE);
    for (let c = 0; c < SIDE * SIDE; c++) {
      const at = Math.floor(c / SIDE) * CORNERS + (c % SIDE);
      level[c] = Math.floor(Math.min(heights[at], heights[at + 1], heights[at + CORNERS], heights[at + CORNERS + 1]) / STEP);
    }
    /** Only what stands out above something nearby. */
    const stands = (c: number) => {
      const i = c % SIDE, j = Math.floor(c / SIDE);
      for (const [a, b] of [[6, 0], [-6, 0], [0, 6], [0, -6], [4, 4], [-4, 4], [4, -4], [-4, -4]]) { const x = i + a, z = j + b; if (x >= 0 && z >= 0 && x < SIDE && z < SIDE && level[z * SIDE + x] <= level[c] - 1) return true; }
      return false;
    };
    const fits = (c: number, l: number) => !done[c] && level[c] === l;
    for (let c = 0; c < SIDE * SIDE; c++) {
      const l = level[c];
      if (done[c] || l < 1 || !stands(c)) continue;
      const i = c % SIDE, j = Math.floor(c / SIDE);
      let w = 1, d = 1;
      while (i + w < SIDE && w < 12 && fits(c + w, l)) w++;
      grow: while (j + d < SIDE && d < 12) { for (let k = 0; k < w; k++) if (!fits(c + d * SIDE + k, l)) break grow; d++; }
      for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) done[c + b * SIDE + a] = 1;
      this.blockers.push({ x0: cornerX(i), x1: cornerX(i + w), z0: cornerZ(j), z1: cornerZ(j + d), h: l * STEP });
    }
  }
}
