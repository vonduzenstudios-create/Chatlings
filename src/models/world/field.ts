import * as THREE from 'three';
import type { Field, FieldClimate, PlaceOptions } from '../../shared';
import { MODELS, type ModelId } from '../catalogue';
import { Batch, View, type Daylight } from '../kit/batch';
import { DataTable } from '../kit/dataTexture';
import { fineMaterials } from '../fine/material';
import { LOOK_CELLS, makeMaterials, WORLD_MOVE_CELLS, type MaterialSet, type SharedUniforms } from '../kit/material';
import { Slot } from '../kit/paint';
import { rng } from '../kit/rng';
import { Sculpt, type Lod } from '../kit/sculpt';
import { Growing } from './growing';
import { cardKind, Cards, FADE, melts, SMALL_GONE, type CardBatch, type CardKind, type Melting } from './cards';
import { Drifting } from './drift';
import { bareness, leafColor, LOW } from './foliage';
import { TILE } from '../fine/tiles';
import { RECIPES } from './registry';
import { Structure } from './structure';

/** One shape at three levels of detail, each built the first time it is needed. */
class Shape {
  private batches: (Batch | undefined)[] = [];
  private radii = 0;
  private leafy: boolean;
  private simple?: THREE.BufferGeometry;
  private shadow?: Batch;
  /** Whether it is shown as a card from far away, and of which kind. */
  readonly card: CardKind | undefined;
  readonly centreY: number;
  readonly radius: number;
  /** How many there have been. */
  uses = 0;

  constructor(readonly id: ModelId, readonly variant: number, private field: WorldField) {
    const m = MODELS[id];
    this.centreY = m.h / 2;
    this.radius = Math.hypot(m.w, m.d, m.h) / 2 + 0.3;
    this.radii = this.radius;
    this.card = cardKind(id);
    this.leafy = RECIPES[id].made?.primary === TILE.leaf;
  }
  /** Its own shape with few enough leaves for the street. Cards show pictures of it. */
  get street() { return (this.simple ??= buildModel(this.id, this.variant, 1)); }
  /** Draws only the shadows of trees that are shown as cards. */
  shade(): Batch {
    if (!this.shadow) {
      this.shadow = new Batch(this.street, this.field.materials, 'shadow');
      this.shadow.introduce(NOBODY);
      this.shadow.mesh.name = `${this.id}_${this.variant}_shade`;
      this.field.object.add(this.shadow.mesh);
      this.field.live.push(this.shadow);
    }
    return this.shadow;
  }
  batch(lod: Lod): Batch {
    let b = this.batches[lod];
    if (!b) {
      b = new Batch(lod === 1 && this.card ? this.street : buildModel(this.id, this.variant, lod), lod === 2 ? this.field.farMaterials : this.card ? this.field.leafMaterials[lod] : this.field.materials, RECIPES[this.id].shadow === false ? 'seen' : 'both', Math.max(16, this.uses));
      b.introduce(NOBODY);
      b.mesh.name = `${this.id}_${this.variant}_${lod}`;
      this.batches[lod] = b;
      this.field.object.add(b.mesh);
      this.field.live.push(b);
    }
    return b;
  }
  /** The same for what grows wild, where there can be hundreds at once. */
  wildLodAt(distance: number): Lod {
    return distance < 9 + this.radii * 2.2 ? 0 : distance < 26 + this.radii * 6 ? 1 : 2;
  }
  /** How far away each level of detail holds up, bigger things for longer. */
  lodAt(distance: number): Lod {
    // Every leaf of a tree is a shape of its own, so big trees change sooner. Small ones have few enough.
    const k = !this.leafy ? 1 : this.radii > 3.2 ? 0.6 : 1.8;
    return distance < 14 + this.radii * 5 * k ? 0 : distance < 50 + this.radii * 14 * k || NO_CARD.has(this.id) ? 1 : 2;
  }
}

/** A shape that is still being built, for one instance only. */
class Unfinished extends Shape {
  private grown: (Growing | undefined)[] = [];
  private made: (Batch | undefined)[] = [];
  share = 0;

  constructor(id: ModelId, variant: number, private within: WorldField) { super(id, variant, within); }
  override readonly card = undefined;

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

/** The first instance is never seen. See Batch.introduce. */
const NOBODY = 0;

/** From here on a grove is all cards, and further away than the other nobody can see a tree. */
const ALL_CARDS = 330, FARTHEST_WOOD = 5200;
/** Trees with a glow of their own, which a picture wouldn't have. There are only a few, so they keep their leaves at any distance. */
const NO_CARD = new Set<ModelId>(['tree_moonwood', 'tree_elder']);

/** Everything whose leaves change with the seasons. */
const SEASONAL = new Set<ModelId>(['tree_oak', 'tree_street', 'tree_birch', 'tree_maple', 'tree_forest_oak', 'bush', 'grass_tuft', 'flowers', 'tree_willow', 'tree_poplar', 'gorse', 'tall_grass', 'hedgerow', 'wildflowers']);

/** Those that stand bare in winter. */
const SHEDS: ReadonlySet<ModelId> = new Set([...SEASONAL].filter((id) => !LOW.has(id)));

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
  /** What comes off all plants and drifts through the air. */
  readonly drift = new Drifting();
  /** The time of year that the plants show now. */
  private year = NaN;

  /** Groves of wild plants: where each is, and which instances. The tall ones come first, then the low ones that have cards. */
  private groves: { x: number; y: number; z: number; r: number; from: number; tall: number; bushes: number; to: number; year: number }[] = [];
  private melting: Melting = { uLens: { value: 1 }, uCards: { value: 0 } };
  private cards: Cards;
  /** One list for all cards of a kind. There are none before their pictures are there. */
  private cardBatches: CardBatch | null = null;
  /** For whatever has a card: its full shape and the simpler one, which melt into each other. */
  readonly leafMaterials: readonly [MaterialSet, MaterialSet];

  constructor() {
    this.object.name = 'field';
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.move_.uniform, tLook: this.look.uniform, uSnow: { value: 0 }, uWet: { value: 0 }, uWind: { value: 0.15 } };
    this.materials = fineMaterials('world', this.uniforms);
    this.farMaterials = makeMaterials('world', this.uniforms);
    this.leafMaterials = [this.leaves(0), this.leaves(1)];
    this.cards = new Cards(SHEDS, (id) => RECIPES[id].variants ?? 1, this.uniforms, this.melting);
    this.move_.set(NOBODY, 0, 0, -5000, 0, 0);
  }

  private leaves(lod: 0 | 1): MaterialSet {
    const { main, depth } = fineMaterials('world', this.uniforms);
    return { main: melts(main, lod, this.melting), depth };
  }

  /** Takes the pictures for the cards. Until all are there, simpler shapes stand in for them. */
  *photograph(renderer: THREE.WebGLRenderer): Generator<void> {
    const shapes = (Object.keys(RECIPES) as ModelId[]).filter(cardKind).flatMap((id) => Array.from({ length: RECIPES[id].variants ?? 1 }, (_, v) => this.shape(id, v)));
    yield* this.cards.paint(renderer, function* () { for (const { id, variant, street, radius, centreY } of shapes) yield { id, variant, shape: street, half: radius, middle: centreY }; }());
    this.showCards();
  }

  private showCards() {
    this.melting.uCards.value = 1;
    const all = (kind: CardKind) => {
      const b = new Batch(this.cards.corners, this.cards.materials[kind], 'seen', 4096);
      b.mesh.name = `cards_${kind}`;
      this.object.add(b.mesh);
      this.live.push(b);
      return b;
    };
    this.cardBatches ??= { tall: all('tall'), small: all('small') };
  }

  private shape(id: ModelId, variant: number): Shape {
    const key = `${id}/${variant}`;
    let shape = this.shapes.get(key);
    if (!shape) this.shapes.set(key, (shape = new Shape(id, variant, this)));
    return shape;
  }

  /** What stands in town comes first, and then whatever else there is, for the arena and the games. */
  *rehearse() {
    const all = function* (shape: Shape) {
      for (const lod of shape.card ? [0, 1] as const : [0, 1, 2] as const) yield void shape.batch(lod);
      if (shape.card) yield void shape.shade();
    };
    for (const shape of this.shapes.values()) yield* all(shape);
    for (const id of Object.keys(RECIPES) as ModelId[]) for (let v = 0; v < (RECIPES[id].variants ?? 1); v++) yield* all(this.shape(id, v));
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
    const tints = recipe.tints?.(r) ?? (shape.card ? { primary: 0xffffff } : {});
    this.tint(i, tints);
    this.move_.data[o + 3] = 0;
    if (shape.card) this.move_.set(i, 3, this.cards.albums[shape.card].sheet(id, variant), shape.radius, shape.centreY, shape.radius);
    this.write(i, at);
    const seasonal = SEASONAL.has(id), own = seasonal ? rng(seed + 77)() : 1;
    this.drift.count(id, own, seasonal, at.x, at.z, 1);
    if (seasonal) {
      this.plants.set(i, { id, color: tints.primary ?? 0, own });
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
    const order = Array.from({ length: count }, (_, k) => first + k), low = (k: number) => k >= first + tall && cardKind(kinds[data[k * 6]] as ModelId) === 'small';
    const sorted = [...order.slice(0, tall), ...order.filter(low), ...order.slice(tall).filter((k) => !low(k))];
    for (const k of sorted) {
      const o = k * 6, [x, y, z] = [data[o + 1], data[o + 2], data[o + 3]], i = this.add(kinds[data[o]], { x, y, z, yaw: data[o + 4], scale: data[o + 5], seed: Math.floor(Math.abs(x * 31 + z * 17)) });
      const plant = this.plants.get(i);
      if (plant) { this.wild.set(i, plant); this.plants.delete(i); }
      box.expandByPoint(spot.set(x, y, z));
    }
    // Nothing else has to catch up with the year because of them.
    Object.assign(this, { free, year });
    const { x, y, z } = box.getCenter(spot);
    this.groves.push({ x, y: y + 4, z, r: box.min.distanceTo(box.max) / 2 + 8, from, tall: from + tall, bushes: from + tall + order.filter(low).length, to: from + count, year: NaN });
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
    const o = this.move_.offset(handle, 0), { data } = this.move_, plant = this.plants.get(handle);
    this.drift.count(shape.id, plant?.own ?? 1, !!plant, data[o], data[o + 2], -1);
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
    this.melting.uLens.value = this.view.lens;
    if (daylight) this.cards.sun.value.copy(daylight.towards);
    const pictures = this.cardBatches;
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
      if (far < 0 || far > radius * (shape.card ? 1200 : 420) || this.view.lost(x, y, z, radius)) continue;
      if (pictures && shape.card && !tilt) this.leafy(pictures[shape.card], i, shape, far / k, x, y, z, radius);
      else shape.batch(pictures && shape.card ? (Math.min(1, shape.lodAt(far / k)) as Lod) : shape.lodAt(far / k)).push(i, this.view.shades(x, y, z, radius));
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
      if (away > ALL_CARDS) {
        for (let i = g.from; i < g.tall; i++) (pictures?.tall ?? this.items[i]!.batch(2)).push(i, false);
        if (pictures && away < SMALL_GONE[1]) for (let i = g.tall; i < g.bushes; i++) pictures.small.push(i, false);
        continue;
      }
      for (let i = g.from; i < g.to; i++) {
        const shape = this.items[i]!, o = this.move_.offset(i, 0), k = d[o + 4], radius = shape.radius * k, x = d[o], y = d[o + 1] + shape.centreY * k, z = d[o + 2];
        const far = this.view.distance(x, y, z, radius + 6);
        if (far < 0) continue;
        if (pictures && shape.card) this.leafy(pictures[shape.card], i, shape, far / k, x, y, z, radius);
        else if (far < radius * 260) shape.batch(shape.wildLodAt(far / k)).push(i, this.view.shades(x, y, z, radius));
      }
    }
    // Leaves that have just turned go to the graphics card now, before anything is drawn.
    this.move_.flush();
    this.look.flush();
    for (const b of this.live) b.done();
  }
  /** Shows a plant that has a card, as two things at once while one melts into the other. */
  private leafy(cards: Batch, i: number, shape: Shape, far: number, x: number, y: number, z: number, radius: number) {
    const a = FADE.a(shape.radius), b = FADE.b(shape.radius), shades = this.view.shades(x, y, z, radius);
    if (far < a * FADE.aTo) shape.batch(0).push(i, shades);
    if (far > a && far < b) shape.batch(1).push(i, shades);
    else if (far >= b && shades) shape.shade().push(i);
    if (far > b * FADE.bFrom) cards.push(i, false);
  }
}
