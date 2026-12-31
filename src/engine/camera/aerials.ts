import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import { ISLAND } from '../arena/island';
import { type BridgeId, BRIDGES, onBridge } from '../bridges/plan';
import { trainAt, TRAINS } from '../sim/transit';
import { besideTrain, city, sideOfTrain, type Rig, type Surroundings } from './rigs';
import { TOWN, type Vistas } from './vistas';

/** Drone flights that show the world rather than one person. All stay well above the rooftops. */

const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
/** A point beside a bridge: this share of the way over it, metres to the left, and metres above the deck. */
const beside = (id: BridgeId, share: number, side: number, up: number): Vec3 => { const b = BRIDGES[id], p = onBridge(b, b.length * share, side); return V(p.x, p.y + up, p.z); };

interface Flight {
  kind: string;
  seconds: number;
  fov: number;
  /** Points to fly through, and points to look at on the way. */
  eye: Vec3[];
  at: Vec3[];
}

export const FLIGHTS: Flight[] = [
  // In from the sea, over the pier and the railway, to the monument with the town hall behind it.
  { kind: 'aerial-arrival', seconds: 13, fov: 46, eye: [V(34, 12, 128), V(27, 15, 96), V(10, 19, 62), V(3, 24, 38)], at: [V(22, 5, 40), V(12, 5, 20), V(2, 6, 6), V(0, 5, -4)] },
  // Along the waterline, with the town going by behind the beach.
  { kind: 'aerial-coast', seconds: 13, fov: 44, eye: [V(-68, 13, 84), V(-30, 11, 80), V(8, 11, 82), V(40, 14, 92)], at: [V(-26, 2, 40), V(-2, 2, 34), V(22, 2, 36), V(26, 2, 36)] },
  // In over the harbour, past the golden shoe with the flame in it, and round over the roof of the stadium.
  { kind: 'aerial-stadium', seconds: 14, fov: 50, eye: [V(154, 30, 58), V(148, 40, 30), V(146, 42, -14), V(120, 42, -84)], at: [V(122, 26, 8), V(119, 24, 0), V(110, 8, -30), V(108, 3, -32)] },
  // Up the lane to the bull on its gate, over its horns, and back down on the ring.
  { kind: 'aerial-bullring', seconds: 13, fov: 50, eye: [V(-44, 16, -28), V(-47, 20, -56), V(-46, 32, -92), V(-62, 38, -128)], at: [V(-71, 15, -80), V(-72, 16, -82), V(-77, 7, -96), V(-79, 2, -102)] },
  // Low over the roofs from the end of town, and round the front of the square.
  { kind: 'aerial-roofs', seconds: 13, fov: 50, eye: [V(-74, 24, -8), V(-44, 20, 0), V(-14, 21, 22), V(20, 25, 28)], at: [V(-36, 3, -6), V(-4, 5, 0), V(0, 6, 4), V(4, 4, -2)] },
  // Out of the hills behind the town, until the sea comes into view.
  { kind: 'aerial-hills', seconds: 14, fov: 48, eye: [V(-34, 18, -112), V(-26, 22, -84), V(-14, 29, -58), V(2, 36, -36)], at: [V(-10, 8, -50), V(0, 6, -10), V(2, 4, 12), V(8, 0, 34)] },
  // Straight up from the square, until the whole town fits.
  { kind: 'aerial-rise', seconds: 12, fov: 46, eye: [V(7, 12, 32), V(13, 26, 46), V(18, 42, 62), V(22, 58, 80)], at: [V(0, 7, 8), V(0, 3, 8), V(1, 0, 6), V(2, 0, 2)] },
  // A wide turn round the far side, over the houses at the edge of town.
  { kind: 'aerial-round', seconds: 14, fov: 44, eye: [V(88, 34, 34), V(84, 30, -8), V(62, 30, -48), V(22, 34, -76)], at: [V(22, 0, 8), V(14, 2, 4), V(6, 3, 2), V(0, 3, 4)] },
  // From the last houses over the sawmill and the tree tops, until the mountains stand behind the giant tree.
  { kind: 'aerial-forest', seconds: 14, fov: 48, eye: [V(2, 22, -40), V(-8, 19, -62), V(-16, 25, -84), V(-14, 38, -104)], at: [V(-18, 2, -84), V(-19, 3, -104), V(-18, 8, -128), V(20, 26, -178)] },
  // Out along the coast road, over whoever carries their pack, to the village in the west.
  { kind: 'aerial-coast-road', seconds: 14, fov: 46, eye: [V(-126, 16, 62), V(-146, 24, 60), V(-190, 29, 56), V(-232, 23, 50)], at: [V(-164, 1, 38), V(-198, 1, 34), V(-236, 2, 28), V(-262, 2, 25)] },
  // Round the Sea Fortress, from behind the octopus to the gate, with the coast behind it.
  { kind: 'aerial-fortress', seconds: 14, fov: 50, eye: [V(-108, 30, 186), V(-104, 24, 150), V(-112, 26, 104), V(-140, 34, 50)], at: [V(-186, 20, 182), V(-186, 17, 166), V(-186, 12, 146), V(-186, 11, 142)] },
  // Round the towers of the Harvest Cathedral, in through its front and up to the round window.
  { kind: 'aerial-cathedral', seconds: 14, fov: 54, eye: [V(-112, 36, 38), V(-150, 32, 44), V(-187, 22, 40), V(-195, 13, 14), V(-199, 13, -14)], at: [V(-188, 16, -22), V(-194, 16, -30), V(-196, 16, -50), V(-196, 17, -66), V(-196, 20, -74)] },
  // In from the open sea past the shipyard, over the masts in the harbour.
  { kind: 'aerial-harbour', seconds: 13, fov: 46, eye: [V(204, 15, 122), V(176, 13, 108), V(146, 16, 104), V(104, 26, 100)], at: [V(158, 3, 60), V(142, 4, 62), V(122, 3, 62), V(106, 2, 54)] },
  // Round the pier with the rides on it, from the open sea.
  { kind: 'aerial-pier', seconds: 14, fov: 46, eye: [V(338, 24, 122), V(306, 19, 134), V(262, 16, 132), V(214, 24, 122)], at: [V(294, 11, 86), V(284, 9, 82), V(264, 9, 76), V(250, 8, 70)] },
  // Along the shore to the Grand Gramophone, and over its seats until the record lies below.
  { kind: 'aerial-gramophone', seconds: 14, fov: 48, eye: [V(386, 38, 38), V(360, 34, 24), V(330, 32, 19), V(292, 36, 14)], at: [V(300, 16, -60), V(296, 17, -62), V(294, 14, -64), V(294, 12, -66)] },
  // Along the cliffs in the north, past the rocks in the water, until the bay opens with Cheese Mountain behind it.
  { kind: 'aerial-great-bay', seconds: 16, fov: 54, eye: [V(-500, 46, -470), V(-430, 34, -370), V(-396, 32, -290), V(-344, 52, -262)], at: [V(-590, 24, -260), V(-520, 12, -110), V(-440, 14, -100), V(-330, 24, -110)] },
  // Round the head of the long arm in the north, over the water that it shelters.
  { kind: 'aerial-long-arm', seconds: 16, fov: 54, eye: [V(-600, 54, -700), V(-660, 40, -620), V(-740, 38, -570), V(-800, 64, -520)], at: [V(-790, 34, -780), V(-840, 34, -760), V(-920, 30, -680), V(-900, 30, -440)] },
  // Past the red cape in the far west, with So Long Canyon's table land above it.
  { kind: 'aerial-west-cape', seconds: 15, fov: 52, eye: [V(-1370, 40, 200), V(-1290, 34, 226), V(-1180, 40, 236), V(-1050, 66, 218)], at: [V(-1230, 16, 110), V(-1150, 18, 90), V(-1040, 24, 50), V(-900, 44, -40)] },
  // In from the open sea in the east, round the cape and up over the cliffs of the Frozen Crown.
  { kind: 'aerial-east-cape', seconds: 15, fov: 52, eye: [V(560, 26, 70), V(540, 28, -10), V(520, 38, -80), V(478, 66, -120)], at: [V(440, 12, 0), V(560, 18, -190), V(510, 30, -290), V(270, 48, -240)] },
  // Over the village in the west and the gate of the paint works, to the giant tin and its falls.
  { kind: 'aerial-paint-works', seconds: 14, fov: 50, eye: [V(-226, 27, 56), V(-262, 28, 36), V(-289, 31, 8), V(-304, 24, -26)], at: [V(-292, 4, -28), V(-299, 8, -60), V(-300, 14, -120), V(-300, 18, -150)] },
  // Over the bulls' field, with the town behind it.
  { kind: 'aerial-pasture', seconds: 12, fov: 46, eye: [V(-137, 13, -30), V(-138, 10.5, -39), V(-136, 10.5, -50), V(-131, 14, -61)], at: [V(-118, 1, -46), V(-116, 1, -47), V(-113, 1, -47), V(-100, 2, -40)] },
  // In from the harbour towards the two titans and the rope between them, and along the pit.
  { kind: 'aerial-titans', seconds: 14, fov: 48, eye: [V(128, 30, 66), V(146, 33, 34), V(153, 38, -4), V(152, 46, -46)], at: [V(188, 18, 0), V(190, 17, -26), V(191, 14, -36), V(194, 10, -30)] },
  // In from the sea, up the river of So Long Canyon, under the arch and out between the two noses of rock.
  { kind: 'aerial-canyon', seconds: 16, fov: 56, eye: [V(-752, 26, 152), V(-734, 24, 78), V(-744, 28, 10), V(-759, 34, -45), V(-760, 38, -84), V(-760, 58, -128), V(-762, 84, -176)], at: [V(-734, 28, 70), V(-744, 30, 10), V(-760, 38, -60), V(-760, 46, -110), V(-760, 48, -160), V(-778, 48, -240), V(-790, 44, -300)] },
  // High over both of its table lands, with the river far below.
  { kind: 'aerial-mesas', seconds: 14, fov: 50, eye: [V(-640, 118, 70), V(-668, 112, 6), V(-694, 102, -40), V(-728, 92, -74)], at: [V(-752, 50, -90), V(-758, 46, -110), V(-760, 42, -126), V(-766, 34, -156)] },
  // Up along Cheese Mountain, from the mousetrap past the arches and the fall of milk to the castle.
  { kind: 'aerial-cheese', seconds: 14, fov: 50, eye: [V(-206, 48, -124), V(-140, 52, -128), V(-76, 70, -142), V(-14, 90, -178)], at: [V(-150, 14, -200), V(-98, 32, -222), V(-32, 60, -245), V(46, 86, -257)] },
  // Between the giants on Arena Island, and over the gate into the colosseum.
  { kind: 'aerial-colosseum', seconds: 14, fov: 50, eye: [V(-104, 14, 222), V(-116, 40, 262), V(-92, 74, 318), V(-62, 70, 376)], at: [V(-40, 26, 320), V(-40, 32, 330), V(-40, 10, 420), V(-36, 0, 500)] },
  // Along the railway to the mine, high up, with the town far below at the end.
  { kind: 'aerial-mountains', seconds: 14, fov: 48, eye: [V(8, 52, -128), V(38, 50, -138), V(70, 52, -148), V(98, 58, -170)], at: [V(60, 26, -180), V(72, 26, -182), V(66, 22, -164), V(14, 0, -62)] },
  // Up beside the cable car, over the gate, and round the lake to the palace.
  { kind: 'aerial-crown', seconds: 15, fov: 50, eye: [V(120, 46, -66), V(150, 66, -112), V(173, 82, -149), V(209, 76, -196)], at: [V(172, 44, -150), V(196, 50, -180), V(232, 50, -226), V(262, 58, -266)] },
  // Beside the stone bridge from the town to Arena Island, low over the sea at first, then up over the gate to the Colosseum.
  { kind: 'aerial-gladiator-bridge', seconds: 16, fov: 52, eye: [beside('gladiator', -0.12, -46, 20), beside('gladiator', 0.2, -44, 3), beside('gladiator', 0.55, -36, 4), beside('gladiator', 0.95, -18, 24)], at: [beside('gladiator', 0.35, 0, 0), beside('gladiator', 0.6, 0, 1), beside('gladiator', 0.98, 0, 4), V(ISLAND.x, 24, ISLAND.z - 130)] },
  // Out from the hills over the first tower of the rope bridge, along it, and up over the Wilds.
  { kind: 'aerial-wobbly-bridge', seconds: 16, fov: 54, eye: [beside('wobbly', -0.22, 26, 24), beside('wobbly', 0.12, 32, 13), beside('wobbly', 0.55, 30, 9), beside('wobbly', 0.98, 26, 28)], at: [beside('wobbly', 0.25, 0, 2), beside('wobbly', 0.5, 0, 2), beside('wobbly', 1, 0, 5), beside('wobbly', 1.6, 0, 6)] },
];

/** `back` flies it the other way round. */
export function fly(f: Flight, back = false): Rig {
  const curve = (points: Vec3[]) => {
    const list = points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    return new THREE.CatmullRomCurve3(back ? list.reverse() : list, false, 'centripetal');
  };
  const eye = curve(f.eye), at = curve(f.at);
  return {
    move(t, _dt, out) {
      const k = Math.min(1, t / f.seconds);
      eye.getPointAt(k, out.eye);
      at.getPointAt(k, out.at);
      out.fov = f.fov;
    },
  };
}

/** Which flights still make sense backwards. */
const EITHER_WAY = new Set(['aerial-coast', 'aerial-round']);

/** Looking almost straight down on the streets, turning slowly. */
function birdsEye(random: () => number): Rig {
  const x = -18 + random() * 36, z = -14 + random() * 26, start = random() * 6.28, turn = random() < 0.5 ? -0.035 : 0.035;
  return {
    move(t, _dt, out) {
      const a = start + turn * t;
      out.eye.set(x + Math.sin(a) * 14, 52 - t * 0.9, z + Math.cos(a) * 14);
      out.at.set(x, 0, z);
      out.fov = 46;
    },
  };
}

const TRAIN_FLIGHT = 9;

/** A train that rolls, and won't stop for as long as a flight beside it lasts. */
export function rollingTrain(time: number, seconds = TRAIN_FLIGHT): number | null {
  for (let i = 0; i < TRAINS; i++) {
    const t = trainAt(time, i);
    if (!t.at && t.speed > 4 && t.left > seconds + 3) return i;
  }
  return null;
}

export interface Aerial { kind: string; rig: Rig; seconds: number; place: string; /** What to remember it by, so that nothing comes round again too soon. */ seen: string }

/** How often it is a flight written out above. The others are vistas, which find every place in the world by themselves. */
const BY_HAND = 0.4;

/** Picks a flight, leaving out the ones seen lately. `view` is how far one can see in this weather. */
export function pickAerial(s: Surroundings, lately: string[], vistas: Vistas, view: number): Aerial {
  const { random } = s;
  const vista = random() < BY_HAND ? null : vistas.pick(s, lately, view);
  if (vista) return { kind: `aerial-${vista.kind}`, rig: vista.rig, seconds: vista.seconds, place: vista.sight.name, seen: vista.kind === 'world' ? 'world' : vista.sight.name };
  const train = rollingTrain(s.time());
  if (!lately.includes('aerial-train') && train !== null && random() < 0.4) {
    const look = { up: 0.45, fov: 46, seconds: TRAIN_FLIGHT }, from = sideOfTrain(s, train, look);
    if (from !== null) return { kind: 'aerial-train', seen: 'aerial-train', place: TOWN, seconds: TRAIN_FLIGHT, rig: besideTrain(s, train, { ...look, from }) };
  }
  const options: (() => Aerial)[] = [];
  const add = (kind: string, make: () => { rig: Rig; seconds: number }, place = TOWN) => { if (!lately.includes(kind)) options.push(() => ({ kind, place, seen: kind, ...make() })); };
  for (const f of FLIGHTS) add(f.kind, () => ({ rig: fly(f, EITHER_WAY.has(f.kind) && random() < 0.5), seconds: f.seconds }), vistas.nameAt(f.at[f.at.length - 1]));
  add('aerial-above', () => ({ rig: birdsEye(random), seconds: 11 }));
  // Drifting round the whole town, mostly from over the sea.
  add('aerial-town', () => ({
    rig: city((random() - 0.5) * 2.4, (random() < 0.5 ? -1 : 1) * (0.012 + random() * 0.012), 92 + random() * 40, 46 + random() * 34),
    seconds: 9 + random() * 3,
  }));
  return options[Math.floor(random() * options.length)]();
}
