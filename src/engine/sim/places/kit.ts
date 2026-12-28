import type { ModelId } from '../../../models/catalogue';
import type { PlaceId, Placement } from '../../../shared';
import type { Plot } from '../plots';
import type { Rng } from '../rng';
import type { TreePlan } from '../woodland';
import type { Spot } from '../world';

/** What a place gets to build itself with. All positions are in the world, and heights are where people stand. */
export interface Builder {
  /** Luck of its own, so that one place never changes another. */
  r: Rng;
  /** Stands a model somewhere. It is on the ground of the plot unless told otherwise. */
  put(model: ModelId, x: number, z: number, more?: Partial<Placement>): Placement;
  /** A point on the paths. */
  node(x: number, z: number, y?: number): number;
  /** Lets people walk between two points of the paths. */
  link(a: number, b: number): void;
  /** Links points one after another, starting from a node, and draws a dirt track through them. Gives the new nodes. */
  track(from: number, through: { x: number; z: number }[], width?: number): number[];
  /** Somewhere to stand and do what this place is for, the best ones first. */
  spot(s: Omit<Spot, 'place' | 'y'> & { y?: number; place?: PlaceId }): Spot;
  /** The same, on a list of its own: `world.extra['kitchen tables']`. */
  extra(list: string, s: Omit<Spot, 'place' | 'y'> & { y?: number }): Spot;
  /** A tree that people can cut down, once it has places to stand. */
  tree(t: Omit<TreePlan, 'id'>): TreePlan;
}

/**
 * Builds one place on its plot. `gate` is the path node where people arrive.
 * It runs after the rest of the town, so nothing it adds can change the number of anybody's front door.
 */
export type BuildPlace = (b: Builder, plot: Plot, gate: number) => void;
