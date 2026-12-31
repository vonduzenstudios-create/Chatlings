import * as THREE from 'three';
import type { Field, Vec3 } from '../../shared';
import { CROWN } from '../sim/crown';
import type { Ask, Made } from './ground.worker';
import type { Patch } from './cover.sow';
import { KIND_LIST } from './plants';
import { TILE_WIDE, type Dune, type Hard, type Soft } from './groundTile';

/** The ground of the mainland on the graphics card: tiles that a worker makes, in full from close by, and simple ones for the distance. */

/** Tiles are shown in full up to this far from the camera, in metres. From there on their small squares would be smaller than a pixel. */
const NEAR = 2200;
/** How close to a camera everything must be there before the town is shown for the first time. */
const FIRST = 420;

const MODELS_OF_KINDS = KIND_LIST.map((k) => k.model);

const attribute = (from: ArrayLike<number> & ArrayBufferView, size: number, normalized = false) => new THREE.BufferAttribute(from as unknown as THREE.TypedArray, size, normalized);

/** Numbers of half the usual size, which older browsers have no list for. */
const Halves = (globalThis as unknown as { Float16Array?: new (from: ArrayBufferLike) => Float32Array }).Float16Array;
const halves = (from: Uint16Array) => (Halves ? new Halves(from.buffer) : Float32Array.from(from, (v) => THREE.DataUtils.fromHalfFloat(v)));

function softShape(s: Soft): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attribute(s.position, 3));
  g.setAttribute('color', attribute(s.color, 3, true));
  g.setAttribute('soft', attribute(s.soft, 4, true));
  g.setAttribute('lie', attribute(halves(s.lie), 2));
  g.setAttribute('stony', attribute(s.stony, 4, true));
  if (s.made) g.setAttribute('made', attribute(s.made, 4));
  g.setIndex(attribute(s.index, 1));
  return g;
}

function hardShape(h: Hard): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['color', 3], ['soft', 3], ['lie', 2], ['stony', 1], ['made', 1], ['cheese', 3], ['slope', 2]] as const) g.setAttribute(name, attribute(h[name], size));
  return g;
}

interface Spot { near: THREE.Group; far: THREE.Mesh | null; ready: boolean; x: number; z: number }

export class Mainland {
  readonly object = new THREE.Group();
  /** How many pieces of ground are still being made. */
  left = Infinity;
  private spots = new Map<string, Spot>();
  private worker: Worker;
  private told = { x: 0, z: 0 };
  private waiting: { near: { x: number; z: number }; done: () => void }[] = [];

  constructor(private material: THREE.Material, homes: readonly Dune[], taken: Float32Array, clear: Float32Array, private field: Field) {
    this.worker = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }: MessageEvent<Made>) => this.take(data);
    this.ask({ homes, taken, clear });
  }

  private ask(what: Ask) { this.worker.postMessage(what); }

  private spot(i: number, j: number): Spot {
    const key = `${i} ${j}`;
    let spot = this.spots.get(key);
    if (!spot) {
      this.spots.set(key, (spot = { near: new THREE.Group(), far: null, ready: false, x: i * TILE_WIDE, z: j * TILE_WIDE }));
      spot.near.visible = false;
      this.object.add(spot.near);
    }
    return spot;
  }

  /** Something that lies on the ground, such as a piece of road. It comes and goes with the full tile that is under its middle. */
  lay(shape: THREE.BufferGeometry, { x, z }: { x: number; z: number }) { this.spot(Math.floor(x / TILE_WIDE), Math.floor(z / TILE_WIDE)).near.add(this.mesh(shape)); }

  private mesh(shape: THREE.BufferGeometry, x = 0, z = 0) {
    const m = new THREE.Mesh(shape, this.material);
    m.position.set(x, 0, z);
    m.receiveShadow = true;
    m.updateMatrixWorld();
    return m;
  }

  /** Asks for patches of grass, which come to `sown`. */
  sow(patches: readonly (readonly [number, number])[]) { this.ask({ patches }); }
  sown: (patch: Patch) => void = () => {};

  private take(made: Made) {
    if (made.kind === 'patch') return this.sown(made.patch);
    this.left = made.left;
    if (made.kind === 'crown') this.spot(Math.floor(CROWN.x / TILE_WIDE), Math.floor(CROWN.z / TILE_WIDE)).near.add(this.mesh(hardShape(made.hard)));
    else {
      const { i, j, soft, hard } = made.tile, spot = this.spot(i, j), mesh = soft && this.mesh(softShape(soft), spot.x, spot.z);
      if (made.kind === 'far') { spot.far = mesh; if (mesh) this.object.add(mesh); }
      else {
        if (mesh) spot.near.add(mesh);
        if (hard) spot.near.add(this.mesh(hardShape(hard)));
        if (made.plants) for (let k = 0, { data, groves } = made.plants; k < groves.length; k += 3) this.field.plant(MODELS_OF_KINDS, data, groves[k], groves[k + 1], groves[k + 2]);
        spot.ready = true;
      }
    }
    this.waiting = this.waiting.filter(({ near, done }) => { if (!this.settled(near)) return true; done(); return false; });
  }

  private away(spot: Spot, x: number, z: number) { return Math.hypot(Math.max(spot.x - x, 0, x - spot.x - TILE_WIDE), Math.max(spot.z - z, 0, z - spot.z - TILE_WIDE)); }
  /** Whether everything round a place is there in full. */
  private settled({ x, z }: { x: number; z: number }) { return this.left < Infinity && [...this.spots.values()].every((s) => s.ready || !s.far || this.away(s, x, z) > FIRST) && this.left < this.spots.size; }
  /** When the ground round a place is there. Nobody should see the town before that. */
  ready(near: Vec3 | { x: number; z: number }): Promise<void> {
    return this.settled(near) ? Promise.resolve() : new Promise((done) => {
      this.waiting.push({ near, done });
      this.ask({ eyes: [near] });
    });
  }

  /** Before drawing each camera. */
  follow({ position: { x, z } }: THREE.Camera) {
    for (const s of this.spots.values()) {
      const near = s.ready && this.away(s, x, z) < NEAR;
      s.near.visible = near;
      if (s.far) s.far.visible = !near;
    }
    if (this.left && Math.hypot(x - this.told.x, z - this.told.z) > 200) {
      this.told = { x, z };
      this.ask({ eyes: [this.told] });
    }
  }
}
