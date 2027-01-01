import * as THREE from 'three';
import type { Shot } from '../../arena/fighter';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import type { FightKind } from '../../games/tomato/kinds';
import { ARRIVES, BOWL, fromMiddle, FOUNT, GIANT, giantAt, HEAP, heaped, heapOf, LORRY, lorryAt, POURS, TIPS_AT, washedTo, WASHES, YARD, type Giant, type Lorry as Trip, type TomatoFacts } from '../../games/tomato/yard';
import { makeRng } from '../../sim/rng';
import { inSquare } from '../../sim/world';
import { Bits } from './cheese';
import type { GameView } from './index';
import { Puffs } from './puffs';
import { GIANT_DRAWN, makeLook, type FightLook } from './tomatoLooks';
import { HINGE, Lorry, Pulp, Tomatoes } from './tomatoProps';

/** The tomato fight: lorries, heaps, tomatoes in the air, and what becomes of them. In summer all of it is water balloons, and in winter snow. */

const C = (hex: string) => new THREE.Color(hex);
const SPRAY = [C('#f4fbff'), C('#d9f0f8'), C('#bfe6f2')];
/** How large a tomato is, in metres from its middle. Larger than life, so that it can be seen from afar. */
const R = 0.125;
const IN_HEAP = 760, LOOSE = 460, LEFTOVERS = 800, IN_AIR = 1300;
/** The hand has it for this long before it flies. */
const HELD = 0.42;

interface Flight { shot: Shot; by: number; from: THREE.Vector3 | null; seated: boolean }

export class TomatoView implements GameView {
  readonly object = new THREE.Group();
  private pulp = new Pulp();
  private puffs = new Puffs();
  private bits = new Bits();
  private lorries = [new Lorry(), new Lorry()];
  private looks: Record<FightKind, FightLook> = { tomato: makeLook('tomato'), balloon: makeLook('balloon'), snowball: makeLook('snowball') };
  private kind: FightKind = 'tomato';
  private look = this.looks.tomato;
  /** Each of these holds all three kinds, and shows one of them. */
  private loads = [0, 1].map(() => this.oneOf('load'));
  private giant = this.oneOf('giant');
  private mounds = [0, 1].map(() => this.oneOf('mound'));
  private skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: this.look.rough });
  private heaps: Tomatoes[];
  private levels = [-1, -1];
  private loose: Tomatoes;
  private air: Tomatoes;
  private squashed: Tomatoes;
  private soup: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;
  private red = 0;
  private flying: Flight[] = [];
  private known = new Map<number, number>();
  private left: { x: number; z: number; r: number; spin: number; tint: number }[] = [];
  private nextLeft = 0;
  private shown = false;
  private burst: number | null = null;
  private sprayed = 0;
  private poured = 0;
  private splatSize = 1;

  constructor() {
    const { look, skin } = this;
    this.heaps = [0, 1].map(() => new Tomatoes(IN_HEAP, look, 'shape', skin, true));
    this.loose = new Tomatoes(LOOSE, look, 'shape', skin, true);
    this.squashed = new Tomatoes(LEFTOVERS, look, 'leftover', skin);
    this.air = new Tomatoes(IN_AIR, look, 'shape', skin, true);
    this.soup = new THREE.Mesh(new THREE.CircleGeometry(FOUNT.water + 0.4, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e2452a', transparent: true, opacity: 0, roughness: 0.2, depthWrite: false }));
    this.soup.position.set(YARD.x, FOUNT.surface + 0.012, YARD.z);
    this.soup.renderOrder = 1;
    this.lorries.forEach((l, i) => l.bed.add(this.loads[i]));
    this.giant.scale.setScalar(GIANT.r / GIANT_DRAWN);
    this.object.add(this.pulp.mesh, this.soup, this.giant, ...this.mounds, ...this.lorries.map((l) => l.object), ...[...this.heaps, this.loose, this.squashed, this.air].map((t) => t.mesh), this.bits.mesh, this.puffs.object);
    this.object.visible = false;
  }

  /** One of each kind, in the same place. */
  private oneOf(part: 'load' | 'giant' | 'mound'): THREE.Group {
    const group = new THREE.Group();
    for (const kind of Object.keys(this.looks) as FightKind[]) {
      const one = this.looks[kind][part]();
      one.userData.kind = kind;
      one.visible = kind === this.kind;
      group.add(one);
    }
    return group;
  }

  private wear(kind: FightKind) {
    if (kind === this.kind) return;
    this.kind = kind;
    this.look = this.looks[kind];
    for (const group of [...this.loads, this.giant, ...this.mounds]) for (const one of group.children) one.visible = one.userData.kind === kind;
    for (const all of [...this.heaps, this.loose, this.squashed, this.air]) all.wear(this.look);
    for (const lorry of this.lorries) lorry.wear(kind);
    this.pulp.wear(kind);
    this.skin.roughness = this.look.rough;
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    if (!!game !== this.shown) this.setUp(!!game);
    this.puffs.update(time, night);
    if (!game) return;
    const facts = game.facts as TomatoFacts | null;
    if (!facts) return;
    this.wear(facts.kind);
    const washed = facts.washAt === null ? 0 : washedTo(time - facts.washAt);
    if (this.burst === null) this.catchUp(facts, time, game.entered);
    this.trips(facts.lorries, facts.giant, time, dt);
    this.pile(facts, time, washed);
    this.air.clear();
    this.pour(facts.lorries, time);
    this.throwing(people, time);
    this.air.done();
    this.rolling(facts.giant, time);
    if (facts.washAt !== null) this.wash(time - facts.washAt, washed, time, dt);
    this.pulp.update(time, washed);
    this.bits.update(dt);
    // The water turns red slowly, and is clear again as soon as the fountain runs wild.
    const red = washed > 0 || this.kind !== 'tomato' ? 0 : facts.soup;
    this.red += Math.max(-dt * 0.8, Math.min(dt * 0.25, red - this.red));
    this.soup.material.opacity = this.red * 0.88;
    this.soup.visible = this.red > 0.01;
    if (this.kind === 'snowball' && Math.random() < dt * 16) this.steam(time, 1);
  }

  private setUp(on: boolean) {
    this.shown = this.object.visible = on;
    this.flying = [];
    this.known.clear();
    this.left = [];
    this.nextLeft = this.red = this.sprayed = this.poured = 0;
    this.levels = [-1, -1];
    this.burst = null;
    this.pulp.wipe();
    this.squashed.clear();
    this.squashed.done();
  }

  /** A page that is opened in the middle of a fight finds the square as it should be. */
  private catchUp(facts: TomatoFacts, time: number, players: number) {
    // Few people need larger splats to turn the ground red where they fight.
    this.splatSize = Math.min(1.9, Math.max(1.5, (900 / Math.max(1, players)) ** 0.25 * 1.5));
    this.burst = facts.giant && time > facts.giant.burstsAt ? facts.giant.at : 0;
    if (facts.washAt !== null) return;
    for (let i = 0; i < Math.min(5000, facts.splats); i++) {
      const a = Math.random() * Math.PI * 2, r = FOUNT.edge - 0.3 + facts.hold.r * 0.9 * Math.sqrt(Math.random());
      this.pulp.splat(YARD.x + Math.sin(a) * r, YARD.z + Math.cos(a) * r, this.reach());
    }
  }

  /** The fountain is heated for a snowball fight, so that people can thaw out in it. */
  private steam(time: number, much: number) {
    const a = Math.random() * Math.PI * 2, r = BOWL.r + 0.4 + Math.random() * (FOUNT.water - BOWL.r - 0.8);
    this.puffs.add({ x: YARD.x + Math.sin(a) * r, y: FOUNT.surface + 0.2, z: YARD.z + Math.cos(a) * r }, { x: (Math.random() - 0.5) * 0.8, y: 1.5 * much + Math.random(), z: (Math.random() - 0.5) * 0.8 }, SPRAY[0], 0.3, time, 2.6 + Math.random() * 1.6, 1.5 + Math.random() * 1.5 * much);
  }

  private reach() { return (0.3 + Math.random() * 0.34) * this.splatSize; }

  // --- Lorries, heaps and what has rolled away ------------------------------------------

  private trips(trips: Trip[], giant: Giant | null, time: number, dt: number) {
    let used = 0;
    let carried = false;
    for (const trip of trips) {
      const at = used < 2 ? lorryAt(trip, time) : null;
      if (!at) continue;
      const lorry = this.lorries[used], load = this.loads[used++];
      lorry.object.visible = true;
      lorry.put(at.x, at.z, at.yaw, at.tilt, at.speed * dt);
      load.visible = trip.load === 'tomatoes' && at.load > 0.02;
      load.position.set(0, 0.1, 1.5 - (1 - at.load) * 0.9);
      load.scale.set(Math.sqrt(at.load), 0.25 + 0.75 * at.load, Math.sqrt(at.load));
      // Tyres smoke in the turn.
      const t = time - trip.at + ARRIVES;
      if (t > 2.7 && t < 3.9 && Math.random() < dt * 40) this.puffs.add({ x: at.x + (Math.random() - 0.5) * 2, y: 0.3, z: at.z + (Math.random() - 0.5) * 3 }, { x: 0, y: 0.7, z: 0 }, SMOKE, 0.35, time, 1.1, 0.9);
      if (trip.load !== 'giant' || !giant || time >= giant.at) continue;
      // It lies on the bed until that tips, and then it rolls off.
      const slides = Math.max(0, Math.min(1, (time - trip.at - 0.3) / (giant.at - trip.at - 0.3))), z = 1.45 * (1 - slides * slides), y = 1.62;
      const up = at.tilt, back = LORRY * (HINGE.z + z * Math.cos(up) - y * Math.sin(up)), high = LORRY * (HINGE.y + z * Math.sin(up) + y * Math.cos(up));
      this.giant.visible = carried = true;
      this.giant.position.set(at.x + Math.sin(at.yaw) * back, 0.06 + high, at.z + Math.cos(at.yaw) * back);
      this.giant.rotation.set(-slides * 1.2, at.yaw + Math.PI, 0, 'YXZ');
    }
    for (; used < 2; used++) this.lorries[used].object.visible = false;
    if (!carried) this.giant.visible = false;
  }

  private pile(facts: TomatoFacts, time: number, washed: number) {
    /** Which load lies on this side now, and how much of it is left. */
    const [first, second, refill] = facts.lorries.filter((l) => l.load === 'tomatoes');
    const on = (side: number) => {
      if (refill && time > refill.at) return refill.side === side ? { from: refill, supply: facts.supply } : null;
      return { from: first?.side === side ? first : second, supply: facts.supply };
    };
    const now = { [-1]: on(-1), 1: on(1) }, levels = ([-1, 1] as const).map((side) => (now[side]?.from && washed <= HEAP.x - 1 ? heaped(now[side].from, time) * now[side].supply : 0));
    levels.forEach((level, i) => {
      if (Math.abs(level - this.levels[i]) < 0.008 && (level > 0) === (this.levels[i] > 0)) return;
      // A heap that people take from sinks slowly, even if its number jumps.
      this.levels[i] = level;
      const heap = this.heaps[i], middle = heapOf(i ? 1 : -1), mound = this.mounds[i];
      heap.clear();
      const wide = HEAP.r * (0.45 + 0.55 * Math.sqrt(level)), high = HEAP.h * level;
      mound.visible = level > 0.02;
      mound.position.set(middle.x, YARD.y - 0.05, middle.z);
      mound.scale.set(wide * 0.93, high * 0.98, wide * 0.93);
      if (level > 0.02) for (const p of IN_PLACE.slice(0, Math.ceil(IN_HEAP * (0.35 + 0.65 * level)))) {
        const r = p.r * wide;
        heap.put(middle.x + Math.sin(p.a) * r, YARD.y + 0.06 + high * Math.sqrt(Math.max(0, 1 - p.r * p.r)) + p.up * 0.05, middle.z + Math.cos(p.a) * r, R * p.size, p.spin, p.tint);
      }
      heap.done();
    });
    // These have rolled off, and get fewer as people pick them up.
    this.loose.clear();
    if (levels[0] + levels[1] > 0 && !washed) for (const [k, p] of ROLLED.entries()) {
      const load = now[p.side], mine = load?.from;
      if (!mine || time < mine.at + POURS[0] + p.late || (k + 0.5) / LOOSE > load.supply * 1.1) continue;
      const u = Math.min(1, (time - mine.at - POURS[0] - p.late) / p.takes), e = 1 - (1 - u) ** 2.2;
      this.loose.put(p.from.x + (p.to.x - p.from.x) * e, YARD.y + R * 0.8, p.from.z + (p.to.z - p.from.z) * e, R * p.size, p.spin + e * p.far * 3, k);
    }
    this.loose.done();
    if (washed && this.left.length) {
      this.left = this.left.filter((l) => fromMiddle(l) > washed);
      this.lay();
    }
  }

  /** Out of the back of a lorry in a great red rush. */
  private pour(trips: Trip[], time: number) {
    for (const trip of trips) {
      const t = time - trip.at;
      if (trip.load !== 'tomatoes' || t < POURS[0] - 0.1 || t > POURS[1] + 0.9) continue;
      const lip = trip.side * (TIPS_AT - 2.35 * LORRY);
      for (const [i, p] of FALLING.entries()) {
        const k = (t - POURS[0] - p.at * (POURS[1] - POURS[0])) / 0.62;
        if (k < 0 || k > 1) continue;
        const x = lip + (trip.side * (HEAP.x + p.dx) - lip) * k, y = 1.4 + 1.5 * k - (1.5 + 1.3 - p.dy) * k * k;
        this.air.put(x, YARD.y + Math.max(0.1, y), YARD.z + p.dz * (0.55 + 0.6 * k), R * p.size, p.spin + k * 6, i);
      }
      if (time - this.poured > 0.09) {
        this.poured = time;
        const { x, z } = heapOf(trip.side);
        for (let i = 0; i < 5; i++) this.juice(x + (Math.random() - 0.5) * 3, YARD.y + 0.7, z + (Math.random() - 0.5) * 3, time, 1, 2.6);
        const a = Math.random() * Math.PI * 2, r = HEAP.r * (0.6 + Math.random() * 0.8);
        this.pulp.splat(x + Math.sin(a) * r, z + Math.cos(a) * r, 0.5 + Math.random() * 0.5);
      }
    }
  }

  // --- Throwing ---------------------------------------------------------------------------

  private throwing(people: readonly Person[], time: number) {
    for (const p of people) {
      const { shot } = p;
      if (!shot || shot.missile !== 'tomato' || this.known.get(p.id) === shot.at || time < shot.at - HELD) continue;
      this.known.set(p.id, shot.at);
      if (time < shot.lands + 0.3) this.flying.push({ shot, by: p.id, from: null, seated: p.pose === 'lob' });
    }
    if (!this.flying.length) return;
    let loud = 0;
    this.flying = this.flying.filter((f) => {
      const { shot } = f, by = people[f.by], size = R * 1.15;
      if (time < shot.at) {
        // Back over the shoulder with it, and forward again.
        const k = 1 - (shot.at - time) / HELD, back = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4, low = f.seated ? 0.42 : 0;
        const out = hand(by, -0.36 + 0.2 * (1 - back), 1.42 + 0.14 * (1 - back) - low, -0.24 * back + 0.42 * (1 - back));
        this.air.put(out.x, out.y, out.z, size, f.by, tintOf(f));
        return true;
      }
      f.from ??= hand(by, -0.16, f.seated ? 1.14 : 1.56, 0.45).clone();
      const target = shot.hits === null ? null : people[shot.hits], k = Math.min(1, (time - shot.at) / (shot.lands - shot.at));
      const down = target ? (LOW.has(target.pose) ? 0.5 : target.pose === 'hide' ? 0.75 : 1.08) : 0.08;
      const to = target ? { x: target.x, y: target.y + down, z: target.z } : shot, far = Math.hypot(to.x - f.from.x, to.z - f.from.z);
      const x = f.from.x + (to.x - f.from.x) * k, z = f.from.z + (to.z - f.from.z) * k, y = f.from.y + ((target ? to.y : shot.y + 0.08) - f.from.y) * k + 4 * k * (1 - k) * Math.min(1.9, far * 0.1);
      if (k < 1) {
        this.air.put(x, y, z, size, f.by + (time - shot.at) * 9, tintOf(f));
        return true;
      }
      this.lands(x, y, z, time, !!target, loud++, tintOf(f));
      return false;
    });
  }

  private lands(x: number, y: number, z: number, time: number, onSomebody: boolean, loud: number, tint: number) {
    const r = fromMiddle({ x, z });
    // In a large crowd so many land at once that nobody can tell if some of them make less of a mess.
    const many = loud < 6 ? 1 : loud < 20 ? 0.5 : 0.2;
    this.juice(x, y, z, time, Math.ceil((onSomebody ? 9 : 4) * many), onSomebody ? 3.4 : 2.4);
    if (many > 0.4) this.bits.throw(x, y, z, onSomebody ? 5 : 2, 2.3, this.look.tints.length ? [this.look.tints[tint % this.look.tints.length]] : this.look.bits);
    if (r < FOUNT.edge - 0.5) return;
    this.pulp.splat(x + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.5, this.reach() * (onSomebody ? 1.15 : 1));
    if (Math.random() < 0.45) this.leave(x + (Math.random() - 0.5) * 0.9, z + (Math.random() - 0.5) * 0.9, tint);
  }

  /** Half of a tomato that nobody will want any more, or a shred of a balloon. */
  private leave(x: number, z: number, tint: number) {
    if (fromMiddle({ x, z }) < FOUNT.edge - 0.1 || !inSquare(x, z)) return;
    this.left[this.nextLeft] = { x, z, r: R * (0.8 + Math.random() * 0.5), spin: Math.random() * 6, tint };
    this.nextLeft = (this.nextLeft + 1) % LEFTOVERS;
    this.lay();
  }
  private lay() {
    this.squashed.clear();
    for (const l of this.left) this.squashed.put(l.x, YARD.y + 0.03, l.z, l.r, l.spin, l.tint, 0.38);
    this.squashed.done();
  }

  private juice(x: number, y: number, z: number, time: number, count: number, speed: number) {
    const { juice } = this.look;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, out = speed * (0.25 + Math.random() * 0.75);
      this.puffs.add({ x, y, z }, { x: Math.sin(a) * out, y: speed * (0.1 + Math.random() * 0.8), z: Math.cos(a) * out }, juice[i % juice.length], 0.9, time, 0.4 + Math.random() * 0.35, 0.12 + Math.random() * 0.2, 9.8);
    }
  }

  // --- The giant one ------------------------------------------------------------------------

  private rolling(g: Giant | null, time: number) {
    if (!g) return;
    const at = giantAt(g, time);
    if (at) {
      this.giant.visible = true;
      this.giant.position.set(at.x, at.y, at.z);
      this.giant.rotation.set(at.roll - 1.2, at.yaw, 0, 'YXZ');
      // So much water wobbles.
      const wobble = this.kind === 'balloon' ? 0.06 * Math.sin(time * 13) : 0;
      this.giant.scale.set(1 + wobble, 1 - wobble, 1 + wobble * Math.cos(time * 7));
      // It leaves a trail.
      if (Math.random() < 0.5) this.pulp.splat(at.x + (Math.random() - 0.5) * 2.4, at.z + (Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 0.5);
      if (Math.random() < 0.5) this.juice(at.x, YARD.y + 0.3, at.z, time, 2, 3);
      return;
    }
    if (time < g.burstsAt || this.burst === g.at) return;
    this.burst = g.at;
    const end = giantAt(g, g.burstsAt - 0.01)!, { juice } = this.look;
    if (time > g.burstsAt + 1.5) return;
    for (let i = 0; i < 200; i++) {
      const a = Math.random() * Math.PI * 2, out = Math.random() * 12, up = 4 + Math.random() * 9;
      this.puffs.add({ x: end.x, y: end.y, z: end.z }, { x: Math.sin(a) * out, y: up, z: Math.cos(a) * out }, juice[i % juice.length], 0.95, time + Math.random() * 0.06, 0.8 + Math.random() * 0.8, 0.3 + Math.random() * 0.9, 9.8);
    }
    this.bits.throw(end.x, end.y, end.z, 110, 9, this.look.bits);
    this.pulp.splat(end.x, end.z, 7.5);
    this.pulp.splat(end.x, end.z, 5);
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 9, x = end.x + Math.sin(a) * r, z = end.z + Math.cos(a) * r;
      this.pulp.splat(x, z, 0.4 + Math.random() * 0.9);
      if (i % 3 === 0) this.leave(x, z, i);
    }
  }

  // --- Cleaning up -------------------------------------------------------------------------

  /** The fountain goes up like a geyser, and its water runs over the whole square. */
  private wash(since: number, washed: number, time: number, dt: number) {
    if (since < 0 || since > WASHES.after + WASHES.takes + 0.8) return;
    if (this.kind === 'snowball' && Math.random() < dt * 60) this.steam(time, 3);
    for (this.sprayed += dt * (since < WASHES.takes ? 620 : 120); this.sprayed > 1; this.sprayed--) {
      const a = Math.random() * Math.PI * 2, color = SPRAY[Math.floor(Math.random() * 3)];
      if (Math.random() < 0.55 && since < WASHES.takes) {
        const r = Math.random() * (FOUNT.water - 0.4), up = 13 + Math.random() * 9 * Math.min(1, since * 2), out = 1 + Math.random() * 5;
        this.puffs.add({ x: YARD.x + Math.sin(a) * r, y: FOUNT.surface, z: YARD.z + Math.cos(a) * r }, { x: Math.sin(a) * out, y: up, z: Math.cos(a) * out }, color, 0.7, time, 2.3 + Math.random(), 0.7 + Math.random() * 1.3, 9.8);
      } else if (washed > FOUNT.step) {
        const r = washed + (Math.random() - 0.6) * 1.4, x = YARD.x + Math.sin(a) * r, z = YARD.z + Math.cos(a) * r;
        if (!inSquare(x, z, -1)) continue;
        this.puffs.add({ x, y: 0.25, z }, { x: Math.sin(a) * 3.5, y: 1.4 + Math.random() * 1.8, z: Math.cos(a) * 3.5 }, color, 0.6, time, 0.6 + Math.random() * 0.4, 0.35 + Math.random() * 0.6, 7);
      }
    }
  }
}

/** What somebody has in their hand keeps its colour until it lands. */
const tintOf = (f: Flight) => f.by + Math.floor(f.shot.at * 10);

const SMOKE = C('#e8e4dc');
/** Down there already. */
const LOW = new Set(['slump', 'lob', 'floored', 'get-up', 'scoop']);

const at = new THREE.Vector3();
/** A point beside someone: metres to their left, up, and in front of them. */
function hand(p: Person, side: number, up: number, front: number) {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  return at.set(p.x + c * side + s * front, p.y + up, p.z - s * side + c * front);
}

const luck = makeRng(41);
/** Over the surface of a heap: `r` from 0 in the middle to 1 at its edge. */
const IN_PLACE = Array.from({ length: IN_HEAP }, (_, i) => ({ r: Math.sqrt((i * 0.7548777) % 1), a: ((i * 0.5698403) % 1) * Math.PI * 2, up: luck(), size: 0.9 + luck() * 0.35, spin: luck() * 9, tint: Math.floor(luck() * 60) }));
const FALLING = Array.from({ length: 330 }, () => {
  const a = luck() * Math.PI * 2, r = Math.sqrt(luck()) * HEAP.r * 0.9;
  return { at: luck() * 0.95, dx: Math.sin(a) * r, dz: Math.cos(a) * r, dy: 0.2 + luck() * 0.9, size: 0.9 + luck() * 0.4, spin: luck() * 9 };
});
const ROLLED = Array.from({ length: LOOSE }, (_, i) => {
  const side: 1 | -1 = i % 2 ? 1 : -1, heap = heapOf(side), a = luck() * Math.PI * 2, from = { x: heap.x + Math.sin(a) * HEAP.r, z: heap.z + Math.cos(a) * HEAP.r };
  let to = from, far = 0;
  for (let k = 0; k < 20; k++) {
    far = 0.4 + luck() ** 1.8 * 12;
    to = { x: from.x + Math.sin(a) * far, z: from.z + Math.cos(a) * far };
    if (fromMiddle(to) > FOUNT.edge && inSquare(to.x, to.z, 1)) break;
    [to, far] = [from, 0];
  }
  return { side, from, to, far, late: 0.3 + luck() * 1.7, takes: 0.7 + far * 0.18, size: 0.9 + luck() * 0.35, spin: luck() * 9 };
});
