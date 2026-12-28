import type { ModelInfo } from '../shared';

/**
 * Every building, tree, prop and vehicle. No three.js in here: the simulation reads sizes from this list.
 * The town plan depends on the sizes of the ids below, so keep houses within 7 x 6.2 m.
 */
export const MODELS = {
  house_1: { w: 6.2, d: 5.8, h: 6.4, solid: true },
  house_2: { w: 6.8, d: 6, h: 7.6, solid: true },
  house_3: { w: 5.8, d: 5.6, h: 6.4, solid: true },
  townhouse_1: { w: 6.4, d: 5.8, h: 9.6, solid: true },
  townhouse_2: { w: 6.6, d: 6, h: 11.5, solid: true },
  tavern: { w: 7, d: 6, h: 8, solid: true },
  dojo: { w: 15, d: 5.5, h: 8, solid: true },
  tree_oak: { w: 2.4, d: 2.4, h: 3.8, solid: true },
  tree_pine: { w: 2.4, d: 2.4, h: 4.2, solid: true },
  market_stall: { w: 2.8, d: 2, h: 2.6, solid: true },
  fountain: { w: 5.8, d: 5.8, h: 3.7, solid: false },
  training_dummy: { w: 0.8, d: 0.6, h: 1.8, solid: false },
  platform: { w: 17, d: 3.6, h: 4, solid: true },
  pier: { w: 4, d: 27, h: 0.5, solid: false },
  street_lamp: { w: 0.4, d: 0.4, h: 3.6, solid: false },
  bus: { w: 2.6, d: 7, h: 2.9, solid: false },
  car: { w: 1.8, d: 3.6, h: 1.5, solid: false },
  train_engine: { w: 2.4, d: 6.8, h: 3.6, solid: false },
  train_carriage: { w: 2.4, d: 6.8, h: 3.6, solid: false },
} satisfies Record<string, ModelInfo>;

export type ModelId = keyof typeof MODELS;
