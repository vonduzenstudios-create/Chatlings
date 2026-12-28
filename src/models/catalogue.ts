import type { ModelInfo } from '../shared';

/**
 * Every building, tree, prop and vehicle. No three.js in here: the simulation reads sizes from this list.
 * The town plan depends on the sizes, so keep houses within 7 x 6.2 m. Steps and awnings may stick out a little more.
 *
 * Anchors: `door` is where someone stands to go in, `seat` is where they sit, `stand` is where they work,
 * `keeper` and `customer` are the two sides of a stall.
 */
export const MODELS = {
  // Homes and shops.
  house_1: { w: 6.2, d: 5.8, h: 6.5, solid: true, anchors: { door: [{ x: 0, y: 0.16, z: 2.9 }] } },
  house_2: { w: 6.8, d: 6, h: 7.3, solid: true, anchors: { door: [{ x: 1.1, y: 0.32, z: 2.9 }] } },
  house_3: { w: 5.8, d: 5.8, h: 6.8, solid: true, anchors: { door: [{ x: 0, y: 0.16, z: 2.8 }] } },
  house_4: { w: 5, d: 6, h: 8.2, solid: true, anchors: { door: [{ x: -1, y: 0.32, z: 3.1 }] } },
  house_5: { w: 7, d: 5.8, h: 7.8, solid: true, anchors: { door: [{ x: 0.62, y: 0.16, z: 2.85 }] } },
  house_6: { w: 6.9, d: 6.1, h: 5.7, solid: true, anchors: { door: [{ x: 0, y: 0.28, z: 2.9 }] } },
  townhouse_1: { w: 6.5, d: 6, h: 10.7, solid: true, anchors: { door: [{ x: 0, y: 0.16, z: 3.1 }] } },
  townhouse_2: { w: 6.5, d: 6.2, h: 11.6, solid: true, anchors: { door: [{ x: 0, y: 0.48, z: 3.1 }] } },
  townhouse_3: { w: 6.5, d: 6, h: 9.8, solid: true, anchors: { door: [{ x: 1.75, y: 0.16, z: 3.1 }] } },
  boarding_house: { w: 13.3, d: 6.8, h: 9.7, solid: true, anchors: { door: [{ x: 0, y: 0.32, z: 3.6 }] } },
  tavern: { w: 7.3, d: 6, h: 8.2, solid: true, anchors: { door: [{ x: 0, y: 0.16, z: 2.7 }] } },
  dojo: { w: 15.1, d: 5.6, h: 7.8, solid: true, anchors: { door: [{ x: 0, y: 0.5, z: 2.9 }] } },

  // Nature.
  tree_oak: { w: 2.6, d: 2.6, h: 3.8, solid: true },
  tree_pine: { w: 2.4, d: 2.4, h: 4.4, solid: true },
  tree_street: { w: 1.6, d: 1.6, h: 4, solid: true },
  tree_palm: { w: 3.6, d: 3.6, h: 4.4, solid: false },
  tree_dead: { w: 1.7, d: 1.7, h: 3.3, solid: false },
  bush: { w: 1.5, d: 1.5, h: 1, solid: false },
  rock: { w: 2, d: 1.6, h: 1, solid: false },
  boulder: { w: 4.4, d: 3.4, h: 2.7, solid: true },
  ore_rock: { w: 2.6, d: 2.4, h: 1.7, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 1.5 }] } },
  grass_tuft: { w: 0.6, d: 0.6, h: 0.5, solid: false },
  flowers: { w: 0.9, d: 0.9, h: 0.5, solid: false },
  reeds: { w: 1, d: 0.7, h: 1.6, solid: false },
  log: { w: 1.8, d: 0.5, h: 0.5, solid: false, anchors: { seat: [{ x: -0.4, y: 0.48, z: 0 }, { x: 0.4, y: 0.48, z: 0 }] } },
  stump: { w: 0.8, d: 0.8, h: 0.4, solid: false, anchors: { seat: [{ x: 0, y: 0.4, z: 0 }] } },
  log_pile: { w: 1.5, d: 1.8, h: 1.3, solid: false },
  shell: { w: 0.3, d: 0.3, h: 0.2, solid: false },
  hay: { w: 1.2, d: 1.2, h: 1.2, solid: false },

  // Town pieces.
  market_stall: { w: 2.8, d: 2.2, h: 2.6, solid: true, anchors: { keeper: [{ x: -0.6, y: 0, z: -1.05 }, { x: 0.6, y: 0, z: -1.05 }], customer: [{ x: -0.7, y: 0, z: 1.4 }, { x: 0, y: 0, z: 1.4 }, { x: 0.7, y: 0, z: 1.4 }] } },
  fountain: { w: 5.8, d: 5.8, h: 3.4, solid: false },
  training_dummy: { w: 0.8, d: 0.6, h: 1.8, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 1.15 }] } },
  platform: { w: 17, d: 3.7, h: 3.8, solid: true, anchors: { seat: [{ x: -5.2, y: 0.97, z: -0.85 }, { x: 1.8, y: 0.97, z: -0.85 }, { x: 5.2, y: 0.97, z: -0.85 }] } },
  pier: { w: 4, d: 27, h: 0.5, solid: false },
  street_lamp: { w: 0.7, d: 0.5, h: 3.6, solid: false },
  bench: { w: 1.6, d: 0.7, h: 0.9, solid: false, anchors: { seat: [{ x: -0.4, y: 0.47, z: 0.05 }, { x: 0.4, y: 0.47, z: 0.05 }] } },
  crate: { w: 0.9, d: 0.9, h: 0.8, solid: false },
  barrel: { w: 0.7, d: 0.7, h: 0.9, solid: false },
  chest: { w: 1.1, d: 0.8, h: 0.9, solid: false },
  sign: { w: 1.4, d: 0.5, h: 2.2, solid: false },
  fence: { w: 2, d: 0.2, h: 1, solid: false },
  mailbox: { w: 0.5, d: 0.5, h: 1.4, solid: false },
  bin: { w: 0.7, d: 0.7, h: 0.9, solid: false },
  planter: { w: 1.4, d: 0.7, h: 0.9, solid: false },
  bus_stop: { w: 4.4, d: 1.6, h: 2.8, solid: false, anchors: { seat: [{ x: -0.4, y: 0.47, z: -0.15 }, { x: 0.4, y: 0.47, z: -0.15 }] } },
  table: { w: 2.1, d: 2.1, h: 1, solid: false, anchors: { seat: [{ x: 0.33, y: 0.48, z: 0.78 }, { x: 0.51, y: 0.48, z: -0.68 }, { x: -0.84, y: 0.48, z: -0.1 }] } },
  parasol_table: { w: 2.7, d: 2.7, h: 2.6, solid: false, anchors: { seat: [{ x: 0.33, y: 0.48, z: 0.78 }, { x: 0.51, y: 0.48, z: -0.68 }, { x: -0.84, y: 0.48, z: -0.1 }] } },
  campfire: { w: 1.5, d: 1.5, h: 1.6, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 1.1 }, { x: 0, y: 0, z: -1.1 }] } },
  anvil: { w: 1.2, d: 0.7, h: 0.9, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 0.75 }] } },
  banner: { w: 2.1, d: 0.6, h: 4.4, solid: false },
  bunting: { w: 6.1, d: 0.2, h: 3.4, solid: false },
  well: { w: 2.1, d: 1.9, h: 2.8, solid: false },
  news_board: { w: 2.2, d: 0.7, h: 2.2, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 1 }] } },

  // Vehicles. They face +z and their wheels turn as they move.
  bus: { w: 2.8, d: 7, h: 2.8, solid: false, anchors: { door: [{ x: -1.9, y: 0, z: 2.2 }] } },
  car: { w: 1.7, d: 3.6, h: 1.6, solid: false },
  tram: { w: 2.2, d: 6.6, h: 4.5, solid: false },
  train_engine: { w: 2.4, d: 7.2, h: 3.6, solid: false },
  train_carriage: { w: 2.4, d: 6.8, h: 3.4, solid: false, anchors: { door: [{ x: 0, y: 0.8, z: 3.3 }, { x: 0, y: 0.8, z: -3.3 }] } },
  train_wagon: { w: 2.4, d: 6.8, h: 2.5, solid: false },
  rowboat: { w: 3.9, d: 4, h: 0.8, solid: false, anchors: { seat: [{ x: 0, y: 0.32, z: -0.95 }, { x: 0, y: 0.32, z: 0.2 }] } },
  fishing_boat: { w: 2.9, d: 8, h: 5.1, solid: false, anchors: { stand: [{ x: -0.6, y: 0.43, z: 1.2 }, { x: 0.6, y: 0.43, z: 2.2 }] } },
  ferry: { w: 6.2, d: 18.6, h: 6.2, solid: false },
  handcart: { w: 1.4, d: 3.1, h: 1.1, solid: false },
} satisfies Record<string, ModelInfo>;

export type ModelId = keyof typeof MODELS;
