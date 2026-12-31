import * as THREE from 'three';
import type { AnimalClip, AnimalKind, Animals } from '../../shared';
import { ANIMALS } from '../catalogue';
import { BONE_CELLS as WIDTH, boneTexture } from '../kit/boneTexture';
import { Batch, View } from '../kit/batch';
import { DataTable } from '../kit/dataTexture';
import { LOOK_CELLS, PEOPLE_MOVE_CELLS, type MaterialSet, type SharedUniforms } from '../kit/material';
import { rng } from '../kit/rng';
import type { Lod } from '../kit/sculpt';
import { fineMaterials } from '../fine/material';
import { TILE, type TileId } from '../fine/tiles';
import { birdClips, fourLegClips, type ClipSet } from './clips';
import { Pelt } from './pelt';
import { AnimalPose, solve, type Rig } from './rig';
import { bull, BULL_RIG } from './bull';
import { sheep, SHEEP_RIG } from './sheep';
import * as magic from './magic';
import * as magicBirds from './magicBirds';
import { cat, CAT_RIG, chick, CHICK_RIG, dog, DOG_RIG, duck, DUCK_RIG, gull, GULL_RIG, hen, HEN_RIG, pigeon, PIGEON_RIG } from './shapes';

/** One look: the shape's variant, then colours for the coat, the markings and the collar. */
type Coat = readonly [variant: number, coat: number, marks: number, collar: number];
export interface Species { rig: Rig; clips: ClipSet; build(s: Pelt, variant: number): void; coats: readonly Coat[]; /** What covers it, if not fur, and how large its hairs or feathers are next to those of a dog. */ hide?: TileId; grow?: number }

const RED = 0xd9483b, BLUE = 0x3f77c4, GREEN = 0x4fa35a, GOLD = 0xf2bd3e;
const small = { ...ANIMALS.chick, k: 0.4, hip: 0.05, peck: 0.9, beats: 6, sit: 0.72 };
export const SPECIES: Record<AnimalKind, Species> = {
  cat: { grow: 1, rig: CAT_RIG, build: cat, clips: fourLegClips({ ...ANIMALS.cat, k: 0.66, top: 0.24, feline: true }), coats: [[0, 0xe39a4c, 0xb9672b, BLUE], [1, 0x35323c, 0xf3eee2, RED], [0, 0x9a9aa0, 0x5f6069, GREEN], [2, 0xf3ead9, 0xd9b48a, RED], [1, 0x7c6a5c, 0xf3eee2, GOLD]] },
  dog: { grow: 1.6, rig: DOG_RIG, build: dog, clips: fourLegClips({ ...ANIMALS.dog, k: 1, top: 0.36, feline: false }), coats: [[0, 0xd9a45c, 0xf0d9b0, RED], [1, 0xd07f3d, 0xf7eeda, BLUE], [2, 0xeee6d6, 0x8d8b90, GOLD], [0, 0xf3eee2, 0x6b4a35, GREEN], [1, 0x4b4650, 0xd9c4a0, RED], [2, 0x7a5238, 0xb98a5a, BLUE]] },
  chicken: { hide: TILE.feather, grow: 0.8, rig: HEN_RIG, build: hen, clips: birdClips({ ...ANIMALS.chicken, k: 1, hip: 0.15, peck: 1.15, beats: 5, web: false, sit: 0.74 }), coats: [[0, 0xf5efe0, 0xe6dcc6, 0], [0, 0xb9683a, 0x7d3f25, 0], [0, 0x5b5560, 0x35323c, 0], [0, 0xe0a65c, 0xb9683a, 0]] },
  chick: { grow: 0.42, rig: CHICK_RIG, build: chick, clips: birdClips({ ...small, web: false }), coats: [[0, 0xf9d95c, 0xf9d95c, 0]] },
  duckling: { grow: 0.42, rig: CHICK_RIG, build: chick, clips: birdClips({ ...small, web: true }), coats: [[1, 0xf7d64f, 0xa9803a, 0]] },
  duck: { hide: TILE.feather, grow: 0.7, rig: DUCK_RIG, build: duck, clips: birdClips({ ...ANIMALS.duck, k: 1, hip: 0.11, peck: 1.0, beats: 5, web: true, sit: 0.75 }), coats: [[1, 0xb98f63, 0x8d6844, 0], [0, 0xc9c4b8, 0x9a958c, 0], [1, 0xf7f2e6, 0xeae2d0, 0]] },
  pigeon: { hide: TILE.feather, grow: 0.45, rig: PIGEON_RIG, build: pigeon, clips: birdClips({ ...ANIMALS.pigeon, k: 0.62, hip: 0.08, peck: 1.05, beats: 6, web: false, sit: 0.74 }), coats: [[0, 0x8f97a8, 0, 0], [0, 0x777f92, 0, 0], [0, 0xa79c97, 0, 0], [0, 0xd8d6d4, 0, 0]] },
  gull: { hide: TILE.feather, grow: 0.8, rig: GULL_RIG, build: gull, clips: birdClips({ ...ANIMALS.gull, k: 0.9, hip: 0.13, peck: 0.95, beats: 2.2, web: true, sit: 0.82 }), coats: [[0, 0xa9b4c2, 0, 0], [0, 0x98a4b3, 0, 0]] },
  // The magic creatures of the Wilds: the coat, the markings, and whatever is magic about one.
  sproutle: { grow: 1, rig: magic.SPROUTLE_RIG, build: magic.sproutle, clips: fourLegClips({ ...ANIMALS.sproutle, k: 0.7, top: 0.17, flank: 0.18, feline: false, calm: true, fun: 'beg', wags: 0.5 }), coats: [[0, 0x7fae4e, 0xe6d9a8, 0x8fd45a], [0, 0x5f9a5c, 0xf0dfb4, 0xf2a63c], [0, 0xa3a94a, 0xf3e6c0, 0xe0603f], [0, 0x4f8f7a, 0xe9e0b8, 0xf29ac0]] },
  capling: { hide: TILE.skin, rig: magic.CAPLING_RIG, build: magic.capling, clips: fourLegClips({ ...ANIMALS.capling, k: 0.55, top: 0.15, flank: 0.2, feline: false, calm: true, fun: 'butt', wags: 0.3 }), coats: [[0, 0xd8432f, 0xfff4e0, 0x000000], [0, 0x7a56b8, 0xf3dcff, 0x000000], [0, 0x2f8f9f, 0xd8fff0, 0x000000], [0, 0xe39a2e, 0xfff0c8, 0x000000]] },
  thornbuck: { grow: 2, rig: magic.THORNBUCK_RIG, build: magic.thornbuck, clips: fourLegClips({ ...ANIMALS.thornbuck, k: 1.5, top: 0.66, flank: 0.2, feline: false, calm: true, fun: 'butt', wags: 0.5 }), coats: [[0, 0x8a6242, 0xc9a878, 0x5ba04f], [0, 0x6e5a4e, 0xb7a58c, 0xe0873a], [0, 0xa08a72, 0xe6dcc4, 0xf0a6c0]] },
  flurrit: { grow: 1.1, rig: magic.FLURRIT_RIG, build: magic.flurrit, clips: fourLegClips({ ...ANIMALS.flurrit, k: 0.6, top: 0.14, flank: 0.2, feline: false, calm: true, fun: 'beg', wags: 0 }), coats: [[0, 0xf4f8ff, 0xd9e8fb, 0x8fd4f7], [0, 0xd5e6f7, 0xffffff, 0x6fb7ee], [0, 0xe9defa, 0xffffff, 0xa99cf2]] },
  shiveryak: { grow: 3.4, rig: magic.SHIVERYAK_RIG, build: magic.shiveryak, clips: fourLegClips({ ...ANIMALS.shiveryak, k: 1.4, top: 0.42, flank: 0.33, feline: false, calm: true, fun: 'butt', wags: 0.5 }), coats: [[0, 0x6f7f9c, 0xd9c7b8, 0xa6e2fb], [0, 0x8b6a55, 0xe3cbb4, 0xa6e2fb], [0, 0xdfe6ee, 0xc9b2a6, 0x8fc9f5]] },
  grizzicle: { grow: 3, rig: magic.GRIZZICLE_RIG, build: magic.grizzicle, clips: fourLegClips({ ...ANIMALS.grizzicle, k: 1.6, top: 0.44, flank: 0.35, feline: false, calm: true, fun: 'butt', wags: 0 }), coats: [[0, 0x5b7fa8, 0xd4e6f5, 0x9fe6ff], [0, 0xe3edf5, 0xb7cfe3, 0x7fcdfa], [0, 0x4a4f74, 0xb9bfe0, 0xb7a8ff]] },
  auroryx: { grow: 2, rig: magic.AURORYX_RIG, build: magic.auroryx, clips: fourLegClips({ ...ANIMALS.auroryx, k: 1.6, top: 0.7, flank: 0.19, feline: false, calm: true, fun: 'rear', wags: 0.8 }), coats: [[0, 0x2b2f63, 0xf0ecff, 0x6ff2c2], [0, 0x3a2456, 0xffe9f6, 0x7fd8ff], [0, 0x17424f, 0xe6fff6, 0xc6f26a]] },
  cinderpug: { hide: TILE.stone, grow: 0.5, rig: magic.CINDERPUG_RIG, build: magic.cinderpug, clips: fourLegClips({ ...ANIMALS.cinderpug, k: 0.72, top: 0.2, flank: 0.18, feline: false, wags: 0.8 }), coats: [[0, 0x3b3640, 0x524a55, 0xff7a2a], [0, 0x4a3a38, 0x67504a, 0xffb02e], [0, 0x2f3444, 0x454c60, 0x4fc3ff]] },
  smeltusk: { hide: TILE.leather, grow: 4, rig: magic.SMELTUSK_RIG, build: magic.smeltusk, clips: fourLegClips({ ...ANIMALS.smeltusk, k: 1.2, top: 0.33, flank: 0.27, feline: false, calm: true, fun: 'butt', wags: 0.6 }), coats: [[0, 0x6b5148, 0xc98f7c, 0xff7a22], [0, 0x4d4a55, 0x9a8f98, 0xffa52e], [0, 0x7d6a50, 0xd8a88a, 0xff5a2a]] },
  toastwyrm: { hide: TILE.leather, grow: 4, rig: magic.TOASTWYRM_RIG, build: magic.toastwyrm, clips: fourLegClips({ ...ANIMALS.toastwyrm, k: 1.4, top: 0.34, flank: 0.29, feline: false, calm: true, fun: 'rear', wags: 0.5 }), coats: [[0, 0xd98a35, 0xf7dfa6, 0xe04a28], [0, 0xb8442f, 0xf6d29a, 0xffa22e], [0, 0x7a4a34, 0xf0cf98, 0xff7a2a]] },
  croakle: { hide: TILE.skin, grow: 2, rig: magic.CROAKLE_RIG, build: magic.croakle, clips: fourLegClips({ ...ANIMALS.croakle, k: 0.7, top: 0.17, flank: 0.22, feline: false, calm: true, fun: 'beg', wags: 0 }), coats: [[0, 0x5fa84e, 0xf6a8c8, 0x3f8f58], [0, 0x3f8f9a, 0xfff0f6, 0x6fae4a], [0, 0xb0a33f, 0xf0c0f0, 0x4f8f4a], [0, 0x7a5fae, 0xffe08a, 0x4f9f5f]] },
  mudgeon: { hide: TILE.leather, grow: 4, rig: magic.MUDGEON_RIG, build: magic.mudgeon, clips: fourLegClips({ ...ANIMALS.mudgeon, k: 1.0, top: 0.26, flank: 0.31, feline: false, calm: true, fun: 'butt', wags: 0.4 }), coats: [[0, 0x9a7f94, 0x6b4a34, 0x7da24a], [0, 0x7f8f92, 0x5a4632, 0x8fae4a], [0, 0xb58a7a, 0x6f4e3a, 0x6f9a5a]] },
  murkmaw: { hide: TILE.leather, grow: 3, rig: magic.MURKMAW_RIG, build: magic.murkmaw, clips: fourLegClips({ ...ANIMALS.murkmaw, k: 1.1, top: 0.24, flank: 0.23, feline: false, calm: true, fun: 'butt', wags: 1.1 }), coats: [[0, 0x4f7a56, 0xd6d49a, 0xd8ff6a], [0, 0x3f5f6f, 0xb9cfc0, 0x7affd0], [0, 0x6a5f45, 0xd9c79a, 0xffd45a]] },
  pricklet: { hide: TILE.skin, rig: magic.PRICKLET_RIG, build: magic.pricklet, clips: fourLegClips({ ...ANIMALS.pricklet, k: 0.62, top: 0.15, flank: 0.2, feline: false, calm: true, fun: 'beg', wags: 0 }), coats: [[0, 0x5fa862, 0x8fc77a, 0xf2609a], [0, 0x7fae7a, 0xb9d69a, 0xffb02e], [0, 0x4a8f7f, 0x86c0a0, 0xf25a4a], [0, 0x9aa84a, 0xc6cf7a, 0xb77af0]] },
  sphinxlet: { grow: 1.2, rig: magic.SPHINXLET_RIG, build: magic.sphinxlet, clips: fourLegClips({ ...ANIMALS.sphinxlet, k: 0.92, top: 0.34, feline: true }), coats: [[0, 0xe3b878, 0xf7e6c4, 0x2f6fb8], [0, 0xc98a55, 0xf3dcb8, 0x2f9a8f], [0, 0x5a4a48, 0xc9a878, 0xb8433f]] },
  shardle: { hide: TILE.stone, grow: 0.6, rig: magic.SHARDLE_RIG, build: magic.shardle, clips: fourLegClips({ ...ANIMALS.shardle, k: 0.75, top: 0.17, flank: 0.28, feline: false, calm: true, fun: 'butt', wags: 0.4 }), coats: [[0, 0x8a8791, 0xb9a6d0, 0xb06af0], [0, 0x9a7f6c, 0xd9c0a6, 0x4fd6e0], [0, 0x5f6a78, 0xa6c0cf, 0xf27ac0], [0, 0x7a7468, 0xc6cfa8, 0x7af09a]] },
  boltbeard: { grow: 1.8, rig: magic.BOLTBEARD_RIG, build: magic.boltbeard, clips: fourLegClips({ ...ANIMALS.boltbeard, k: 1.1, top: 0.42, flank: 0.24, feline: false, calm: true, fun: 'butt', wags: 0.7 }), coats: [[0, 0xe9edf5, 0x8f86a8, 0xffd83a], [0, 0x9aa3b8, 0xe6d9cf, 0xffe46a], [0, 0x6b6f8f, 0xc9c0d8, 0x7fe0ff]] },
  kindlehen: { hide: TILE.feather, grow: 1.5, rig: magicBirds.KINDLEHEN_RIG, build: magicBirds.kindlehen, clips: birdClips({ ...ANIMALS.kindlehen, k: 1.7, hip: 0.2, peck: 0.95, beats: 4, web: false, sit: 0.72 }), coats: [[0, 0xb8452f, 0xf0b46a, 0xff8a2a], [0, 0x4f3f4a, 0xa86a5a, 0xff6a2a], [0, 0xe0a24a, 0xfbe3a6, 0xff5a3a]] },
  scootrich: { hide: TILE.feather, grow: 1.8, rig: magicBirds.SCOOTRICH_RIG, build: magicBirds.scootrich, clips: birdClips({ ...ANIMALS.scootrich, k: 1.7, hip: 0.72, peck: 1.5, beats: 5, web: false, sit: 0.84 }), coats: [[0, 0x4a3f4c, 0xf0b0a0, 0xd9483b], [0, 0x9a6a44, 0xf3d0a8, 0x2f8f9f], [0, 0xd8c4a0, 0xe89a8a, 0x6a4fae]] },
  prismowl: { hide: TILE.feather, grow: 1.5, rig: magicBirds.PRISMOWL_RIG, build: magicBirds.prismowl, clips: birdClips({ ...ANIMALS.prismowl, k: 1.8, hip: 0.17, peck: 0.7, beats: 2.4, web: false, sit: 0.7 }), coats: [[0, 0x5a4a8a, 0xc6b9e8, 0x8fe8ff], [0, 0x3f4a5f, 0xb9c6d8, 0xf29af0], [0, 0x8a5a6f, 0xf0d0d8, 0xa6f2b0]] },
  bull: { grow: 3.4, rig: BULL_RIG, build: bull, clips: fourLegClips({ ...ANIMALS.bull, k: 2.1, top: 0.74, feline: false, fun: 'butt', wags: 0.5, calm: true }), coats: [[0, 0x4a2f28, 0x2b1d1c, 0], [0, 0x2f2a30, 0x1c191e, 0], [1, 0x8a4b2c, 0xf0e4d0, 0], [0, 0xa86a3e, 0x6a3d26, 0], [1, 0x35303a, 0xf3ece0, 0], [0, 0xd9c3a0, 0xa88d6a, 0]] },
  // Out in the country. A cow is a bull with patches and nothing to prove.
  cow: { grow: 3.4, rig: BULL_RIG, build: bull, clips: fourLegClips({ ...ANIMALS.cow, k: 2.1, top: 0.74, feline: false, fun: 'butt', wags: 0.4, calm: true }), coats: [[2, 0xf3ece0, 0x2f2a30, 0], [2, 0xf0e4d0, 0x8a4b2c, 0], [2, 0xb9743f, 0xf3e6d2, 0], [2, 0x35303a, 0xf3ece0, 0]] },
  sheep: { grow: 2, rig: SHEEP_RIG, build: sheep, clips: fourLegClips({ ...ANIMALS.sheep, k: 1.1, top: 0.44, feline: false, fun: 'butt', wags: 0.4, calm: true }), coats: [[0, 0xf6f1e6, 0x3a3336, 0], [0, 0xefe6d4, 0xe8d5bd, 0], [0, 0xf6f1e6, 0x3a3336, 0], [1, 0xf4ead8, 0x4a3f3c, 0], [0, 0x5b4d47, 0x2f292b, 0]] },
};

/** Frames per second that clips are kept at. The shader blends between them, so slow ones need fewer. */
const fps = (seconds: number) => (seconds > 2 ? 15 : 30);
interface Track { first: number; frames: number; seconds: number }
type Tracks = Record<AnimalKind, Record<AnimalClip, Track>>;

let shared: { texture: THREE.DataTexture; tracks: Tracks } | null = null;
/** Every frame of every clip of every kind, worked out once and kept in one small texture. */
export function animalMotion() {
  if (shared) return shared;
  const jobs = (Object.keys(SPECIES) as AnimalKind[]).flatMap((kind) => (Object.keys(SPECIES[kind].clips) as AnimalClip[]).map((clip) => ({ kind, clip })));
  const tracks = {} as Tracks;
  let rows = 0;
  for (const { kind, clip } of jobs) {
    const { seconds } = SPECIES[kind].clips[clip], frames = Math.max(2, Math.round(seconds * fps(seconds)));
    (tracks[kind] ??= {} as Record<AnimalClip, Track>)[clip] = { first: rows, frames, seconds };
    rows += frames + 2; // the first two frames again, for blending over the end
  }
  const data = new Float32Array(WIDTH * rows * 4);
  for (const { kind, clip } of jobs) {
    const { first, frames } = tracks[kind][clip], { rig, clips } = SPECIES[kind];
    for (let f = 0; f < frames + 2; f++) {
      const pose = new AnimalPose(rig);
      clips[clip].pose(pose, (f % frames) / frames);
      solve(pose, data, (first + f) * WIDTH * 4);
    }
  }
  return (shared = { texture: boneTexture(data), tracks });
}

export function buildAnimal(kind: AnimalKind, variant: number, lod: Lod): THREE.BufferGeometry {
  const { build, hide, grow } = SPECIES[kind], s = new Pelt(lod, hide, grow);
  build(s, variant);
  return s.build();
}

/** Distances at which simpler shapes are good enough, and where animals are too small to see. Farther ones cast no shadow. */
const CLOSE = 8, STREET = 26, SHADOWS = 45, GONE = 120;
/** Big ones can be seen from farther away. */
const BIG: Partial<Record<AnimalKind, number>> = { bull: 2.4, cow: 2.4, sheep: 1.5, thornbuck: 1.6, auroryx: 1.7, scootrich: 1.6, toastwyrm: 1.6, grizzicle: 1.5, shiveryak: 1.5, murkmaw: 1.4 };

interface Animal { kind: AnimalKind; size: number; visible: boolean; variant: number; clip: AnimalClip; time: number; speed: number; old: { clip: AnimalClip; time: number; speed: number } | null; fade: number; fadeLeft: number }

const colour = new THREE.Color();

/**
 * The sun's shadows leave out the lowest 17 cm of everything, to keep walls clean. A sleeping cat is hardly
 * taller than that and would seem to float, so animals are drawn a little nearer to the sun in its shadow map.
 */
function nearerTheSun(depth: THREE.Material) {
  const before = depth.onBeforeCompile, key = depth.customProgramCacheKey();
  depth.onBeforeCompile = (shader, renderer) => {
    before.call(depth, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(/}\s*$/, 'gl_Position.z -= 0.0006 * gl_Position.w;\n}');
  };
  depth.customProgramCacheKey = () => `${key}-small`;
}

export class Herd implements Animals {
  readonly object = new THREE.Group();
  private place = new DataTable(PEOPLE_MOVE_CELLS, 1);
  private look = new DataTable(LOOK_CELLS, 1);
  private uniforms: SharedUniforms;
  private materials: MaterialSet;
  private batches = new Map<string, Batch>();
  private all: Animal[] = [];
  private view = new View();
  private motion = animalMotion();

  constructor() {
    this.object.name = 'animals';
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.place.uniform, tLook: this.look.uniform, tBones: { value: this.motion.texture } };
    this.materials = fineMaterials('people', this.uniforms);
    nearerTheSun(this.materials.depth);
  }

  add(kind: AnimalKind, seed: number): number {
    const i = this.all.length, r = rng(seed * 97 + 11);
    const { coats } = SPECIES[kind], [variant, ...colours] = coats[seed % coats.length];
    this.place.ensure(i + 1);
    this.look.ensure(i + 1);
    const size = 0.92 + r() * 0.16;
    this.all.push({ kind, size, visible: true, variant, clip: 'idle', time: r() * 7, speed: 1, old: null, fade: 0, fadeLeft: 0 });
    // The cells after skin and hair are the coat, the markings and the collar.
    colours.forEach((hex, k) => { colour.setHex(hex); this.look.set(i, 2 + k, colour.r, colour.g, colour.b, 0); });
    this.place.set(i, 1, 0, 0, 0, size);
    this.place.set(i, 2, 1, 0, 0, 0);
    return i;
  }

  setTransform(i: number, x: number, y: number, z: number, yaw: number) {
    this.place.set(i, 0, x, y, z, yaw);
  }

  setSize(i: number, size: number) {
    this.place.data[this.place.offset(i, 1) + 3] = this.all[i].size * size;
    this.place.touch(i);
  }

  setVisible(i: number, visible: boolean) { this.all[i].visible = visible; }

  play(i: number, clip: AnimalClip, o: { fade?: number; speed?: number } = {}) {
    const a = this.all[i], before = a.speed;
    a.speed = o.speed ?? 1;
    if (a.clip === clip) return;
    a.fade = a.fadeLeft = o.fade ?? 0.25;
    a.old = a.fade > 0 ? { clip: a.clip, time: a.time, speed: before } : null;
    a.clip = clip;
    a.time = ((i * 0.618034) % 1) * SPECIES[a.kind].clips[clip].seconds;
  }

  /** Freezes one at a moment of a clip, 0 to 1. For pictures. */
  pose(i: number, clip: AnimalClip, u: number) {
    this.play(i, clip, { fade: 0, speed: 0 });
    this.all[i].time = u * SPECIES[this.all[i].kind].clips[clip].seconds;
  }

  setNight(night: number) {
    this.uniforms.uNight.value = night;
  }

  private row(kind: AnimalKind, clip: AnimalClip, time: number) {
    const { first, frames, seconds } = this.motion.tracks[kind][clip];
    return first + ((time / seconds) * frames) % frames;
  }

  update(dt: number) {
    this.uniforms.uTime.value += dt;
    this.all.forEach((a, i) => {
      if (!a.visible) return;
      a.time += dt * a.speed;
      const o = this.place.offset(i, 1), d = this.place.data;
      d[o] = this.row(a.kind, a.clip, a.time);
      d[o + 2] = 0;
      if (a.old && a.fadeLeft > 0) {
        a.fadeLeft = Math.max(0, a.fadeLeft - dt);
        a.old.time += dt * a.old.speed;
        d[o + 1] = this.row(a.kind, a.old.clip, a.old.time);
        const k = a.fadeLeft / a.fade;
        d[o + 2] = k * k * (3 - 2 * k);
      }
      this.place.touch(i);
    });
    this.place.flush();
    this.look.flush();
  }

  private batch({ kind, variant }: Animal, lod: Lod, use: 'seen' | 'shadow'): Batch {
    const name = `${kind}_${variant}_${lod}_${use}`;
    let b = this.batches.get(name);
    if (!b) {
      this.batches.set(name, (b = new Batch(buildAnimal(kind, variant, lod), this.materials, use)));
      b.mesh.name = name;
      this.object.add(b.mesh);
    }
    return b;
  }

  *rehearse() {
    for (const a of this.all) {
      for (const lod of [0, 1, 2] as const) yield void this.batch(a, lod, 'seen');
      for (const lod of [1, 2] as const) yield void this.batch(a, lod, 'shadow');
    }
  }

  /** With no camera, everything is drawn close up. */
  prepare(camera?: THREE.Camera, pixels?: number) {
    if (camera) this.view.set(camera, pixels);
    for (const b of this.batches.values()) b.clear();
    this.all.forEach((a, i) => {
      if (!a.visible) return;
      const o = this.place.offset(i, 0), d = this.place.data;
      const big = BIG[a.kind] ?? 1, seen = camera ? this.view.distance(d[o], d[o + 1] + 0.3, d[o + 2], 1.2 * big, 'middle') : 0;
      const away = seen / big;
      if (away < 0 || away > GONE) return;
      const lod: Lod = away < CLOSE ? 0 : away < STREET ? 1 : 2;
      this.batch(a, lod, 'seen').push(i);
      if (away < SHADOWS) this.batch(a, lod === 0 ? 1 : 2, 'shadow').push(i);
    });
    for (const b of this.batches.values()) b.done();
  }
}
