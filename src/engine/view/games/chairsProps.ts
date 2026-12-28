import * as THREE from 'three';
import { Batch, View } from '../../../models/kit/batch';
import { DataTable } from '../../../models/kit/dataTexture';
import { LOOK_CELLS, makeMaterials, WORLD_MOVE_CELLS } from '../../../models/kit/material';
import { accent, C, darker, metal, primary, Slot } from '../../../models/kit/paint';
import { Sculpt, type V2, type V3 } from '../../../models/kit/sculpt';

/** The things on the stage for musical chairs, made in the same way as everything else in town: chairs, a throne and a giant gramophone. */

/** A painted kitchen chair. The seat is 0.45 m high, as people sit. */
function chair(s: Sculpt) {
  const legs = primary(0.82);
  for (const x of [-0.19, 0.19]) {
    s.box(x, 0, 0.18, 0.055, 0.42, 0.055, legs, { bevel: 0.012, taper: 1.15 });
    s.at(x, 0, -0.19, () => s.box(0, 0, 0, 0.055, 0.96, 0.055, legs, { bevel: 0.012 }), { rx: -0.1 });
  }
  s.box(0, 0.41, 0, 0.48, 0.055, 0.46, primary(), { bevel: 0.02 });
  s.box(0, 0.455, 0.01, 0.38, 0.025, 0.36, accent(), { bevel: 0.012 });
  s.at(0, 0, -0.19, () => {
    s.box(0, 0.8, 0, 0.48, 0.15, 0.05, primary(1.05), { bevel: 0.02 });
    s.box(0, 0.62, 0, 0.42, 0.07, 0.035, primary(), { bevel: 0.012 });
  }, { rx: -0.1 });
  if (s.mid) for (const z of [-0.17, 0.18]) s.box(0, 0.17, z, 0.36, 0.035, 0.03, legs, { bevel: 0.008 });
}

/** For the very last round. */
function throne(s: Sculpt) {
  const gold = metal(C.gold, 0.75), old = metal(darker(C.gold, 0.25), 0.6), velvet = 0xc22f3a;
  s.cyl(0, 0, 0, 0.62, 0.58, 0.08, old, { seg: 24, bevel: 0.02 });
  for (const x of [-0.3, 0.3]) for (const z of [-0.26, 0.26]) s.lathe(x, 0.06, z, [[0.045, 0], [0.075, 0.08], [0.04, 0.18], [0.06, 0.3], [0, 0.3]], gold, { seg: 10 });
  s.box(0, 0.34, 0, 0.74, 0.08, 0.66, gold, { bevel: 0.025 });
  s.box(0, 0.4, 0.02, 0.6, 0.07, 0.56, velvet, { bevel: 0.035 });
  s.at(0, 0.36, -0.3, () => {
    const back: V2[] = [[-0.38, 0], [0.38, 0], [0.42, 0.85], [0.3, 1.12], [0.12, 1.2], [0, 1.42], [-0.12, 1.2], [-0.3, 1.12], [-0.42, 0.85]];
    s.slab(0, 0, 0, back, 0.09, gold, { bevel: 0.025 });
    s.slab(0, 0.12, 0.05, back.map(([x, y]) => [x * 0.76, y * 0.76]), 0.05, velvet, { bevel: 0.02 });
    if (s.mid) for (const [x, y] of [[-0.26, 0.45], [0.26, 0.45], [0, 0.45], [0, 0.75]] as V2[]) s.ball(x * 0.8, y, 0.085, 0.022, gold, { seg: 8 });
    s.ball(0, 1.5, 0, 0.09, metal(C.coral, 0.9), { seg: 12 });
    for (const x of [-0.41, 0.41]) s.ball(x, 0.95, 0, 0.065, gold, { seg: 10 });
  }, { rx: -0.09 });
  for (const x of [-0.37, 0.37]) {
    s.tube([[x, 0.4, 0.26], [x, 0.66, 0.27], [x, 0.7, -0.26]], [0.035, 0.045, 0.04], gold, { seg: 8 });
    s.ball(x, 0.69, 0.28, 0.065, gold, { seg: 10 });
  }
}

/** The box of the gramophone, with its crank and the arm that lies on the record. */
function box(s: Sculpt) {
  const wood = { c: C.wood, shine: 0.25 }, dark = { c: C.woodDark, shine: 0.2 }, brass = metal(C.brass, 0.8);
  s.box(0, 0, 0, 2.3, 0.2, 2.1, dark, { bevel: 0.05 });
  s.box(0, 0.2, 0, 2.05, 0.95, 1.85, wood, { bevel: 0.06, shade: [0.85, 1.05] });
  s.box(0, 1.15, 0, 2.25, 0.14, 2.05, dark, { bevel: 0.05 });
  s.box(0, 0.42, 0.93, 1.5, 0.52, 0.05, darker(C.wood, 0.25), { bevel: 0.02 });
  if (s.mid) for (let i = 0; i < 7; i++) s.box(-0.6 + i * 0.2, 0.47, 0.965, 0.07, 0.42, 0.03, brass, { bevel: 0.01 });
  s.cyl(0, 1.28, 0.1, 0.84, 0.84, 0.06, C.ink, { seg: 28 });
  // The crank.
  s.tube([[1.02, 0.7, 0], [1.45, 0.7, 0], [1.45, 0.32, 0], [1.75, 0.32, 0]], 0.045, brass, { seg: 8 });
  s.ball(1.8, 0.32, 0, 0.1, C.coral, { seg: 10 });
  // The arm, from the back corner to the record.
  s.lathe(-0.85, 1.28, -0.7, [[0.17, 0], [0.13, 0.12], [0.09, 0.4], [0, 0.42]], brass, { seg: 12 });
  s.tube([[-0.85, 1.62, -0.7], [-0.78, 1.66, -0.2], [-0.42, 1.52, 0.3]], [0.06, 0.055, 0.045], brass, { seg: 8, smooth: 8 });
  s.cyl(-0.4, 1.38, 0.32, 0.1, 0.12, 0.12, brass, { seg: 10 });
}

function record(s: Sculpt) {
  s.cyl(0, 0, 0, 0.8, 0.8, 0.035, { c: 0x17181d, shine: 0.45 }, { seg: 32, bevel: 0.008 });
  if (s.mid) for (const r of [0.72, 0.6, 0.48]) s.lathe(0, 0.036, 0, [[r, 0], [r, 0.004], [r - 0.025, 0.004], [r - 0.025, 0]], 0x3a3c46, { seg: 32 });
  s.cyl(0, 0.03, 0, 0.27, 0.27, 0.014, C.coral, { seg: 20 });
  // Off centre, so that it can be seen to turn.
  s.box(0.13, 0.042, 0, 0.14, 0.008, 0.1, C.cream, { bevel: 0.002 });
  s.at(0, 0.038, 0, () => s.box(0.5, 0, 0, 0.42, 0.006, 0.05, 0x8a8d99, { bevel: 0.001 }));
  s.cyl(0, 0.03, 0, 0.035, 0.03, 0.09, metal(C.gold), { seg: 8 });
}

/** A brass flower, made to stand behind the record and face the front. It swells with the beat, so it is a shape of its own. */
function horn(s: Sculpt) {
  const brass = metal(C.gold, 0.8), inside = metal(0xe08a3c, 0.45);
  s.tube([[0, 0, 0], [0, 0.55, -0.16], [0, 1.05, -0.12], [0, 1.4, 0.12]], [0.09, 0.12, 0.17, 0.24], brass, { seg: 14, smooth: 12, caps: 'none' });
  s.at(0, 1.4, 0.12, () => {
    const petals = 9, rings: [r: number, along: number][] = [[0.24, 0], [0.32, 0.4], [0.5, 0.85], [0.86, 1.25], [1.32, 1.5]];
    const at = (k: number, a: number, inner: number): V3 => {
      const i = Math.min(rings.length - 2, Math.floor(k * (rings.length - 1))), f = k * (rings.length - 1) - i;
      const r0 = rings[i][0] + (rings[i + 1][0] - rings[i][0]) * f, y = rings[i][1] + (rings[i + 1][1] - rings[i][1]) * f;
      const r = (r0 - inner) * (1 + 0.13 * k * k * Math.cos(a * petals));
      return [Math.sin(a) * r, Math.cos(a) * r, y];
    };
    s.cloth(54, 12, (u, v) => at(v, u * Math.PI * 2, 0), brass, { closed: true, back: inside });
  }, { rx: -0.32 });
}

const SHAPES = { chair, throne, box, record, horn };
export type Prop = keyof typeof SHAPES;
/** Metres round each one that a camera has to see for it to be drawn. */
const REACH = 3;
const NEAR = 26;

const PAINTS = [0xd9483b, 0x3f77c4, 0x4fa35a, 0xf0913a, 0x2f8f93, 0x7d55b8, 0xf7cf4d, 0xee8fa9].map((c) => new THREE.Color(c));
const CUSHIONS = [0xfaf5e8, 0xf7cf4d, 0xfaf5e8, 0xffd9b0].map((c) => new THREE.Color(c));

/** Draws the props. Each frame, `put` all of them again. */
export class Props {
  readonly object = new THREE.Group();
  private table = new DataTable(WORLD_MOVE_CELLS, 1024);
  private look = new DataTable(LOOK_CELLS, 1024);
  private time = { value: 0 };
  private batches: Record<Prop, [Batch, Batch]>;
  private placed: { prop: Prop; x: number; y: number; z: number }[] = [];
  private view = new View();

  constructor() {
    const materials = makeMaterials('world', {
      uTime: this.time, uNight: { value: 0 }, tMove: this.table.uniform, tLook: this.look.uniform, uSnow: { value: 0 }, uWet: { value: 0 }, uWind: { value: 0 },
    });
    const make = (build: (s: Sculpt) => void, lod: 0 | 1) => {
      const s = new Sculpt(lod);
      build(s);
      const b = new Batch(s.build(), materials);
      this.object.add(b.mesh);
      return b;
    };
    this.batches = Object.fromEntries(Object.entries(SHAPES).map(([name, build]) => [name, [make(build, 0), make(build, 1)]])) as Record<Prop, [Batch, Batch]>;
  }

  clear() { this.placed.length = 0; }

  put(prop: Prop, x: number, y: number, z: number, yaw: number, scale = 1, paint = 0) {
    const i = this.placed.length;
    this.placed.push({ prop, x, y, z });
    this.table.ensure(i + 1);
    this.look.ensure(i + 1);
    this.table.set(i, 0, x, y, z, yaw);
    this.table.set(i, 1, scale, 0, 0, 0);
    this.table.set(i, 2, 0, 0, 0, 0);
    const c = PAINTS[paint % PAINTS.length], a = CUSHIONS[paint % CUSHIONS.length];
    this.look.set(i, Slot.primary - 1, c.r, c.g, c.b, 0);
    this.look.set(i, Slot.accent - 1, a.r, a.g, a.b, 0);
  }

  update(time: number) {
    this.time.value = time;
    this.table.flush();
    this.look.flush();
  }

  prepare(camera: THREE.Camera, pixels?: number) {
    this.view.set(camera, pixels);
    const all = Object.values(this.batches).flat();
    for (const b of all) b.clear();
    this.placed.forEach(({ prop, x, y, z }, i) => {
      const far = this.view.distance(x, y + 0.5, z, REACH);
      if (far >= 0) this.batches[prop][far < NEAR ? 0 : 1].push(i);
    });
    for (const b of all) b.done();
  }
}
