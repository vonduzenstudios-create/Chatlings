import { MODELS, type ModelId } from '../../../models/catalogue';
import type { Rng } from '../../sim/rng';
import type { Circle } from '../storm';
import type { Grounds, Lying, Wild } from '../venues';
import { biomeAt, BIOME_NAMES, CELL, PEAK, ROYALE, royaleHeight, ROYALE_SHORE, royaleShoreAt, SIDE } from './land';
import { RoyalePlan } from './plan';
import { Trail, WALK } from './walk';

/** Last Laugh Island as somewhere to fight: what the battle asks of the land, and how it goes in country as wild as this. */

interface Spot { x: number; z: number }

const PLAN = new RoyalePlan();
WALK.avoid(PLAN.large);
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
/** Eyes and bows are this high above the ground. */
const EYES = 1.45;

/** Is the land between two people low enough to look across? */
export function overLand(a: Spot, b: Spot): boolean {
  const from = royaleHeight(a.x, a.z) + EYES, to = royaleHeight(b.x, b.z) + EYES, steps = Math.ceil(gap(a, b) / 2);
  for (let k = 1; k < steps; k++) if (royaleHeight(a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps) > from + ((to - from) * k) / steps) return false;
  return true;
}

export const ROYALE_GROUNDS: Grounds = {
  name: 'Last Laugh Island', x: ROYALE.x, z: ROYALE.z, r: ROYALE.r, shore: ROYALE_SHORE,
  placements: PLAN.placements, blockers: PLAN.blockers, bulky: PLAN.bulky, cell: CELL, side: SIDE, cliffs: true,
  heightAt: royaleHeight,
  cellOf: (x, z) => WALK.cellOf(x, z),
  near: (x, z) => PLAN.near(x, z),
  isClear: (x, z, room) => PLAN.isClear(x, z, room),
  hidesNear: (at, reach) => PLAN.hidesNear(at, reach),
  /** Over the land, and between the trees. */
  clearLine(a, b) {
    if (!overLand(a, b)) return false;
    const steps = Math.ceil(gap(a, b) / 0.8);
    for (let k = 1; k < steps; k++) {
      const x = a.x + ((b.x - a.x) * k) / steps, z = a.z + ((b.z - a.z) * k) / steps;
      for (const o of PLAN.near(x, z)) if (Math.hypot(o.x - x, o.z - z) < o.r - 0.1) return false;
    }
    return true;
  },
  /** Cliffs and deep water are closed. Whoever runs into one slides along it. */
  keepIn(at) { WALK.keepIn(at); },
};

// --- Finding the way --------------------------------------------------------

/** Ways to places that many people walk to from far off. Each is worked out once, and the oldest are forgotten. */
const trails = new Map<number, Trail>(), MOST_TRAILS = 130;
function trailTo(to: Spot): Trail {
  const cell = WALK.cellOf(to.x, to.z);
  let t = trails.get(cell);
  if (t) return t;
  if (trails.size >= MOST_TRAILS) trails.delete(trails.keys().next().value!);
  trails.set(cell, (t = new Trail({ x: to.x, z: to.z })));
  return t;
}

/** Camps first, and then more places all over the island, about as far apart from each other as people see. */
const HAUNTS: readonly Spot[] = (() => {
  const out: Spot[] = [...PLAN.camps];
  for (let k = 0; k < SIDE * SIDE; k++) {
    // In an order that jumps about, so they don't end up in rows.
    const cell = (k * 7919) % (SIDE * SIDE), at = WALK.middleOf(cell);
    if (WALK.free[cell] && PLAN.isClear(at.x, at.z, 1.5) && royaleHeight(at.x, at.z) > 0.3 && out.every((o) => gap(o, at) > 46)) out.push(at);
  }
  return out;
})();
const FAMILIAR = new Set(HAUNTS.map((h) => WALK.cellOf(h.x, h.z)));

export const ROYALE_WILD: Wild = {
  haunts: HAUNTS,
  camps: PLAN.camps,
  sees: (a, b, afar) => overLand(a, b) && (afar || WALK.near(a, b)),
  reaches: (a, b) => WALK.near(a, b),
  next(from, to) {
    if (gap(from, to) < 70 && WALK.straight(from, to)) return to;
    const cell = WALK.cellOf(to.x, to.z);
    if (FAMILIAR.has(cell) || trails.has(cell)) return trailTo(to).next(from);
    return WALK.detour(from, to) ?? to;
  },
  metres(from, to) { const far = trailTo(to).from(from); return Number.isFinite(far) ? far : gap(from, to) * 1.3; },
  bare: (at, room) => TALL.every((t) => gap(t, at) > t.r + room),
  nameOf: (at) => BIOME_NAMES[biomeAt(at.x, at.z)],
};

// --- How a battle goes ------------------------------------------------------

/** How much of a circle people can walk on. The last ones have to be open ground, or nobody would see the end. */
export function openness(c: Circle): number {
  if (!PLAN.isClear(c.x, c.z, 1.5)) return -1;
  const room = c.r < 26 ? 1.2 : -9;
  let n = 0;
  for (let k = 0; k < 40; k++) { const a = k * 2.4, d = c.r * Math.sqrt((k + 0.5) / 40), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; if (WALK.openAt(x, z) && (room < 0 || PLAN.isClear(x, z, room))) n++; }
  return n / 40;
}

const onLand = (x: number, z: number) => Math.hypot(x - ROYALE.x, z - ROYALE.z) < royaleShoreAt(Math.atan2(x - ROYALE.x, z - ROYALE.z)) * 0.95;

/** Every square of the island that somebody can come down on, out to the ends of its arms. */
const LAND: readonly Spot[] = Array.from(WALK.free, (free, cell) => ({ free, at: WALK.middleOf(cell) })).filter(({ free, at }) => free && onLand(at.x, at.z) && royaleHeight(at.x, at.z) > 0.15).map(({ at }) => at);

/** The smallest circle, more or less, with all of that in it. It isn't round the middle of the island, because the island isn't round. */
export const ROYALE_FIELD: Circle = (() => {
  let x = ROYALE.x, z = ROYALE.z;
  const furthest = () => LAND.reduce((a, b) => (gap(b, { x, z }) > gap(a, { x, z }) ? b : a));
  // Always a little towards whatever is furthest away, in smaller and smaller steps.
  for (let k = 1; k <= 300; k++) { const far = furthest(); x += (far.x - x) / (k + 1); z += (far.z - z) / (k + 1); }
  return { x, z, r: gap(furthest(), { x, z }) + CELL };
})();

const inside = (c: Circle) => LAND.filter((at) => gap(at, c) < c.r);
const MOUNTAIN = { x: ROYALE.x + PEAK.x, z: ROYALE.z + PEAK.z };

/** How often the storm closes in on the summit. The other battles end somewhere else, so that nobody can be sure. */
const ON_THE_HILL = 0.8;
/** Places on the summit, beside the stone head, with the most room for a last fight. All are high up, and the steps of the mountain are all round them. */
const SUMMIT: readonly Spot[] = (() => {
  const top = royaleHeight(MOUNTAIN.x, MOUNTAIN.z) - 6, spots = Array.from({ length: 24 }, (_, i) => ({ x: MOUNTAIN.x + Math.sin((i / 24) * Math.PI * 2) * 10, z: MOUNTAIN.z + Math.cos((i / 24) * Math.PI * 2) * 10 }));
  const room = (c: Spot) => { let n = 0; for (let k = 0; k < 120; k++) { const a = k * 2.4, d = 12 * Math.sqrt((k + 0.5) / 120), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; if (royaleHeight(x, z) > top && PLAN.isClear(x, z, 0.6)) n++; } return n; };
  return spots.map((at) => ({ at, n: room(at) })).sort((a, b) => b.n - a.n).slice(0, 6).map(({ at }) => at);
})();
/** Open places away from the mountain, all over the island, for the other battles. */
const ELSEWHERE: readonly Spot[] = HAUNTS.filter((h) => gap(h, MOUNTAIN) > 72 && openness({ ...h, r: 12 }) > 0.8 && openness({ ...h, r: 25 }) > 0.45);
/** Where the storm closes in on, for a battle on this field. With only a few people the field hardly has any such place, and it is nearly always the summit. */
export function royaleHeart(random: Rng, field: Circle): Spot {
  const others = random() < ON_THE_HILL ? [] : ELSEWHERE.filter((h) => gap(h, field) < field.r * 0.8), list = others.length ? others : SUMMIT;
  return list[Math.floor(random() * list.length)];
}

/** The fewer they are, the smaller the part of the island that they come down on, so that they find each other soon. From about 950 on it is all of it. */
export const royaleRadius = (entered: number) => Math.min(ROYALE_FIELD.r, 70 + 12 * Math.sqrt(entered));

/** The mountain is at most this share of the way from the middle of the field to its edge, so that nobody has to run all across it in the end. */
const NEAR = 0.5;

/** Where a battle begins: another part of the island each time, with the mountain in it, and as much open land as possible. */
export function royaleField(random: Rng, entered: number): Circle {
  // Which ways are known has a small say in which way people go, so every battle starts without any.
  trails.clear();
  const r = royaleRadius(entered), far = ROYALE_FIELD.r - r;
  let best: Circle = { ...ROYALE_FIELD, r }, score = -1;
  for (let i = 0; i < 40 && far > 0; i++) {
    // Round the mountain, or round the middle of the island, whichever leaves less to choose from.
    const about = r * NEAR < far ? MOUNTAIN : ROYALE_FIELD, a = random() * Math.PI * 2, d = Math.sqrt(random()) * Math.min(r * NEAR, far), c = { x: about.x + Math.sin(a) * d, z: about.z + Math.cos(a) * d, r };
    if (gap(c, MOUNTAIN) > r * NEAR || gap(c, ROYALE_FIELD) > far) continue;
    const open = openness({ ...c, r: r * 0.99 });
    if (open > score) { best = c; score = open; }
  }
  return best;
}

/** Metres that people keep from each other when they come down: three quarters of the side of the square that everybody would get if the land were shared out. */
export const royaleApart = (field: Circle, entered: number) => 0.75 * CELL * Math.sqrt(inside(field).length / entered);

/** Where somebody comes down: anywhere on it at all. */
export function royaleLanding(random: Rng, field: Circle): Spot {
  for (let tries = 0; tries < 2000; tries++) {
    const at = LAND[Math.floor(random() * LAND.length)], x = at.x + (random() - 0.5) * CELL, z = at.z + (random() - 0.5) * CELL;
    if (gap({ x, z }, field) < field.r && royaleHeight(x, z) > 0.15 && PLAN.isClear(x, z, 0.7)) return { x, z };
  }
  return { x: field.x, z: field.z };
}

/** Everything that would be in the way of a camera close to the ground. */
const TALL = PLAN.placements.map(({ model, x, z, scale = 1 }) => { const { w, d, h } = MODELS[model as ModelId]; return { x, z, h: h * scale, r: (Math.max(w, d) * scale) / 2 }; }).filter(({ h }) => h > 0.45);

/** Heaps of weapons on the whole island, and squares of land to each. */
const HEAPS = 320, HEAP_FOR = 50;

/** Racks at the camps, and heaps all over the place, but never so close that everybody has one at once. */
export function royaleWeapons(random: Rng, field: Circle, entered: number): Lying[] {
  const out: Lying[] = [];
  for (const c of PLAN.camps) if (gap(c, field) < field.r) for (let k = 0; k < 2 + (entered > 250 ? 1 : 0); k++) {
    const a = 2.1 * k + c.x, x = c.x + Math.sin(a) * 4.6, z = c.z + Math.cos(a) * 4.6;
    if (PLAN.isClear(x, z, 0.8)) out.push({ kind: 'rack', x, z, yaw: a + Math.PI });
  }
  const heaps = Math.min(HEAPS, Math.max(entered * 0.4, inside(field).length / HEAP_FOR));
  for (let k = 0; k < heaps; k++) out.push({ kind: 'pile', ...royaleLanding(random, field), yaw: random() * 7 });
  return out;
}
