import type { AnimalKind, ModelInfo } from '../shared';
import { BRIDGES, GATE, type Bridge } from '../engine/bridges/plan';

/** How many silly positions the clip `statue` has. */
export const STATUES = 10;

/**
 * The arena island's colosseum, in metres from its middle and above its floor. The models, the seats, the battle and the
 * cameras all share these. It is a ring of `bays` pieces, seen from inside as: the wall round the floor, the lower rows, a
 * walk, the upper rows, a terrace with a colonnade, and the facade.
 */
export const COLOSSEUM = {
  bays: 48,
  /** Where people can fight. */
  floor: 100,
  wall: { r: 102, h: 4.6 },
  lower: { r: 103.2, y: 4, rows: 9, rise: 0.8, deep: 1.45 },
  upper: { r: 120, y: 16.6, rows: 8, rise: 1.05, deep: 1.45 },
  terrace: 25.6,
  colonnade: { r: 135, h: 12.5 },
  facade: { r: 143, h: 44 },
  /** The origin of a bay is this far out. */
  origin: 124,
} as const;

/** The skatepark in the drained pool: what its models, its seats and its cameras share, on top of engine/skate/pool.ts. */
export const DEEP_END = {
  stands: { r: 51.2, y: 10.8, rows: 6, rise: 0.8, deep: 1.05 },
  /** Which of the pieces of the ring have what on them. Number 0 is in the south, behind the tap, 6 in the east and 12 in the north. */
  pieces: ['bare', 'open', 'stand', 'stand', 'stand', 'stand', 'stand', 'stand', 'stand', 'open', 'huts', 'open', 'landing', 'open', 'huts', 'huts', 'open', 'open', 'bare', 'open', 'stand', 'stand', 'stand', 'open'],
  /** Height of a judge's seat over the deck. */
  chair: 3.6,
} as const;
/** The rim of that pool is a ring of this many pieces. The origin of each is this far from the middle. */
export const BAY = { count: 24, origin: 50 } as const;

/**
 * Every building, tree, prop and vehicle. No three.js in here: the simulation reads sizes from this list.
 * The town plan depends on the sizes, so keep houses within 7 x 6.2 m. Steps and awnings may stick out a little more.
 *
 * Anchors: `door` is where someone stands to go in, `seat` is where they sit, `stand` is where they work,
 * `keeper` and `customer` are the two sides of a stall.
 */
/** Where people stand in a cabin of a cable car: the places by the railing. */
const SEATS_IN_CABIN = [[-0.62, 0.66], [0.62, 0.66], [-0.62, -0.66], [0.62, -0.66], [0, 0.78], [0, -0.78], [0.8, 0], [-0.8, 0]].map(([x, z]) => ({ x, y: 0, z }));

/** Height of the deck in the middle and at both ends. */
function tops({ deck, length }: Bridge) { return [0, length / 2, length].map((s) => deck(s)); }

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
  /** They stand side by side round the town square. Each has two front doors, with a home behind each. */
  guild_house_1: { w: 5.2, d: 7, h: 16.5, solid: true, anchors: { door: [-1.35, 1.35].map((x) => ({ x, y: 0.1, z: 3.3 })) } },
  guild_house_2: { w: 5.2, d: 7, h: 17.5, solid: true, anchors: { door: [-1.35, 1.35].map((x) => ({ x, y: 0.1, z: 3.3 })) } },
  guild_house_3: { w: 5.2, d: 7, h: 15.5, solid: true, anchors: { door: [-1.35, 1.35].map((x) => ({ x, y: 0.1, z: 3.3 })) } },
  /** They close the town square in the south, side by side on a curve. They look along z at the middle of the square. `boxes` as with the cathedral, so that the way through the gate is open. */
  arcade_bay: { w: 5.7, d: 7.4, h: 10.1, solid: true },
  arcade_gate: { w: 5.7, d: 7.5, h: 11.6, solid: false, boxes: [[-2.7, -1.9, 0, 8.6, -3.3, 3.3], [1.9, 2.7, 0, 8.6, -3.3, 3.3], [-2.7, 2.7, 4.3, 8.9, -3.3, 3.3]] },
  arcade_tower: { w: 8.2, d: 8.2, h: 17.9, solid: true },
  boarding_house: { w: 13.3, d: 6.8, h: 9.7, solid: true, anchors: { door: [{ x: 0, y: 0.32, z: 3.6 }] } },
  tavern: { w: 7.3, d: 6, h: 8.2, solid: true, anchors: { door: [{ x: 0, y: 0.16, z: 2.7 }] } },
  dojo: { w: 15.1, d: 5.6, h: 7.8, solid: true, anchors: { door: [{ x: 0, y: 0.5, z: 2.9 }] } },

  // Landmarks and places of work.
  town_hall: { w: 26.4, d: 14.4, h: 36, solid: true, anchors: { door: [{ x: 0, y: 1, z: 4.7 }], stand: [{ x: 0, y: 7.5, z: 5.6 }] } },
  /** `stand` is in front of the four teller windows, from left to right. */
  bank: { w: 7, d: 5.1, h: 8.7, solid: true, anchors: { door: [{ x: 0, y: 0.04, z: 2.95 }], stand: [-2.72, -1.47, 1.47, 2.72].map((x) => ({ x, y: 0.04, z: 3 })) } },
  /** Open in front, so a camera can look in. `stand` is behind the six stoves, facing +z. `counter` is where customers stand, facing -z. */
  kitchen: { w: 12, d: 6, h: 8.4, solid: false, anchors: { stand: [0, 1, 2, 3, 4, 5].map((i) => ({ x: (i - 2.5) * 1.35, y: 0.2, z: 1.18 })), counter: [-5.35, -4.6, 4.6, 5.35].map((x) => ({ x, y: 0, z: 3.25 })) } },
  /**
   * Open in front, so a camera can look in. `bed` is where the feet of somebody lying on their back in one of the five beds stand,
   * with the head towards the back wall. `bench` is behind the two benches at the front corners, facing +z.
   */
  clinic: { w: 13.2, d: 6, h: 6, solid: false, anchors: { bed: [-2, -1, 0, 1, 2].map((i) => ({ x: i * 2.3, y: 0.62, z: -0.72 })), bench: [-5.4, -4.5, 4.5, 5.4].map((x) => ({ x, y: 0.2, z: 1.42 })) } },
  /** Open in front. `stand` is behind the five anvils, facing +z. `counter` is where customers stand, facing -z. */
  forge: { w: 14.1, d: 7, h: 9, solid: false, anchors: { stand: [0, 1, 2, 3, 4].map((i) => ({ x: -5.35 + i * 1.75, y: 0.2, z: 0.92 })), counter: [4.1, 5.05, 6].map((x) => ({ x, y: 0, z: 3.35 })) } },
  /** An anvil in the open. Two people work at it, each facing the middle. */
  forge_post: { w: 3.8, d: 1, h: 0.9, solid: false, anchors: { stand: [{ x: 0, y: 0, z: -0.58 }, { x: 0, y: 0, z: 0.58 }] } },
  lighthouse: { w: 6.4, d: 7.3, h: 17.1, solid: true, anchors: { door: [{ x: 0, y: 0.85, z: 2.4 }] } },
  // Small towns, hamlets and farms in the country, and old stones between them.
  cottage: { w: 8, d: 6.6, h: 7.2, solid: true, anchors: { door: [{ x: 0.7, y: 0.16, z: 3.3 }] } },
  log_cabin: { w: 8.6, d: 6.4, h: 5.8, solid: true, anchors: { door: [{ x: -0.9, y: 0.3, z: 3.2 }] } },
  adobe_house: { w: 7, d: 6.6, h: 5.5, solid: true, anchors: { door: [{ x: 0.9, y: 0.16, z: 3.3 }] } },
  stilt_house: { w: 6.2, d: 9.2, h: 6.2, solid: true, anchors: { door: [{ x: 0, y: 0, z: 4.6 }] } },
  barn: { w: 9.4, d: 12, h: 7.6, solid: true, anchors: { door: [{ x: 0, y: 0, z: 6 }] } },
  silo: { w: 3.9, d: 3.9, h: 10.1, solid: true },
  chapel: { w: 7, d: 11.6, h: 14.3, solid: true, anchors: { door: [{ x: 0, y: 0.32, z: 5.8 }] } },
  wind_pump: { w: 4, d: 5, h: 10.4, solid: false },
  scarecrow: { w: 1.9, d: 0.9, h: 2.2, solid: false },
  hen_house: { w: 2.3, d: 2.6, h: 2.2, solid: false },
  beehives: { w: 2.6, d: 0.9, h: 1.1, solid: false },
  standing_stone: { w: 1.7, d: 1.3, h: 4.3, solid: false },
  cairn: { w: 2.6, d: 2.6, h: 2.1, solid: false },
  windmill: { w: 9.9, d: 6.1, h: 13.1, solid: true, anchors: { door: [{ x: 0, y: 0.16, z: 2.9 }] } },
  boathouse: { w: 7.2, d: 8.3, h: 6.3, solid: true, anchors: { door: [{ x: 0, y: 0.35, z: 3.7 }] } },
  smithy: { w: 7.3, d: 6.2, h: 6.7, solid: true, anchors: { stand: [{ x: 1.75, y: 0.2, z: 1.5 }] } },
  sawmill: { w: 12, d: 6.2, h: 5.5, solid: true, anchors: { stand: [{ x: -0.6, y: 0.2, z: 1.3 }, { x: 1.6, y: 0.2, z: 1.3 }] } },
  mine_entrance: { w: 10.6, d: 9.4, h: 7, solid: true, anchors: { door: [{ x: 0, y: 0, z: 1.4 }], stand: [{ x: -1.5, y: 0, z: 2.6 }, { x: 1.5, y: 0, z: 2.6 }] } },
  warehouse: { w: 10.2, d: 10.7, h: 7.6, solid: true, anchors: { door: [{ x: 0, y: 0, z: 4.1 }] } },
  shrine: { w: 4.2, d: 4.2, h: 5.1, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 2.6 }, { x: -1.2, y: 0, z: 2.5 }, { x: 1.2, y: 0, z: 2.5 }] } },
  town_wall: { w: 6, d: 1.9, h: 4.4, solid: true, anchors: { stand: [{ x: -2, y: 3.8, z: 0 }, { x: 0, y: 3.8, z: 0 }, { x: 2, y: 3.8, z: 0 }] } },
  wall_tower: { w: 4, d: 4, h: 9.5, solid: true, anchors: { stand: [{ x: 0.9, y: 6.2, z: 0.4 }, { x: -0.9, y: 6.2, z: 0.4 }] } },
  town_gate: { w: 10.1, d: 3.8, h: 7.4, solid: true, anchors: { stand: [{ x: -1, y: 6.73, z: 0 }, { x: 1, y: 6.73, z: 0 }] } },
  ruin: { w: 7.6, d: 7.8, h: 5.6, solid: false },

  // The town square.
  /** The heart of the square. People sit on the step round its water, facing out. */
  monument: { w: 22, d: 22, h: 31, solid: true, anchors: { seat: Array.from({ length: 48 }, (_, i) => ({ x: Math.sin((i / 48) * Math.PI * 2) * 11, y: 0.47, z: Math.cos((i / 48) * Math.PI * 2) * 11 })) } },
  /** A mast, with a string of lights that climbs to the hands of a monument 13.4 m in front of it. */
  string_lights: { w: 0.5, d: 25, h: 10.4, solid: false },
  square_lights: { w: 2.3, d: 47, h: 20, solid: false },
  side_fountain: { w: 9.2, d: 9.2, h: 6.6, solid: false, anchors: { seat: Array.from({ length: 16 }, (_, i) => ({ x: Math.sin((i / 16) * Math.PI * 2) * 4.6, y: 0.47, z: Math.cos((i / 16) * Math.PI * 2) * 4.6 })) } },
  candelabra: { w: 1.7, d: 1.7, h: 5.2, solid: false },
  statue_column: { w: 2.6, d: 2.6, h: 13.5, solid: false },
  parterre: { w: 4.6, d: 1.9, h: 1.9, solid: false },
  /** The Grand Gramophone. Its parts are measured from the middle of the record, and most of them move: see view/games/gramophone.ts. */
  gramophone_case: { w: 63.4, d: 83.4, h: 6.4, solid: true },
  gramophone_record: { w: 54, d: 54, h: 0.1, solid: false },
  gramophone_horn: { w: 32, d: 34, h: 41, solid: true },
  gramophone_shell: { w: 98, d: 128, h: 49, solid: true },
  gramophone_tower: { w: 6.6, d: 6.6, h: 6, solid: false },
  gramophone_arm: { w: 3.2, d: 76, h: 3, solid: false },
  gramophone_rest: { w: 2.2, d: 2, h: 4, solid: false },
  gramophone_crank: { w: 13, d: 3, h: 4, solid: false },
  /** One bay of the seats round it. */
  gramophone_tiers: { w: 8.4, d: 15, h: 14.7, solid: true },
  gramophone_tiers_end: { w: 2.3, d: 15.5, h: 16.4, solid: true },
  /** People walk over it. */
  gramophone_forecourt: { w: 46, d: 18.4, h: 0.1, solid: false },
  piano_steps: { w: 21.8, d: 11.6, h: 7.4, solid: false },
  tuning_fork: { w: 3.8, d: 3.8, h: 15.1, solid: true },
  note_lamp: { w: 1.7, d: 0.8, h: 5.1, solid: false },

  // The arena and the town's defence.
  /** Arms for the taking under a banner, large enough to be seen from the other side of the colosseum. */
  armoury: { w: 4.9, d: 2.2, h: 9.3, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 1.9 }] } },
  weapon_rack: { w: 2.3, d: 0.8, h: 2.1, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 1 }] } },
  weapon_pile: { w: 2.5, d: 3, h: 2.1, solid: false },
  /** Care packages, by what is in them, what is left of one, and what they come down under (y = 0 is the lid). */
  crate_epic: { w: 1.4, d: 1.4, h: 1.1, solid: false },
  crate_legendary: { w: 1.4, d: 1.4, h: 1.1, solid: false },
  crate_empty: { w: 2.2, d: 1.5, h: 1.1, solid: false },
  chute_epic: { w: 4.4, d: 4.4, h: 5.2, solid: false },
  chute_legendary: { w: 4.4, d: 4.4, h: 5.2, solid: false },
  /** Hangs by its hatch: y = 0 is the floor of the gondola. */
  airship: { w: 14.8, d: 46.5, h: 18.5, solid: false },
  mooring_mast: { w: 5.4, d: 5.4, h: 30.5, solid: false },
  /** These two go with a person who has their feet at y = 0. */
  parachute: { w: 3.8, d: 3.8, h: 5.6, solid: false },
  balloons: { w: 2.6, d: 2.6, h: 5.8, solid: false },
  beam_pad: { w: 3.5, d: 3.7, h: 1.3, solid: false, anchors: { stand: [{ x: 0, y: 0.22, z: 0 }] } },
  light_beam: { w: 2.1, d: 2.2, h: 40, solid: false },
  /** The drained pool: pieces of its rim, facing the middle, then the diving tower with its ramp, the stairs, the sign over them, and the yard in front. */
  deep_end_stand: { w: 16, d: 18, h: 27, solid: true },
  deep_end_open: { w: 16, d: 18, h: 17, solid: true },
  deep_end_huts: { w: 16, d: 18, h: 15, solid: true },
  deep_end_landing: { w: 14, d: 10, h: 11, solid: false },
  deep_end_bare: { w: 16, d: 18, h: 12, solid: true },
  deep_end_tower: { w: 28, d: 17, h: 52, solid: true },
  deep_end_ramp: { w: 44, d: 9, h: 37, solid: false },
  deep_end_stairs: { w: 18, d: 36, h: 12, solid: false },
  deep_end_gateway: { w: 24, d: 4, h: 16, solid: false },
  deep_end_yard: { w: 116, d: 56, h: 4, solid: false },
  judge_chair: { w: 4.4, d: 4.4, h: 8.2, solid: false },
  /** One of the pieces that make the ring of the colosseum, facing its middle. The second kind has lost its top. */
  colosseum_bay: { w: 19, d: 44, h: 46, solid: true },
  colosseum_ruin: { w: 19, d: 44, h: 33, solid: true },
  colosseum_gate: { w: 24, d: 54, h: 58, solid: true },
  /** Giants of stone and bronze that guard the way in. */
  colossus: { w: 26, d: 24, h: 57, solid: true },
  fire_bowl: { w: 3.4, d: 3.4, h: 9.5, solid: false },
  /** What stands on the four parts of its floor. Columns come whole, broken and fallen. */
  arena_column: { w: 5, d: 5, h: 6.2, solid: false },
  arena_urn: { w: 1.7, d: 1.7, h: 1.9, solid: false },
  giant_helmet: { w: 6.4, d: 6.6, h: 5.6, solid: false },
  beast_bones: { w: 10, d: 17, h: 7.5, solid: false },
  ice_spire: { w: 4, d: 4, h: 7.2, solid: false },
  ember_rock: { w: 4.4, d: 4.4, h: 4.2, solid: false },
  volcano: { w: 14, d: 14, h: 11, solid: false },
  lava_pool: { w: 7, d: 7, h: 1.3, solid: false },
  /** Last Laugh Island, where the battle royale is. The arch has 11 m free between its feet, and 8 m above. */
  laughing_head: { w: 14, d: 13.5, h: 18.7, solid: false },
  red_rock: { w: 4.4, d: 3.6, h: 2.7, solid: true },
  rock_arch: { w: 22, d: 6.4, h: 12.6, solid: false },
  cactus: { w: 2.6, d: 1, h: 4.4, solid: false },
  shipwreck: { w: 15.4, d: 24, h: 11.5, solid: false },
  giant_mushroom: { w: 6.6, d: 6.6, h: 7.4, solid: false },
  mangrove: { w: 7, d: 7, h: 7.2, solid: false },
  snow_fir: { w: 4.4, d: 4.4, h: 9.9, solid: false },
  burnt_tree: { w: 3.8, d: 3.8, h: 6.8, solid: false },
  fern: { w: 2.2, d: 2.2, h: 1.2, solid: false },
  hollow_house: { w: 7.7, d: 7, h: 6.4, solid: false },
  war_camp: { w: 9, d: 7, h: 6.7, solid: false },
  champion_statue: { w: 2.2, d: 2.2, h: 5.2, solid: false },
  grandstand: { w: 8.2, d: 4.3, h: 4.5, solid: true, anchors: { seat: [0, 1, 2].flatMap((row) => [-3, -2, -1, 0, 1, 2, 3].map((x) => ({ x, y: 0.67 + row * 0.55, z: 0.75 - row * 1.05 }))) } },
  catapult: { w: 4.6, d: 5.4, h: 2.9, solid: false, anchors: { stand: [{ x: -1.5, y: 0, z: -0.9 }] } },
  barricade: { w: 2.8, d: 1.7, h: 1.3, solid: false },

  // Nature.
  tree_oak: { w: 2.6, d: 2.6, h: 3.8, solid: true },
  tree_pine: { w: 2.4, d: 2.4, h: 4.4, solid: true },
  tree_street: { w: 1.6, d: 1.6, h: 4, solid: true },
  tree_palm: { w: 3.6, d: 3.6, h: 4.4, solid: false },
  tree_dead: { w: 1.7, d: 1.7, h: 3.3, solid: false },
  // The forest, for felling: bare trunks up to 2 m. Not solid, since a camera can go in under the leaves.
  tree_tall_pine: { w: 4.1, d: 4.1, h: 9.6, solid: false },
  tree_birch: { w: 3.6, d: 3.6, h: 8, solid: false },
  tree_maple: { w: 5.6, d: 5.6, h: 7.5, solid: false },
  tree_yew: { w: 7, d: 7, h: 6.7, solid: false },
  tree_moonwood: { w: 4.6, d: 4.6, h: 8.4, solid: false },
  tree_forest_oak: { w: 7, d: 7, h: 8.5, solid: false },
  /** Its trunk is 3 m thick. `stand` is a ring of 24 places to chop at it from, all facing the middle. */
  tree_elder: { w: 14, d: 14, h: 18.8, solid: false, anchors: { stand: Array.from({ length: 24 }, (_, i) => ({ x: Math.sin((i * Math.PI) / 12) * 2.7, y: 0, z: Math.cos((i * Math.PI) / 12) * 2.7 })) } },
  stump_big: { w: 7.4, d: 7.4, h: 1.7, solid: false },
  // What fills the country between the places: see world/wayside.ts.
  tree_willow: { w: 6.2, d: 6.2, h: 6, solid: false },
  tree_poplar: { w: 2.6, d: 2.6, h: 10.6, solid: false },
  gorse: { w: 2.2, d: 2.2, h: 1.3, solid: false },
  tall_grass: { w: 2.5, d: 2.5, h: 1.3, solid: false },
  heather: { w: 2.2, d: 2.2, h: 0.7, solid: false },
  wildflowers: { w: 3, d: 3, h: 0.7, solid: false },
  fallen_tree: { w: 6.2, d: 2.2, h: 1.7, solid: false },
  haystack: { w: 3.7, d: 3.7, h: 3.7, solid: false },
  milestone: { w: 0.6, d: 0.3, h: 0.9, solid: false },
  /** Pieces of what goes round a field, along x. The next one goes 4 m on. */
  hedgerow: { w: 5, d: 1.6, h: 2, solid: false },
  stone_wall: { w: 4.1, d: 0.7, h: 1.1, solid: false },
  rail_fence: { w: 4.3, d: 0.3, h: 1.3, solid: false },
  field_gate: { w: 3.9, d: 0.3, h: 1.5, solid: false },
  log_long: { w: 4.5, d: 0.9, h: 0.8, solid: false },
  bush: { w: 1.5, d: 1.5, h: 1, solid: false },
  rock: { w: 2, d: 1.6, h: 1, solid: false },
  /** Wild country: crystals that hum, the giant that carries people there, the arch over the way to it, and where the rangers live. */
  crystal_spire: { w: 3.6, d: 3.6, h: 6, solid: false },
  sky_ray: { w: 26, d: 19, h: 6, solid: false },
  ray_arch: { w: 9, d: 1.6, h: 6.4, solid: false },
  ranger_hut: { w: 6.4, d: 6.4, h: 7, solid: true },
  orb_lamp: { w: 0.7, d: 0.7, h: 2.7, solid: false },
  boulder: { w: 4.4, d: 3.4, h: 2.7, solid: true },
  ore_rock: { w: 2.6, d: 2.4, h: 1.7, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 1.5 }] } },
  grass_tuft: { w: 0.6, d: 0.6, h: 0.5, solid: false },
  flowers: { w: 0.9, d: 0.9, h: 0.5, solid: false },
  reeds: { w: 1, d: 0.7, h: 1.6, solid: false },
  log: { w: 1.8, d: 0.5, h: 0.5, solid: false, anchors: { seat: [{ x: -0.4, y: 0.48, z: 0 }, { x: 0.4, y: 0.48, z: 0 }] } },
  stump: { w: 0.8, d: 0.8, h: 0.4, solid: false, anchors: { seat: [{ x: 0, y: 0.4, z: 0 }] } },
  log_pile: { w: 1.5, d: 1.8, h: 1.3, solid: false },
  /** Four people can cook at it, each facing the middle. */
  /** The medics' own things. Out in the town the stretcher is where the medics are, so it is no part of the town plan. */
  stretcher: { w: 0.7, d: 2.72, h: 0.2, solid: false },
  /** The round paving in front of a clinic, with a heart in the middle that glows at night. The heart points to +z. */
  clinic_court: { w: 12, d: 12, h: 0.05, solid: false },
  // The shrines of the three faiths, see world/shrines.ts.
  helix_idol: { w: 16, d: 12, h: 13.6, solid: true },
  cheese_idol: { w: 15.4, d: 16, h: 14, solid: true },
  duck_idol: { w: 15, d: 15.4, h: 13.8, solid: true },
  helix_court: { w: 24, d: 24, h: 0.15, solid: false },
  cheese_court: { w: 24, d: 24, h: 0.15, solid: false },
  duck_court: { w: 24, d: 24, h: 0.15, solid: false },
  prayer_candles: { w: 1.6, d: 0.8, h: 0.8, solid: false },
  /** `stand` is where medics kneel, on either side of a dummy that lies along z. */
  practice_mat: { w: 1.1, d: 2.1, h: 0.45, solid: false, anchors: { stand: [-1, 1].flatMap((side) => [-0.45, 0.4].map((z) => ({ x: side * 0.76, y: 0, z }))) } },
  cook_pot: { w: 1.4, d: 1.4, h: 0.8, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 0.9 }, { x: 0.9, y: 0, z: 0 }, { x: 0, y: 0, z: -0.9 }, { x: -0.9, y: 0, z: 0 }] } },
  shell: { w: 0.3, d: 0.3, h: 0.2, solid: false },
  hay: { w: 1.2, d: 1.2, h: 1.2, solid: false },
  /** A piece of hedge along x. The next one goes 3 m on. */
  hedge: { w: 3.2, d: 1.1, h: 1.5, solid: false },
  pumpkin: { w: 0.8, d: 0.8, h: 0.7, solid: false },
  // The Harvest Cathedral, in bays of 9 m along x. `boxes` are what a camera can't look through: x0, x1, y0, y1, z0, z1.
  cathedral_pier: { w: 2.8, d: 2.8, h: 9, solid: false, boxes: [[-1.1, 1.1, 0, 9, -1.1, 1.1]] },
  /** Stands on the pillars. A half one has kept its -x end. */
  cathedral_arch: { w: 9.4, d: 2.4, h: 8.8, solid: false, boxes: [[-4.5, 4.5, 5.2, 8.5, -1, 1], [-4.5, -3, 0, 5.2, -1, 1], [3, 4.5, 0, 5.2, -1, 1]] },
  cathedral_arch_broken: { w: 9, d: 2.4, h: 8.8, solid: false, boxes: [[-4.5, -1.6, 2.4, 8.4, -1, 1], [-4.5, -3, 0, 2.4, -1, 1]] },
  /** Stands on the arches. */
  cathedral_upper: { w: 9, d: 2.2, h: 12.6, solid: false, boxes: [[-4.5, 4.5, 0, 12.6, -1, 1]] },
  cathedral_upper_broken: { w: 9, d: 2.2, h: 11.3, solid: false, boxes: [[-4.5, -1.5, 0, 11.2, -1, 1], [-1.5, 4.5, 0, 1.8, -1, 1]] },
  cathedral_rubble: { w: 4, d: 3, h: 1.3, solid: false },
  /** Over the aisle, with its foot outside it, 4 m behind the origin. */
  cathedral_buttress: { w: 2.6, d: 11.6, h: 23, solid: false, boxes: [[-1, 1, 0, 21, -5.8, -2.6], [-0.5, 0.5, 10, 17, -2.6, 1.5], [-0.5, 0.5, 14, 24, 1.5, 5.6]] },
  cathedral_buttress_broken: { w: 2.6, d: 6, h: 14.2, solid: false, boxes: [[-1, 1, 0, 13.8, -1.8, 1.4]] },
  cathedral_aisle: { w: 9.2, d: 1.6, h: 9.2, solid: false, boxes: [[-4.5, 4.5, 0, 9, -0.5, 0.5]] },
  /** Its first row looks towards +z from the origin, and the others are behind that. */
  cathedral_pews: { w: 8.8, d: 7, h: 3, solid: false, boxes: [[-4.4, 4.4, 0, 0.9, -1.2, 0.5], [-4.4, 4.4, 0, 2, -2.4, -1.2], [-4.4, 4.4, 0, 2.7, -3.7, -2.4]] },
  /** People walk through the middle of it. */
  cathedral_front: { w: 47, d: 3.6, h: 41, solid: false, boxes: [[-23.4, -10, 0, 28, -1.4, 1.4], [10, 23.4, 0, 23.5, -1.4, 1.4], [-10, -4.5, 21, 34, -1.4, 1.4], [4.5, 10, 21, 29, -1.4, 1.4], [-4.5, 4.5, 25.5, 40, -1.4, 1.4]] },
  cathedral_tower: { w: 11.6, d: 11.6, h: 57, solid: false, boxes: [[-5, 5, 0, 27, -5, 5], [-4.4, 4.4, 27, 42, -4.4, 4.4], [-3, 5, 42, 58, -3, 3]] },
  cathedral_stump: { w: 10.4, d: 10.4, h: 35.5, solid: false, boxes: [[-5, 5, 0, 27, -5, 5], [-4, 4, 27, 35, -4, 4]] },
  /** The wall behind the scarecrow. Its window is drawn by view/games/statues.ts. */
  cathedral_rose: { w: 52.4, d: 4.8, h: 50.5, solid: false, boxes: [[-26, 26, 0, 27, -2.2, 2.2], [-18, 17, 27, 35, -1.4, 1.4], [-9, 9, 35, 48, -1.4, 1.4]] },
  cathedral_altar: { w: 12.4, d: 5.6, h: 3, solid: false, boxes: [[-2.6, 2.6, 0, 2.9, -1, 1]] },
  jack_lantern: { w: 1.1, d: 1, h: 1.6, solid: false },
  wheat: { w: 1.6, d: 1.6, h: 1.1, solid: false },

  // Town pieces.
  market_stall: { w: 2.8, d: 2.2, h: 2.6, solid: true, anchors: { keeper: [{ x: -0.6, y: 0, z: -1.05 }, { x: 0.6, y: 0, z: -1.05 }], customer: [{ x: -0.7, y: 0, z: 1.4 }, { x: 0, y: 0, z: 1.4 }, { x: 0.7, y: 0, z: 1.4 }] } },
  fountain: { w: 5.8, d: 5.8, h: 3.4, solid: false },
  training_dummy: { w: 0.8, d: 0.6, h: 1.8, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 1.15 }] } },
  platform: { w: 17, d: 3.7, h: 3.8, solid: true, anchors: { seat: [{ x: -5.2, y: 0.97, z: -0.85 }, { x: 1.8, y: 0.97, z: -0.85 }, { x: 5.2, y: 0.97, z: -0.85 }] } },
  /** Its deck is 0.5 m up; the lamps reach 3 m. */
  pier: { w: 4, d: 27, h: 3, solid: false },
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
  /** The finish of the cheese roll: 14 m free between the towers, and 4 m below the cloth. */
  cheese_arch: { w: 17.3, d: 1.8, h: 6, solid: false },
  // Cheese Mountain. See places/cheeseMountain.ts.
  cheese_keep: { w: 21, d: 22, h: 55, solid: true },
  /** Four of them. Each goes 6 m down into the rock. */
  cheese_tower: { w: 10, d: 10, h: 42, solid: true },
  cheese_wall: { w: 8.1, d: 3.4, h: 8.2, solid: true },
  /** 27 m free between the gatehouses, and 8 m or more under the slab across. */
  cheese_gate: { w: 44, d: 10, h: 33, solid: false },
  /** Spans 32 m along x, with 15 m under it. */
  cheese_span: { w: 42, d: 6.6, h: 20.2, solid: false },
  cheese_stand: { w: 7.4, d: 16.2, h: 14, solid: false },
  cheese_benches: { w: 8, d: 6, h: 4.2, solid: false },
  cheese_lamp: { w: 1.7, d: 0.8, h: 4.2, solid: false },
  /** The cable car up to the castle. The floor and the places of the people are those of the other one. */
  cheese_station: { w: 18.2, d: 17.4, h: 11.8, solid: false },
  cheese_cabin: { w: 3, d: 3, h: 5.2, solid: false, anchors: { seat: SEATS_IN_CABIN } },
  cheese_mast: { w: 7, d: 3.4, h: 34.4, solid: true },
  cheese_mouse: { w: 9.4, d: 5, h: 8, solid: false },
  mousetrap: { w: 18, d: 20, h: 25.5, solid: false },
  /** It stands up from its hinge. */
  mousetrap_bar: { w: 14.6, d: 0.7, h: 11.8, solid: false },
  /** Three side by side reach across the running track. */
  hurdle: { w: 1.36, d: 0.65, h: 0.67, solid: false },
  bunting: { w: 6.1, d: 0.2, h: 3.4, solid: false },
  well: { w: 2.1, d: 1.9, h: 2.8, solid: false },
  news_board: { w: 2.2, d: 0.7, h: 2.2, solid: false, anchors: { stand: [{ x: 0, y: 0, z: 1 }] } },

  // The Town Stadium. Everything in it is placed by engine/run/stadium.ts, which also says where a camera can't look through.
  /** One slice of the curved stand, with its petal of the roof. It faces -z. */
  stadium_bay: { w: 8.8, d: 25.5, h: 25.6, solid: false },
  stadium_stairs: { w: 1.3, d: 21, h: 15.6, solid: false },
  stadium_end: { w: 2, d: 23.4, h: 18, solid: false },
  stadium_west: { w: 7.1, d: 10.5, h: 13.2, solid: false },
  stadium_west_stairs: { w: 1.3, d: 6.8, h: 5.2, solid: false },
  stadium_west_end: { w: 2, d: 8.1, h: 9.5, solid: false },
  /** 13 m free between its towers, and 8.6 m under the bow. */
  stadium_gate: { w: 21, d: 3.4, h: 20.4, solid: false },
  /** 10.4 m free between its posts, and 5.3 m under the board. */
  finish_arch: { w: 14, d: 1.6, h: 14.2, solid: false },
  /** The shoe on top points at +z. The flame itself is drawn by engine/view/stadium.ts. */
  flame_tower: { w: 11, d: 13, h: 39, solid: false },

  // The Bullring, placed by engine/games/bulls/ring.ts. A slice has the sand at -z, and the bull looks at +z.
  ring_bay: { w: 9.2, d: 12.6, h: 18, solid: false },
  bull_gate: { w: 22, d: 17.5, h: 32, solid: false },
  // The Sea Fortress round the gauntlet. All of it stands in the sea and counts from the water.
  /** Two towers, 11 m free between them, and 6 m under the arch. */
  sea_gate: { w: 26.5, d: 11.2, h: 23.8, solid: false },
  sea_turret: { w: 9.6, d: 9.6, h: 21.2, solid: true },
  sea_tower: { w: 16, d: 16, h: 42.2, solid: true },
  sea_engine: { w: 21, d: 9.6, h: 15.7, solid: true },
  sea_wall: { w: 9.6, d: 4.7, h: 4.9, solid: false },
  sea_keep: { w: 55, d: 8, h: 14.6, solid: true },
  sea_stand: { w: 9.2, d: 7.2, h: 8.2, solid: false },
  duck_boat: { w: 2.2, d: 4.1, h: 2.7, solid: false },

  // The Gorgon's Kitchen, placed by engine/games/cookoff/kitchen.ts. People work at both long sides of what they cook at.
  gk_stove: { w: 2.2, d: 1.1, h: 1.3, solid: true },
  gk_grill: { w: 2.2, d: 1.1, h: 1, solid: true },
  gk_fryer: { w: 2.2, d: 1.1, h: 1.4, solid: true },
  gk_board: { w: 2.2, d: 1.1, h: 1.2, solid: true },
  gk_sink: { w: 2.2, d: 1.1, h: 1.5, solid: true },
  gk_bakery: { w: 2.2, d: 1.1, h: 1.4, solid: true },
  gk_crates: { w: 2.2, d: 1.1, h: 0.9, solid: true },
  gk_fridge: { w: 2.2, d: 1.1, h: 2.6, solid: true },
  gk_ovens: { w: 2.2, d: 1.1, h: 2.6, solid: true },
  gk_shelf: { w: 3.3, d: 0.9, h: 2.6, solid: true },
  gk_floor: { w: 72, d: 72, h: 0.1, solid: false },
  gk_stage: { w: 14.2, d: 14.2, h: 1, solid: false },
  /** Slices of the pot. They stand 45 m out and look at the middle at +z. */
  gk_bay: { w: 9.2, d: 22, h: 15, solid: false },
  gk_low: { w: 7.2, d: 11, h: 4.4, solid: false },
  gk_end: { w: 1, d: 14, h: 15, solid: false },
  gk_gate: { w: 22, d: 14, h: 22.6, solid: false },
  gk_washer: { w: 4.6, d: 7.4, h: 6.4, solid: true },
  gk_handle: { w: 16, d: 6.6, h: 13.5, solid: false },
  gk_utensil: { w: 4, d: 7.5, h: 30, solid: false },
  gk_shaker: { w: 2.6, d: 2.6, h: 5.3, solid: true },

  // The scrapyard. `scrap_fence` stands along x and faces outwards.
  yard_ground: { w: 26, d: 30, h: 0.46, solid: false },
  scrap_heap: { w: 6, d: 4, h: 2.9, solid: true },
  tyre_stack: { w: 1, d: 1, h: 1.2, solid: true },
  wrecked_car: { w: 1.7, d: 3.5, h: 1.6, solid: true },
  scrap_fence: { w: 2, d: 0.25, h: 2, solid: true },
  yard_gate: { w: 4.4, d: 1.8, h: 3.75, solid: false },
  dog_house: { w: 3.4, d: 3.4, h: 3.6, solid: true, anchors: { door: [{ x: 0, y: 0, z: 1.7 }] } },

  // The Paint Works, out past Saltmere. On the field: what people hide behind, and the forts of the teams.
  paint_can: { w: 4.6, d: 4.6, h: 4.2, solid: true },
  splat_bus: { w: 2.8, d: 7, h: 2.8, solid: true },
  paint_silo: { w: 2.8, d: 2.8, h: 6.5, solid: true },
  paint_vat: { w: 3.4, d: 3.4, h: 2.9, solid: true },
  forklift: { w: 1.5, d: 3.1, h: 2.2, solid: true },
  big_pipe: { w: 7.3, d: 2.3, h: 2.2, solid: true },
  brick_corner: { w: 4.1, d: 1.4, h: 2.7, solid: true },
  drum_stack: { w: 1.7, d: 1.7, h: 1.9, solid: true },
  tin_pile: { w: 2.4, d: 1.3, h: 1.3, solid: false },
  conveyor: { w: 5.8, d: 1.1, h: 1.35, solid: false },
  /** Its mast is much higher than what hides anybody behind it. */
  fort: { w: 4.7, d: 1.6, h: 6.5, solid: true },
  // The factory round the field, which is at +z of each of these. The gate faces the road, and has 9.8 m free.
  works_walk: { w: 9.5, d: 7.4, h: 9.2, solid: true },
  works_hall: { w: 22, d: 19.5, h: 16, solid: true },
  works_gate: { w: 33, d: 7.4, h: 25.5, solid: true },
  works_tin: { w: 32, d: 46, h: 43, solid: true },
  works_chimney: { w: 7.6, d: 7.6, h: 44.2, solid: true },
  works_tower: { w: 12.4, d: 12.4, h: 33, solid: true },
  works_tins: { w: 15, d: 8.6, h: 14.9, solid: true },
  works_tank: { w: 4.5, d: 4.9, h: 14.8, solid: true },
  works_lid: { w: 18.8, d: 7, h: 18, solid: true },
  works_brush: { w: 8.5, d: 9, h: 25, solid: true },
  splat_net: { w: 4.2, d: 0.3, h: 5.7, solid: false },
  // The Titans' Pit. What a camera has to stay out of there is in engine/sim/titansPit.ts.
  titan_orange: { w: 30, d: 34, h: 47, solid: false },
  titan_blue: { w: 30, d: 34, h: 47, solid: false },
  titan_rope: { w: 2.4, d: 100, h: 29.5, solid: false },
  pit_stand_high: { w: 8.6, d: 17, h: 17.4, solid: false },
  pit_stand_high_bend: { w: 9, d: 18, h: 17.4, solid: false },
  pit_stand_low: { w: 8.6, d: 10, h: 7.2, solid: false },
  pit_stand_low_bend: { w: 7.6, d: 10.6, h: 7.2, solid: false },
  pit_crag: { w: 8.6, d: 8.6, h: 14, solid: true },
  pit_brazier: { w: 3, d: 3, h: 6.4, solid: false },
  paint_splat: { w: 1.7, d: 1.7, h: 0.05, solid: false },

  // The harbours and the shipyard. All of them have the water towards +z.
  /** Its boards are 0.5 m up, like those of the jetty. */
  harbour_quay: { w: 48, d: 13.6, h: 1, solid: false },
  jetty: { w: 4.2, d: 29, h: 3, solid: false },
  slipway: { w: 34, d: 18, h: 6.1, solid: false },
  timber_stack: { w: 2.1, d: 4, h: 1.2, solid: false },
  harbour_crane: { w: 2.4, d: 6.4, h: 6.4, solid: false },
  harbour_office: { w: 6.2, d: 5.4, h: 11, solid: true, anchors: { door: [{ x: 0.1, y: 0.14, z: 2.6 }] } },
  // Trade. People walk on top of the quay. `stand` at a table is where two of them tie up their packs, facing -z.
  quay: { w: 22, d: 11, h: 2.2, solid: false },
  trade_shed: { w: 8.8, d: 4.2, h: 4.6, solid: true },
  pack_table: { w: 2.2, d: 0.8, h: 1, solid: false, anchors: { stand: [{ x: -0.52, y: 0, z: 0.82 }, { x: 0.52, y: 0, z: 0.82 }] } },

  // Vehicles. They face +z and their wheels turn as they move.
  bus: { w: 2.8, d: 7, h: 2.8, solid: false, anchors: { door: [{ x: -1.9, y: 0, z: 2.2 }] } },
  /** Open on top, for the buses to events out of town. Upstairs are six rows of four. `door` is where people get on and off. */
  express_car: { w: 2.7, d: 10.3, h: 4.1, solid: false, anchors: { door: [{ x: -1.95, y: 0, z: 2.9 }], seat: [2.7, 1.55, 0.4, -0.75, -1.9, -3.05].flatMap((z) => [-0.9, 0.9, -0.38, 0.38].map((x) => ({ x, y: 3.0, z }))) } },
  car: { w: 1.7, d: 3.6, h: 1.6, solid: false },
  tram: { w: 2.2, d: 6.6, h: 4.5, solid: false },
  train_engine: { w: 2.4, d: 7.2, h: 3.6, solid: false },
  train_carriage: { w: 2.4, d: 6.8, h: 3.4, solid: false, anchors: { door: [{ x: 0, y: 0.8, z: 3.3 }, { x: 0, y: 0.8, z: -3.3 }] } },
  /** Five rows of two seats, facing forwards. */
  train_open_carriage: { w: 2.4, d: 6.8, h: 1.9, solid: false, anchors: { seat: [2.3, 1.15, 0, -1.15, -2.3].flatMap((z) => [-0.48, 0.48].map((x) => ({ x, y: 1.41, z }))) } },
  train_wagon: { w: 2.4, d: 6.8, h: 2.5, solid: false },
  rowboat: { w: 3.9, d: 4, h: 0.8, solid: false, anchors: { seat: [{ x: 0, y: 0.32, z: -0.95 }, { x: 0, y: 0.32, z: 0.2 }] } },
  fishing_boat: { w: 2.9, d: 8, h: 5.1, solid: false, anchors: { stand: [{ x: -0.6, y: 0.43, z: 1.2 }, { x: 0.6, y: 0.43, z: 2.2 }] } },
  ferry: { w: 6.2, d: 18.6, h: 6.2, solid: false },
  handcart: { w: 1.4, d: 3.1, h: 1.1, solid: false },

  // What the town builds together, and what stands around while it does.
  library: { w: 11, d: 5.4, h: 8.6, solid: true, anchors: { door: [{ x: 0, y: 0.35, z: 2.9 }] } },
  /** Its deck is at height 0, and people walk along z. */
  bridge_span: { w: 2.9, d: 5.5, h: 1.2, solid: false },
  /** Climbs one metre towards +z, up to height 0. */
  // The triathlon. The deck, the ramp out of the water, the whale with its tail and the penny-farthing are big, and people get close to them.
  bay_deck: { w: 63, d: 34, h: 1.4, solid: false },
  bay_stand: { w: 36, d: 9, h: 8, solid: false },
  bay_ramp: { w: 16, d: 9, h: 5.2, solid: false },
  bay_whale: { w: 24, d: 40, h: 11.5, solid: false },
  whale_tail: { w: 12.6, d: 4.6, h: 12, solid: false },
  bay_arch: { w: 6.4, d: 1.4, h: 6.6, solid: false },
  bike_arch: { w: 12, d: 1.4, h: 6.8, solid: false },
  bike_rack: { w: 6, d: 1, h: 1, solid: false },
  bicycle: { w: 0.6, d: 1.7, h: 1.05, solid: false },
  kicker: { w: 3.6, d: 4.4, h: 2.2, solid: false },
  penny_farthing: { w: 6, d: 30, h: 24.5, solid: false },
  bike_sign: { w: 2.4, d: 0.4, h: 2.6, solid: false },
  bridge_ramp: { w: 3.7, d: 3.4, h: 3.7, solid: false },
  sky_tower_base: { w: 10, d: 10, h: 5, solid: true },
  sky_tower_floor: { w: 8.6, d: 8.6, h: 3.4, solid: true },
  sky_tower_top: { w: 7.6, d: 7.6, h: 5, solid: false },
  scaffold: { w: 2.4, d: 0.9, h: 2, solid: false },
  trestle: { w: 1.7, d: 0.6, h: 0.9, solid: false },
  stone_blocks: { w: 1.8, d: 1.5, h: 0.9, solid: false },
  plaque: { w: 2.7, d: 0.8, h: 2.2, solid: false },
  // Whirligig Pier. The track is measured from COASTER_AT, and its cars from the rails. The wheel turns round its middle,
  // a cabin hangs from its top, and the middle of a horse's saddle is at height 0. Who sits where is in engine/fair/rides.ts.
  pier_deck: { w: 42, d: 30, h: 0.6, solid: false },
  park_gate: { w: 10, d: 4.6, h: 9, solid: false },
  coaster_track: { w: 114, d: 24, h: 28, solid: false },
  coaster_car: { w: 1.9, d: 2.9, h: 1.3, solid: false },
  coaster_front: { w: 2.3, d: 4, h: 1.4, solid: false },
  coaster_station: { w: 29, d: 9, h: 5.8, solid: false },
  ferris_wheel: { w: 26.4, d: 2.8, h: 26.4, solid: false },
  ferris_stand: { w: 13.6, d: 6, h: 15.6, solid: false },
  ferris_cabin: { w: 2.3, d: 2.3, h: 2.2, solid: false },
  carousel_base: { w: 11.8, d: 11.8, h: 0.3, solid: false },
  carousel_top: { w: 12, d: 12, h: 8, solid: false },
  carousel_horse: { w: 0.6, d: 2.1, h: 3, solid: false },
  prize_stall: { w: 3.7, d: 2.7, h: 2.9, solid: true },
  popcorn_cart: { w: 1.7, d: 1.1, h: 2.4, solid: true },

  // The Frozen Crown.
  crown_spire: { w: 20, d: 17, h: 42, solid: true },
  ice_shards: { w: 3.4, d: 3.4, h: 3.4, solid: true },
  ice_palace: { w: 62, d: 32, h: 55, solid: true },
  frozen_falls: { w: 50, d: 18, h: 28, solid: true },
  ice_gate: { w: 25, d: 6, h: 19.5, solid: false },
  ice_lamp: { w: 1.3, d: 1.3, h: 4, solid: false },
  ice_steps: { w: 16.4, d: 9.6, h: 4.7, solid: false },
  ice_terrace: { w: 16, d: 22, h: 0.4, solid: false },
  ice_stand: { w: 13.5, d: 10.5, h: 9, solid: true },
  ice_stand_end: { w: 1.8, d: 11, h: 9, solid: true },
  ice_statue: { w: 2, d: 2.4, h: 3.8, solid: true },
  igloo: { w: 5.1, d: 5.8, h: 2.6, solid: true },
  blanket_hut: { w: 5.3, d: 4.1, h: 4.1, solid: true },
  snowman: { w: 1.9, d: 1.3, h: 2.5, solid: false },
  /** The two halls of the cable car. The line goes off at the front. */
  cable_station: { w: 18.2, d: 17.4, h: 11.6, solid: false },
  /** `seat` is where the ones who can be seen stand, at the open sides. */
  cable_cabin: { w: 2.7, d: 2.7, h: 5.2, solid: false, anchors: { seat: SEATS_IN_CABIN } },
  cable_mast: { w: 7, d: 3.4, h: 34.4, solid: true },

  // The bridges to the islands, in pieces along z that count from the town. Their heights are those in the world, see engine/bridges/plan.ts.
  gladiator_piece: { w: 15.6, d: BRIDGES.gladiator.length / BRIDGES.gladiator.pieces + 5, h: Math.max(...tops(BRIDGES.gladiator)) + 2.6, solid: false },
  /** Its towers stand on both sides of the way, along x. */
  gladiator_gate: { w: GATE.half * 2 + 7, d: 4.6, h: GATE.high + 8.4, solid: false },
} satisfies Record<string, ModelInfo>;

export type ModelId = keyof typeof MODELS;

/**
 * The giant beast. Sizes are in metres. `hits` says when a blow lands, in seconds after the clip starts, and `at`
 * where, measured from the beast with +z in front of it.
 */
export type BeastClip = 'idle' | 'walk' | 'roar' | 'stomp' | 'swipe' | 'hurt' | 'collapse' | 'rise';
interface BeastClipInfo { seconds: number; once?: boolean; stays?: boolean; hits?: { time: number; at: { x: number; z: number }; radius: number } }
export const BEAST: { w: number; d: number; h: number; walkSpeed: number; clips: Record<BeastClip, BeastClipInfo> } = {
  w: 15, d: 32, h: 18,
  /** Metres per second that match the walk at speed 1. */
  walkSpeed: 3.2,
  clips: {
    idle: { seconds: 60 },
    walk: { seconds: 2.62 },
    roar: { seconds: 3.4, once: true },
    stomp: { seconds: 3, once: true, hits: { time: 1.68, at: { x: 0, z: 6 }, radius: 8 } },
    swipe: { seconds: 2.4, once: true, hits: { time: 1.2, at: { x: 0, z: 9 }, radius: 7 } },
    hurt: { seconds: 1.3, once: true },
    collapse: { seconds: 5, once: true, stays: true },
    rise: { seconds: 6, once: true },
  },
};

/** The giant rays that fly to wild country, seen from the middle of their belly: x to the left, z towards the nose. */
export const SKY_RAY = {
  /** Height of the boards on its back. */
  deck: 2.1,
  /** Benches, with y the seat, and inside the little house behind them, where the others are out of sight. */
  seats: [3.3, 1.9, 0.5, -0.9].flatMap((z) => [-0.5, 0.5, -1.2, 1.2, -1.9, 1.9].map((x) => ({ x, y: 2.55, z }))),
  howdah: { x: 0, y: 2.55, z: -3.6 },
  /** How high they lie at the edge of town and on the frozen lake of Last Laugh Island. They only flap above that. */
  grounds: { roost: 0, lake: 7.2 },
} as const;

/** Animals: height in metres, and the speeds in metres per second that match their walk and run at speed 1. */
export const ANIMALS: Record<AnimalKind, { h: number; walk: number; run: number }> = {
  cat: { h: 0.56, walk: 0.55, run: 2.6 },
  dog: { h: 0.86, walk: 0.9, run: 3.6 },
  chicken: { h: 0.54, walk: 0.38, run: 1.5 },
  chick: { h: 0.19, walk: 0.2, run: 0.7 },
  duck: { h: 0.47, walk: 0.32, run: 1.2 },
  duckling: { h: 0.19, walk: 0.2, run: 0.7 },
  pigeon: { h: 0.29, walk: 0.28, run: 0.9 },
  gull: { h: 0.41, walk: 0.38, run: 1.2 },
  sproutle: { h: 0.72, walk: 0.5, run: 2.2 },
  capling: { h: 0.86, walk: 0.45, run: 1.8 },
  thornbuck: { h: 1.62, walk: 1.0, run: 4.4 },
  flurrit: { h: 0.72, walk: 0.55, run: 2.8 },
  shiveryak: { h: 1.3, walk: 0.7, run: 2.6 },
  grizzicle: { h: 1.3, walk: 0.8, run: 3.0 },
  auroryx: { h: 1.7, walk: 1.1, run: 4.6 },
  cinderpug: { h: 0.62, walk: 0.55, run: 2.6 },
  kindlehen: { h: 0.92, walk: 0.5, run: 2.0 },
  smeltusk: { h: 0.95, walk: 0.7, run: 3.0 },
  toastwyrm: { h: 1.42, walk: 0.8, run: 3.2 },
  croakle: { h: 0.66, walk: 0.45, run: 2.0 },
  mudgeon: { h: 0.86, walk: 0.5, run: 2.2 },
  murkmaw: { h: 1.0, walk: 0.55, run: 2.6 },
  pricklet: { h: 0.78, walk: 0.4, run: 1.7 },
  scootrich: { h: 1.65, walk: 0.9, run: 4.8 },
  sphinxlet: { h: 0.95, walk: 0.65, run: 3.2 },
  shardle: { h: 0.72, walk: 0.4, run: 1.7 },
  boltbeard: { h: 1.15, walk: 0.75, run: 3.4 },
  prismowl: { h: 1.05, walk: 0.45, run: 1.6 },
  bull: { h: 1.85, walk: 1.3, run: 6 },
  cow: { h: 1.64, walk: 0.8, run: 3.5 },
  sheep: { h: 1.08, walk: 0.55, run: 3 },
};

/** The `sneak` clip: how long one round is, in seconds, when the toes of each foot touch the ground, and the speed it is made for. */
export const SNEAK = { seconds: 1.1, steps: [0, 0.55], speed: 0.8 };
