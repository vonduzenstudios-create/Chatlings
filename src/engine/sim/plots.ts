import type { PlaceId, Vec3 } from '../../shared';
import { HALF, inWorld } from '../games/gauntlet/course';
import { DECK } from '../fair/rides';
import { sheet } from './atlas';
import { GATEHOUSE, inRing, RING } from '../games/bulls/ring';
import { QUAY, SLIP } from '../sea/charts';
import { FEET, STATION } from '../coach/roads';
import { CROW_FIELD } from './crowField';
import { DECK as BAY_DECK, WAY_IN } from '../games/triathlon/course';
import { FORECOURT, POOL, STAIRS } from '../skate/pool';
import { CROWN, onWay } from './crown';
import { GROUNDS } from '../games/chairs/venue';
import { GATE as GATE_OF_KITCHEN, KITCHEN } from '../games/cookoff/kitchen';
import { PARK } from '../games/paintball/field';
import { ISLE } from './isle';
import { MOUNTAIN_Y } from './railMarks';
import { PIT } from './titansPit';

const GATE = inRing(-GATEHOUSE.to - 1.6, 0);

const MINE = sheet('mine'), HARBOUR = sheet('harbour'), DEPOT = sheet('depot'), SALT = sheet('saltmere'), BARLEY = sheet('barleywick'), PAINT = sheet('paintworks'), PIER = sheet('pier'), GREEN = sheet('gramophone'), CROWN_ON = sheet('crown'), CHEESE_ON = sheet('cheese');

/** Level, empty ground set aside for places. What stands on each is up to its file in places/. */
export interface Plot {
  place: PlaceId;
  /** The middle of it, and its size along x and z. */
  x: number; z: number; w: number; d: number;
  /** Height of the ground people walk on. */
  y: number;
  /** Where the way in meets its edge. */
  gate: { x: number; z: number };
  /** It stands on posts, above whatever is under it. */
  raised?: true;
  /** Only this much round the middle of it is level, along x and z. The rest goes up the hills. */
  floor?: { w: number; d: number };
}

export const PLOTS = {
  forest: { place: 'forest', x: -20, z: -164, w: 70, d: 60, y: 0, gate: { x: -20, z: -134 } },
  mine: { place: 'mine', x: MINE.x(80), z: MINE.z(-186), w: 34, d: 22, y: MOUNTAIN_Y, gate: { x: MINE.x(80), z: MINE.z(-175) } },
  kitchen: { place: 'kitchen', x: 67, z: 13, w: 22, d: 18, y: 0, gate: { x: 67, z: 22 } },
  /** Where the sky rays leave. */
  roost: { place: 'roost', x: 64, z: -164, w: 46, d: 36, y: 0, gate: { x: 50, z: -146 } },
  clinic: { place: 'clinic', x: -60.6, z: -4.5, w: 12, d: 16, y: 0, gate: { x: -54.6, z: -4.5 } },
  scrapyard: { place: 'scrapyard', x: -100, z: 14, w: 30, d: 26, y: 0, gate: { x: -85, z: 14 } },
  harbour: { place: 'harbour', x: HARBOUR.x(118), z: (QUAY.z0 + QUAY.z1) / 2, w: QUAY.x1 - QUAY.x0, d: QUAY.z1 - QUAY.z0, y: QUAY.y, gate: { x: HARBOUR.x(118), z: HARBOUR.z(48.3) }, raised: true },
  shipyard: { place: 'shipyard', x: SLIP.x, z: HARBOUR.z(54.5), w: 38, d: 14, y: -0.3, gate: { x: SLIP.x, z: HARBOUR.z(47.6) }, raised: true },
  /** The trade post is a quay at the water's edge. */
  depot: { place: 'depot', x: DEPOT.x(77), z: 53.2, w: 22, d: 11, y: 0, gate: { x: DEPOT.x(77), z: 47.7 }, raised: true },
  // Far-off lands, on the roads to the west and the east.
  saltmere: { place: 'saltmere', x: SALT.x(-262), z: SALT.z(27), w: 44, d: 28, y: 0, gate: { x: SALT.x(-240), z: SALT.z(35) } },
  barleywick: { place: 'barleywick', x: BARLEY.x(262), z: BARLEY.z(27), w: 44, d: 28, y: 0, gate: { x: BARLEY.x(240), z: BARLEY.z(35) } },
  // The paintball field in the hills far to the west, and the ruined factory round it, most of which is in the north. The bus stops in front of its gate.
  splatter: { place: 'splatter', x: PAINT.x(-302), z: PAINT.z(-88), w: 144, d: 184, y: 0, gate: { x: PARK.x, z: PARK.z + 64 } },
  forge: { place: 'forge', x: -102, z: -16, w: 26, d: 20, y: 0, gate: { x: -89, z: -9 } },
  /** The Harvest Cathedral with the scarecrow in it, in the hills on the way to Saltmere, with some level ground round it. */
  crowfield: {
    place: 'crowfield', x: CROW_FIELD.x, z: CROW_FIELD.z + (CROW_FIELD.front - CROW_FIELD.length - CROW_FIELD.behind) / 2, w: (CROW_FIELD.half + CROW_FIELD.beside) * 2, d: CROW_FIELD.length + CROW_FIELD.behind + CROW_FIELD.front, y: 0,
    gate: { x: CROW_FIELD.x, z: sheet('cathedral').z(36) },
  },
  // What the town builds together. What stands on these, and when, is in sites.ts.
  guesthouse: { place: 'guesthouse', x: -75.5, z: 26.4, w: 17, d: 12.2, y: 0, gate: { x: -72.5, z: 19.6 } },
  bridge: { place: 'bridge', x: -108, z: 48.4, w: 14, d: 5.6, y: -0.3, gate: { x: -108, z: 46.8 } },
  island: { place: 'island', x: ISLE.x, z: ISLE.z, w: 7, d: 7, y: ISLE.top, gate: { x: ISLE.x, z: ISLE.z - 8.6 } },
  watchtower: { place: 'watchtower', x: 91.3, z: 24.2, w: 8.6, d: 12.2, y: -0.1, gate: { x: 88.4, z: 19.2 } },
  library: { place: 'library', x: -57.9, z: 11.8, w: 6.6, d: 16.4, y: 0, gate: { x: -53.6, z: 11.8 } },
  skytower: { place: 'skytower', x: -92, z: -66, w: 22, d: 22, y: 0, gate: { x: -81, z: -64 } },
  /** The amusement park, on a boardwalk over the sea. The rollercoaster goes out further than this. */
  park: { place: 'park', x: (DECK.x0 + DECK.x1) / 2, z: (DECK.z0 + DECK.z1) / 2, w: DECK.x1 - DECK.x0, d: DECK.z1 - DECK.z0, y: DECK.y, gate: { x: PIER.x(240), z: PIER.z(49.6) }, raised: true },
  // Events. The platform of the express, and the green north of Barleywick with the Grand Gramophone.
  busstation: { place: 'busstation', x: (STATION.x + STATION.end) / 2, z: 30.8, w: STATION.end - STATION.x + 4, d: 5.6, y: 0, gate: FEET.west },
  /** Where the cable car to the Frozen Crown leaves, at the foot of its mountain, and the crown itself. */
  cablecar: { place: 'cablecar', x: CROWN_ON.x(114.6), z: CROWN_ON.z(-77.4), w: 22, d: 22, y: 11, gate: { x: CROWN_ON.x(108.6), z: CROWN_ON.z(-70.4) } },
  crown: { place: 'crown', x: CROWN.x, z: CROWN.z, w: CROWN.rim * 2, d: CROWN.rim * 2, y: CROWN.y, gate: onWay(94, 0), raised: true },
  /** Where the other one leaves, to the castle on Cheese Mountain. */
  cheeselift: { place: 'cheeselift', x: CHEESE_ON.x(27.4), z: CHEESE_ON.z(-106.4), w: 21, d: 22, y: 7, gate: { x: CHEESE_ON.x(24.4), z: CHEESE_ON.z(-97) } },
  green: { place: 'green', ...GROUNDS, y: 0, gate: { x: GREEN.x(280), z: GREEN.z(4.6) } },
  /** The obstacle course. Only its first float is here, on the beach. The rest is in the sea. */
  gauntlet: { place: 'gauntlet', x: inWorld(0, 0).x, z: inWorld(-12.5, 0).z, w: HALF * 2, d: 25, y: 0.3, gate: { x: inWorld(0, 0).x, z: sheet('wallop').z(46.8) }, raised: true },
  /** The skatepark: a round pool out in the water, with its forecourt up to the road. How high people stand differs, see skate/pool.ts. */
  deepend: {
    place: 'deepend', x: POOL.x, z: (FORECOURT.z0 + POOL.z + POOL.wall) / 2, w: (POOL.wall + 1) * 2, d: POOL.z + POOL.wall - FORECOURT.z0, y: FORECOURT.y,
    gate: { x: POOL.x, z: STAIRS.foot - 1 }, raised: true,
  },
  /** The Titans' Pit, on a headland far in the east. No event is held there. The way in is between the legs of the titan in the south. */
  pit: { place: 'pit', x: PIT.x, z: PIT.z, w: 74, d: 136, y: 0, gate: { x: PIT.x, z: sheet('pit').z(35.4) }, floor: { w: 30, d: 130 } },
  /** The stands round the home straight of the running track. The land behind the curved one is levelled as well. */
  stadium: { place: 'track', x: 110, z: -26, w: 24, d: 80, y: 0, gate: { x: 97.6, z: 5.2 } },
  bullring: { place: 'bullring', x: RING.x, z: RING.z, w: 44, d: 44, y: 0, gate: GATE },
  // The triathlon: the deck over the water where it starts, and the yard at the edge of town with the jump.
  whalebay: { place: 'whalebay', x: (BAY_DECK.x0 + BAY_DECK.x1) / 2, z: (BAY_DECK.z0 + BAY_DECK.z1) / 2, w: BAY_DECK.x1 - BAY_DECK.x0, d: BAY_DECK.z1 - BAY_DECK.z0, y: BAY_DECK.y, gate: { x: WAY_IN.x, z: BAY_DECK.z0 + 1 }, raised: true },
  bikeyard: { place: 'bikeyard', x: -143, z: 21, w: 22, d: 30, y: 0, gate: { x: -145, z: 37 } },
  /** The Gorgon's Kitchen, a round stadium past the Paint Works, with a yard in front of it for the bus. */
  cookoff: { place: 'cookoff', x: KITCHEN.x, z: sheet('gorgon').z(-32), w: 116, d: 116, floor: { w: 76, d: 76 }, y: 0, gate: GATE_OF_KITCHEN },
  // More clinics, where people come back after an event: beside the windmill, past the forest, and on the beach by the stone bridge. See heal/clinics.ts.
  clinicWest: { place: 'clinic', x: -81.2, z: -48.5, w: 19.6, d: 13.4, y: 0, gate: { x: -75.5, z: -55.6 } },
  clinicNorth: { place: 'clinic', x: 27, z: -157.4, w: 15, d: 19.6, y: 0, gate: { x: 35.6, z: -151.5 } },
  clinicBeach: { place: 'clinic', x: 74.2, z: 60, w: 15, d: 19.6, y: 0, gate: { x: 73.6, z: 50.2 } },
  // The shrines, far out in the country and far from each other. See faith/shrines.ts.
  helixshrine: { place: 'helixshrine', x: 1040, z: -1324, w: 44, d: 44, y: 9.7, gate: { x: 1040, z: -1302 } },
  duckshrine: { place: 'duckshrine', x: -4590, z: 1380, w: 44, d: 44, y: 1.3, gate: { x: -4568, z: 1380 } },
  cheeseshrine: { place: 'cheeseshrine', x: 1720, z: 203, w: 44, d: 44, y: 1.3, gate: { x: 1720, z: 181 } },
} as const satisfies Record<string, Plot>;

/** Is this on the deck of the trade post? People step onto it from the sand in the north. */
export const onQuay = (x: number, z: number, margin = 0) => isOn(PLOTS.depot, x, z, margin);

/** Where miners sleep, beside the mine. */
export const BOARDING_HOUSE: Vec3 = { x: MINE.x(50), y: MOUNTAIN_Y, z: MINE.z(-181) };

export const isOn = (p: Plot, x: number, z: number, margin = 0) => Math.abs(x - p.x) < p.w / 2 + margin && Math.abs(z - p.z) < p.d / 2 + margin;
export const onPlot = (x: number, z: number, margin = 0) => Object.values(PLOTS).some((p) => isOn(p, x, z, margin));

const ALL = Object.values(PLOTS);
/** The plot that somebody is on, if any. */
export const plotAt = (x: number, z: number): Plot | undefined => ALL.find((p) => isOn(p, x, z));
