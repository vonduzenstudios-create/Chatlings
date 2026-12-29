import * as THREE from 'three';
import { createCheese } from '../../../models';
import type { Models, PlaceOptions } from '../../../shared';
import type { Person } from '../../feed';
import type { CheeseFacts } from '../../games/cheese/cheeseRoll';
import { wheelAt, wheelInWorld } from '../../games/cheese/wheel';
import type { GameStatus } from '../../games/game';
import { HILL, onHill, steepness } from '../../sim/cheeseHill';
import { makeRng } from '../../sim/rng';
import type { GameView } from './index';

/** The cheese, the finish, the flags along the hill, and whatever flies about when somebody goes down. */

const C = (hex: string) => new THREE.Color(hex);
const CHEESE = [C('#f4c02e'), C('#ffe08a')], TURF = [C('#6fa53f'), C('#8a6a43')];
/** Clods and crumbs in the air at once, and how long each of them flies. */
const BITS = 240, FLIES = 1.1;
/** Metres between the flags along the edges. */
const FLAGS = 14;

export class CheeseView implements GameView {
  readonly object = new THREE.Group();
  private wheel = createCheese();
  private props: number[] = [];
  private shown = false;
  private down = new Set<number>();
  private hits = new Set<string>();
  private bits = new Bits();
  private air = 0;

  constructor(private models: Models) {
    this.object.add(this.wheel, this.bits.mesh);
    this.object.visible = false;
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[]) {
    if (!!game !== this.shown) this.setUp(!!game);
    if (!game) return;
    const facts = game.facts as CheeseFacts | null;
    const w = wheelAt(facts?.legs ?? [{ kind: 'wait', at: time, takes: 1, s: 0.5, u: 0 }], time), p = wheelInWorld(w);
    this.wheel.position.set(p.x, p.y, p.z);
    this.wheel.rotation.set(w.roll, p.yaw, -w.lean, 'YZX');
    // Turf flies when it comes down after a hump.
    if (this.air > 0.2 && w.air < 0.05) this.bits.throw(p.x, p.y - 1, p.z, 18, 3.4, TURF);
    this.air = w.air;
    this.bits.update(dt);
    if (!facts) return;
    for (const { id, at } of facts.hits) {
      const key = `${id}/${at}`, who = people[id];
      if (this.hits.has(key) || !who) continue;
      this.hits.add(key);
      if (time - at < 1.5) this.bits.throw(who.x, who.y + 0.8, who.z, 16, 4.2, CHEESE);
    }
    for (const who of people) {
      const falls = who.pose === 'tumble' || who.pose === 'slide';
      if (!falls) { if (this.down.size) this.down.delete(who.id); continue; }
      if (this.down.has(who.id)) continue;
      this.down.add(who.id);
      this.bits.throw(who.x, who.y + 0.15, who.z, 5, 2.4, TURF);
    }
  }

  private setUp(on: boolean) {
    this.shown = this.object.visible = on;
    this.hits.clear();
    this.down.clear();
    const { field } = this.models;
    for (const i of this.props) field.remove(i);
    this.props = [];
    if (!on) return;
    /** `turn` is away from facing down the hill, to the left. */
    const put = (model: string, s: number, u: number, turn = 0, more: Partial<PlaceOptions> = {}) => {
      const p = onHill(s, u);
      this.props.push(field.add(model, { x: p.x, y: p.y, z: p.z, yaw: p.heading + turn, seed: Math.round(s * 7 + u), tilt: turn ? 0 : Math.atan(steepness(s)), ...more }));
    };
    for (const side of [-1, 1]) {
      for (let s = 4; s < HILL.finish - 4; s += FLAGS) put('banner', s, side * (HILL.half + 0.9), Math.PI);
      for (const u of [HILL.half - 0.4, HILL.half - 3, HILL.half - 5.6]) put('hay', HILL.end - 4, side * u, side * u);
      // The finish.
      put('barrel', HILL.finish + 2.5, side * 13.6);
      put('table', HILL.finish + 7, side * 15);
      put('bench', HILL.finish + 11, side * 14.6, side * Math.PI / 2);
    }
    put('cheese_arch', HILL.finish + 0.4, 0, Math.PI);
    // Flowers and tufts to rush past.
    const luck = makeRng(7);
    for (let i = 0; i < 170; i++) put(luck() < 0.45 ? 'flowers' : 'grass_tuft', luck() * (HILL.end - 4), (luck() * 2 - 1) * HILL.half, 0, { scale: 0.7 + luck() * 0.6 });
    // Something soft for the cheese.
    for (let i = -4; i <= 4; i++) put('hay', HILL.finish + 17.5 + Math.abs(i) * -0.35, i * 1.3, i);
    for (let i = -3; i <= 3; i++) { const p = onHill(HILL.finish + 18, i * 1.3 + 0.2); put('hay', HILL.finish + 18, i * 1.3 + 0.2, i * 2, { y: p.y + 1.12 }); }
  }
}

/** Clods of turf, crumbs of cheese, bits of tomato or straws: small lumps that fly up and fall down again. */
export class Bits {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private lumps = Array.from({ length: BITS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, age: FLIES }));
  private next = 0;
  private place = new THREE.Matrix4();

  constructor(shape: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 0)) {
    this.mesh = new THREE.InstancedMesh(shape, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), BITS);
    this.mesh.frustumCulled = false;
    this.update(0);
  }

  throw(x: number, y: number, z: number, count: number, speed: number, colors: THREE.Color[]) {
    for (let i = 0; i < count; i++) {
      const k = this.next, lump = this.lumps[k], turn = Math.random() * Math.PI * 2;
      this.next = (k + 1) % BITS;
      lump.at.set(x, y, z);
      lump.v.set(Math.sin(turn) * speed * Math.random() * 0.7, speed * (0.6 + Math.random() * 0.7), Math.cos(turn) * speed * Math.random() * 0.7);
      lump.size = 0.05 + Math.random() * 0.08;
      lump.age = 0;
      this.mesh.setColorAt(k, colors[i % colors.length]);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    this.lumps.forEach((l, i) => {
      l.age += dt;
      l.v.y -= 9 * dt;
      l.at.addScaledVector(l.v, dt);
      const size = l.age < FLIES ? l.size * Math.min(1, (FLIES - l.age) * 4) : 0;
      this.mesh.setMatrixAt(i, this.place.makeRotationY(l.age * 7 + i).scale(SCALE.setScalar(size)).setPosition(l.at));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const SCALE = new THREE.Vector3();
