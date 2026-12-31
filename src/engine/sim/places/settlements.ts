import type { Placement, Vec3 } from '../../../shared';
import { MODELS, type ModelId } from '../../../models/catalogue';
import type { Pose } from '../../feed';
import { LINES_TO } from '../../coach/express';
import { offCoast } from '../coast';
import { doorOf, regionOf, SETTLEMENTS, toFresh, toSea, type RegionId, type Settlement } from '../country';
import { ROADS, ROADSIDE } from '../countryRoads';
import { groundHeight } from '../land';
import { onPlot } from '../plots';
import { RAIL } from '../rail';
import { makeRng, pick, pickWeighted, type Rng } from '../rng';

/**
 * The small towns, hamlets and farms out in the country: which houses stand along their streets, with a green in the middle, barns and
 * gardens round them, and what there is to do. All of it is worked out from the list of settlements in country.ts, so moving a village
 * there moves everything in it. Every landscape builds in its own way.
 */

/** Something to do for whoever lives here. */
export interface Chore { /** The end of a sentence that starts with a name and "is", before `where` of the village. */ doing: string; pose: Pose }
export interface VillageSpot extends Vec3 { heading: number; sit?: boolean; chore?: Chore; /** Where people leave the street for it. */ off: Vec3 }
export interface Village {
  id: number; size: Settlement['size']; name: string | null; /** "in Goosegreen", or "on a farm". */ where: string; x: number; y: number; z: number; r: number; region: RegionId;
  houses: { door: number; model: ModelId; x: number; y: number; z: number; yaw: number; seed: number; /** The front step, and the nearest point of the street. */ step: Vec3; off: Vec3 }[];
  things: Placement[];
  /** The village green. */
  green: { x: number; z: number; r: number } | null;
  spots: VillageSpot[];
}

type Style = { homes: readonly (readonly [ModelId, number])[]; trees: readonly ModelId[]; land: 'farm' | 'herd' | 'wood' | 'dry' | 'wet'; sells: readonly string[] };
const LOWLAND: Style = { homes: [['cottage', 3], ['house_1', 2], ['house_3', 2], ['house_6', 1], ['house_5', 1]], trees: ['tree_oak', 'tree_oak', 'tree_maple'], land: 'farm', sells: ['apples', 'eggs', 'honey', 'jam'] };
const LOGS: Style = { homes: [['log_cabin', 4], ['house_3', 1]], trees: ['tree_pine', 'tree_pine', 'tree_birch'], land: 'wood', sells: ['firewood', 'mushrooms', 'wooden spoons', 'berries'] };
const CLAY: Style = { homes: [['adobe_house', 1]], trees: ['tree_palm'], land: 'dry', sells: ['clay jars', 'dates', 'spices', 'blankets'] };
const STYLES: Record<RegionId, Style> = {
  meadow: LOWLAND, fields: { ...LOWLAND, sells: ['bread', 'turnips', 'eggs', 'cabbages'] },
  forest: LOGS, pines: LOGS, mountains: { ...LOGS, sells: ['boots', 'rope', 'cheese', 'lamp oil'] }, snow: { ...LOGS, trees: ['snow_fir'], sells: ['wool socks', 'soup', 'skis'] },
  birches: { ...LOGS, homes: [['log_cabin', 2], ['house_1', 2], ['cottage', 1]], trees: ['tree_birch', 'tree_birch', 'tree_maple'] },
  storm: { ...LOGS, homes: [['log_cabin', 2], ['house_3', 2]], sells: ['lanterns', 'dried fish', 'raincoats'] },
  moor: { homes: [['cottage', 3], ['house_3', 1]], trees: ['tree_yew', 'tree_birch'], land: 'herd', sells: ['wool', 'heather honey', 'oatcakes'] },
  pastures: { homes: [['cottage', 2], ['log_cabin', 2], ['house_1', 1]], trees: ['tree_oak', 'tree_pine'], land: 'herd', sells: ['cheese', 'more cheese', 'milk', 'butter'] },
  steppe: CLAY, dunes: CLAY, redrock: { ...CLAY, trees: ['cactus'], sells: ['ore', 'cactus juice', 'turquoise'] },
  marsh: { homes: [['stilt_house', 1]], trees: ['mangrove', 'tree_birch'], land: 'wet', sells: ['eels', 'reed baskets', 'frog soup'] },
};
/** By the sea people live from fishing, whatever the land behind them is like. */
const SHORE: Style = { homes: [['house_1', 2], ['house_4', 1], ['house_3', 2], ['house_6', 1], ['cottage', 1]], trees: ['tree_oak', 'tree_palm'], land: 'wet', sells: ['fish', 'oysters', 'nets', 'smoked fish'] };

/** Where somebody is who lives in a place that has no name on the map. */
const FARMS: Record<Style['land'], string> = { farm: 'on a farm', herd: 'on a sheep farm', wood: 'round a cabin in the woods', dry: 'on a lonely ranch', wet: 'by a hut near the water' };

interface Box { x: number; z: number; yaw: number; w: number; d: number }
const corners = ({ x, z, yaw, w, d }: Box, room: number) => {
  const [c, s, a, b] = [Math.cos(yaw), Math.sin(yaw), w / 2 + room, d / 2 + room];
  return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => ({ x: x + u * c + v * s, z: z - u * s + v * c }));
};
/** Do two boxes that stand askew come closer than this to each other? */
function clash(a: Box, b: Box, room: number): boolean {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2 + room) return false;
  const p = corners(a, room), q = corners(b, 0);
  for (const { yaw } of [a, b]) for (const [ux, uz] of [[Math.cos(yaw), -Math.sin(yaw)], [Math.sin(yaw), Math.cos(yaw)]]) {
    const on = (list: { x: number; z: number }[]) => list.map((c) => c.x * ux + c.z * uz), [i, j] = [on(p), on(q)];
    if (Math.max(...i) < Math.min(...j) || Math.max(...j) < Math.min(...i)) return false;
  }
  return true;
}
const inside = ({ x, z, yaw, w, d }: Box, px: number, pz: number, room: number) => {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)], dx = px - x, dz = pz - z;
  return Math.abs(dx * c - dz * s) < w / 2 + room && Math.abs(dx * s + dz * c) < d / 2 + room;
};

/** One settlement while it is being laid out. */
class Site {
  readonly r: Rng;
  readonly style: Style;
  readonly streets: { x: number; z: number; tx: number; tz: number }[] = [];
  readonly boxes: Box[] = [];
  readonly village: Village;

  constructor(readonly s: Settlement) {
    this.r = makeRng(5200 + s.id * 31);
    const region = regionOf(s.x, s.z), dry = STYLES[region].land === 'dry';
    this.style = toSea(s.x, s.z) < 190 && !dry && region !== 'marsh' && region !== 'storm' ? SHORE : STYLES[region];
    this.village = { id: s.id, size: s.size, name: s.name, where: s.name ? `in ${s.name}` : FARMS[this.style.land], x: s.x, y: s.y, z: s.z, r: s.r, region, houses: [], things: [], green: null, spots: [] };
    for (const { line } of ROADS) if (line.nearest(s.x, s.z, s.r)) for (let t = 0; t <= line.length; t += 1.5) {
      const p = line.at(t);
      if (Math.hypot(p.x - s.x, p.z - s.z) > s.r + 6) continue;
      const a = line.at(Math.max(0, t - 1)), b = line.at(Math.min(line.length, t + 1)), long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      this.streets.push({ x: p.x, z: p.z, tx: (b.x - a.x) / long, tz: (b.z - a.z) / long });
    }
  }

  /** The nearest point in the middle of a street. */
  street(x: number, z: number) { return this.streets.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); }

  /** Is there room for this, with so many metres round it, off the streets and on level ground? */
  fits(b: Box, room: number, fromStreet = 0.8): boolean {
    const { s, village: { green } } = this;
    if (green && Math.hypot(b.x - green.x, b.z - green.z) < green.r + Math.min(b.w, b.d) / 2 + 0.5) return false;
    if (this.streets.some((p) => inside(b, p.x, p.z, ROADSIDE + fromStreet)) || this.boxes.some((o) => clash(b, o, room))) return false;
    const here = groundHeight(b.x, b.z);
    if (Math.abs(here - s.y) > 1.2 || onPlot(b.x, b.z, Math.max(b.w, b.d) / 2 + 2)) return false;
    const reach = Math.max(b.w, b.d) / 2;
    if (RAIL.nearest(b.x, b.z, reach + 6) || Object.values(LINES_TO).some((l) => l.nearest(b.x, b.z, reach + 5))) return false;
    return corners(b, 0.3).every((c) => Math.abs(groundHeight(c.x, c.z) - here) < 0.3 && offCoast(c.x, c.z) < -14);
  }

  put(model: ModelId, x: number, z: number, yaw = 0, more: Partial<Placement> = {}): Placement {
    const p = { model, x, y: groundHeight(x, z), z, yaw, scale: 1, seed: Math.floor(this.r() * 1e6), ...more };
    this.village.things.push(p);
    return p;
  }

  /** Finds room for something somewhere between two distances from the middle. */
  place(model: ModelId, from: number, to: number, o: { yaw?: (x: number, z: number) => number; room?: number; tries?: number; near?: { x: number; z: number }; street?: number; scale?: number } = {}): Placement | null {
    const { r, s } = this, m = MODELS[model], mid = o.near ?? s, k = o.scale ?? 1;
    for (let i = 0; i < (o.tries ?? 60); i++) {
      const a = r() * Math.PI * 2, d = from + (to - from) * Math.sqrt(r()), x = mid.x + Math.sin(a) * d, z = mid.z + Math.cos(a) * d;
      const yaw = o.yaw ? o.yaw(x, z) : r() * Math.PI * 2, box = { x, z, yaw, w: m.w * k, d: m.d * k };
      if (!this.fits(box, o.room ?? 1, o.street)) continue;
      this.boxes.push(box);
      return this.put(model, x, z, yaw, { scale: k });
    }
    return null;
  }

  /** Somewhere to be busy, at so many metres in front of and beside something. Only if one can walk there from the street without going through a wall. */
  chore(at: { x: number; z: number; yaw: number }, across: number, out: number, doing: string, pose: Pose, turn = Math.PI) {
    const x = at.x + across * Math.cos(at.yaw) + out * Math.sin(at.yaw), z = at.z - across * Math.sin(at.yaw) + out * Math.cos(at.yaw);
    this.spot({ x, z, heading: at.yaw + turn, chore: { doing, pose } });
  }

  spot({ x, z, y, ...more }: { x: number; z: number; y?: number; heading: number; sit?: boolean; chore?: Chore }) {
    if (this.boxes.some((b) => b.w > 1.9 && inside(b, x, z, 0.1)) || this.village.spots.some((o) => Math.hypot(o.x - x, o.z - z) < 0.75)) return;
    const near = [...this.streets].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    for (let i = 0; i < Math.min(near.length, 60); i += 3) {
      const p = near[i], long = Math.hypot(p.x - x, p.z - z), n = Math.ceil(long / 0.5);
      let free = true;
      for (let k = 1; free && k < n; k++) { const [px, pz] = [p.x + ((x - p.x) * k) / n, p.z + ((z - p.z) * k) / n]; free = !this.boxes.some((b) => b.w > 1.9 && inside(b, px, pz, 0.35)); }
      if (!free) continue;
      this.village.spots.push({ x, y: y ?? groundHeight(x, z), z, ...more, off: { x: p.x, y: groundHeight(p.x, p.z), z: p.z } });
      return;
    }
  }

  // --- Its parts --------------------------------------------------------------

  /** A round green beside the middle, where the gaps between the streets are widest, with a well, benches and stalls. */
  green(r0: number) {
    const { s, r, style } = this;
    let best: { x: number; z: number } | null = null, score = Infinity;
    for (let i = 0; i < 36; i++) for (let d = r0 + 4; d < r0 + 22; d += 2) {
      const a = (i / 36) * Math.PI * 2, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d;
      if (this.streets.some((p) => Math.hypot(p.x - x, p.z - z) < r0 + ROADSIDE + 0.4) || !this.fits({ x, z, yaw: 0, w: r0 * 2, d: r0 * 2 }, 0, 0)) continue;
      if (d + r() < score) [best, score] = [{ x, z }, d + r()];
    }
    if (!best) return;
    const { x, z } = best, way = this.street(x, z), front = Math.atan2(way.x - x, way.z - z);
    const middle: ModelId = s.size === 3 && style !== CLAY ? 'fountain' : 'well';
    const m = this.put(middle, x, z, front);
    this.boxes.push({ x, z, yaw: front, w: MODELS[middle].w, d: MODELS[middle].d });
    if (middle === 'well') this.chore(m, 0, 1.5, 'drawing water', 'tend');
    const round = (a: number, d: number) => ({ x: x + Math.sin(front + a) * d, z: z + Math.cos(front + a) * d });
    // Stalls on the far side, benches to the left and right, and trees and lamps between them.
    const stalls = s.size === 3 ? [Math.PI - 0.75, Math.PI + 0.75, Math.PI] : [Math.PI];
    stalls.forEach((a, i) => {
      const p = round(a, r0 - 1.4), yaw = front + a + Math.PI, stall = this.put('market_stall', p.x, p.z, yaw);
      this.boxes.push({ x: p.x, z: p.z, yaw, w: 2.8, d: 1.2 });
      this.chore(stall, i % 2 ? 0.6 : -0.6, -1.05, `selling ${style.sells[(i + s.id) % style.sells.length]}`, 'sell', 0);
      this.stand(stall, 0, 1.5);
      if (s.size === 3) this.stand(stall, 0.9, 1.7);
    });
    for (const a of s.size === 3 ? [-1.75, -1, 1, 1.75] : [-1.3, 1.3]) {
      this.bench({ ...round(a, r0 - 1), yaw: front + a + Math.PI }, 0, 0, 0);
    }
    for (const a of [-2.15, -0.55, 0.55, 2.15]) { const p = round(a, r0 - 0.3); this.put(s.size === 3 || Math.abs(a) < 1 ? 'street_lamp' : 'planter', p.x, p.z, front + a); }
    for (let i = 0; i < s.size * 2; i++) { const a = front + 0.4 + (i / (s.size * 2)) * Math.PI * 2, d = 3.2 + r() * 1.4; this.spot({ x: x + Math.sin(a) * d, z: z + Math.cos(a) * d, heading: a + Math.PI + (r() - 0.5) }); }
    this.village.green = { x, z, r: r0 };
  }
  /** Somewhere to stand and look at something. */
  private stand(at: Placement, across: number, out: number) { this.spot({ x: at.x + across * Math.cos(at.yaw) + out * Math.sin(at.yaw), z: at.z - across * Math.sin(at.yaw) + out * Math.cos(at.yaw), heading: at.yaw + Math.PI }); }

  /** Puts a building beside a street with its front to it, as close to a place as there is room. */
  along(model: ModelId, near: { x: number; z: number }, back: number, room: number, spread = 0): Placement | null {
    const { r } = this, m = MODELS[model];
    const tries = this.streets.flatMap((p) => [-1, 1].map((side) => ({ p, side, d: Math.hypot(p.x - near.x, p.z - near.z) + r() * spread }))).sort((a, b) => a.d - b.d);
    for (const { p, side } of tries) {
      const nx = -p.tz * side, nz = p.tx * side, out = ROADSIDE + back + r() * 1.8 + m.d / 2, x = p.x + nx * out, z = p.z + nz * out;
      if (Math.hypot(x - this.s.x, z - this.s.z) > this.s.r - 1) continue;
      const yaw = Math.atan2(-nx, -nz) + (r() - 0.5) * 0.16, box = { x, z, yaw, w: m.w, d: m.d };
      if (!this.fits(box, room)) continue;
      this.boxes.push(box);
      return this.put(model, x, z, yaw);
    }
    return null;
  }

  house(k: number, near: { x: number; z: number }, spread: number) {
    const { r, s, village } = this, model = pickWeighted(r, this.style.homes), at = this.along(model, near, 2.4 + r() * 2, 2.2 + r() * 4.5, spread);
    if (!at) return;
    village.things.pop();
    const { d, anchors } = MODELS[model] as { d: number; anchors: { door: Vec3[] } }, across = anchors.door[0].x, out = d / 2 + 0.4;
    const x = at.x + across * Math.cos(at.yaw) + out * Math.sin(at.yaw), z = at.z - across * Math.sin(at.yaw) + out * Math.cos(at.yaw), p = this.street(x, z);
    village.houses.push({ door: doorOf(s.id, k), model, x: at.x, y: at.y, z: at.z, yaw: at.yaw, seed: at.seed, step: { x, y: groundHeight(x, z), z }, off: { x: p.x, y: groundHeight(p.x, p.z), z: p.z } });
    this.garden(at, model);
  }

  private bench(at: { x: number; z: number; yaw: number }, across: number, out: number, turn: number) {
    const x = at.x + across * Math.cos(at.yaw) + out * Math.sin(at.yaw), z = at.z - across * Math.sin(at.yaw) + out * Math.cos(at.yaw), yaw = at.yaw + turn, { y } = this.put('bench', x, z, yaw);
    for (const seat of MODELS.bench.anchors.seat) this.spot({ x: x + seat.x * Math.cos(yaw) + seat.z * Math.sin(yaw), z: z - seat.x * Math.sin(yaw) + seat.z * Math.cos(yaw), y: y + seat.y - 0.45, heading: yaw, sit: true });
  }

  /** Behind and beside a house: a fence, a tree, beds of vegetables, washing or whatever people here have. */
  private garden(at: Placement, model: ModelId) {
    // On a farm people sit in front of their own door. In a village they do that on the green.
    if (!this.village.green) this.bench(at, MODELS[model].w / 2 - 0.9, MODELS[model].d / 2 + 0.9, 0);
    const { r, style } = this, m = MODELS[model], door = (m as { anchors: { door: Vec3[] } }).anchors.door[0].x, put = (id: ModelId, across: number, out: number, yaw: number, room: number, scale = 1) => {
      const x = at.x + across * Math.cos(at.yaw) + out * Math.sin(at.yaw), z = at.z - across * Math.sin(at.yaw) + out * Math.cos(at.yaw), box = { x, z, yaw: at.yaw + yaw, w: MODELS[id].w * scale, d: MODELS[id].d * scale };
      if (!this.fits(box, room, 0.3)) return null;
      if (MODELS[id].w > 1) this.boxes.push(box);
      return this.put(id, x, z, at.yaw + yaw, { scale });
    };
    const side = r() < 0.5 ? -1 : 1;
    if (style.land !== 'dry' && r() < 0.6) for (const k of [-1, 1]) for (let i = 0; i < 2; i++) put('fence', door + k * (1.9 + i * 2), m.d / 2 + 1.7, 0, 0);
    const tree = pick(r, style.trees);
    put(tree, side * (m.w / 2 + 2.6), -1 - r() * 2, r() * 6, 0.2, 0.8 + r() * 0.35);
    if (r() < 0.55) {
      const bed: ModelId = style.land === 'dry' ? 'cactus' : r() < 0.5 ? 'pumpkin' : 'wheat', step = bed === 'wheat' ? 1.5 : 1.7;
      let grown: Placement | null = null;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (bed !== 'cactus' || r() < 0.4) grown = put(bed, (i - 1) * step, -m.d / 2 - 2.4 - j * step, r() * 6, -0.3) ?? grown;
      if (grown) this.chore({ ...at, yaw: at.yaw }, 0, -m.d / 2 - 1.2, bed === 'cactus' ? 'watering the cactuses' : 'weeding the garden', 'tend');
    }
    if (r() < 0.35) put('planter', side * -1.9, m.d / 2 + 0.7, 0, 0);
    if (style.land === 'wood' && r() < 0.7) { const pile = put('log_pile', -side * (m.w / 2 + 1.3), 0.4, 0, 0.1); if (pile) this.chore(pile, 0, 1.7, 'splitting firewood', 'chop'); }
    if (r() < 0.25) { const hens = put('hen_house', -side * (m.w / 2 + 2.4), -m.d / 2, 0, 0.3); if (hens) this.chore(hens, 0.8, 2.1, 'feeding the hens', 'tend'); }
  }

  /** What people here live from, further out. */
  trade(much: number) {
    const { s, r, style, village: { region } } = this, far = s.r - 4, toMiddle = (x: number, z: number) => Math.atan2(s.x - x, s.z - z) + (r() - 0.5) * 0.7, ring = { yaw: toMiddle, room: 2 };
    if (style.land === 'farm' || style.land === 'herd') {
      const at = this.place('barn', s.r * 0.35, far, { ...ring, tries: 160 });
      if (at) {
        this.chore(at, 0, 7.3, 'mucking out the barn', 'tend');
        const hay = this.place('hay', 6, 11, { near: at, room: 0.2 });
        for (let i = 0; i < 4 + much; i++) this.place('hay', 6, 13, { near: at, room: 0.1 });
        if (hay) this.chore(hay, 0, 1.3, 'stacking hay', 'pack');
        if (r() < 0.7) this.place('silo', 8, 14, { near: at, room: 0.6 });
        if (r() < 0.8) this.place('handcart', 7, 13, { near: at, room: 0.3 });
      }
      if (style.land === 'farm') {
        const field = this.place('scarecrow', s.r * 0.4, far, { room: 3.4, tries: 90 });
        if (field) {
          const crop: ModelId = r() < 0.6 ? 'wheat' : 'pumpkin';
          for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { const x = field.x + i * 1.6, z = field.z + j * 1.9; if ((i || j) && this.fits({ x, z, yaw: 0, w: 1.4, d: 1.4 }, -0.2, 0.4)) this.put(crop, x, z, r() * 6); }
          for (const [a, b] of [[-2.4, 0.95], [2.4, -0.95]]) this.spot({ x: field.x + a, z: field.z + b, heading: r() * 6, chore: { doing: crop === 'wheat' ? 'bringing in the wheat' : 'hoeing the pumpkins', pose: 'tend' } });
        }
        const bees = this.place('beehives', s.r * 0.4, far, ring);
        if (bees) this.chore(bees, 0, 1.3, 'looking after the bees', 'tend');
      } else {
        // A pen of fences.
        const pen = this.place('hay', s.r * 0.45, far - 6, { room: 5.5, tries: 120, street: 4.8 });
        if (pen) for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) if (k || i !== 2) { const a = (k * Math.PI) / 2, u = (i - 2) * 2; this.put('fence', pen.x + u * Math.cos(a) + 5 * Math.sin(a), pen.z - u * Math.sin(a) + 5 * Math.cos(a), a); }
        if (pen) { this.boxes.push({ x: pen.x, z: pen.z, yaw: 0, w: 10.4, d: 10.4 }); }
      }
      if (much > 1 || r() < 0.6) this.place(r() < 0.45 ? 'windmill' : 'wind_pump', s.r * 0.45, far, ring);
    } else if (style.land === 'wood') {
      const mill = much > 1 || r() < 0.4 ? this.place('sawmill', s.r * 0.35, far, { ...ring, tries: 120 }) : null;
      if (mill) { this.chore(mill, 0, 4.2, 'sawing planks', 'hammer'); for (let i = 0; i < 3; i++) this.place('log_pile', 7, 12, { near: mill, room: 0.2 }); }
      for (let i = 0; i < 2 + much; i++) { const pile = this.place(r() < 0.5 ? 'log_pile' : 'stump', s.r * 0.3, far, { room: 1.2 }); if (pile && i < 2) this.chore(pile, 0, 1.6, 'splitting firewood', 'chop'); }
      if (region === 'mountains' || s.name === 'Pickaxe') for (let i = 0; i < 4; i++) { const ore = this.place('ore_rock', s.r * 0.4, far, { room: 1 }); if (ore && i < 2) this.chore(ore, 0, MODELS.ore_rock.d / 2 + 0.7, 'knocking on rocks for silver', 'mine'); }
    } else if (style.land === 'dry') {
      const pump = this.place('wind_pump', s.r * 0.35, far, { ...ring, tries: 120 });
      if (pump) this.chore(pump, 3.1, 0.6, 'fetching water', 'tend', -Math.PI / 2);
      for (let i = 0; i < 3 + much; i++) this.place(r() < 0.5 ? 'crate' : 'barrel', s.r * 0.2, far, { room: 0.3 });
      this.place('handcart', s.r * 0.3, far, { room: 0.6 });
      for (let i = 0; i < 2; i++) { const ore = this.place('ore_rock', s.r * 0.5, far, { room: 1 }); if (ore) this.chore(ore, 0, MODELS.ore_rock.d / 2 + 0.7, region === 'redrock' ? 'looking for turquoise' : 'digging for water', 'mine'); }
      for (let i = 0; i < 3 + much * 2; i++) this.place(region === 'redrock' ? 'cactus' : 'tree_palm', s.r * 0.3, far, { room: 1.4 });
    } else {
      const boat = this.place('rowboat', s.r * 0.3, far, { room: 0.8 });
      if (boat) this.chore(boat, 1.5, 0, 'mending a boat', 'hammer', -Math.PI / 2);
      const house = much > 1 || toFresh(s.x, s.z) < 160 ? this.place('boathouse', s.r * 0.4, far, { ...ring, tries: 120 }) : null;
      if (house) this.chore(house, 0, 5, 'mending nets', 'tend', 0);
      for (let i = 0; i < 3 + much; i++) { const b = this.place('barrel', s.r * 0.2, far, { room: 0.2 }); if (b && i < 2) this.chore(b, 0, 0.9, 'salting fish', 'pack'); }
      if (s.name === 'Gullsend' || s.id === 33) this.place('lighthouse', s.r * 0.6, far, { ...ring, tries: 200 });
    }
    // More trees, so that it doesn't look as if somebody had cleared the land with a ruler.
    for (let i = 0; i < 3 + much * 4; i++) this.place(pick(r, style.trees), s.r * 0.45, s.r + 2, { room: 1.6, scale: 0.85 + r() * 0.5 });
  }
}

/** Buildings that only small towns have, one or two each. */
const PROUD: Record<Style['land'], readonly ModelId[]> = { farm: ['chapel', 'tavern'], herd: ['chapel', 'tavern'], wood: ['chapel', 'smithy'], dry: ['tavern', 'smithy'], wet: ['tavern', 'chapel'] };

function lay(s: Settlement): Village {
  const site = new Site(s), { village, style } = site;
  // These two have been there for long, with a trader on their own green.
  const old = s.name === 'Saltmere' || s.name === 'Barleywick';
  if (s.size > 1 && !old) site.green(s.size === 3 ? 9 : 5.6);
  const mid = village.green ?? s;
  if (s.size === 3) for (const id of old ? ['chapel'] as const : PROUD[style.land]) {
    const at = site.along(id, mid, id === 'chapel' ? 3 : 2, 2.5);
    if (at && id === 'smithy') site.chore(at, 0, MODELS.smithy.d / 2 + 1, 'mending a plough', 'hammer');
  }
  const many = s.size === 3 ? 13 : s.size === 2 ? 5 + (s.id % 3) : 1 + (s.id % 2);
  for (let k = 0; k < many; k++) site.house(k, mid, s.size === 3 ? 26 : 16);
  site.trade(s.size);
  return village;
}

let made: Village[] | undefined;
/** All of them, in the order of the list in country.ts. */
export const villages = (): readonly Village[] => (made ??= SETTLEMENTS.map(lay));

