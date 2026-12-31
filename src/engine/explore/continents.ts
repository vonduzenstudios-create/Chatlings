import type { BiomeId } from '../../shared/mobs';
import { between, makeRng, pick, type Rng } from '../sim/rng';
import { anyShape, type Shore, shoreOf } from '../sim/shores';

/**
 * Lands beyond the edge of the map. There is no end to them: number 0 is the nearest, and each next one lies a little further
 * out. Everything about a continent follows from its number alone, so the town, the cameras and the picture agree on every
 * stone without telling each other. It costs nothing until somebody goes there. No three.js in here.
 *
 * A continent is split into regions. Each has a `Site` in the middle, where explorers stop to look round, and trails lead from
 * one site to the next. How far people have got is kept in expeditions.ts, not here.
 */

/** One square of ground, in metres. The picture is drawn from the same squares, so nobody's feet sink in. */
export const CELL = 5;
export const SIDE = 188;
export const CORNERS = SIDE + 1;
const HALF = (SIDE * CELL) / 2;
const TAU = Math.PI * 2;
/** Everything that has always been on the map lies in here, with the open sea round it. */
const HOME_WATERS = { x0: -6750, x1: 5500, z0: -5550, z1: 3300 };

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Point = { x: number; z: number };
export type At = { x: number; y: number; z: number };

/** Where a ship can drop anchor, for a site near the coast. */
export interface Landing {
  /** The water's edge, and the way out to sea from it. */
  shore: Point; out: Point;
  /** Where the ship lies, along the shore, and the courses that lead there and away again. */
  anchor: Point & { yaw: number };
  arrive: (At & { yaw: number })[]; depart: (At & { yaw: number })[];
}
/** Something worth walking there for. `text` reads after "found". */
export interface Landmark { model: string; scale: number; room: number; text: string; x: number; z: number; yaw: number }
export interface Site extends At {
  id: number; biome: BiomeId;
  /** The sites that a trail leads to from here. */
  next: number[];
  landing: Landing | null;
  landmark: Landmark;
}
export interface Trail { a: number; b: number; points: At[] }

interface Crag { x: number; z: number; long: number; wide: number; yaw: number; h: number }
interface Peak { x: number; z: number; r: number; h: number; ribs: number }

/** Level ground round a site, and how far nothing grows there. */
export const SITE = { level: 13, clear: 15 };

const HOMELY: Record<BiomeId, readonly [model: string, scale: number, room: number, text: string][]> = {
  mumblewood: [['giant_mushroom', 3.2, 6, 'a mushroom the size of a house'], ['hollow_house', 1.2, 6, 'a hollow tree with a door in it'], ['tree_elder', 1, 7, 'a tree older than the town']],
  brrrlands: [['ice_spire', 3, 5, 'a spire of blue ice'], ['igloo', 1.5, 5, 'an igloo that is still warm'], ['snowman', 3, 4, 'a very large snowman']],
  grumble: [['ember_rock', 3, 5, 'a rock that is hot to the touch'], ['volcano', 0.16, 6, 'a volcano about to retire'], ['pit_brazier', 1.6, 4, 'a fire that nobody lit']],
  gloop: [['shipwreck', 0.9, 9, 'a ship, a long way from the water'], ['mangrove', 2.2, 7, 'a tree on stilts'], ['well', 1.6, 4, 'a well that burps']],
  sizzle: [['beast_bones', 1.2, 9, 'the bones of something enormous'], ['rock_arch', 1, 8, 'an arch with nothing behind it'], ['laughing_head', 0.55, 7, 'a stone head that is laughing at them']],
  hollow: [['crystal_spire', 3.6, 5, 'a crystal that hums'], ['cathedral_rubble', 1, 6, 'what is left of a cathedral'], ['shrine', 1.4, 6, 'a shrine to nobody in particular']],
};
/** These turn up anywhere. Nobody can explain them. */
const ODD: readonly [model: string, scale: number, room: number, text: string][] = [
  ['bus_stop', 1.2, 3, 'a bus stop where no bus has ever been'], ['street_lamp', 1.4, 3, 'a street lamp, switched on'], ['whale_tail', 1.4, 6, 'the back half of a whale'], ['giant_helmet', 1, 6, 'a helmet, and no giant to go with it'],
  ['news_board', 1.5, 4, 'a news board with yesterday\u2019s news'], ['champion_statue', 1.4, 5, 'a statue that looks like the mayor'], ['ruin', 1.2, 7, 'a ruin that was built as one'], ['market_stall', 1.3, 4, 'a market stall with no customers'],
  ['tuning_fork', 1.2, 5, 'a tuning fork, still ringing'], ['chest', 2.6, 4, 'a chest that is much too large'], ['fountain', 1.3, 6, 'a fountain that nobody turned off'],
];

export class Continent {
  readonly x: number; readonly z: number;
  /** Its size: the coast wanders about this far from the middle. */
  readonly r: number;
  /** Its outline, with an arm, bays and bulges like no other. The sea's shader gets the same table. */
  readonly shore: Shore;
  /** Numbers of its own, for everything that comes in waves. */
  readonly turn: readonly [number, number, number, number];
  readonly sites: Site[] = [];
  readonly trails: Trail[] = [];
  /** For a look of its own: how far its colours are turned, and how much. */
  readonly tint: { turn: number; much: number };
  readonly pools: { x: number; z: number; r: number }[] = [];
  private crags: Crag[] = [];
  private peaks: Peak[] = [];
  private lift: number;
  readonly heights = new Float32Array(CORNERS * CORNERS).fill(NaN);
  /** How far each corner is from anything that has to stay level. */
  readonly stones = new Float32Array(CORNERS * CORNERS);

  constructor(readonly id: number) {
    const r = makeRng(9176 + id * 131);
    // As the seeds sit in a sunflower: every one has the same room, and there is always a next one further out.
    const far = 1000 * Math.sqrt(id + 70), way = 1.05 + id * 2.39996;
    this.x = -625 + Math.sin(way) * far;
    this.z = -1125 + Math.cos(way) * far;
    this.r = between(r, 255, 300);
    // All of it has to fit on the grid, with some water round it.
    this.shore = shoreOf(this.r, r() * 9, anyShape(r), HALF - 48);
    this.turn = [r() * TAU, r() * TAU, r() * TAU, r() * TAU];
    this.tint = { turn: between(r, -0.09, 0.09), much: between(r, -0.08, 0.1) };
    this.lift = between(r, 0.75, 1.5);
    this.settle(r);
    this.raise(r);
    this.landmarks(r);
  }

  // --- Coast ---------------------------------------------------------------

  /** How far the water's edge is from the middle, in a direction. */
  shoreAt(angle: number): number { return this.shore.at(angle); }
  /** Metres out to sea, or inland, below 0. */
  off(x: number, z: number): number { return this.shore.off(x - this.x, z - this.z); }

  // --- Regions -------------------------------------------------------------

  private settle(r: Rng) {
    const { sites } = this, kinds = (['mumblewood', 'brrrlands', 'grumble', 'gloop', 'sizzle', 'hollow'] as BiomeId[]).map((b) => ({ b, k: r() })).sort((a, b) => a.k - b.k).slice(0, 2 + Math.floor(r() * 3));
    // Each landscape spreads out from somewhere.
    const from = kinds.map(({ b }, i) => { const a = (i / kinds.length) * TAU + r(), d = this.r * between(r, 0.3, 0.8); return { b, x: this.x + Math.sin(a) * d, z: this.z + Math.cos(a) * d }; });
    const add = (x: number, z: number) => {
      const biome = from.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)).b;
      sites.push({ id: sites.length, x, z, y: 0, biome, next: [], landing: null, landmark: null! });
    };
    const roomy = (x: number, z: number, room: number) => sites.every((s) => Math.hypot(s.x - x, s.z - z) > room);
    // Some by the coast, for ships to land at, and then the land behind.
    const start = r() * TAU, coast = 5 + Math.floor(r() * 2);
    for (let i = 0; i < coast; i++) {
      const a = start + ((i + between(r, -0.18, 0.18)) / coast) * TAU, d = this.shoreAt(a) - between(r, 50, 60);
      add(this.x + Math.sin(a) * d, this.z + Math.cos(a) * d);
    }
    const all = coast + 4 + Math.floor(r() * 3);
    for (let tries = 0; tries < 900 && sites.length < all; tries++) {
      const a = r() * TAU, d = Math.sqrt(r()) * this.r, x = this.x + Math.sin(a) * d, z = this.z + Math.cos(a) * d;
      if (this.off(x, z) < -62 && roomy(x, z, 116)) add(x, z);
    }
    for (const s of sites) s.y = this.country(s.biome, s.x - this.x, s.z - this.z) * (s.id < coast ? 0.55 : 1) + (s.id < coast ? 1.2 : 0);
    // A trail between neighbours, if it stays dry and no other site is nearer to both.
    const joined = sites.map((s) => s.id), of = (i: number): number => (joined[i] === i ? i : of(joined[i]));
    const pairs = sites.flatMap((a) => sites.filter((b) => b.id > a.id).map((b) => ({ a, b, d: Math.hypot(a.x - b.x, a.z - b.z) }))).sort((p, q) => p.d - q.d);
    const dry = (a: Site, b: Site) => [0.2, 0.35, 0.5, 0.65, 0.8].every((t) => this.off(mix(a.x, b.x, t), mix(a.z, b.z, t)) < -20);
    for (const { a, b, d } of pairs) {
      const [mx, mz] = [(a.x + b.x) / 2, (a.z + b.z) / 2], alone = sites.every((s) => s === a || s === b || Math.hypot(s.x - mx, s.z - mz) > d * 0.5);
      if (!(of(a.id) !== of(b.id) ? dry(a, b) : alone && d < 235 && dry(a, b))) continue;
      this.join(a, b, r);
      joined[of(a.id)] = of(b.id);
    }
    // Whatever is still cut off gets its trail along the beach, wet feet or not.
    for (const { a, b } of pairs) if (of(a.id) !== of(b.id)) { this.join(a, b, r); joined[of(a.id)] = of(b.id); }
    for (const s of sites.slice(0, coast)) s.landing = this.landingAt(s);
  }

  private join(a: Site, b: Site, r: Rng) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(6, Math.round(d / 6)), bend = between(r, -0.09, 0.09) * d, wave = between(r, -4, 4);
    const points = Array.from({ length: n + 1 }, (_, i): At => {
      const t = i / n, off = Math.sin(t * Math.PI) * bend + Math.sin(t * TAU) * wave;
      return { x: mix(a.x, b.x, t) + ((b.z - a.z) / d) * off, y: mix(a.y, b.y, smooth(0.08, 0.92, t)), z: mix(a.z, b.z, t) - ((b.x - a.x) / d) * off };
    });
    this.trails.push({ a: a.id, b: b.id, points });
    a.next.push(b.id);
    b.next.push(a.id);
  }

  /** The way from one site to a neighbour. */
  trail(a: number, b: number): At[] {
    const t = this.trails.find((k) => (k.a === a && k.b === b) || (k.a === b && k.b === a))!;
    return t.a === a ? t.points : [...t.points].reverse();
  }

  private landingAt(s: Site): Landing | null {
    const a = Math.atan2(s.x - this.x, s.z - this.z), d = this.shoreAt(a), shore = { x: this.x + Math.sin(a) * d, z: this.z + Math.cos(a) * d };
    const gx = this.off(shore.x + 3, shore.z) - this.off(shore.x - 3, shore.z), gz = this.off(shore.x, shore.z + 3) - this.off(shore.x, shore.z - 3), l = Math.hypot(gx, gz) || 1, out = { x: gx / l, z: gz / l };
    const lies = { x: shore.x + out.x * ANCHOR, z: shore.z + out.z * ANCHOR };
    for (const side of [1, -1]) {
      const along = { x: -out.z * side, z: out.x * side };
      const at = (back: number, sea: number): Point => ({ x: lies.x + along.x * back + out.x * sea, z: lies.z + along.z * back + out.z * sea });
      const arrive = bow(at(-150, 250), at(-140, 90), at(-95, 6), at(0, 0)), depart = bow(at(0, 0), at(95, 6), at(140, 90), at(150, 250));
      if ([...arrive, ...depart].some((p) => this.off(p.x, p.z) < 15)) continue;
      return { shore, out, anchor: { ...lies, yaw: Math.atan2(along.x, along.z) }, arrive, depart };
    }
    return null;
  }

  /** The nearest site to a place, the one after that, and how far it is to the border between them. */
  private regionOf(x: number, z: number): { site: Site; next: Site; border: number } {
    const wx = x + 11 * Math.sin(z * 0.043 + this.turn[0]) + 5 * Math.sin(z * 0.11 + x * 0.05), wz = z + 11 * Math.sin(x * 0.039 + this.turn[1]) + 5 * Math.sin(x * 0.1 - z * 0.06);
    let site = this.sites[0], next = site, near = Infinity, second = Infinity;
    for (const s of this.sites) {
      const d = Math.hypot(s.x - wx, s.z - wz);
      if (d < near) [next, second, site, near] = [site, near, s, d];
      else if (d < second) [next, second] = [s, d];
    }
    return { site, next, border: (second - near) / 2 };
  }
  siteOf(x: number, z: number): Site { return this.regionOf(x, z).site; }

  // --- Heights ---------------------------------------------------------------

  /** Slow waves without a pattern that anybody would notice, -1 to 1. */
  private swell(x: number, z: number) {
    const [p, q, s, t] = this.turn;
    return (Math.sin(x * 0.026 + p) * Math.cos(z * 0.022 + q) + Math.sin(x * 0.04 - z * 0.032 + s) * 0.7 + Math.sin(x * 0.081 + z * 0.067 + t) * 0.35) / 2.05;
  }

  /** The open country. */
  private country(biome: BiomeId, x: number, z: number): number {
    const n = this.swell(x, z), { lift } = this;
    switch (biome) {
      case 'mumblewood': return 7.5 + (3 * n + 1.1 * Math.sin(x * 0.11) * Math.sin(z * 0.1)) * lift;
      case 'sizzle': return 5 + 3.6 * lift * Math.abs(Math.sin(x * 0.045 + z * 0.028 + 1.4 * Math.sin(z * 0.02))) + n;
      case 'grumble': return 9 + 3.4 * lift * n;
      // Steps, as if somebody had cut it with a knife.
      case 'hollow': { const h = 9 + 6 * lift * (n + 0.4), step = 4.5, k = h / step; return (Math.floor(k) + smooth(0.62, 0.98, k - Math.floor(k))) * step; }
      case 'brrrlands': return 11 + 4.5 * lift * n;
      case 'gloop': return 2.6 + 0.5 * n;
    }
  }

  private raise(r: Rng) {
    const place = () => { const a = r() * TAU, d = Math.sqrt(r()) * this.r * 0.95; return { x: this.x + Math.sin(a) * d, z: this.z + Math.cos(a) * d }; };
    const free = (p: Point, room: number) => this.roomAt(p.x, p.z) > room && this.crags.every((c) => Math.hypot(c.x - p.x, c.z - p.z) > c.long + room + 5) && this.peaks.every((m) => Math.hypot(m.x - p.x, m.z - p.z) > m.r * 0.7 + room) && this.pools.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > q.r + room + 4);
    for (let tries = 0, n = 1 + Math.floor(r() * 3); tries < 500 && this.peaks.length < n; tries++) {
      const p = place(), size = between(r, 48, 86);
      if (free(p, size * 0.42) && this.off(p.x, p.z) < -size * 0.5) this.peaks.push({ ...p, r: size, h: size * between(r, 0.8, 1.25), ribs: between(r, 0.08, 0.2) });
    }
    for (let tries = 0, n = Math.floor(r() * 7); tries < 300 && this.pools.length < n; tries++) {
      const p = place(), size = between(r, 9, 17), { site: { biome }, border } = this.regionOf(p.x, p.z);
      if (biome !== 'hollow' && biome !== 'grumble' && border > size * 0.6 && this.off(p.x, p.z) < -45 && free(p, size + 4)) this.pools.push({ ...p, r: size });
    }
    const ROCKY: Record<BiomeId, readonly [wide: number, stretch: number, h: number, share: number]> = { sizzle: [7, 1.7, 15, 1], grumble: [6, 2.2, 13, 0.9], hollow: [6, 1.8, 14, 1], brrrlands: [6, 2.6, 13, 0.8], mumblewood: [6, 1.8, 8, 0.5], gloop: [5, 1.5, 6, 0.2] };
    for (let tries = 0; tries < 700 && this.crags.length < 30; tries++) {
      const p = place(), { site: { biome } } = this.regionOf(p.x, p.z), [w, stretch, h, share] = ROCKY[biome], wide = w * between(r, 0.7, 1.4), long = wide * stretch * between(r, 0.7, 1.2);
      if (r() < share && this.off(p.x, p.z) < -20 && free(p, (long + wide) / 2 + 4)) this.crags.push({ ...p, long, wide, yaw: r() * Math.PI, h: h * between(r, 0.7, 1.35) });
    }
  }

  private landmarks(r: Rng) {
    for (const s of this.sites) {
      const [model, scale, room, text] = pick(r, r() < 0.36 ? ODD : HOMELY[s.biome]);
      // Beside the site, on the side where the fewest trails come in.
      const ways = s.next.map((n) => { const p = this.trail(s.id, n)[2]; return Math.atan2(p.x - s.x, p.z - s.z); });
      if (s.landing) ways.push(Math.atan2(s.landing.out.x, s.landing.out.z));
      let best = 0, most = -1;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU, gap = Math.min(...ways.map((w) => Math.abs(Math.atan2(Math.sin(w - a), Math.cos(w - a)))), 9);
        if (gap > most) [best, most] = [a, gap];
      }
      const d = room + 3.5;
      s.landmark = { model, scale, room, text, x: s.x + Math.sin(best) * d, z: s.z + Math.cos(best) * d, yaw: best + Math.PI };
    }
  }

  /** How far a place is from the nearest trail, and how high the trail is there. */
  private nearTrail(x: number, z: number): { d: number; y: number } {
    let d = Infinity, y = 0;
    for (const { points } of this.trails) {
      const a = points[0], b = points[points.length - 1];
      if (x < Math.min(a.x, b.x) - 45 || x > Math.max(a.x, b.x) + 45 || z < Math.min(a.z, b.z) - 45 || z > Math.max(a.z, b.z) + 45) continue;
      for (let i = 1; i < points.length; i++) {
        const p = points[i - 1], q = points[i];
        if (Math.abs(x - p.x) > 30 || Math.abs(z - p.z) > 30) continue;
        const dx = q.x - p.x, dz = q.z - p.z, t = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz)), far = Math.hypot(p.x + dx * t - x, p.z + dz * t - z);
        if (far < d) [d, y] = [far, mix(p.y, q.y, t)];
      }
    }
    // Down to the ships.
    for (const s of this.sites) if (s.landing) {
      const { shore, out } = s.landing, bx = shore.x + out.x * 12, bz = shore.z + out.z * 12, dx = bx - s.x, dz = bz - s.z, t = clamp(((x - s.x) * dx + (z - s.z) * dz) / (dx * dx + dz * dz)), far = Math.hypot(s.x + dx * t - x, s.z + dz * t - z);
      if (far < d) [d, y] = [far, mix(s.y, -0.7, smooth(0.1, 1, t))];
    }
    return { d, y };
  }
  /** Metres from anything that has to stay level and empty. */
  roomAt(x: number, z: number): number {
    let near = this.nearTrail(x, z).d - 1.6;
    for (const s of this.sites) {
      near = Math.min(near, Math.hypot(x - s.x, z - s.z) - SITE.clear);
      if (s.landmark) near = Math.min(near, Math.hypot(x - s.landmark.x, z - s.landmark.z) - s.landmark.room);
    }
    return near;
  }

  private shape(x: number, z: number): { y: number; rock: number } {
    const dx = x - this.x, dz = z - this.z, off = this.off(x, z);
    if (off > 46) return { y: -9, rock: 0 };
    const { site, next, border } = this.regionOf(x, z), own = this.country(site.biome, dx, dz);
    let y = mix((own + this.country(next.biome, dx, dz)) / 2, own, smooth(0, 22, border)), rock = 0;
    for (const c of this.crags) {
      const ox = x - c.x, oz = z - c.z, reach = c.long + 6;
      if (Math.abs(ox) > reach || Math.abs(oz) > reach) continue;
      const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), u = (ox * sin + oz * cos) / c.long, v = (ox * cos - oz * sin) / c.wide, away = (Math.abs(u) ** 2.6 + Math.abs(v) ** 2.6) ** (1 / 2.6);
      rock = Math.max(rock, c.h * (1 + 0.1 * Math.sin(x * 0.3 + z * 0.21)) * (1 - smooth(0.9, 0.9 + 5 / c.wide, away)));
    }
    y += rock;
    let high = 0;
    for (const m of this.peaks) {
      const e = Math.hypot(x - m.x, z - m.z) / m.r;
      if (e < 1) high = Math.max(high, m.h * (1 - e) ** 1.35 * (1 + m.ribs * Math.sin(7 * Math.atan2(x - m.x, z - m.z) + 1) * Math.min(1, e * 3)));
    }
    y += high;
    rock = Math.max(rock, high);
    for (const p of this.pools) y = mix(-1.8, y, smooth(p.r * 0.5, p.r * 1.35, Math.hypot(x - p.x, z - p.z)));
    // Beaches here and cliffs there. Where ships land it is always a beach.
    const a = Math.atan2(dx, dz), sand = this.sandAt(x, z, a);
    const beach = mix(y, 0.9, smooth(-34, -14, off)), low = -0.35 + (beach + 0.35) * (1 - smooth(-14, -2, off)) - 6 * smooth(-3, 24, off);
    const edge = off + 3 * Math.sin(a * 31 + this.turn[2]) + 2 * Math.sin(a * 67), steep = mix(Math.max(y, 6 + 3 * Math.sin(a * 13)), -6, smooth(-6, 7, edge));
    y = mix(steep, low, sand);
    rock = Math.max(rock, (1 - sand) * 9 * smooth(-14, -4, off));
    // Level ground for people, with soft edges.
    const level = (at: number, from: number, to: number, away: number) => { const t = smooth(from, to, away); y = mix(at - 0.05, y, t); rock *= t; };
    const trail = this.nearTrail(x, z);
    if (trail.d < 17) level(trail.y, 3.8, 14, trail.d);
    for (const s of this.sites) {
      const e = Math.hypot(x - s.x, z - s.z), l = s.landmark, f = Math.hypot(x - l.x, z - l.z) - l.room;
      if (e < 30) level(s.y, SITE.level, 27, e);
      if (f < 12) level(s.y, 0, 12, f);
    }
    return { y, rock };
  }

  /** How sandy the coast is in a direction, 0 to 1. */
  sandAt(x: number, z: number, a = Math.atan2(x - this.x, z - this.z)): number {
    let sand = smooth(-0.15, 0.25, Math.sin(a * 4 + this.turn[3]) + 0.5 * Math.sin(a * 7 + this.turn[1]));
    for (const { landing } of this.sites) if (landing) sand = Math.max(sand, 1 - smooth(26, 52, Math.hypot(x - landing.shore.x, z - landing.shore.z)));
    return sand;
  }

  /** The height of one corner of the grid. Worked out the first time that somebody wants to know. */
  corner(i: number, j: number): number {
    const k = j * CORNERS + i;
    if (Number.isNaN(this.heights[k])) {
      const { y, rock } = this.shape(this.cornerX(i), this.cornerZ(j));
      this.heights[k] = y;
      this.stones[k] = rock;
    }
    return this.heights[k];
  }
  rockAt(i: number, j: number): number { this.corner(i, j); return this.stones[j * CORNERS + i]; }
  cornerX(i: number) { return this.x + i * CELL - HALF; }
  cornerZ(j: number) { return this.z + j * CELL - HALF; }

  /** Height of the ground. */
  heightAt(x: number, z: number): number {
    const u = (x - this.x + HALF) / CELL, v = (z - this.z + HALF) / CELL;
    if (!(u >= 0 && v >= 0 && u < SIDE && v < SIDE)) return -9;
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const h00 = this.corner(i, j), h10 = this.corner(i + 1, j), h01 = this.corner(i, j + 1), h11 = this.corner(i + 1, j + 1);
    if (odd(i, j)) return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
    return a < b ? h00 + (h01 - h00) * b + (h11 - h01) * a : h00 + (h10 - h00) * a + (h11 - h10) * b;
  }
  covers(x: number, z: number): boolean { return Math.abs(x - this.x) < HALF && Math.abs(z - this.z) < HALF; }
}

/** Which way the diagonal of a square runs. The picture and the feet have to agree on it. */
export const odd = (i: number, j: number) => (i + j) % 2 === 1;

/** How far from the water's edge a ship lies. */
const ANCHOR = 27;
/** A smooth course through the water: a curve from one place to another, as dots that know where the bow points. */
function bow(p0: Point, p1: Point, p2: Point, p3: Point): (At & { yaw: number })[] {
  const n = 90, at = (t: number, k: 'x' | 'z') => (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t * t * p2[k] + t ** 3 * p3[k];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, [a, b] = [Math.max(0, t - 0.004), Math.min(1, t + 0.004)];
    return { x: at(t, 'x'), y: 0, z: at(t, 'z'), yaw: Math.atan2(at(b, 'x') - at(a, 'x'), at(b, 'z') - at(a, 'z')) };
  });
}

const made = new Map<number, Continent>();
/** A continent, by its number. The first time takes a few milliseconds. */
export function continentOf(id: number): Continent {
  let c = made.get(id);
  if (!c) made.set(id, (c = new Continent(id)));
  return c;
}
/** The new land at a place, if there is any that somebody has been to. */
export function landAt(x: number, z: number): Continent | null {
  if (!isBeyond(x, z)) return null;
  for (const c of made.values()) if (c.covers(x, z)) return c;
  return null;
}
/** Is a place beyond the edge of the old map? */
export const isBeyond = (x: number, z: number) => x < HOME_WATERS.x0 || x > HOME_WATERS.x1 || z < HOME_WATERS.z0 || z > HOME_WATERS.z1;

/** Open sea, for the days between home and a new coast. No land is ever made anywhere near. */
export const OPEN_SEA = { x: 20_000, z: 0 };
