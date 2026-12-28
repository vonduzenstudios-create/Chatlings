import type { Placement } from '../../shared';
import { MODELS, type ModelId } from '../../models/catalogue';
import { makeRng, pick } from '../sim/rng';
import type { Blocker } from '../sim/world';

/** The arena island, out at sea south of the town. No three.js in here: the battle and the pictures share this plan. */

export const ISLAND = { x: -40, z: 300, r: 72 };
export const ISLAND_NAME = 'Arena island';
/** People fight on the grass, this far from the middle at most. */
export const GRASS_RADIUS = 58;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How far the water's edge is from the middle, in a direction. The sea's shader in view/terrain.ts repeats this. */
export const shoreAt = (angle: number) => ISLAND.r * (1 + 0.05 * Math.sin(3 * angle + 1) + 0.035 * Math.sin(5 * angle));

/** Height of the island's ground, or -Infinity away from it. */
export function islandHeight(x: number, z: number): number {
  const dx = x - ISLAND.x, dz = z - ISLAND.z;
  const d = Math.hypot(dx, dz);
  if (d > ISLAND.r * 1.5) return -Infinity;
  const k = d / shoreAt(Math.atan2(dx, dz));
  const bumps = 0.45 * Math.sin(dx * 0.11 + 0.6) * Math.cos(dz * 0.09) + 0.25 * Math.sin(dx * 0.05 - dz * 0.13);
  const land = -0.35 + (1.9 + bumps) * (1 - smooth(0.78, 0.98, k));
  return land - 6 * smooth(0.96, 1.4, k);
}

export const onIsland = (z: number) => z > 180;

/** Something people walk round. */
export interface Obstacle { x: number; z: number; r: number }

export interface IslandPlan {
  placements: Placement[];
  obstacles: Obstacle[];
  /** Places to crouch out of sight: beside a bush, or behind a boulder. */
  hides: { x: number; z: number }[];
  blockers: Blocker[];
}

function makeIsland(seed = 11): IslandPlan {
  const r = makeRng(seed);
  const placements: Placement[] = [];
  const obstacles: Obstacle[] = [];
  const hides: IslandPlan['hides'] = [];
  const blockers: Blocker[] = [];

  const free = (x: number, z: number, room: number) => obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + room);
  const put = (model: ModelId, x: number, z: number, scale = 1, yaw = r() * Math.PI * 2) => {
    placements.push({ model, x, y: islandHeight(x, z) - 0.04, z, yaw, scale, seed: Math.floor(r() * 1e6) });
    const m = MODELS[model];
    if (!m.solid) return;
    const half = (Math.max(m.w, m.d) * scale) / 2 + 0.2;
    blockers.push({ x0: x - half, x1: x + half, z0: z - half, z1: z + half, h: islandHeight(x, z) + m.h * scale });
  };
  /** A random point on the grass, at least `from` metres from the middle. */
  const spot = (from: number, to = GRASS_RADIUS) => {
    const a = r() * Math.PI * 2, d = Math.sqrt(from * from + r() * (to * to - from * from));
    return { x: ISLAND.x + Math.sin(a) * d, z: ISLAND.z + Math.cos(a) * d };
  };

  // The statue every fighter wants to stand under.
  put('champion_statue', ISLAND.x, ISLAND.z, 1, 0);
  obstacles.push({ x: ISLAND.x, z: ISLAND.z, r: 1.7 });
  blockers.push({ x0: ISLAND.x - 1, x1: ISLAND.x + 1, z0: ISLAND.z - 1, z1: ISLAND.z + 1, h: islandHeight(ISLAND.x, ISLAND.z) + 5 });

  // Woods in clumps, so there are clearings to fight and film in.
  for (let i = 0; i < 17; i++) {
    const c = spot(15);
    if (!free(c.x, c.z, 7)) continue;
    const kind = pick(r, ['tree_pine', 'tree_oak'] as const);
    for (let k = 0; k < 3 + Math.floor(r() * 4); k++) {
      const x = c.x + (r() - 0.5) * 8, z = c.z + (r() - 0.5) * 8;
      if (!free(x, z, 1.6)) continue;
      put(r() < 0.8 ? kind : 'tree_oak', x, z, 0.85 + r() * 0.5);
      obstacles.push({ x, z, r: 0.55 });
    }
  }
  for (let i = 0; i < 22; i++) {
    const { x, z } = spot(9);
    if (!free(x, z, 3.2)) continue;
    const scale = 0.55 + r() * 0.45;
    put('boulder', x, z, scale);
    obstacles.push({ x, z, r: 1.75 * scale });
    // Behind it, seen from the middle.
    const out = Math.atan2(x - ISLAND.x, z - ISLAND.z);
    hides.push({ x: x + Math.sin(out) * (1.75 * scale + 0.7), z: z + Math.cos(out) * (1.75 * scale + 0.7) });
  }
  for (let i = 0; i < 46; i++) {
    const { x, z } = spot(8);
    if (!free(x, z, 1.4)) continue;
    put('bush', x, z, 1 + r() * 0.5);
    const a = r() * Math.PI * 2;
    hides.push({ x: x + Math.sin(a) * 0.55, z: z + Math.cos(a) * 0.55 });
  }
  for (let i = 0; i < 6; i++) {
    const { x, z } = spot(16);
    if (!free(x, z, 3)) continue;
    put('barricade', x, z);
    obstacles.push({ x, z, r: 1.1 });
  }
  for (let i = 0; i < 130; i++) {
    const { x, z } = spot(3);
    if (free(x, z, 0.4)) put(pick(r, ['grass_tuft', 'grass_tuft', 'flowers', 'stump', 'rock'] as const), x, z, 0.5 + r() * 0.5);
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + r() * 0.15, d = shoreAt(a) * (0.86 + r() * 0.06);
    const x = ISLAND.x + Math.sin(a) * d, z = ISLAND.z + Math.cos(a) * d;
    put(r() < 0.65 ? 'tree_palm' : 'rock', x, z, 0.9 + r() * 0.4);
  }
  return { placements, obstacles, hides, blockers };
}

/** The island never changes, so everyone shares one plan. */
export const ISLAND_PLAN = makeIsland();
