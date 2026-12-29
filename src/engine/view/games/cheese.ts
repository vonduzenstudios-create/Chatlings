import * as THREE from 'three';
import { createCheese } from '../../../models';
import type { Models, PlaceOptions } from '../../../shared';
import type { Person } from '../../feed';
import { LET_GO, type CheeseFacts } from '../../games/cheese/cheeseRoll';
import { wheelAt, wheelInWorld } from '../../games/cheese/wheel';
import type { GameStatus } from '../../games/game';
import { BENCHES, BOWL, byHill, SNAP, SPANS, TIER, TRAP, TRAP_AT } from '../../sim/cheeseHill';
import { arcSeats, rowSeats, type Seat } from '../../sim/seats';
import type { Audience } from '../audience';
import { Milk } from './cheeseMilk';
import type { GameView } from './index';

/**
 * What moves on Cheese Mountain: the cheese, which waits in the castle gate all year, the milk, the mousetrap, the people in the
 * stands, and whatever flies about when somebody goes down. Everything that stands still is in sim/places/cheeseMountain.ts.
 */

const C = (hex: string) => new THREE.Color(hex);
const CHEESE = [C('#f4c02e'), C('#ffe08a')], TURF = [C('#6fa53f'), C('#8a6a43')], SPLINTERS = [C('#d9ac6c'), C('#f4c02e'), C('#ffe08a')];
/** Clods and crumbs in the air at once, and how long each of them flies. */
const BITS = 240, FLIES = 1.1;
/** How far the bar leans to the front, ready and shut. */
const READY = 0.05 - TRAP.lean, SHUT = Math.PI - TRAP.lean - 0.08;
const HINGE = {
  x: TRAP_AT.x + Math.sin(TRAP_AT.heading) * (Math.sin(TRAP.lean) * TRAP.hinge - Math.cos(TRAP.lean) * TRAP.out),
  y: TRAP_AT.y + Math.cos(TRAP.lean) * TRAP.hinge + Math.sin(TRAP.lean) * TRAP.out,
  z: TRAP_AT.z + Math.cos(TRAP_AT.heading) * (Math.sin(TRAP.lean) * TRAP.hinge - Math.cos(TRAP.lean) * TRAP.out),
};
const REST: CheeseFacts['legs'] = [{ kind: 'wait', at: 0, takes: 1, s: 0.5, u: 0 }];

/** How far the trap has shut, from 0 to 1, so many seconds after it went off. It bounces once. */
const shut = (t: number) => (t <= 0 ? 0 : t < SNAP.down ? (t / SNAP.down) ** 2 : 1 - 0.09 * Math.abs(Math.sin((t - SNAP.down) * 14)) * Math.exp(-(t - SNAP.down) * 7));

export class CheeseView implements GameView {
  readonly object = new THREE.Group();
  private wheel = createCheese();
  private milk = new Milk();
  private down = new Set<number>();
  private hits = new Set<string>();
  private bits = new Bits();
  private air = 0;
  private on = false;
  private bar: number;
  /** How far the trap is shut. */
  private trap = 0;
  /** The stands, and which metre of the run each of them is at. */
  private stands: { id: number; s: number; near: number }[];

  constructor(private models: Models, private audience: Audience) {
    this.object.add(this.wheel, this.bits.mesh, this.milk.object);
    this.bar = models.field.add('mousetrap_bar', this.barAt(0));
    const stand = (s: number, near: number, seats: Seat[], full: number) => ({ id: audience.add(seats, { full, seed: Math.round(s) + 40 }), s, near });
    const bowl = (from: number, to: number) => arcSeats({ x: BOWL.x, z: BOWL.z, r: BOWL.inner + 0.3 + TIER.deep * 0.55, y: BOWL.y + TIER.first, rows: BOWL.rows, rise: TIER.rise, deep: TIER.deep, from: BOWL.heading + from, to: BOWL.heading + to });
    /** Rows on something that stands `y` above the run. `turn` is away from looking down the hill, to the left. */
    const rows = (s: number, u: number, turn: number, wide: number, y: number, many = 1, more = {}) => {
      const p = byHill(s, u);
      return rowSeats({ x: p.x, z: p.z, yaw: p.heading + turn, wide, y, rows: many, rise: 0, deep: 1, ...more });
    };
    const inCastle = [-10, -18, -26].flatMap((s) => [-1, 1].flatMap((side) => rows(s, side * 16.9, side * Math.PI / 2, 7.6, 80, 1, { apart: 0.95 })));
    this.stands = [
      stand(185, 60, bowl(BOWL.from, BOWL.to), 0.92),
      stand(186, 60, bowl(-BOWL.to, -BOWL.from), 0.92),
      stand(74, 26, BENCHES.at.flatMap((s) => { const p = byHill(s, BENCHES.u); return rowSeats({ x: p.x, z: p.z, yaw: p.heading + Math.PI / 2, wide: 7.6, y: p.y + 0.35, rows: 5, rise: 0.6, deep: 1.05 }); }), 0.94),
      ...SPANS.map(({ s }) => stand(s, 30, [0, Math.PI].flatMap((turn) => rows(s + (turn ? -1.6 : 1.6), 0, turn, 15, byHill(s, 0).y + 19.15)), 0.9)),
      stand(-2, 24, [...inCastle, ...rows(-0.6, 8.6, 0, 9, 88), ...rows(-0.6, -8.6, 0, 9, 88)], 0.9),
    ];
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    this.milk.update(time, night);
    if (!!game !== this.on) {
      this.on = !!game;
      this.hits.clear();
      this.down.clear();
      for (const { id } of this.stands) this.audience.fill(id, game ? 1 : 0);
    }
    const facts = (game?.facts ?? null) as CheeseFacts | null;
    const w = wheelAt(facts?.legs ?? REST, time), p = wheelInWorld(w);
    this.wheel.position.set(p.x, p.y, p.z);
    this.wheel.rotation.set(w.roll, p.yaw, -w.lean, 'YZX');
    this.setTrap(dt, time, facts);
    this.cheer(time, facts);
    this.bits.update(dt);
    // Turf flies when it comes down after a hump.
    if (this.air > 0.2 && w.air < 0.05) this.bits.throw(p.x, p.y - 1, p.z, 18, 3.4, TURF);
    this.air = w.air;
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

  private barAt(k: number): PlaceOptions { return { ...HINGE, yaw: TRAP_AT.heading + Math.PI, tilt: READY + (SHUT - READY) * k }; }

  /** The mousetrap goes off when the race has been won, and somebody winds it up again before the next one. */
  private setTrap(dt: number, time: number, facts: CheeseFacts | null) {
    const before = this.trap;
    if (facts) this.trap = facts.wonAt === null ? 0 : shut(time - facts.wonAt - SNAP.after);
    else this.trap = Math.max(0, before - dt / SNAP.up);
    if (this.trap === before) return;
    this.models.field.move(this.bar, this.barAt(this.trap));
    if (before < 0.9 && this.trap >= 0.9 && dt < 1) for (const u of [-5, 0, 5]) { const p = byHill(206.5, u); this.bits.throw(p.x, p.y + 2.2, p.z, 26, 9, SPLINTERS); }
  }

  /** Everybody cheers when the race comes past, and all of them when it is won. */
  private cheer(time: number, facts: CheeseFacts | null) {
    for (const { id, s, near } of this.stands) {
      let mood = 0.12;
      if (facts?.wonAt != null) mood = 1;
      else if (facts && time > facts.letGo - LET_GO * 0.3) {
        const off = facts.lead - s;
        mood = Math.max(0.25, 1 - Math.abs(off) / near);
        // Those at the start see the cheese go.
        if (s < 0 && time < facts.letGo + 3) mood = 0.95;
      }
      this.audience.cheer(id, mood);
    }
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
