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
import { bear, BEAR_RIG, bull, BULL_RIG, fox, FOX_RIG, goat, GOAT_RIG, pig, PIG_RIG, rabbit, RABBIT_RIG, sheep, SHEEP_RIG, unicorn, UNICORN_RIG } from './farm';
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
  rabbit: { rig: RABBIT_RIG, build: rabbit, clips: fourLegClips({ ...ANIMALS.rabbit, k: 0.5, top: 0.13, feline: false, fun: 'beg', wags: 0, calm: true }), coats: [[0, 0xb08a66, 0xf3eadb, 0], [0, 0xf5f1e8, 0xf0d9d4, 0], [0, 0x8b8790, 0xe9e5e0, 0], [0, 0x5a4638, 0xd9c2a4, 0]] },
  sheep: { rig: SHEEP_RIG, build: sheep, clips: fourLegClips({ ...ANIMALS.sheep, k: 1.05, top: 0.36, feline: false, fun: 'butt', wags: 0.4, calm: true }), coats: [[0, 0xf6f0e2, 0x3a343c, 0], [0, 0xefe6d4, 0xe8cdb0, 0], [0, 0x4d454b, 0x2c272d, 0], [0, 0xf6f0e2, 0x8a6a52, 0]] },
  goat: { rig: GOAT_RIG, build: goat, clips: fourLegClips({ ...ANIMALS.goat, k: 1.1, top: 0.42, feline: false, fun: 'butt', wags: 0.7, calm: true }), coats: [[0, 0xf3ece0, 0xd9cdb8, 0], [1, 0xa9744a, 0xf3e6d0, 0], [1, 0x57504f, 0xe9e2d6, 0], [0, 0xcdb393, 0x7a5a42, 0]] },
  pig: { rig: PIG_RIG, build: pig, clips: fourLegClips({ ...ANIMALS.pig, k: 0.9, top: 0.22, feline: false, fun: 'butt', wags: 0.5, calm: true }), coats: [[0, 0xf0a9a6, 0xe58c8e, 0], [1, 0xf0b3aa, 0x54464a, 0], [0, 0xb9785c, 0xa3634a, 0]] },
  fox: { rig: FOX_RIG, build: fox, clips: fourLegClips({ ...ANIMALS.fox, k: 0.85, top: 0.31, feline: false, fun: 'beg', wags: 0.6, calm: true }), coats: [[0, 0xe07a34, 0xf7efe0, 0], [0, 0xcc6630, 0xf3e4cc, 0], [0, 0xdfe3e8, 0xffffff, 0]] },
  bear: { rig: BEAR_RIG, build: bear, clips: fourLegClips({ ...ANIMALS.bear, k: 1.1, top: 0.32, feline: false, fun: 'butt', wags: 0, calm: true }), coats: [[0, 0x7d5236, 0xd3a878, 0], [0, 0x3d3437, 0xc09a74, 0], [0, 0xa9764a, 0xecd2a8, 0]] },
  unicorn: { rig: UNICORN_RIG, build: unicorn, clips: fourLegClips({ ...ANIMALS.unicorn, k: 1.5, top: 0.68, feline: false, fun: 'rear', wags: 0.8, calm: true }), coats: [[0, 0xfbf7ff, 0xf29ac0, 0x8fc7f2], [0, 0xf4f8ff, 0xb79af0, 0x8fe3cf], [0, 0xfff6f0, 0xffc56e, 0xf28aa8]] },
  bull: { grow: 3.4, rig: BULL_RIG, build: bull, clips: fourLegClips({ ...ANIMALS.bull, k: 2.1, top: 0.74, feline: false, fun: 'butt', wags: 0.5, calm: true }), coats: [[0, 0x4a2f28, 0x2b1d1c, 0], [0, 0x2f2a30, 0x1c191e, 0], [1, 0x8a4b2c, 0xf0e4d0, 0], [0, 0xa86a3e, 0x6a3d26, 0], [1, 0x35303a, 0xf3ece0, 0], [0, 0xd9c3a0, 0xa88d6a, 0]] },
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
const BIG: Partial<Record<AnimalKind, number>> = { bull: 2.4 };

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
