import * as THREE from 'three';
import * as land from '../arena/royale/land';
import { biomeAt, type Biome, ICE_LAKE, PEAK, ROYALE, royaleShoreAt, VOLCANO } from '../arena/royale/land';
import { noise, smooth } from '../sim/land';
import { gridGround, type Ground } from './gridGround';
import { MADE } from './groundColors';

/** The ground of Last Laugh Island: the same squares that people walk on, each landscape in its own colours. */

const C = (hex: string) => new THREE.Color(hex);
const three = (a: string, b: string, c: string) => [C(a), C(b), C(c)];

interface Dress {
  /** The ground in three shades, and the cliffs in layers, which are told apart by height. */
  ground: THREE.Color[]; layers: THREE.Color[]; tops: THREE.Color[];
  /** How much of it is grass, and how well snow stays on it. */
  lie: readonly [number, number];
}

const RED = ['#b3502d', '#cc6d3f', '#a14327', '#d98760', '#bd5c33', '#8c3a25'].map(C);
const GREY = ['#8f8d88', '#a39c90', '#7b7d80', '#99938a'].map(C);
const DRESS: Record<Biome, Dress> = {
  peak: { ground: three('#7fae58', '#93bd66', '#6c9c4c'), layers: ['#8b8781', '#a59d90', '#78777a', '#b3a998', '#837e78'].map(C), tops: three('#86b05d', '#97bd69', '#79a453'), lie: [0.8, 1.35] },
  canyon: { ground: three('#d79a63', '#e2ab74', '#c98852'), layers: RED, tops: three('#d38b54', '#e09f68', '#c67a46'), lie: [0, 0.8] },
  dunes: { ground: three('#ecc879', '#f5d88f', '#dfb465'), layers: ['#c9955a', '#dcae72', '#b98249', '#e4bd84'].map(C), tops: three('#e6bf78', '#efce8b', '#d9ad66'), lie: [0, 0.8] },
  tangle: { ground: three('#4b7a41', '#5a8c4a', '#3d6a39'), layers: ['#6d7566', '#7d8571', '#5d6759', '#87917a'].map(C), tops: three('#558a45', '#649a50', '#467a3d'), lie: [1, 1.2] },
  frost: { ground: three('#e4eff6', '#f4f9fc', '#cfe0ec'), layers: ['#7f93a6', '#94a8ba', '#6c8195', '#a6b8c8'].map(C), tops: three('#eef5fa', '#f8fbfd', '#dde9f2'), lie: [0, 1] },
  ember: { ground: three('#5d5254', '#6d605f', '#4a4146'), layers: ['#3d353a', '#4d4245', '#302a30', '#5a4a48'].map(C), tops: three('#5a4e50', '#66585a', '#4b4146'), lie: [0, 0.24] },
  mire: { ground: three('#75783f', '#858a4c', '#625f38'), layers: ['#6b6a58', '#7a7763', '#5b5b4d'].map(C), tops: three('#7f8c49', '#8f9a55', '#6d7a40'), lie: [0.6, 1.1] },
  hamlet: { ground: three('#a9b35a', '#c0bd66', '#92a34f'), layers: GREY, tops: three('#a3b058', '#b6ba64', '#8fa04e'), lie: [0.9, 1.35] },
};
const SAND = C('#ecd9a6'), WET_SAND = C('#cdb684'), BLACK_SAND = C('#6b6266'), MUD = C('#5a4c33'), ICE = [C('#bfe4f2'), C('#d8f1f9'), C('#a5d3e6')], LAVA = [C('#ff8a2b'), C('#ffb43c'), C('#e2521c')], SNOW = C('#f3f7fa');
const LAKE = { x: ROYALE.x + ICE_LAKE.x, z: ROYALE.z + ICE_LAKE.z }, FIRE = { x: ROYALE.x + VOLCANO.x, z: ROYALE.z + VOLCANO.z }, TOP = { x: ROYALE.x + PEAK.x, z: ROYALE.z + PEAK.z };
/** Squares in one piece of ground, along each side. The renderer leaves out the pieces that nobody sees. */
const PIECE = 62;

export function royaleGround(): THREE.BufferGeometry[] {
  const color = new THREE.Color(), shade = (set: THREE.Color[], n: number) => color.copy(set[0]).lerp(n > 0 ? set[1] : set[2], Math.min(1, Math.abs(n) * 1.3));
  let grass = 0, holds = 1, stony = 0, made: number = MADE.crag;
  const paint = (x: number, y: number, z: number, steep: number, rock: number): Ground => {
    const n = noise(x * 0.83 + z * 0.31, z * 1.07 - x * 0.23), slow = noise(x * 0.14 + 9, z * 0.13), k = Math.hypot(x - ROYALE.x, z - ROYALE.z) / royaleShoreAt(Math.atan2(x - ROYALE.x, z - ROYALE.z));
    const biome = biomeAt(x + n * 5, z + slow * 5), dress = DRESS[biome], cliff = steep > 0.6 + n * 0.08;
    [grass, holds] = dress.lie;
    stony = smooth(0.42, 0.78, steep + n * 0.08);
    made = biome === 'canyon' || biome === 'dunes' ? MADE.strata : biome === 'ember' ? MADE.ash : MADE.crag;
    const crater = Math.hypot(x - FIRE.x, z - FIRE.z);
    if (cliff) {
      // The shader adds its blocks or its layers.
      const { layers } = dress, at = (slow + 1) * 2.4 + y / 9 + 40;
      color.copy(layers[Math.floor(at) % layers.length]).lerp(layers[(Math.floor(at) + 1) % layers.length], 0.25 + n * 0.25);
      grass = 0;
      holds *= 0.3;
    } else shade(rock > 2.5 ? dress.tops : dress.ground, n * 0.7 + slow * 0.5);
    // Snow on the Horn and on the summit, lava round the crater.
    if (biome === 'frost' && y > 20) color.lerp(SNOW, smooth(20, 34, y + n * 5) * (steep > 1.7 ? 0.5 : 0.9));
    if (biome === 'peak' && y > 44 && !cliff) color.lerp(SNOW, 0.75 * smooth(44, 50, y + n * 3) * smooth(7, 15, Math.hypot(x - TOP.x, z - TOP.z)));
    if (crater < VOLCANO.crater + 3) { shade(LAVA, n); grass = holds = stony = 0; made = MADE.plain; }
    else if (biome === 'ember' && !cliff && n > 0.86) color.lerp(LAVA[2], 0.45);
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < ICE_LAKE.r + 1.5 && !cliff) { shade(ICE, n); holds = 0.25; stony = 0; made = MADE.plain; }
    // Mud round the pools, and the beach.
    if (k < 0.85) { if (y < 0.4) color.lerp(biome === 'dunes' ? WET_SAND : MUD, smooth(0.4, -0.3, y) * 0.8); }
    else if (!cliff) {
      const beach = smooth(0.87, 0.9, k + n * 0.012);
      if (biome !== 'frost') { color.lerp(biome === 'ember' ? BLACK_SAND : SAND, beach); grass *= 1 - beach; }
      color.lerp(biome === 'ember' ? DRESS.ember.layers[2] : WET_SAND, smooth(0.95, 0.985, k));
      holds *= 1 - smooth(0.95, 1, k);
    }
    return { color, grass, holds, stony, made };
  };
  return gridGround(land, PIECE, paint);
}
