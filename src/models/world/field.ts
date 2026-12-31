import * as THREE from 'three';
import type { Field, FieldClimate, PlaceOptions } from '../../shared';
import { MODELS, type ModelId } from '../catalogue';
import { Batch, View, type Daylight } from '../kit/batch';
import { DataTable } from '../kit/dataTexture';
import { fineMaterials } from '../fine/material';
import { LOOK_CELLS, makeMaterials, WORLD_MOVE_CELLS, type MaterialSet, type SharedUniforms } from '../kit/material';
import { C, primary, Slot } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, Sculpt, type Lod } from '../kit/sculpt';
import { Growing } from './growing';
import { bareness, leafColor, LOW } from './foliage';
import { TILE } from '../fine/tiles';
import { RECIPES } from './registry';
import { Structure } from './structure';

/** One shape at three levels of detail, each built the first time it is needed. */
class Shape {
  private batches: (Batch | undefined)[] = [];
  private radii = 0;
  private leafy: boolean;
  readonly centreY: number;
  readonly radius: number;
  /** How many there have been. */
  uses = 0;

  constructor(readonly id: ModelId, readonly variant: number, private field: WorldField) {
    const m = MODELS[id];
    this.centreY = m.h / 2;
    this.radius = Math.hypot(m.w, m.d, m.h) / 2 + 0.3;
    this.radii = this.radius;
    this.leafy = RECIPES[id].made?.primary === TILE.leaf;
  }
  /** The simplest shape there is, a dozen triangles, for trees that are kilometres away. */
  speck(): Batch {
    let b = this.batches[SPECK];
    if (!b) {
      b = this.batches[SPECK] = new Batch(speckOf(this.id), this.field.farMaterials, 'seen', 256);
      b.introduce(NOBODY);
      this.field.object.add(b.mesh);
      this.field.live.push(b);
    }
    return b;
  }
  batch(lod: Lod): Batch {
    let b = this.batches[lod];
    if (!b) {
      b = new Batch(buildModel(this.id, this.variant, lod), lod === 2 ? this.field.farMaterials : this.field.materials, RECIPES[this.id].shadow === false ? 'seen' : 'both', Math.max(16, this.uses));
      b.introduce(NOBODY);
      b.mesh.name = `${this.id}_${this.variant}_${lod}`;
      this.batches[lod] = b;
      this.field.object.add(b.mesh);
      this.field.live.push(b);
    }
    return b;
  }
  /** The same for what grows wild, where there can be hundreds at once. */
  wildLodAt(distance: number): Lod | typeof SPECK {
    return distance < 9 + this.radii * 2.2 ? 0 : distance < 26 + this.radii * 6 ? 1 : distance < 240 ? 2 : SPECK;
  }
  /** How far away each level of detail holds up, bigger things for longer. */
  lodAt(distance: number): Lod {
    // Every leaf of a tree is a shape of its own, so big trees change sooner. Small ones have few enough.
    const k = !this.leafy ? 1 : this.radii > 3.2 ? 0.6 : 1.8;
    return distance < 14 + this.radii * 5 * k ? 0 : distance < 50 + this.radii * 14 * k ? 1 : 2;
  }
}

/** A shape that is still being built, for one instance only. */
class Unfinished extends Shape {
  private grown: (Growing | undefined)[] = [];
  private made: (Batch | undefined)[] = [];
  share = 0;

  constructor(id: ModelId, variant: number, private within: WorldField) { super(id, variant, within); }

  override batch(lod: Lod): Batch {
    let b = this.made[lod];
    if (!b) {
      const shape = buildModel(this.id, this.variant, lod), { min, max } = shape.boundingBox!;
      const g = (this.grown[lod] = new Growing(shape, min.y, max.y));
      b = this.made[lod] = new Batch(g.geometry, lod === 2 ? this.within.farMaterials : this.within.materials, 'both', 1);
      b.introduce(NOBODY);
      this.within.object.add(b.mesh);
      this.within.live.push(b);
    }
    const grown = this.grown[lod]!;
    grown.set(this.share);
    b.mesh.geometry.setDrawRange(0, grown.geometry.drawRange.count);
    return b;
  }

  dispose() {
    for (const b of this.made) if (b) {
      this.within.object.remove(b.mesh);
      this.within.live.splice(this.within.live.indexOf(b), 1);
      b.mesh.geometry.dispose();
    }
  }
}

/** One step below the least detail that models have. */
const SPECK = 3;
const NEEDLES = new Set<ModelId>(['tree_pine', 'tree_tall_pine', 'snow_fir']);
/** A tree as a cone or a lump, in the colours that its simplest model has. */
function speckOf(id: ModelId): THREE.BufferGeometry {
  const { w, h } = MODELS[id], s = new Sculpt(2), r = w * 0.46, needles = NEEDLES.has(id);
  const model = buildModel(id, 0, 2), at = model.getAttribute('position'), color = model.getAttribute('aColor'), mat = model.getAttribute('aMat'), mean = new THREE.Color(0, 0, 0);
  let n = 0, own = 0;
  for (let i = 0; i < at.count; i++) if (at.getY(i) > h * 0.4) { mean.r += color.getX(i); mean.g += color.getY(i); mean.b += color.getZ(i); own += Number(mat.getX(i) === Slot.primary); n++; }
  const paint = id === 'snow_fir' ? { c: 0x9dbcc0 } : own ? primary() : { c: mean.multiplyScalar(1 / Math.max(1, n)).getHex() };
  const lump = (x: number, y: number, z: number, k: number, up: number) => s.blob(x, y, z, [k, up, k], paint, { detail: 2, shade: [0.6, 1.3] });
  // A few lumps look more like a tree than one, and a trunk keeps it from floating.
  const shape = () => {
    if (needles) s.lathe(0, 0, 0, [[r, h * 0.13], [r * 0.52, h * 0.5], [r * 0.6, h * 0.48], [0, h]], paint, { seg: 9, shade: [0.7, 1.2] });
    else if (h > w * 2.4) lump(0, h * 0.58, 0, r, h * 0.42);
    else { lump(0, h * 0.7, 0, r * 0.72, h * 0.27); lump(r * 0.45, h * 0.53, r * 0.2, r * 0.58, h * 0.2); lump(-r * 0.4, h * 0.5, -r * 0.3, r * 0.62, h * 0.21); }
  };
  s.cyl(0, 0, 0, w * 0.05, w * 0.035, h * 0.5, id === 'tree_birch' ? 0xe4ddcd : C.bark, { seg: 3 });
  if (SEASONAL.has(id)) s.moving(Motion.sway, [0, h * 0.2, 0], () => s.shedding([0, h * 0.5, 0], shape)); else shape();
  return s.build();
}

/** The first instance is never seen. See Batch.introduce. */
const NOBODY = 0;

/** From here on all trees of a grove are specks, and further away than the other nobody can see one. */
const ALL_SPECKS = 330, FARTHEST_WOOD = 5200;

const SEASONAL = new Set<ModelId>(['tree_oak', 'tree_street', 'tree_birch', 'tree_maple', 'tree_forest_oak', 'bush', 'grass_tuft', 'flowers', 'tree_willow', 'tree_poplar', 'gorse', 'tall_grass', 'hedgerow', 'wildflowers']);

/** Builds the geometry of one model. Also used by the model viewer and the tests. */
export function buildModel(id: ModelId, variant: number, lod: Lod): THREE.BufferGeometry {
  // From afar nobody can tell what it is made of.
  const s = lod === 2 ? new Sculpt(lod) : new Structure(lod, RECIPES[id].made, Math.max(MODELS[id].w, MODELS[id].h));
  RECIPES[id].build(s, variant);
  return s.build();
}

/** Draws all buildings, trees, props and vehicles with one material. */
export class WorldField implements Field {
  readonly object = new THREE.Group();
  readonly materials: MaterialSet;
  readonly farMaterials: MaterialSet;
  /** @internal */ readonly live: Batch[] = [];

  private move_ = new DataTable(WORLD_MOVE_CELLS);
  private look = new DataTable(LOOK_CELLS);
  private uniforms: SharedUniforms & Required<Pick<SharedUniforms, 'uSnow' | 'uWet' | 'uWind'>>;
  private shapes = new Map<string, Shape>();
  private items: (Shape | null)[] = [null];
  private free: number[] = [];
  private view = new View();
  /** Everything whose leaves change with the seasons: its model, its own colour, and a number of its own from 0 to 1. */
  private plants = new Map<number, { id: ModelId; color: number; own: number }>();
  /** The same for those in groves, which only change when somebody looks. */
  private wild = new Map<number, { id: ModelId; color: number; own: number }>();
  /** The time of year that the plants show now. */
  private year = NaN;

  /** Groves of wild plants: where each is, and which instances. The tall ones come first. */
  private groves: { x: number; y: number; z: number; r: number; from: number; tall: number; to: number; year: number }[] = [];

  constructor() {
    this.object.name = 'field';
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.move_.uniform, tLook: this.look.uniform, uSnow: { value: 0 }, uWet: { value: 0 }, uWind: { value: 0.15 } };
    this.materials = fineMaterials('world', this.uniforms);
    this.farMaterials = makeMaterials('world', this.uniforms);
    this.move_.set(NOBODY, 0, 0, -5000, 0, 0);
  }

  private shape(id: ModelId, variant: number): Shape {
    const key = `${id}/${variant}`;
    let shape = this.shapes.get(key);
    if (!shape) this.shapes.set(key, (shape = new Shape(id, variant, this)));
    return shape;
  }

  /** What stands in town comes first, and then whatever else there is, for the arena and the games. */
  *rehearse() {
    for (const shape of this.shapes.values()) for (const lod of [0, 1, 2] as const) yield void shape.batch(lod);
    for (const id of Object.keys(RECIPES) as ModelId[]) for (let v = 0; v < (RECIPES[id].variants ?? 1); v++) for (const lod of [0, 1, 2] as const) yield void this.shape(id, v).batch(lod);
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
    const shape = this.shape(id, variant);
    shape.uses++;

    const i = this.free.pop() ?? this.items.length;
    this.items[i] = shape;
    this.move_.ensure(i + 1);
    this.look.ensure(i + 1);
    const o = this.move_.offset(i, 1);
    this.move_.data[o + 1] = 0;
    this.move_.data[o + 2] = r();
    const tints = recipe.tints?.(r) ?? {};
    this.tint(i, tints);
    this.move_.data[o + 3] = 0;
    this.write(i, at);
    if (SEASONAL.has(id)) {
      this.plants.set(i, { id, color: tints.primary ?? 0, own: rng(seed + 77)() });
      // Added while the year is under way, so it has to catch up with the others.
      this.year = NaN;
    }
    return i;
  }

  /** Plants a whole grove, which stays for good: `count` plants with six numbers each, from `first` on. They are which of `kinds`, x, y, z, heading and size. The first `tall` of them can be seen from kilometres away. */
  plant(kinds: readonly string[], data: Float32Array, first: number, count: number, tall: number) {
    if (!count) return;
    const from = this.items.length, box = new THREE.Box3(), spot = new THREE.Vector3();
    this.move_.ensure(from + count);
    this.look.ensure(from + count);
    const { free, year } = this;
    // They have to lie side by side, so no gaps are filled.
    this.free = [];
    for (let k = first; k < first + count; k++) {
      const o = k * 6, [x, y, z] = [data[o + 1], data[o + 2], data[o + 3]], i = this.add(kinds[data[o]], { x, y, z, yaw: data[o + 4], scale: data[o + 5], seed: Math.floor(Math.abs(x * 31 + z * 17)) });
      const plant = this.plants.get(i);
      if (plant) { this.wild.set(i, plant); this.plants.delete(i); }
      box.expandByPoint(spot.set(x, y, z));
    }
    // Nothing else has to catch up with the year because of them.
    Object.assign(this, { free, year });
    const { x, y, z } = box.getCenter(spot);
    this.groves.push({ x, y: y + 4, z, r: box.min.distanceTo(box.max) / 2 + 8, from, tall: from + tall, to: from + count, year: NaN });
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
    if (at.climb !== undefined) d[this.move_.offset(i, 1) + 3] = 10 + at.climb;
    d[o + 8] = at.tilt ?? 0; d[o + 9] = at.tips ?? 0;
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

  grow(handle: number, share: number) {
    const shape = this.items[handle];
    if (!shape) return;
    if (share >= 1) {
      if (!(shape instanceof Unfinished)) return;
      shape.dispose();
      const whole = (this.items[handle] = this.shape(shape.id, shape.variant));
      whole.uses++;
      return;
    }
    const unfinished = shape instanceof Unfinished ? shape : new Unfinished(shape.id, shape.variant, this);
    unfinished.share = share;
    this.items[handle] = unfinished;
  }

  remove(handle: number) {
    const shape = this.items[handle];
    if (shape instanceof Unfinished) shape.dispose();
    if (!shape) return;
    this.items[handle] = null;
    this.plants.delete(handle);
    this.free.push(handle);
  }

  setNight(night: number) {
    this.uniforms.uNight.value = night;
  }

  setClimate({ year, snowCover, wetness, wind }: FieldClimate) {
    this.uniforms.uSnow.value = snowCover;
    this.uniforms.uWet.value = wetness;
    this.uniforms.uWind.value = wind;
    // Leaves turn over hours, so a few small steps a minute are enough.
    if (Math.abs(year - this.year) < 0.001) return;
    this.year = year;
    for (const [i, plant] of this.plants) this.age(i, plant);
  }

  /** Gives a plant its leaves for this time of year. */
  private age(i: number, { id, color, own }: { id: ModelId; color: number; own: number }) {
    if (color) this.tint(i, { primary: leafColor(id, color, own, this.year) });
    if (LOW.has(id)) return;
    this.move_.data[this.move_.offset(i, 1) + 3] = bareness(own, this.year);
    this.move_.touch(i);
  }

  update(dt: number) {
    this.uniforms.uTime.value += dt;
    this.move_.flush();
    this.look.flush();
  }

  prepare(camera: THREE.Camera, pixels?: number, daylight: Daylight | null = null) {
    this.view.set(camera, pixels);
    this.view.daylight = daylight;
    for (const b of this.live) b.clear();
    const d = this.move_.data;
    let next = 0, turned = 0;
    for (let i = 0; i < this.items.length; i++) {
      // Groves have a way of their own, below.
      if (next < this.groves.length && i === this.groves[next].from) { i = this.groves[next++].to - 1; continue; }
      const shape = this.items[i];
      if (!shape) continue;
      const o = this.move_.offset(i, 0);
      const k = d[o + 4];
      const radius = shape.radius * k;
      // A little extra room so that shadows of things just out of view still fall into it.
      const up = shape.centreY * k, tilt = d[o + 8], over = tilt && Math.sin(tilt) * up, way = d[o + 3] + d[o + 9];
      const x = d[o] + over * Math.sin(way), y = d[o + 1] + up * Math.cos(tilt), z = d[o + 2] + over * Math.cos(way);
      const far = this.view.distance(x, y, z, radius + 6);
      // Whatever would be a speck of a few pixels is left out.
      if (far < 0 || far > radius * 420 || this.view.lost(x, y, z, radius)) continue;
      shape.batch(shape.lodAt(far / k)).push(i, this.view.shades(x, y, z, radius));
    }
    for (const g of this.groves) {
      const away = this.view.distance(g.x, g.y, g.z, g.r);
      if (away < 0 || away > FARTHEST_WOOD || this.view.lost(g.x, g.y, g.z, g.r)) continue;
      // Its leaves turn a little at a time, or at once if they are far behind.
      const late = Math.abs(g.year - this.year);
      if (!(late < 0.002) && (!(late < 0.03) || turned++ < 4)) {
        g.year = this.year;
        for (let i = g.from; i < g.to; i++) { const plant = this.wild.get(i); if (plant) this.age(i, plant); }
      }
      if (away > ALL_SPECKS) {
        // They stand in no order, so when the last ones are left out one by one the wood only grows a little thinner.
        const last = g.from + Math.ceil((g.tall - g.from) * Math.max(0.4, Math.min(1, 1.35 - away / 3200)));
        for (let i = g.from; i < last; i++) this.items[i]!.speck().push(i, false);
        continue;
      }
      for (let i = g.from; i < g.to; i++) {
        const shape = this.items[i]!, o = this.move_.offset(i, 0), k = d[o + 4], radius = shape.radius * k, x = d[o], y = d[o + 1] + shape.centreY * k, z = d[o + 2];
        const far = this.view.distance(x, y, z, radius + 6);
        if (far < 0 || far > radius * 260) continue;
        const lod = shape.wildLodAt(far / k);
        if (lod === SPECK) { if (i < g.tall) shape.speck().push(i, false); } else shape.batch(lod).push(i, this.view.shades(x, y, z, radius));
      }
    }
    // Leaves that have just turned go to the graphics card now, before anything is drawn.
    this.move_.flush();
    this.look.flush();
    for (const b of this.live) b.done();
  }
}
