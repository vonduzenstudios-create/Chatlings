import { cheeseArch } from './cheese';
import { hurdle } from './track';
import * as Tri from './triathlon';
import * as Stadium from './stadium';
import { bullGate, ringBay } from './bullring';
import * as Mountain from './cheeseMountain';
import * as Cath from './cathedral';
import { BRIDGES } from '../../engine/bridges/plan';
import type { ModelId } from '../catalogue';
import type { Rng } from '../kit/rng';
import type { Sculpt } from '../kit/sculpt';
import { TILE } from '../fine/tiles';
import type { Surfaces } from './structure';
import * as A from './arena';
import * as Air from './airship';
import * as Arc from './arcades';
import * as Br from './bridges';
import * as Col from './colosseum';
import * as Crow from './crowField';
import * as Ice from './crown';
import * as M from './clinic';
import * as F from './forest';
import * as Sea from './fortress';
import * as Q from './harbour';
import * as Deep from './deepEnd';
import * as Gk from './gorgon';
import * as G from './gramophone';
import * as Guild from './guildHouses';
import * as H from './houses';
import * as Forge from './forge';
import * as K from './kitchen';
import * as L from './landmarks';
import * as N from './nature';
import * as T from './projects';
import * as P from './props';
import * as Y from './scrapyard';
import * as Works from './paintWorks';
import * as Splat from './splatter';
import * as Roy from './royale';
import * as S from './square';
import { townHall } from './townHall';
import * as Titans from './titans';
import * as Rural from './countryside';
import * as Trade from './trade';
import * as V from './vehicles';
import * as W from './fair';
import * as Way from './wayside';
import * as Shrine from './shrines';
import * as Wild from './wilds';

export interface Tints { primary: number; secondary: number; accent: number }
export interface Recipe {
  build(s: Sculpt, variant: number): void;
  /** How many different shapes it has. The seed picks one. */
  variants?: number;
  tints?(r: Rng): Partial<Tints>;
  /** What its three own colours are painted on. The rest shows by itself, see structure.ts. */
  made?: Surfaces;
  /** False for small things whose shadow nobody would miss. */
  shadow?: boolean;
}

const walls = [0xf5e6c8, 0xf0c896, 0xe8967a, 0xf7f0e0, 0xa9cdd2, 0xf0d785, 0xc5d6ae, 0xe9b5a8, 0xbfc9e0, 0xd8c3a5];
const brick = [0xb8604a, 0xc97a55, 0x9d5548, 0xd8b48a, 0xe5d3b5, 0x8d9aa5];
const roofs = [0xb84a36, 0x44687f, 0x7d4f3f, 0x54775f, 0xa8413f, 0x5a5672, 0xc4683c];
const trims = [0xfaf5e8, 0xfaf5e8, 0xf3e4c4, 0x6b4a35, 0x3f5f6b];
const paintwork = [0xd9483b, 0x3f77c4, 0x4fa35a, 0xf0913a, 0x2f8f93, 0x7d55b8, 0xf7cf4d, 0xee8fa9, 0xf2ede0];
const leaves = [0x5d9c4a, 0x6aa84f, 0x7fb552, 0x4f8f4a, 0x8fbc56];
const pines = [0x3a7656, 0x2f6a55, 0x4a8558];

const homely = (r: Rng) => ({ primary: r.pick(walls), secondary: r.pick(roofs), accent: r.pick(trims) });
const urban = (r: Rng) => ({ primary: r.pick(brick), secondary: r.pick(roofs), accent: r.pick([0xfaf5e8, 0xf3e4c4, 0xe3dccb]) });
const painted = (r: Rng) => ({ primary: r.pick(paintwork), secondary: r.pick(roofs), accent: 0xfaf5e8 });
const wealthy = (r: Rng) => ({ primary: r.pick(Guild.GUILD_WALLS), secondary: r.pick(Guild.GUILD_ROOFS), accent: r.pick([0xfaf3e2, 0xf6e8cc, 0xefe9dc]) });
/** The arcades are one long building, in the colours of the town hall across from them. */
const arcade = () => ({ primary: 0xf4dfb4, secondary: 0x3f8478, accent: 0xfaf3e2 });
/** Plaster walls, a tiled roof and wooden trim. */
const HOUSE: Surfaces = { primary: TILE.plaster, secondary: TILE.clay, accent: TILE.wood };
const PLAIN: Surfaces = { brown: TILE.none, grey: TILE.none };
/** Old walls of sandstone. */
const SANDSTONE: Surfaces = { sand: TILE.stone };
const MASONRY: Surfaces = { sand: TILE.stone, brown: TILE.stone };
const TREE: Surfaces = { primary: TILE.leaf };
const poured = (r: Rng) => ({ primary: r.pick(Splat.PAINTS) });
const leafy = (r: Rng) => ({ primary: r.pick(leaves) });

/** How to build and colour each model in the catalogue. */
export const RECIPES: Record<ModelId, Recipe> = {
  house_1: { build: H.house1, tints: homely, made: HOUSE },
  house_2: { build: H.house2, tints: homely, made: HOUSE },
  house_3: { build: H.house3, tints: homely, made: HOUSE },
  house_4: { build: H.house4, tints: urban, made: HOUSE },
  house_5: { build: H.house5, tints: homely, made: HOUSE },
  house_6: { build: H.house6, tints: homely, made: HOUSE },
  townhouse_1: { build: H.townhouse1, tints: urban, made: HOUSE },
  townhouse_2: { build: H.townhouse2, tints: urban, made: HOUSE },
  townhouse_3: { build: H.townhouse3, tints: homely, made: HOUSE },
  guild_house_1: { build: Guild.guildHouse1, tints: wealthy, made: HOUSE },
  guild_house_2: { build: Guild.guildHouse2, tints: wealthy, made: HOUSE },
  guild_house_3: { build: Guild.guildHouse3, tints: wealthy, made: HOUSE },
  arcade_bay: { build: Arc.arcadeBay, variants: 4, tints: arcade, made: HOUSE },
  arcade_gate: { build: Arc.arcadeGate, tints: arcade, made: HOUSE },
  arcade_tower: { build: Arc.arcadeTower, tints: arcade, made: HOUSE },
  boarding_house: { build: H.boardingHouse, tints: homely, made: HOUSE },
  tavern: { build: H.tavern, tints: () => ({ primary: 0xf3e3c2, secondary: 0x8f4a35, accent: 0x74492c }), made: HOUSE },
  dojo: { build: H.dojo, tints: () => ({ primary: 0xf3ead6, secondary: 0x3f5f73, accent: 0xb8402f }), made: HOUSE },

  town_hall: { build: townHall, tints: () => ({ primary: 0xf0dcb0, secondary: 0x3f8478, accent: 0xfaf3e2 }), made: HOUSE },
  bank: { build: L.bank, tints: () => ({ primary: 0xe6d3a8, secondary: 0x3f8a63, accent: 0xfaf5e8 }), made: HOUSE },
  clinic: { build: M.clinic, tints: (r) => ({ secondary: r.pick([0x3f9a96, 0xd9784f, 0x4f78ad, 0xe0aa3e]), accent: 0xf7f4ea }), made: HOUSE },
  stretcher: { build: M.stretcher },
  clinic_court: { build: M.clinicCourt, shadow: false },
  practice_mat: { build: M.practiceMat },
  helix_idol: { build: Shrine.helixIdol, made: PLAIN },
  cheese_idol: { build: Shrine.cheeseIdol, made: PLAIN },
  duck_idol: { build: Shrine.duckIdol, made: PLAIN },
  helix_court: { build: Shrine.helixCourt, shadow: false },
  cheese_court: { build: Shrine.cheeseCourt, shadow: false },
  duck_court: { build: Shrine.duckCourt, shadow: false },
  prayer_candles: { build: Shrine.prayerCandles },
  kitchen: { build: K.kitchen, tints: () => ({ primary: 0xf5ead2, secondary: 0xc4683c, accent: 0xf3ead6 }), made: HOUSE },
  forge: { build: Forge.forge, tints: () => ({ secondary: 0x4f5468, accent: 0x74492c }), made: HOUSE },
  forge_post: { build: Forge.forgePost },
  cook_pot: { build: K.cookPot },
  lighthouse: { build: L.lighthouse, tints: () => ({ primary: 0xf7f0e0, secondary: 0xcf4437 }), made: HOUSE },
  cottage: { build: Rural.cottage, tints: (r) => ({ primary: r.pick([0xf7f0e0, 0xf5e6c8, 0xf3dcc0, 0xe9e4d2]), accent: r.pick([0x5a4030, 0x6b4a35, 0x4a3a30]), secondary: r.pick(roofs) }), made: HOUSE },
  log_cabin: { build: Rural.logCabin, tints: (r) => ({ secondary: r.pick([0x4f5a52, 0x5a5672, 0x6b4a3a, 0x44606b]), accent: r.pick([0xf3e4c4, 0x6b4a35, 0xb84a36]) }), made: HOUSE },
  adobe_house: { build: Rural.adobeHouse, tints: (r) => ({ primary: r.pick([0xdfae7c, 0xe8c08e, 0xd39a6c, 0xf0dcb8]), secondary: r.pick([0x2f8f93, 0x3f77c4, 0xb84a36, 0xd99a3c]), accent: 0x74492c }), made: { primary: TILE.plaster } },
  stilt_house: { build: Rural.stiltHouse, tints: (r) => ({ primary: r.pick([0x8fb0a4, 0xb79a72, 0xa9cdd2, 0xc5d6ae]), secondary: r.pick(roofs), accent: 0xf3e4c4 }), made: { primary: TILE.wood, secondary: TILE.wood, accent: TILE.wood } },
  barn: { build: Rural.barn, tints: (r) => ({ primary: r.pick([0xa8413f, 0xb0503c, 0x9d5548, 0x7a5a42]), secondary: r.pick([0x5a5f66, 0x6b4a3a, 0x4f6470]), accent: 0xf7f0e0 }) },
  silo: { build: Rural.silo, tints: (r) => ({ secondary: r.pick([0xa8413f, 0x44687f, 0x8d9aa5]) }) },
  chapel: { build: Rural.chapel, tints: (r) => ({ primary: r.pick([0xf7f0e0, 0xe5d3b5, 0xd8d3c6]), secondary: r.pick(roofs), accent: r.pick([0xfaf5e8, 0x6b4a35]) }), made: HOUSE },
  wind_pump: { build: Rural.windPump, tints: (r) => ({ secondary: r.pick([0xd9483b, 0x3f77c4, 0xf0913a]) }) },
  scarecrow: { build: Rural.scarecrow, tints: painted },
  hen_house: { build: Rural.henHouse, tints: homely },
  beehives: { build: Rural.beehives },
  standing_stone: { build: Rural.standingStone, variants: 3 },
  cairn: { build: Rural.cairn },
  windmill: { build: L.windmill, tints: () => ({ primary: 0xf7f0e0, secondary: 0x7d4f3f, accent: 0x74492c }), made: HOUSE },
  boathouse: { build: L.boathouse, tints: (r) => ({ primary: r.pick([0x8fb7c4, 0xa9cdd2, 0xe8967a]), secondary: r.pick([0x44687f, 0xb84a36]), accent: 0xfaf5e8 }), made: HOUSE },
  smithy: { build: L.smithy, tints: () => ({ secondary: 0x5a5672, accent: 0x74492c }), made: HOUSE },
  sawmill: { build: L.sawmill, tints: () => ({ secondary: 0x8f5a3c }), made: HOUSE },
  mine_entrance: { build: L.mineEntrance },
  warehouse: { build: L.warehouse, tints: urban, made: HOUSE },
  shrine: { build: L.shrine, variants: 3 },
  town_wall: { build: L.townWall },
  wall_tower: { build: L.wallTower, tints: () => ({ accent: 0xd9483b }) },
  town_gate: { build: L.townGate, tints: () => ({ accent: 0xd9483b, secondary: 0x74492c }), made: HOUSE },
  ruin: { build: L.ruin, variants: 3 },

  monument: { build: S.monument },
  string_lights: { build: S.stringLights },
  square_lights: { build: S.squareLights },
  side_fountain: { build: S.sideFountain },
  candelabra: { build: S.candelabra },
  statue_column: { build: S.statueColumn, variants: 2 },
  parterre: { build: S.parterre, variants: 3 },
  gramophone_case: { build: G.gramophoneCase },
  gramophone_record: { build: G.gramophoneRecord },
  gramophone_horn: { build: G.gramophoneHorn },
  gramophone_shell: { build: G.gramophoneShell },
  gramophone_tower: { build: G.armTower },
  gramophone_arm: { build: G.toneArm },
  gramophone_rest: { build: G.armRest },
  gramophone_crank: { build: G.gramophoneCrank },
  gramophone_tiers: { build: G.tierBay, variants: 2 },
  gramophone_tiers_end: { build: G.tierEnd },
  gramophone_forecourt: { build: G.gramophoneForecourt, shadow: false },
  piano_steps: { build: G.pianoSteps },
  tuning_fork: { build: G.tuningFork },
  note_lamp: { build: G.noteLamp },

  armoury: { build: A.armoury, variants: 4 },
  weapon_rack: { build: A.weaponRack },
  weapon_pile: { build: A.weaponPile, variants: 4 },
  crate_epic: { build: A.supplyCrate(A.EPIC) },
  crate_legendary: { build: A.supplyCrate(A.LEGENDARY) },
  crate_empty: { build: A.emptyCrate },
  chute_epic: { build: A.crateChute(A.EPIC) },
  chute_legendary: { build: A.crateChute(A.LEGENDARY) },
  airship: { build: Air.airship, tints: () => ({ primary: 0xd9483b, secondary: 0x2f8f93, accent: 0xf2bd3e }) },
  mooring_mast: { build: Air.mooringMast },
  parachute: { build: Air.parachute, tints: (r) => ({ primary: r.pick([0xe8604c, 0x2f8f93, 0xf2bd3e, 0x7d5fb2, 0x4f9ad6, 0x5fae5b]) }) },
  balloons: { build: Air.balloons, tints: (r) => ({ primary: r.pick([0xe8604c, 0x4f9ad6, 0xf2bd3e, 0xf08bb0]) }) },
  beam_pad: { build: A.beamPad },
  light_beam: { build: A.lightBeam, shadow: false },
  deep_end_stand: { build: Deep.stand },
  deep_end_open: { build: Deep.open },
  deep_end_huts: { build: Deep.huts },
  deep_end_landing: { build: Deep.landing },
  deep_end_bare: { build: Deep.bare },
  deep_end_tower: { build: Deep.tower },
  deep_end_ramp: { build: Deep.ramp },
  deep_end_stairs: { build: Deep.stairs },
  deep_end_gateway: { build: Deep.gateway },
  deep_end_yard: { build: Deep.yard },
  judge_chair: { build: Deep.chair },
  colosseum_bay: { build: Col.bay, made: SANDSTONE },
  colosseum_ruin: { build: Col.ruinBay, variants: 3, made: SANDSTONE },
  colosseum_gate: { build: Col.gateBay, made: SANDSTONE },
  colossus: { build: Col.colossus, made: SANDSTONE },
  fire_bowl: { build: Col.fireBowl, made: SANDSTONE },
  arena_column: { build: Col.column, variants: 4, made: SANDSTONE },
  arena_urn: { build: Col.urn, variants: 2, made: { brown: TILE.clay } },
  giant_helmet: { build: Col.giantHelmet, made: PLAIN },
  beast_bones: { build: Col.bones },
  ice_spire: { build: Col.iceSpire, variants: 3 },
  ember_rock: { build: Col.emberRock, variants: 3 },
  volcano: { build: Col.volcano },
  lava_pool: { build: Col.lavaPool },
  laughing_head: { build: Roy.laughingHead },
  red_rock: { build: Roy.redRock, variants: 3, made: { brown: TILE.stone } },
  rock_arch: { build: Roy.rockArch, variants: 2, made: { brown: TILE.stone } },
  cactus: { build: Roy.cactus, variants: 3 },
  shipwreck: { build: Roy.shipwreck },
  crystal_spire: { build: Wild.crystalSpire, variants: 3 },
  sky_ray: { build: Wild.skyRay, tints: (r) => r.pick([{ primary: 0x3fa9c4, secondary: 0xf7cf4d, accent: 0xd9483b }, { primary: 0x7d6bd0, secondary: 0x8fe8ff, accent: 0xf0913a }, { primary: 0xe87f8f, secondary: 0xffe08a, accent: 0x2f8f93 }]) },
  ray_arch: { build: Wild.rayArch },
  ranger_hut: { build: Wild.rangerHut, variants: 2, tints: (r) => ({ primary: r.pick([0xf5e6c8, 0xf0c896, 0xd8e3c0]), secondary: r.pick([0x5ba04f, 0x3f9a7a, 0x8a5bc0]), accent: r.pick([0xd9483b, 0x3f77c4, 0xf0913a]) }) },
  orb_lamp: { build: Wild.orbLamp, variants: 4, shadow: false },
  giant_mushroom: { build: Roy.giantMushroom, variants: 3 },
  mangrove: { build: Roy.mangrove, variants: 3, tints: (r) => ({ primary: r.pick([0x5f7d45, 0x6c8a4a, 0x4f7048]) }), made: TREE },
  snow_fir: { build: Roy.snowFir, variants: 3, made: TREE },
  burnt_tree: { build: Roy.burntTree, variants: 3 },
  fern: { build: Roy.fern, variants: 3, tints: (r) => ({ primary: r.pick([0x4f9a4c, 0x3f8a48, 0x65a950]) }), shadow: false, made: TREE },
  hollow_house: { build: Roy.hollowHouse, variants: 3 },
  war_camp: { build: Roy.warCamp, variants: 4, made: PLAIN },
  champion_statue: { build: A.championStatue },
  grandstand: { build: A.grandstand, tints: (r) => ({ primary: r.pick([0xd9483b, 0x3f77c4]), accent: r.pick([0xe8c66a, 0x2f8f93]) }) },
  catapult: { build: A.catapult },
  barricade: { build: A.barricade },

  tree_oak: { build: N.treeOak, variants: 3, tints: leafy, made: TREE },
  tree_pine: { build: N.treePine, variants: 3, tints: (r) => ({ primary: r.pick(pines) }), made: TREE },
  tree_street: { build: N.treeStreet, variants: 2, tints: leafy, made: TREE },
  tree_palm: { build: N.treePalm, variants: 3, tints: (r) => ({ primary: r.pick([0x6cab4f, 0x7cb557, 0x5b9d4e]) }), made: TREE },
  tree_dead: { build: N.treeDead, variants: 2, made: TREE },
  tree_tall_pine: { build: F.tallPine, variants: 3, tints: (r) => ({ primary: r.pick(pines) }), made: TREE },
  tree_birch: { build: F.birch, variants: 3, tints: (r) => ({ primary: r.pick([0x9ccb5a, 0xafd46a, 0x8dc05a]) }), made: TREE },
  tree_maple: { build: F.maple, variants: 3, tints: (r) => ({ primary: r.pick([0xe0562f, 0xee8a34, 0xd23f34, 0xf2a83c]) }), made: TREE },
  tree_yew: { build: F.yew, variants: 2, tints: (r) => ({ primary: r.pick([0x2f5f4a, 0x2a5a50, 0x3a6648]) }), made: TREE },
  tree_moonwood: { build: F.moonwood, variants: 2, made: TREE },
  tree_forest_oak: { build: F.forestOak, variants: 3, tints: leafy, made: TREE },
  tree_elder: { build: F.elder, tints: () => ({ primary: 0x5d9c4a }), made: TREE },
  stump_big: { build: F.bigStump },
  tree_willow: { build: Way.treeWillow, variants: 3, tints: (r) => ({ primary: r.pick([0x9dbb5c, 0x8db457, 0xa9c267]) }), made: TREE },
  tree_poplar: { build: Way.treePoplar, variants: 3, tints: (r) => ({ primary: r.pick([0x6f9f4a, 0x7fae52, 0x5f9147]) }), made: TREE },
  gorse: { build: Way.gorse, variants: 4, tints: (r) => ({ primary: r.pick([0x5c8a44, 0x6a9449, 0x4f7d42]) }), made: TREE },
  tall_grass: { build: Way.tallGrass, variants: 4, tints: (r) => ({ primary: r.pick([0xa6bd62, 0xbac06c, 0xcabf74, 0x9abb5e]) }), made: TREE, shadow: false },
  heather: { build: Way.heather, variants: 3, tints: (r) => ({ primary: r.pick([0xb06fb8, 0xc583c0, 0x9a62ad]) }), shadow: false, made: { other: TILE.leaf } },
  wildflowers: { build: Way.wildflowers, variants: 6, shadow: false },
  fallen_tree: { build: Way.fallenTree, variants: 3 },
  haystack: { build: Way.haystack, variants: 2 },
  milestone: { build: Way.milestone },
  hedgerow: { build: Way.hedgerow, variants: 5, tints: (r) => ({ primary: r.pick([0x5f9148, 0x6c9c4b, 0x568a4a]) }), made: TREE },
  stone_wall: { build: Way.stoneWall, variants: 4 },
  rail_fence: { build: Way.railFence, variants: 3 },
  field_gate: { build: Way.fieldGate },
  log_long: { build: F.longLog, variants: 4 },
  bush: { build: N.bushModel, variants: 4, tints: leafy, made: TREE },
  hedge: { build: Crow.hedge, variants: 3, tints: () => ({ primary: 0x6a9a4a }), made: TREE },
  pumpkin: { build: Crow.pumpkin, variants: 2 },
  cathedral_pier: { build: Cath.cathedralPier, variants: 3, made: SANDSTONE },
  cathedral_arch: { build: Cath.cathedralArch, variants: 3, made: SANDSTONE },
  cathedral_arch_broken: { build: Cath.cathedralArchBroken, variants: 2, made: SANDSTONE },
  cathedral_upper: { build: Cath.cathedralUpper, variants: 2, made: SANDSTONE },
  cathedral_upper_broken: { build: Cath.cathedralUpperBroken, variants: 2, made: SANDSTONE },
  cathedral_rubble: { build: Cath.cathedralRubble, variants: 3, made: SANDSTONE },
  cathedral_buttress: { build: Cath.cathedralButtress, variants: 2, made: SANDSTONE },
  cathedral_buttress_broken: { build: Cath.cathedralButtressBroken, variants: 2, made: SANDSTONE },
  cathedral_aisle: { build: Cath.cathedralAisle, variants: 3, made: SANDSTONE },
  cathedral_pews: { build: Cath.cathedralPews, variants: 2 },
  cathedral_front: { build: Cath.cathedralFront, made: SANDSTONE },
  cathedral_tower: { build: Cath.cathedralTower, made: SANDSTONE },
  cathedral_stump: { build: Cath.cathedralStump, made: SANDSTONE },
  cathedral_rose: { build: Cath.cathedralRose, made: SANDSTONE },
  cathedral_altar: { build: Cath.cathedralAltar, made: SANDSTONE },
  jack_lantern: { build: Cath.jackLantern, variants: 3, made: PLAIN },
  wheat: { build: Cath.wheat, variants: 3, shadow: false },
  rock: { build: N.rock, variants: 4 },
  boulder: { build: N.boulder, variants: 3 },
  ore_rock: { build: N.oreRock, variants: 4 },
  grass_tuft: { build: N.grassTuft, variants: 3, tints: leafy, made: TREE, shadow: false },
  flowers: { build: N.flowers, variants: 6, shadow: false },
  reeds: { build: N.reeds, variants: 2, shadow: false },
  log: { build: N.log },
  stump: { build: N.stump },
  log_pile: { build: N.logPile },
  shell: { build: N.shell, variants: 3, shadow: false },
  hay: { build: N.hay },

  market_stall: { build: P.marketStall, variants: 4, tints: painted },
  fountain: { build: P.fountain },
  training_dummy: { build: P.trainingDummy },
  platform: { build: P.platform, tints: () => ({ secondary: 0xb84a36 }) },
  pier: { build: P.pier },
  street_lamp: { build: P.streetLamp },
  bench: { build: P.benchModel },
  crate: { build: P.crate },
  barrel: { build: P.barrelModel },
  chest: { build: P.chest, tints: () => ({ accent: 0xf2bd3e }) },
  sign: { build: P.sign },
  fence: { build: P.fence, tints: () => ({ accent: 0xf5efe0 }) },
  mailbox: { build: P.mailbox, tints: painted },
  bin: { build: P.bin },
  planter: { build: P.planter, variants: 4 },
  bus_stop: { build: P.busStop, tints: () => ({ secondary: 0xf0913a }) },
  table: { build: P.table },
  parasol_table: { build: P.parasolTable, tints: painted },
  campfire: { build: P.campfire },
  anvil: { build: P.anvil },
  banner: { build: P.banner, tints: (r) => ({ accent: r.pick([0x2f8fb0, 0xd9693b, 0x8a5bb5]) }) },
  cheese_arch: { build: cheeseArch },
  sea_gate: { build: Sea.fortressGate, made: SANDSTONE },
  sea_turret: { build: Sea.turret, made: SANDSTONE },
  sea_tower: { build: Sea.keepTower, made: SANDSTONE },
  sea_engine: { build: Sea.engineTower, made: SANDSTONE },
  sea_wall: { build: Sea.seaWall, made: SANDSTONE },
  sea_keep: { build: Sea.keepWall, made: SANDSTONE },
  sea_stand: { build: Sea.seaStand, variants: 2 },
  duck_boat: { build: Sea.duckBoat },
  cheese_keep: { build: Mountain.cheeseKeep },
  cheese_tower: { build: Mountain.cheeseTower, variants: 4 },
  cheese_wall: { build: Mountain.cheeseWall },
  cheese_gate: { build: Mountain.cheeseGate },
  cheese_span: { build: Mountain.cheeseSpan },
  cheese_stand: { build: Mountain.cheeseStand },
  cheese_benches: { build: Mountain.cheeseBenches },
  cheese_lamp: { build: Mountain.cheeseLamp },
  cheese_station: { build: Mountain.cheeseStation },
  cheese_cabin: { build: Mountain.cheeseCabin, tints: (r) => ({ primary: r.pick(Mountain.CABIN_WAX) }) },
  cheese_mast: { build: Mountain.cheeseMast },
  cheese_mouse: { build: Mountain.cheeseMouse, made: PLAIN },
  mousetrap: { build: Mountain.cheeseTrap },
  gk_stove: { build: Gk.stove },
  gk_grill: { build: Gk.grill },
  gk_fryer: { build: Gk.fryer },
  gk_board: { build: Gk.board },
  gk_sink: { build: Gk.sink },
  gk_bakery: { build: Gk.bakery },
  gk_crates: { build: Gk.crates },
  gk_fridge: { build: Gk.fridge },
  gk_ovens: { build: Gk.ovens },
  gk_shelf: { build: Gk.shelf },
  gk_floor: { build: Gk.floor, shadow: false, made: PLAIN },
  gk_stage: { build: Gk.stage },
  gk_bay: { build: Gk.bay, made: PLAIN },
  gk_low: { build: Gk.low, made: PLAIN },
  gk_end: { build: Gk.end },
  gk_gate: { build: Gk.gate, made: PLAIN },
  gk_washer: { build: Gk.washer },
  gk_handle: { build: Gk.handle },
  gk_utensil: { build: Gk.utensil, variants: 4 },
  gk_shaker: { build: Gk.shaker, variants: 2 },
  mousetrap_bar: { build: Mountain.trapBar },
  hurdle: { build: hurdle },
  stadium_bay: { build: Stadium.stadiumBay },
  stadium_stairs: { build: Stadium.stadiumStairs, shadow: false },
  stadium_end: { build: Stadium.stadiumEnd },
  stadium_west: { build: Stadium.stadiumWest },
  stadium_west_stairs: { build: Stadium.stadiumWestStairs, shadow: false },
  stadium_west_end: { build: Stadium.stadiumWestEnd },
  stadium_gate: { build: Stadium.stadiumGate },
  finish_arch: { build: Stadium.finishArch },
  flame_tower: { build: Stadium.flameTower },
  ring_bay: { build: ringBay },
  bull_gate: { build: bullGate, made: PLAIN },
  bunting: { build: P.bunting },
  well: { build: P.well, tints: homely, made: HOUSE },
  news_board: { build: P.newsBoard, tints: homely, made: HOUSE },

  yard_ground: { build: Y.yardGround, shadow: false },
  scrap_heap: { build: Y.scrapHeap },
  paint_can: { build: Splat.paintCan },
  splat_bus: { build: Splat.splatBus, variants: 2, tints: (r) => ({ primary: r.pick([0xf0b63a, 0xe9e2cf]) }) },
  paint_silo: { build: Splat.paintSilo, variants: 2, tints: poured },
  paint_vat: { build: Splat.paintVat, variants: 2, tints: poured },
  forklift: { build: Splat.forklift, variants: 2 },
  big_pipe: { build: Splat.bigPipe, variants: 2, tints: poured, made: { brown: TILE.clay } },
  brick_corner: { build: Splat.brickCorner, variants: 3 },
  drum_stack: { build: Splat.drumStack, variants: 3, tints: poured },
  tin_pile: { build: Splat.tinPile, variants: 3 },
  conveyor: { build: Splat.conveyor, variants: 2 },
  fort: { build: Splat.fort, variants: 3 },
  works_walk: { build: Works.worksWalk, variants: 4, tints: poured },
  works_hall: { build: Works.worksHall, variants: 3 },
  works_gate: { build: Works.worksGate },
  works_tin: { build: Works.worksTin },
  works_chimney: { build: Works.worksChimney, tints: poured },
  works_tower: { build: Works.worksTower },
  works_tins: { build: Works.worksTins },
  works_tank: { build: Works.worksTank, variants: 2, tints: poured },
  works_lid: { build: Works.worksLid },
  works_brush: { build: Works.worksBrush },
  splat_net: { build: Works.splatNet, variants: 5, shadow: false },
  paint_splat: { build: Splat.paintSplat, variants: 4, tints: (r) => ({ primary: r.pick(Splat.DRIED) }), shadow: false },
  titan_orange: { build: Titans.titanOrange },
  titan_blue: { build: Titans.titanBlue },
  titan_rope: { build: Titans.titanRope },
  pit_stand_high: { build: Titans.standHigh, variants: 2, made: SANDSTONE },
  pit_stand_high_bend: { build: Titans.standHighBend, made: SANDSTONE },
  pit_stand_low: { build: Titans.standLow, variants: 2, made: SANDSTONE },
  pit_stand_low_bend: { build: Titans.standLowBend, made: SANDSTONE },
  pit_crag: { build: Titans.crag, variants: 4 },
  pit_brazier: { build: Titans.brazier },
  tyre_stack: { build: Y.tyreStack, variants: 3 },
  wrecked_car: { build: Y.wreckedCar, variants: 2, tints: (r) => ({ primary: r.pick([0x5f8f96, 0xc48a3f, 0x8a9c6b]) }) },
  scrap_fence: { build: Y.scrapFence, variants: 4 },
  yard_gate: { build: Y.yardGate },
  dog_house: { build: Y.dogHouse },

  harbour_quay: { build: Q.quay },
  jetty: { build: Q.jetty },
  slipway: { build: Q.slipway },
  timber_stack: { build: Q.timberStack },
  harbour_crane: { build: Q.harbourCrane },
  harbour_office: { build: Q.harbourOffice, tints: () => ({ primary: 0xf3ead6, secondary: 0x3f6f73 }) },
  quay: { build: Trade.quay },
  trade_shed: { build: Trade.tradeShed, tints: (r) => ({ primary: r.pick([0xe9d9b4, 0xcfe0dc, 0xe8cdb0]), secondary: r.pick([0x3f6f8a, 0xb84a36, 0x5a7d4a]), accent: r.pick([0xd9693b, 0x2f8fb0]) }) },
  pack_table: { build: Trade.packTable },

  bus: { build: V.bus, tints: () => ({ primary: 0xf0b63a }) },
  express_car: { build: V.expressCar, tints: (r) => ({ primary: r.pick([0xd9483b, 0x2f8f93, 0xf0913a]), secondary: 0xf2bd3e }) },
  car: { build: V.car, variants: 3, tints: painted },
  tram: { build: V.tram, tints: () => ({ primary: 0x2f8f93, accent: 0xf2bd3e }) },
  train_engine: { build: V.trainEngine, tints: () => ({ primary: 0xc8452f }) },
  train_carriage: { build: V.trainCarriage, tints: () => ({ primary: 0xc8452f, secondary: 0x3f5f73 }) },
  train_open_carriage: { build: V.trainOpenCarriage, tints: () => ({ primary: 0x3f5f73 }) },
  train_wagon: { build: V.trainWagon, variants: 2, tints: (r) => ({ primary: r.pick([0x7a5238, 0x4c6b5a, 0x8d4a3a]) }) },
  rowboat: { build: V.rowboat, tints: painted },
  fishing_boat: { build: V.fishingBoat, tints: (r) => ({ ...painted(r), secondary: r.pick([0x2c4470, 0xb84a36, 0x2f8f93]) }) },
  ferry: { build: V.ferry, tints: () => ({ primary: 0x2c4470, secondary: 0xc8452f }) },
  handcart: { build: V.handcart },
  library: { build: T.library, tints: () => ({ primary: 0xf0e2c2, secondary: 0x3f7f86, accent: 0xfaf5e8 }) },
  bridge_span: { build: T.bridgeSpan },
  bay_deck: { build: Tri.bayDeck },
  bay_stand: { build: Tri.bayStand },
  bay_ramp: { build: Tri.bayRamp },
  bay_whale: { build: Tri.whale },
  whale_tail: { build: Tri.whaleTail },
  bay_arch: { build: Tri.bayArch },
  bike_arch: { build: Tri.bikeArch },
  bike_rack: { build: Tri.bikeRack },
  bicycle: { build: Tri.bicycle, tints: (r) => ({ primary: r.pick([0xd9483b, 0x3f77c4, 0x4fa35a, 0xf0913a, 0x2f8f93, 0x7d55b8, 0xf7cf4d, 0xee8fa9, 0xf2ede0]) }) },
  kicker: { build: Tri.kicker },
  penny_farthing: { build: Tri.pennyFarthing },
  bike_sign: { build: Tri.bikeSign },
  bridge_ramp: { build: T.bridgeRamp },
  gladiator_piece: { build: Br.gladiatorPiece, variants: BRIDGES.gladiator.pieces, made: MASONRY },
  gladiator_gate: { build: Br.gladiatorGate, made: MASONRY },
  sky_tower_base: { build: T.skyTowerBase, tints: urban, made: HOUSE },
  sky_tower_floor: { build: T.skyTowerFloor, variants: 3, tints: homely, made: HOUSE },
  sky_tower_top: { build: T.skyTowerTop },
  scaffold: { build: T.scaffold },
  trestle: { build: T.trestle },
  stone_blocks: { build: T.stoneBlocks },
  plaque: { build: T.plaque },

  pier_deck: { build: W.pierDeck },
  park_gate: { build: W.parkGate },
  coaster_track: { build: W.coasterTrack },
  coaster_car: { build: W.coasterCar },
  coaster_front: { build: W.coasterFront },
  coaster_station: { build: W.coasterStation },
  ferris_wheel: { build: W.ferrisWheel },
  ferris_stand: { build: W.ferrisStand },
  ferris_cabin: { build: W.ferrisCabin, tints: (r) => ({ primary: r.pick([0xd9483b, 0x3f77c4, 0x4fa35a, 0xf0913a, 0x2f8f93, 0x7d55b8, 0xf7cf4d, 0xee8fa9]) }) },
  carousel_base: { build: W.carouselBase },
  carousel_top: { build: W.carouselTop },
  carousel_horse: { build: W.carouselHorse, tints: (r) => ({ primary: r.pick([0xf7f4ea, 0xf7f4ea, 0x8a5a3c, 0x3f3a44, 0xe9b5c0, 0xa9cdd2, 0xd9b27c]), secondary: r.pick([0xf2bd3e, 0xff7a59, 0x2f8f93, 0x7d55b8, 0x5a3b2a]) }) },
  prize_stall: { build: W.prizeStall },
  popcorn_cart: { build: W.popcornCart },

  crown_spire: { build: Ice.iceSpire, variants: 3 },
  ice_shards: { build: Ice.iceShards, variants: 3 },
  ice_palace: { build: Ice.icePalace },
  frozen_falls: { build: Ice.frozenFalls },
  ice_gate: { build: Ice.iceGate },
  ice_lamp: { build: Ice.iceLamp },
  ice_steps: { build: Ice.iceSteps },
  ice_terrace: { build: Ice.iceTerrace },
  ice_stand: { build: Ice.iceStand, variants: 4 },
  ice_stand_end: { build: Ice.iceStandEnd },
  ice_statue: { build: Ice.iceStatue, variants: 3 },
  igloo: { build: Ice.igloo },
  blanket_hut: { build: Ice.blanketHut },
  snowman: { build: Ice.snowman, variants: 3 },
  cable_station: { build: Ice.cableStation },
  cable_cabin: { build: Ice.cableCabin, tints: (r) => ({ primary: r.pick(Ice.CABIN_COLORS) }) },
  cable_mast: { build: Ice.cableMast },
};
