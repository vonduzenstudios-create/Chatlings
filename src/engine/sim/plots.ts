import type { PlaceId, Vec3 } from '../../shared';
import { HALF, inWorld } from '../games/gauntlet/course';
import { DECK } from '../fair/rides';
import { GATEHOUSE, inRing, RING } from '../games/bulls/ring';
import { QUAY, SLIP } from '../sea/charts';
import { STATION } from '../coach/roads';
import { CROW_FIELD } from './crowField';
import { DECK as BAY_DECK, WAY_IN } from '../games/triathlon/course';
import { PARK } from '../games/paintball/field';
import { ISLE } from './isle';
import { MOUNTAIN_Y } from './rail';

const GATE = inRing(-GATEHOUSE.to - 1.6, 0);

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
}

export const PLOTS = {
  forest: { place: 'forest', x: -20, z: -110, w: 70, d: 60, y: 0, gate: { x: -20, z: -80 } },
  mine: { place: 'mine', x: 80, z: -186, w: 34, d: 22, y: MOUNTAIN_Y, gate: { x: 80, z: -175 } },
  kitchen: { place: 'kitchen', x: 62, z: 13, w: 22, d: 18, y: 0, gate: { x: 62, z: 22 } },
  meadow: { place: 'meadow', x: 64, z: -110, w: 46, d: 36, y: 0, gate: { x: 50, z: -92 } },
  clinic: { place: 'clinic', x: -34, z: 13.5, w: 12, d: 16, y: 0, gate: { x: -28, z: 13.5 } },
  scrapyard: { place: 'scrapyard', x: -100, z: 14, w: 30, d: 26, y: 0, gate: { x: -85, z: 14 } },
  harbour: { place: 'harbour', x: 118, z: (QUAY.z0 + QUAY.z1) / 2, w: QUAY.x1 - QUAY.x0, d: QUAY.z1 - QUAY.z0, y: QUAY.y, gate: { x: 118, z: 48.3 }, raised: true },
  shipyard: { place: 'shipyard', x: SLIP.x, z: 54.5, w: 38, d: 14, y: -0.3, gate: { x: SLIP.x, z: 47.6 }, raised: true },
  /** The trade post is a quay at the water's edge. */
  depot: { place: 'depot', x: 77, z: 53.2, w: 22, d: 11, y: 0, gate: { x: 77, z: 47.7 }, raised: true },
  // Far-off lands, at either end of the coast road.
  saltmere: { place: 'saltmere', x: -262, z: 27, w: 44, d: 28, y: 0, gate: { x: -240, z: 35 } },
  barleywick: { place: 'barleywick', x: 262, z: 27, w: 44, d: 28, y: 0, gate: { x: 240, z: 35 } },
  // The paintball field in the hills behind Saltmere. The bus stops in front of its gate.
  splatter: { place: 'splatter', x: PARK.x, z: PARK.z, w: 128, d: 128, y: 0, gate: { x: PARK.x, z: PARK.z + 64 } },
  forge: { place: 'forge', x: -102, z: -16, w: 26, d: 20, y: 0, gate: { x: -89, z: -9 } },
  /** The field of the scarecrow, off the coast road in the west, with some level ground round it. */
  crowfield: {
    place: 'crowfield', x: CROW_FIELD.x, z: CROW_FIELD.z + (CROW_FIELD.back + 2 - CROW_FIELD.length - CROW_FIELD.behind) / 2, w: (CROW_FIELD.half + CROW_FIELD.beside) * 2, d: CROW_FIELD.length + CROW_FIELD.behind + CROW_FIELD.back + 2, y: 0,
    gate: { x: CROW_FIELD.x, z: 36 },
  },
  // What the town builds together. What stands on these, and when, is in sites.ts.
  guesthouse: { place: 'guesthouse', x: -75.5, z: 26.4, w: 17, d: 12.2, y: 0, gate: { x: -72.5, z: 19.6 } },
  bridge: { place: 'bridge', x: -108, z: 48.4, w: 14, d: 5.6, y: -0.3, gate: { x: -108, z: 46.8 } },
  island: { place: 'island', x: ISLE.x, z: ISLE.z, w: 7, d: 7, y: ISLE.top, gate: { x: ISLE.x, z: ISLE.z - 8.6 } },
  watchtower: { place: 'watchtower', x: 91.3, z: 24.2, w: 8.6, d: 12.2, y: -0.1, gate: { x: 88.4, z: 19.2 } },
  library: { place: 'library', x: 45.5, z: -8.1, w: 17, d: 6, y: 0, gate: { x: 45.5, z: -4.4 } },
  skytower: { place: 'skytower', x: -92, z: -66, w: 22, d: 22, y: 0, gate: { x: -81, z: -64 } },
  /** The amusement park, on a boardwalk over the sea. The rollercoaster goes out further than this. */
  park: { place: 'park', x: (DECK.x0 + DECK.x1) / 2, z: (DECK.z0 + DECK.z1) / 2, w: DECK.x1 - DECK.x0, d: DECK.z1 - DECK.z0, y: DECK.y, gate: { x: 240, z: 49.6 }, raised: true },
  // Events. The lane where the buses stand, and the green north of Barleywick where musical chairs is played.
  busstation: { place: 'busstation', x: (STATION.x + STATION.end) / 2, z: STATION.z, w: STATION.end - STATION.x + 4, d: 3.2, y: 0, gate: { x: (STATION.x + STATION.end) / 2, z: 29.6 } },
  green: { place: 'green', x: 292, z: -40, w: 80, d: 76, y: 0, gate: { x: 277, z: 4.6 } },
  /** The obstacle course. Only its first float is here, on the beach. The rest is in the sea. */
  gauntlet: { place: 'gauntlet', x: inWorld(0, 0).x, z: inWorld(-12.5, 0).z, w: HALF * 2, d: 25, y: 0.3, gate: { x: inWorld(0, 0).x, z: 46.8 }, raised: true },
  /** The mud pit and the grass round it, where the tug of war is held. Wide enough for a thousand people. */
  pit: { place: 'pit', x: 195, z: 14.5, w: 86, d: 39, y: 0, gate: { x: 181, z: 34.6 } },
  /** The stands round the home straight of the running track. The land behind the curved one is levelled as well. */
  stadium: { place: 'track', x: 110, z: -26, w: 24, d: 80, y: 0, gate: { x: 97.6, z: 5.2 } },
  bullring: { place: 'bullring', x: RING.x, z: RING.z, w: 44, d: 44, y: 0, gate: GATE },
  // The triathlon: the deck over the water where it starts, and the yard beside the coast road with the jump.
  whalebay: { place: 'whalebay', x: (BAY_DECK.x0 + BAY_DECK.x1) / 2, z: (BAY_DECK.z0 + BAY_DECK.z1) / 2, w: BAY_DECK.x1 - BAY_DECK.x0, d: BAY_DECK.z1 - BAY_DECK.z0, y: BAY_DECK.y, gate: { x: WAY_IN.x, z: BAY_DECK.z0 + 1 }, raised: true },
  bikeyard: { place: 'bikeyard', x: -143, z: 21, w: 22, d: 30, y: 0, gate: { x: -145, z: 37 } },
} as const satisfies Record<string, Plot>;

/** Is this on the deck of the trade post? People step onto it from the sand in the north. */
export const onQuay = (x: number, z: number, margin = 0) => isOn(PLOTS.depot, x, z, margin);

/** Where miners sleep, beside the mine. */
export const BOARDING_HOUSE: Vec3 = { x: 50, y: MOUNTAIN_Y, z: -181 };

export const isOn = (p: Plot, x: number, z: number, margin = 0) => Math.abs(x - p.x) < p.w / 2 + margin && Math.abs(z - p.z) < p.d / 2 + margin;
export const onPlot = (x: number, z: number, margin = 0) => Object.values(PLOTS).some((p) => isOn(p, x, z, margin));

const ALL = Object.values(PLOTS);
/** The plot that somebody is on, if any. */
export const plotAt = (x: number, z: number): Plot | undefined => ALL.find((p) => isOn(p, x, z));
