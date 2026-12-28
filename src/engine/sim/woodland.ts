import type { ModelId } from '../../models/catalogue';
import { material, MATERIALS, type MaterialId } from '../../shared';
import type { Character } from './character';
import { pick, type Rng } from './rng';
import type { Spot } from './world';

/** The trees that people cut down: what grows in the forest, who is chopping at what, and when it falls and grows back. */

export interface Wood {
  /** Reads after "felled a": "pine". */
  name: string;
  model: ModelId;
  scale: number;
  /** Half the width of the trunk at chopping height, and how far up the leaves begin, in metres. */
  trunk: number;
  crown: number;
  /** Seconds of chopping that one log takes somebody with no skill, and how many logs' work there is in a tree. */
  perLog: number;
  logs: number;
}

export type WoodId = 'pine' | 'birch' | 'oak' | 'maple' | 'yew' | 'moonwood' | 'elder';

/** From common to rare. The better the wood, the longer each log takes, but it always pays to go for the best. */
export const WOODS: Record<WoodId, Wood> = {
  pine: { name: 'pine', model: 'tree_tall_pine', scale: 1, trunk: 0.32, crown: 2.2, perLog: 11, logs: 6 },
  birch: { name: 'birch', model: 'tree_birch', scale: 1, trunk: 0.2, crown: 2.2, perLog: 19, logs: 4 },
  oak: { name: 'oak', model: 'tree_forest_oak', scale: 1, trunk: 0.45, crown: 2.2, perLog: 26, logs: 4 },
  maple: { name: 'maple', model: 'tree_maple', scale: 1, trunk: 0.33, crown: 2.2, perLog: 30, logs: 4 },
  yew: { name: 'yew', model: 'tree_yew', scale: 1, trunk: 0.52, crown: 2.2, perLog: 36, logs: 4 },
  moonwood: { name: 'moonwood', model: 'tree_moonwood', scale: 1, trunk: 0.27, crown: 2.2, perLog: 39, logs: 4 },
  /** The one giant old tree. It would take one person most of an hour, but there is room for two dozen. */
  elder: { name: 'elder tree', model: 'tree_elder', scale: 1, trunk: 1.62, crown: 7, perLog: 20, logs: 150 },
};

export const logOf = (wood: WoodId): MaterialId => `${wood}-log` as const;
/** The Woodcutting level that someone needs for this kind of tree. */
export const levelFor = (wood: WoodId) => material(logOf(wood)).level;
/** What a new level opens up, if it opens anything up. */
export const woodAt = (level: number) => (Object.keys(WOODS) as WoodId[]).find((w) => level > 0 && MATERIALS[logOf(w)].level === level);

/** How much of a log someone cuts in a second, compared with a beginner. */
export const strength = (level: number) => 1 + level / 500;

export interface TreePlan {
  id: number;
  wood: WoodId;
  x: number; y: number; z: number;
  /** Which way it falls. */
  yaw: number;
  /** Which way its front looks. Only the giant tree has a face. */
  faces: number;
  scale: number;
  seed: number;
  /** Where people stand to chop it. A tree without any is only there to look at. */
  spots: Spot[];
}

/** Seconds that a tree creaks before it topples, and takes to hit the ground. */
export const CREAKS = 3.5, TOPPLES = 1.7;
/** Seconds after it began to topple that it is cleared away, that a new one sprouts, and that it can be cut again. */
export const regrowth = (wood: WoodId) => (wood === 'elder' ? { cleared: 26, sprouts: 60, grown: 900 } : { cleared: 11, sprouts: 18, grown: 60 });

/** More people than this on an ordinary tree get in each other's way, so it falls no sooner. */
const ROOM_AT_A_TREE = 1.7;

export interface Felled {
  tree: number;
  /** Game time that it starts to topple. */
  at: number;
  /** Who did most of the work. */
  by: number;
}

interface Growing { left: number; /** Set from the moment that it starts to creak. */ at: number | null; landed: boolean; cutters: Map<number, number> }

export interface FallenTree { plan: TreePlan; /** Everybody who chopped at it, with their share in logs, the hardest worker first. Logs of the giant tree were theirs as they cut them. */ cutters: { id: number; logs: number }[] }

/** Knows how many people have claimed a spot. */
interface Claims { on(s: Spot): number }

export class Woodland {
  private state: Growing[];
  private down = new Set<number>();
  private elder: TreePlan | undefined;

  /** `blocks` are the places beside the chopping blocks in the clearing, for when every tree is taken. */
  constructor(readonly trees: readonly TreePlan[], readonly blocks: readonly Spot[]) {
    this.state = trees.map(({ wood }) => fresh(wood));
    this.elder = trees.find((t) => t.wood === 'elder');
  }

  /** Still up, and not about to fall either. */
  stands(tree: number) { return this.state[tree].at === null; }

  /** Trees that aren't fully grown, for whoever draws them. */
  get felled(): Felled[] { return [...this.down].map((tree) => ({ tree, at: this.state[tree].at!, by: this.cutters(tree)[0] })); }

  /** A place to chop for someone of this level, not far from where they are now. A contest is held round the giant tree. */
  findSpot(level: number, at: { x: number; z: number }, claims: Claims, r: Rng, contest = false): Spot {
    const free = (t: TreePlan) => t.spots.filter((s) => !claims.on(s));
    const { elder } = this;
    if (elder && this.stands(elder.id)) {
      // The more people are at it, the more want to join in.
      const open = free(elder), there = elder.spots.length - open.length;
      if (open.length && r() < (contest ? 0.85 : Math.min(0.5, 0.1 + there * 0.04))) return pick(r, open);
    }
    let best: Spot[] = [], bestWorth = -Infinity;
    for (const t of this.trees) {
      if (t.wood === 'elder' || !t.spots.length || !this.stands(t.id)) continue;
      const needs = levelFor(t.wood);
      if (needs > level) continue;
      const open = free(t);
      if (!open.length) continue;
      const company = t.spots.length - open.length;
      // Mostly the best they can cut, and rather with one or two others than alone.
      const worth = 4 * (needs / Math.max(1, level)) + (company === 1 || company === 2 ? 1.5 : 0) + r() * 3 - Math.min(5, Math.hypot(t.x - at.x, t.z - at.z) / 9);
      if (worth > bestWorth) [best, bestWorth] = [open, worth];
    }
    if (best.length) return pick(r, best);
    const blocks = this.blocks.filter((s) => !claims.on(s));
    if (blocks.length) return pick(r, blocks);
    // Full house: squeeze in wherever there are the fewest.
    const all = [...this.blocks, ...this.trees.filter((t) => t.wood !== 'elder' && levelFor(t.wood) <= level && this.stands(t.id)).flatMap((t) => t.spots)];
    return [pick(r, all), pick(r, all), pick(r, all)].reduce((a, b) => (claims.on(b) < claims.on(a) ? b : a));
  }

  /** Has the giant tree back in time for a contest. */
  regrowElder(now: number) {
    const { elder } = this;
    if (elder && this.down.has(elder.id) && now - this.state[elder.id].at! > regrowth('elder').sprouts) this.state[elder.id].at = now - regrowth('elder').grown;
  }

  /** Somebody chops for a while, as one of the `busy` people there. Returns true when that was the last blow it needed. */
  chop(tree: number, c: Pick<Character, 'id'>, level: number, seconds: number, busy: number, now: number): boolean {
    const t = this.state[tree], wood = this.trees[tree].wood;
    if (t.at !== null) return false;
    const logs = (seconds * strength(level)) / WOODS[wood].perLog;
    t.cutters.set(c.id, (t.cutters.get(c.id) ?? 0) + logs);
    t.left -= wood === 'elder' ? logs : logs * Math.min(1, ROOM_AT_A_TREE / busy);
    if (t.left > 0) return false;
    t.at = now + CREAKS;
    this.down.add(tree);
    return true;
  }

  /** Ids of everyone who had a hand in a tree so far, the hardest worker first. */
  cutters(tree: number): number[] { return ranked(this.state[tree]).map((c) => c.id); }

  /** Returns the trees that have just hit the ground, and lets others grow back. */
  update(now: number): FallenTree[] {
    const fallen: FallenTree[] = [];
    for (const tree of this.down) {
      const t = this.state[tree], plan = this.trees[tree], age = now - t.at!;
      if (!t.landed && age >= TOPPLES) {
        t.landed = true;
        fallen.push({ plan, cutters: ranked(t) });
      }
      if (age < regrowth(plan.wood).grown) continue;
      this.state[tree] = fresh(plan.wood);
      this.down.delete(tree);
    }
    return fallen;
  }
}

const fresh = (wood: WoodId): Growing => ({ left: WOODS[wood].logs, at: null, landed: false, cutters: new Map() });
const ranked = (t: Growing) => [...t.cutters].map(([id, logs]) => ({ id, logs })).sort((a, b) => b.logs - a.logs);

/** How a tree looks some seconds after it began to topple (negative while it still creaks): how far over it is, and how large. */
export function treeAt(wood: WoodId, age: number): { tilt: number; size: number; stump: boolean } {
  const { cleared, sprouts, grown } = regrowth(wood);
  if (age < 0) {
    // Leans a little further with every crack.
    const k = Math.max(0, 1 + age / CREAKS);
    return { tilt: 0.05 * k * k + 0.012 * k * Math.sin(age * 9), size: 1, stump: false };
  }
  const flat = Math.PI / 2 - 0.04;
  if (age < cleared) {
    const k = Math.min(1, age / TOPPLES), after = age - TOPPLES;
    const bounce = after > 0 ? 0.07 * Math.exp(-after * 4) * Math.abs(Math.sin(after * 8)) : 0;
    // Slow to start, like anything tall that falls over.
    return { tilt: 0.05 + (flat - 0.05) * k ** 3 - bounce, size: 1, stump: true };
  }
  if (age < cleared + 0.8) return { tilt: flat, size: 1 - (age - cleared) / 0.8, stump: true };
  if (age < sprouts) return { tilt: 0, size: 0, stump: true };
  const k = Math.min(1, (age - sprouts) / (grown - sprouts));
  return { tilt: 0, size: 0.12 + 0.88 * k * (2 - k), stump: age < sprouts + 4 };
}
