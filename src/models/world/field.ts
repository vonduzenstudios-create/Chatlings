import * as THREE from 'three';
import type { Field, PlaceOptions } from '../../shared';
import { MODELS, type ModelId } from '../catalogue';
import { Batch, View } from '../kit/batch';
import { DataTable } from '../kit/dataTexture';
import { LOOK_CELLS, makeMaterials, WORLD_MOVE_CELLS, type MaterialSet, type SharedUniforms } from '../kit/material';
import { Slot } from '../kit/paint';
import { rng } from '../kit/rng';
import { Sculpt, type Lod } from '../kit/sculpt';
import { RECIPES } from './registry';

/** One shape at three levels of detail, each built the first time it is needed. */
class Shape {
  private batches: (Batch | undefined)[] = [];
  private radii = 0;
  readonly centreY: number;
  readonly radius: number;

  constructor(readonly id: ModelId, readonly variant: number, private field: WorldField) {
    const m = MODELS[id];
    this.centreY = m.h / 2;
    this.radius = Math.hypot(m.w, m.d, m.h) / 2 + 0.3;
    this.radii = this.radius;
  }
  batch(lod: Lod): Batch {
    let b = this.batches[lod];
    if (!b) {
      b = new Batch(buildModel(this.id, this.variant, lod), this.field.materials, RECIPES[this.id].shadow === false ? 'seen' : 'both');
      b.mesh.name = `${this.id}_${this.variant}_${lod}`;
      this.batches[lod] = b;
      this.field.object.add(b.mesh);
      this.field.live.push(b);
    }
    return b;
  }
  /** How far away each level of detail holds up, bigger things for longer. */
  lodAt(distance: number): Lod {
    return distance < 14 + this.radii * 5 ? 0 : distance < 50 + this.radii * 14 ? 1 : 2;
  }
}

/** Builds the geometry of one model. Also used by the model viewer and the tests. */
export function buildModel(id: ModelId, variant: number, lod: Lod): THREE.BufferGeometry {
  const s = new Sculpt(lod);
  RECIPES[id].build(s, variant);
  return s.build();
}

/** Draws all buildings, trees, props and vehicles with one material. */
export class WorldField implements Field {
  readonly object = new THREE.Group();
  readonly materials: MaterialSet;
  /** @internal */ readonly live: Batch[] = [];

  private move_ = new DataTable(WORLD_MOVE_CELLS);
  private look = new DataTable(LOOK_CELLS);
  private uniforms: SharedUniforms;
  private shapes = new Map<string, Shape>();
  private items: (Shape | null)[] = [];
  private free: number[] = [];
  private view = new View();

  constructor() {
    this.object.name = 'field';
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.move_.uniform, tLook: this.look.uniform };
    this.materials = makeMaterials('world', this.uniforms);
  }

  add(model: string, at: PlaceOptions): number {
    let id = model as ModelId;
    if (!RECIPES[id]) {
      console.warn(`No 3D model called "${model}", showing a crate instead`);
      id = 'crate';
    }
    const recipe = RECIPES[id];
    const seed = at.seed ?? 0;
    const r = rng(seed);
    const variant = Math.floor(r() * (recipe.variants ?? 1));
    const key = `${id}/${variant}`;
    let shape = this.shapes.get(key);
    if (!shape) this.shapes.set(key, (shape = new Shape(id, variant, this)));

    const i = this.free.pop() ?? this.items.length;
    this.items[i] = shape;
    this.move_.ensure(i + 1);
    this.look.ensure(i + 1);
    const o = this.move_.offset(i, 1);
    this.move_.data[o + 1] = 0;
    this.move_.data[o + 2] = r();
    this.write(i, at);
    this.tint(i, recipe.tints?.(r) ?? {});
    return i;
  }

  /** Repaints one thing, for example a chest in the colour of its grade. */
  tint(handle: number, t: { primary?: number; secondary?: number; accent?: number }) {
    const put = (slot: number, hex: number | undefined, fallback: number) => {
      const c = new THREE.Color(hex ?? fallback);
      this.look.set(handle, slot - 1, c.r, c.g, c.b, 0);
    };
    put(Slot.primary, t.primary, 0xf5ead2);
    put(Slot.secondary, t.secondary, 0x7d4f3f);
    put(Slot.accent, t.accent, 0xfaf5e8);
  }

  private write(i: number, at: PlaceOptions) {
    const d = this.move_.data;
    const o = this.move_.offset(i, 0);
    d[o] = at.x; d[o + 1] = at.y; d[o + 2] = at.z; d[o + 3] = at.yaw;
    d[o + 4] = at.scale ?? 1;
    this.move_.touch(i);
  }

  move(handle: number, at: PlaceOptions) {
    const o = this.move_.offset(handle, 0);
    const d = this.move_.data;
    // How far it went along its own nose turns the wheels, backwards too.
    const forward = (at.x - d[o]) * Math.sin(at.yaw) + (at.z - d[o + 2]) * Math.cos(at.yaw);
    if (Math.abs(forward) < 10) d[o + 5] = (d[o + 5] + forward) % 1000;
    this.write(handle, { ...at, scale: at.scale ?? d[o + 4] });
  }

  remove(handle: number) {
    if (!this.items[handle]) return;
    this.items[handle] = null;
    this.free.push(handle);
  }

  setNight(night: number) {
    this.uniforms.uNight.value = night;
  }

  update(dt: number) {
    this.uniforms.uTime.value += dt;
    this.move_.flush();
    this.look.flush();
  }

  prepare(camera: THREE.Camera, pixels?: number) {
    this.view.set(camera, pixels);
    for (const b of this.live) b.clear();
    const d = this.move_.data;
    for (let i = 0; i < this.items.length; i++) {
      const shape = this.items[i];
      if (!shape) continue;
      const o = this.move_.offset(i, 0);
      const k = d[o + 4];
      const radius = shape.radius * k;
      // A little extra room so that shadows of things just out of view still fall into it.
      const far = this.view.distance(d[o], d[o + 1] + shape.centreY * k, d[o + 2], radius + 6);
      if (far < 0 || (radius < 1.2 && far > radius * 420)) continue;
      shape.batch(shape.lodAt(far / k)).push(i);
    }
    for (const b of this.live) b.done();
  }
}
