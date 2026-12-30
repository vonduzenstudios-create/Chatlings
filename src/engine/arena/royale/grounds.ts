import type { Rng } from '../../sim/rng';
import type { Circle } from '../storm';
import type { Grounds, Lying, Wild } from '../venues';
import { biomeAt, BIOME_NAMES, CELL, ROYALE, royaleHeight, royaleShoreAt, SIDE } from './land';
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
  name: 'Last Laugh Island', x: ROYALE.x, z: ROYALE.z, r: ROYALE.r,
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

/** Everybody gets much more room than in the colosseum, so it takes them a while to find each other. */
export const royaleRadius = (entered: number) => Math.min(330, 100 + 9.5 * Math.sqrt(entered));

/** The mountain is always in it, or at least at the edge of it. */
export function royaleField(random: Rng, entered: number): Circle {
  // Which ways are known has a small say in which way people go, so every battle starts without any.
  trails.clear();
  const r = royaleRadius(entered), far = Math.max(0, Math.min(r * 0.8, ROYALE.r * 0.93 - r));
  let best: Circle = { x: ROYALE.x, z: ROYALE.z, r }, score = -1;
  for (let i = 0; i < 5; i++) {
    const a = random() * Math.PI * 2, d = Math.sqrt(random()) * far, c = { x: ROYALE.x + Math.sin(a) * d, z: ROYALE.z + Math.cos(a) * d, r }, open = openness({ ...c, r: r * 0.99 });
    if (open > score) { best = c; score = open; }
  }
  return best;
}

const onLand = (x: number, z: number) => Math.hypot(x - ROYALE.x, z - ROYALE.z) < royaleShoreAt(Math.atan2(x - ROYALE.x, z - ROYALE.z)) * 0.95;

/** Where somebody comes down: anywhere, or near a camp with better weapons, where the first fights break out. */
export function royaleLanding(random: Rng, field: Circle): Spot {
  const near = random() < 0.16 ? PLAN.camps.filter((c) => gap(c, field) < field.r - 14) : [], camp = near.length ? near[Math.floor(random() * near.length)] : null;
  for (let tries = 0; ; tries++) {
    const a = random() * Math.PI * 2, d = camp ? 9 + random() * 20 : Math.sqrt(random()) * field.r, x = (camp ?? field).x + Math.sin(a) * d, z = (camp ?? field).z + Math.cos(a) * d;
    if ((onLand(x, z) && royaleHeight(x, z) > 0.15 && PLAN.isClear(x, z, 0.7)) || tries > 60) return tries > 60 ? { x: field.x, z: field.z } : { x, z };
  }
}

/** Racks at the camps, and heaps all over the place, but never so close that everybody has one at once. */
export function royaleWeapons(random: Rng, field: Circle, entered: number): Lying[] {
  const out: Lying[] = [];
  for (const c of PLAN.camps) if (gap(c, field) < field.r) for (let k = 0; k < 2 + (entered > 250 ? 1 : 0); k++) {
    const a = 2.1 * k + c.x, x = c.x + Math.sin(a) * 4.6, z = c.z + Math.cos(a) * 4.6;
    if (PLAN.isClear(x, z, 0.8)) out.push({ kind: 'rack', x, z, yaw: a + Math.PI });
  }
  const piles = Math.min(320, Math.max(entered * 0.4, field.r ** 2 / 330));
  for (let k = 0; k < piles; k++) out.push({ kind: 'pile', ...royaleLanding(random, field), yaw: random() * 7 });
  return out;
}
