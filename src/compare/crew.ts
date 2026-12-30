import * as THREE from 'three';
import type { Appearance } from '../shared';
import { Batch, View } from '../models/kit/batch';
import { DataTable } from '../models/kit/dataTexture';
import { LOOK_CELLS, PEOPLE_MOVE_CELLS, WORLD_MOVE_CELLS, type SharedUniforms } from '../models/kit/material';
import type { AnyClip } from '../models/people/clips';
import { motion, type Track } from '../models/people/motion';
import { fineMaterials } from './material';

/** Draws the better models, many at once, with the same tables of places and movements as the game. */

const colour = new THREE.Color();
export type Lods = readonly THREE.BufferGeometry[];

export class FinePeople {
  readonly object = new THREE.Group();
  readonly uniforms: SharedUniforms;
  private place = new DataTable(PEOPLE_MOVE_CELLS);
  private look = new DataTable(LOOK_CELLS);
  private m;
  private seen: Batch[];
  private shade: Batch[];
  /** Faces, hair and hats, each drawn for everybody who has it at once. */
  private parts = new Map<string, { seen: Batch[]; shade: Batch }>();
  private batches: Batch[];
  private all: { track: Track; time: number; x: number; y: number; z: number; wears: { seen: Batch[]; shade: Batch }[] }[] = [];
  private view = new View();

  constructor(body: Lods, private reach: readonly number[] = [5, 13, 38]) {
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.place.uniform, tLook: this.look.uniform, tBones: { value: motion().texture } };
    const m = this.m = fineMaterials('people', this.uniforms);
    this.seen = body.map((g) => new Batch(g, m, 'seen', 64));
    // As in the game, a simpler shape throws the shadow.
    this.shade = [2, 3].map((k) => new Batch(body[Math.min(k, body.length - 1)], m, 'shadow', 64));
    this.batches = [...this.seen, ...this.shade];
    this.object.add(...this.batches.map((b) => b.mesh));
  }
  add(a: Appearance, x: number, y: number, z: number, yaw: number, clip: AnyClip, from = 0, build = 1): number {
    const i = this.all.length;
    this.place.ensure(i + 1);
    this.look.ensure(i + 1);
    this.paint(i, a);
    this.place.set(i, 0, x, y, z, yaw);
    this.place.set(i, 2, build, 0, 0, 0);
    this.all.push({ track: motion().tracks[clip], time: from, x, y, z, wears: [] });
    return i;
  }
  paint(i: number, a: Appearance) { [a.skin, a.hairColor, a.topColor, a.legsColor].forEach((hex, c) => { colour.set(hex); this.look.set(i, c, colour.r, colour.g, colour.b, 0); }); }
  /** What somebody has on their neck and head, by name. A shape is only made when the first person needs it. */
  wear(i: number, parts: readonly (readonly [name: string, make: () => Lods])[]) {
    this.all[i].wears = parts.map(([name, make]) => {
      let p = this.parts.get(name);
      if (!p) {
        const lods = make();
        p = { seen: lods.map((g) => new Batch(g, this.m, 'seen')), shade: new Batch(lods[lods.length - 1], this.m, 'shadow') };
        this.parts.set(name, p);
        this.batches.push(...p.seen, p.shade);
        this.object.add(...p.seen.map((b) => b.mesh), p.shade.mesh);
      }
      return p;
    });
  }
  move(i: number, x: number, z: number, yaw: number) {
    const p = this.all[i];
    p.x = x; p.z = z;
    this.place.set(i, 0, x, p.y, z, yaw);
  }
  update(dt: number) {
    this.uniforms.uTime.value += dt;
    this.all.forEach((p, i) => {
      p.time += dt;
      const f = (p.time / p.track.seconds) * p.track.frames;
      this.place.set(i, 1, p.track.first + (f % p.track.frames), 0, 0, 1);
    });
    this.place.flush();
    this.look.flush();
  }
  prepare(camera: THREE.Camera, pixels: number) {
    this.view.set(camera, pixels);
    for (const b of this.batches) b.clear();
    this.all.forEach((p, i) => {
      const d = this.view.distance(p.x, p.y + 0.9, p.z, 2.2, 'middle');
      if (d < 0) return;
      const near = this.reach.findIndex((r) => d < r), k = near < 0 ? 3 : near;
      this.seen[Math.min(this.seen.length - 1, k)].push(i);
      this.shade[d < 18 ? 0 : 1].push(i);
      for (const w of p.wears) { w.seen[Math.min(k, w.seen.length - 1)].push(i); w.shade.push(i); }
    });
    for (const b of this.batches) b.done();
  }
}

export interface Spot { x: number; y?: number; z: number; yaw?: number; tints?: readonly number[] }

/** Buildings, stalls and trees. */
export class FineThings {
  readonly object = new THREE.Group();
  readonly uniforms: SharedUniforms;
  private place = new DataTable(WORLD_MOVE_CELLS);
  private look = new DataTable(LOOK_CELLS);
  private kinds: { batches: Batch[]; at: number[]; spots: Spot[]; radius: number; mid: number; reach: readonly number[] }[] = [];
  private count = 0;
  private view = new View();
  private m;

  constructor() {
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.place.uniform, tLook: this.look.uniform, uSnow: { value: 0 }, uWet: { value: 0 }, uWind: { value: 0.15 } };
    this.m = fineMaterials('world', this.uniforms);
  }
  add(shapes: Lods, spots: Spot[], shadow = true, reach?: readonly number[]) {
    const lods = shapes.filter((g) => g.index!.count);
    const batches = lods.map((g) => new Batch(g, this.m, shadow ? 'both' : 'seen')), at: number[] = [];
    this.object.add(...batches.map((b) => b.mesh));
    for (const s of spots) {
      const i = this.count++;
      at.push(i);
      this.place.ensure(i + 1);
      this.look.ensure(i + 1);
      this.place.set(i, 0, s.x, s.y ?? 0, s.z, s.yaw ?? 0);
      this.place.set(i, 1, 1, 0, (i * 0.618) % 1, 0);
      (s.tints ?? []).forEach((hex, c) => { colour.set(hex); this.look.set(i, 2 + c, colour.r, colour.g, colour.b, 0); });
    }
    this.place.flush();
    this.look.flush();
    const sphere = lods[0].boundingSphere!, r = sphere.radius;
    this.kinds.push({ batches, at, spots, radius: r, mid: sphere.center.y, reach: reach ?? [12 + r * 2, 45 + r * 8] });
  }
  update(dt: number) { this.uniforms.uTime.value += dt; }
  prepare(camera: THREE.Camera, pixels: number) {
    this.view.set(camera, pixels);
    for (const k of this.kinds) {
      for (const b of k.batches) b.clear();
      k.spots.forEach((s, i) => {
        const d = this.view.distance(s.x, (s.y ?? 0) + k.mid, s.z, k.radius + 8);
        // What has no shape for afar isn't drawn there.
        if (d >= 0) k.batches[d < k.reach[0] ? 0 : d < k.reach[1] ? 1 : 2]?.push(k.at[i]);
      });
      for (const b of k.batches) b.done();
    }
  }
}
