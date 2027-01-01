import { ANIMALS } from '../../models/catalogue';
import type { AnimalClip, AnimalKind, Animals } from '../../shared';
import { Ground, onRoad, type Point } from '../brawl/ground';
import type { BrawlStatus, Person } from '../feed';
import { between, makeRng, pick, pickWeighted, type Rng } from '../sim/rng';
import { PIER, SHORE_Z, type World } from '../sim/world';
import { groundHeight, KERB, ROAD, SEA_LEVEL } from './terrain';
import type { Traffic } from './traffic';

/**
 * The town's animals. Only for show, so each page moves its own, and the town knows nothing about them.
 * There is a fixed number of them however many people there are. Each looks round for people a few times a second.
 */

/** Nobody goes closer to a street fight than this. */
const FIGHT = 8;
const LOOK_EVERY = 0.3;
const DARK = 0.6;
/** How wide the pavement beside a road is. */
const PAVEMENT = 1.75;
/** Tops of the street lamps, for pigeons. */
const LAMP_TOP = 3.5;
const DUCK_POND = { x0: PIER.x - 18, x1: PIER.x - 7, z0: SHORE_Z - 4, z1: SHORE_Z + 13 };

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const toward = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const onPavement = (x: number, z: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => onRoad(x + dx * PAVEMENT, z + dz * PAVEMENT));
/** Up and down again over a flight, gently at both ends. */
const rise = (t: number) => Math.sin(Math.PI * t * t * (3 - 2 * t));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** What every animal can see of the town. */
class Surroundings {
  readonly ground: Ground;
  readonly all: Animal[] = [];
  people: readonly Person[] = [];
  brawls: readonly BrawlStatus[] = [];
  engines: Traffic['engines'] = [];
  dark = false;

  constructor(readonly herd: Animals, readonly world: World, readonly r: Rng) { this.ground = new Ground(world); }

  /** How far the nearest person is from a point. */
  room(p: Point): number {
    let best = Infinity;
    for (const who of this.people) if (who.visible) best = Math.min(best, (who.x - p.x) ** 2 + (who.z - p.z) ** 2);
    return Math.sqrt(best);
  }
  fightNear(p: Point, within = FIGHT) { return this.brawls.find((b) => far(b, p) < within); }
  carNear(p: Point) { return this.engines.some((v) => far(v, p) < 6 + v.speed * 2.5); }
}

interface Flight { from: [number, number, number]; to: [number, number, number]; before: [number, number, number]; after: [number, number, number]; lift: number; seconds: number; at: number }

export abstract class Animal implements Point {
  readonly handle: number;
  x: number; y = 0; z: number;
  yaw: number;
  /** Metres per second right now. */
  speed = 0;
  clip: AnimalClip = 'idle';
  /** Off the ground. */
  flight: Flight | null = null;
  protected home: Point;
  protected goal: Point | null = null;
  protected fast = false;
  /** Seconds until it thinks of something else to do. */
  protected left = 0;
  protected near: Person | null = null;
  protected nearBy = Infinity;
  protected runner: Person | null = null;
  protected readonly r: Rng;
  private nextLook: number;
  private stuck = 0;

  constructor(protected town: Surroundings, readonly kind: AnimalKind, at: Point, look: number) {
    this.r = town.r;
    this.home = { x: at.x, z: at.z };
    this.x = at.x; this.z = at.z;
    this.yaw = this.r() * 6;
    this.left = this.r() * 4;
    this.nextLook = this.r() * LOOK_EVERY;
    this.handle = town.herd.add(kind, look);
    town.all.push(this);
    this.y = this.floor();
  }

  /** What to do next, once whatever it was doing is over. */
  protected abstract decide(): void;
  /** Called a few times a second. True if something scared it into doing something else. */
  protected startled(): boolean { return false; }

  update(dt: number) {
    if ((this.nextLook -= dt) <= 0) {
      this.nextLook += LOOK_EVERY;
      this.look();
      if (!this.flight) this.startled();
    }
    this.live(dt);
    this.town.herd.setTransform(this.handle, this.x, this.y, this.z, this.yaw);
  }

  protected live(dt: number) {
    if (this.flight) return this.soar(dt);
    if (this.goal) { if (this.walk(dt)) this.arrive(); }
    else {
      this.speed = 0;
      this.giveWay(dt);
      if ((this.left -= dt) <= 0) this.decide();
    }
  }

  protected arrive() { this.goal = null; this.left = 0; }

  private look() {
    let near: Person | null = null, runner: Person | null = null, best = Infinity, fastest = 25;
    for (const p of this.town.people) {
      if (!p.visible) continue;
      const d = (p.x - this.x) ** 2 + (p.z - this.z) ** 2;
      if (d < best) { best = d; near = p; }
      if (d < fastest && p.speed > 2.5) { fastest = d; runner = p; }
    }
    this.near = near; this.nearBy = Math.sqrt(best); this.runner = runner;
  }

  protected play(clip: AnimalClip, speed = 1, fade = 0.25) {
    this.clip = clip;
    this.town.herd.play(this.handle, clip, { speed, fade });
  }

  protected rest(clip: AnimalClip, lo: number, hi: number) {
    this.goal = null;
    this.play(clip);
    this.left = between(this.r, lo, hi);
  }

  protected go(goal: Point | null, fast = false): boolean {
    if (!goal) return false;
    this.goal = goal; this.fast = fast; this.stuck = 0;
    return true;
  }

  /** Where its feet are. People float a few centimetres above the grass, which nobody sees, but on a chick it shows. */
  protected floor(x = this.x, z = this.z): number {
    const y = this.town.ground.at(x, z);
    return y !== null && y > 0.02 ? y : Math.max(SEA_LEVEL, onRoad(x, z) ? ROAD : onPavement(x, z) ? KERB : groundHeight(x, z));
  }

  protected turn(to: number, dt: number, rate = 7) {
    const by = turnBetween(this.yaw, to);
    this.yaw += clamp(by, -rate * dt, rate * dt);
    return Math.abs(by);
  }

  /** Moves toward a point. False where it can't. */
  protected step(to: Point, speed: number, dt: number): boolean {
    const off = this.turn(toward(this, to), dt);
    // Turns on the spot first if it faces the wrong way.
    this.speed = speed * clamp(1.5 - off, 0, 1);
    const by = Math.min(this.speed * dt, far(this, to)), x = this.x + Math.sin(this.yaw) * by, z = this.z + Math.cos(this.yaw) * by;
    if (!this.canStand(x, z) && this.canStand(this.x, this.z)) return false;
    this.x = x; this.z = z;
    this.y += clamp(this.floor() - this.y, -2 * dt, 2 * dt);
    return true;
  }
  protected canStand(x: number, z: number) { return this.town.ground.at(x, z) !== null; }

  protected gait(speed: number) {
    const { walk, run } = ANIMALS[this.kind];
    if (speed < walk * 2) this.play('walk', Math.max(0.4, speed / walk));
    else this.play('run', speed / run);
  }

  /** True once there, or if there is no way on. */
  private walk(dt: number): boolean {
    const { walk, run } = ANIMALS[this.kind], goal = this.goal!;
    if (far(this, goal) < 0.12) return true;
    // Looks before crossing, and doesn't dawdle on the road.
    const crossing = onRoad(this.x, this.z), ahead = { x: this.x + Math.sin(this.yaw) * 0.8, z: this.z + Math.cos(this.yaw) * 0.8 };
    if (!crossing && onRoad(ahead.x, ahead.z) && this.town.carNear({ x: this.x + Math.sin(this.yaw) * 3, z: this.z + Math.cos(this.yaw) * 3 })) {
      this.speed = 0;
      this.play('idle');
      this.turn(toward(this, goal), dt);
      return (this.stuck += dt) > 8;
    }
    const speed = this.fast ? run : crossing ? Math.min(run, walk * 1.9) : walk;
    this.gait(speed);
    const { x, z } = this;
    const free = this.step(goal, speed, dt);
    this.stuck = far(this, { x, z }) < speed * dt * 0.2 ? this.stuck + dt : 0;
    return !free || this.stuck > 2;
  }

  /** Shuffles aside when someone stands on top of it. */
  private giveWay(dt: number) {
    if (!this.near || this.nearBy > 0.6) return;
    const d = far(this, this.near) || 0.01, by = (0.9 * dt) / d;
    if (d > 0.6) return;
    const x = this.x + (this.x - this.near.x) * by, z = this.z + (this.z - this.near.z) * by;
    if (this.canStand(x, z)) { this.x = x; this.z = z; }
  }

  /** The best of a few random places it can walk straight to, away from the road, people, fights and other animals. */
  protected spot(around: Point, lo: number, hi: number, { score = () => 0, roads = true, room = 0.9 }: { score?: (p: Point) => number; roads?: boolean; room?: number } = {}): Point | null {
    const { ground, all } = this.town, found: { p: Point; s: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const a = this.r() * Math.PI * 2, d = between(this.r, lo, hi), p = { x: around.x + Math.sin(a) * d, z: around.z + Math.cos(a) * d };
      if (ground.at(p.x, p.z) === null || onRoad(p.x, p.z)) continue;
      // From right beside a fight, anywhere farther off will do.
      const fight = this.town.fightNear(p);
      if (fight && far(p, fight) < far(this, fight) + 1) continue;
      if (all.some((o) => o !== this && !o.flight && far(o, p) < 0.5)) continue;
      if (!ground.clear(this, p) || (!roads && this.crossesRoad(p))) continue;
      found.push({ p, s: score(p) });
    }
    found.sort((a, b) => b.s - a.s);
    return found.find(({ p }) => this.town.room(p) > room)?.p ?? null;
  }
  private crossesRoad(p: Point) {
    const n = Math.ceil(far(this, p));
    for (let k = 1; k < n; k++) if (onRoad(this.x + ((p.x - this.x) * k) / n, this.z + ((p.z - this.z) * k) / n)) return true;
    return false;
  }

  /** Off for a stroll, turning back once it is far from home. */
  protected wander(lo: number, hi: number, range: number, roads = true) {
    const back = far(this, this.home) > range && this.r() < 0.8;
    return this.go(this.spot(this, lo, hi, { roads, score: back ? (p) => -far(p, this.home) : () => this.r() }));
  }

  protected flee(from: Point, how: number, roads = false) {
    return this.go(this.spot(this, how * 0.5, how, { roads, room: 0.7, score: (p) => far(p, from) + Math.cos(turnBetween(toward(from, this), toward(this, p))) * 2 - Math.max(0, far(p, this.home) - 18) }), true);
  }

  /** Whoever or whatever is too close: a fight, someone running, or someone nearer than it likes. */
  protected threat(shy: number): Point | null {
    const { near, runner } = this;
    return this.town.fightNear(this) ?? (runner && far(this, runner) < Math.max(shy, 2.6) ? runner : null) ?? (near && this.nearBy < (near.speed > 0.2 ? shy : shy * 0.5) ? near : null);
  }

  // ---- flying ----

  protected fly(to: Point & { y: number }, speed: number, lift: number, before: Flight['before'] = [0, 0, 0], after: Flight['after'] = [0, 0, 0]) {
    const d = Math.hypot(far(this, to), to.y - this.y);
    this.goal = null;
    this.flight = { from: [this.x, this.y, this.z], to: [to.x, to.y, to.z], before, after, lift, seconds: (d + lift) / speed + 0.9, at: 0 };
    this.play('fly', 1.25, 0.1);
  }

  private soar(dt: number) {
    const f = this.flight!, T = f.seconds;
    f.at = Math.min(T, f.at + dt);
    const t = f.at / T, a = 2 * t ** 3 - 3 * t * t + 1, b = t ** 3 - 2 * t * t + t, c = 3 * t * t - 2 * t ** 3, d = t ** 3 - t * t;
    const [x, y, z] = [0, 1, 2].map((i) => a * f.from[i] + b * T * f.before[i] + c * f.to[i] + d * T * f.after[i]);
    const dx = x - this.x, dz = z - this.z, moved = Math.hypot(dx, dz);
    if (moved > 0.004) this.turn(Math.atan2(dx, dz), dt, 6);
    this.speed = dt > 0 ? moved / dt : 0;
    this.x = x; this.z = z;
    this.y = y + f.lift * rise(t);
    if (f.at >= T) { this.flight = null; this.land(); }
  }
  protected land() { this.rest('idle', 0.5, 2); }

  /** How high to go to clear the roofs on the way. */
  protected over(to: Point & { y: number }, least: number): number {
    let lift = least;
    for (let k = 1; k < 10; k++) {
      const t = k / 10, c = 3 * t * t - 2 * t ** 3, x = this.x + (to.x - this.x) * c, z = this.z + (to.z - this.z) * c, y = this.y + (to.y - this.y) * c;
      for (const b of this.town.world.blockers) if (x > b.x0 - 0.5 && x < b.x1 + 0.5 && z > b.z0 - 0.5 && z < b.z1 + 0.5) lift = Math.max(lift, (b.h + 0.8 - y) / rise(t));
    }
    return Math.min(lift, 11);
  }
}

/** Trots about its street, walks along with people, sits with them, barks at fights and goes after cats. */
class Dog extends Animal {
  /** Who it is walking along with, or the cat it is after. */
  private friend: Person | Animal | null = null;
  private until = 0;
  private beside: Person | null = null;

  protected startled() {
    if (this.friend && !this.town.fightNear(this)) return false;
    const from = this.threat(0.6);
    if (!from || (this.goal && this.fast)) return false;
    this.friend = this.beside = null;
    return this.flee(from, 7, true);
  }

  protected live(dt: number) {
    if (this.friend) return this.tag(this.friend, dt);
    if (this.beside && !this.goal) {
      if (this.beside.speed > 0.2 || !this.beside.visible) this.beside = null;
      else this.turn(toward(this, this.beside), dt, 3);
    }
    super.live(dt);
  }

  private tag(friend: Person | Animal, dt: number) {
    const cat = friend instanceof Animal, d = far(this, friend);
    this.until -= dt;
    const over = this.until < 0 || d > 14 || (!cat && !friend.visible) || (cat && d < 1);
    if (over && !onRoad(this.x, this.z)) { this.friend = null; this.rest(cat ? 'play' : 'idle', 1, 3); return; }
    if (over) this.friend = null;
    const gap = 1.25;
    if (d < gap + (this.speed ? 0 : 0.5)) {
      this.speed = 0;
      this.play(friend.speed < 0.2 && !onRoad(this.x, this.z) ? 'sit' : 'idle');
      this.turn(toward(this, friend), dt, 4);
      return;
    }
    const speed = cat ? 2.4 : clamp(friend.speed + (d - gap) * 1.3, 0.5, ANIMALS.dog.run);
    this.gait(speed);
    if (!this.step(friend, speed, dt)) { this.friend = null; this.rest('sit', 2, 4); }
  }

  protected decide() {
    const { town, r, near } = this;
    this.beside = null;
    if (onRoad(this.x, this.z)) { if (!this.go(this.spot(this, 2, 9))) this.rest('idle', 0.5, 1); return; }
    if (town.dark) {
      if (far(this, this.home) < 5 || r() < 0.15 || !this.wander(3, 12, 4)) this.rest('sleep', 20, 40);
      return;
    }
    const fight = town.fightNear(this, 16);
    if (fight) { this.yaw = toward(this, fight); this.rest('play', 2, 4); return; }
    const cat = town.all.find((o) => o.kind === 'cat' && o.clip !== 'sleep' && far(o, this) < 7);
    if (cat && r() < 0.3) { this.friend = cat; this.until = 5; return; }
    if (near && this.nearBy < 6 && r() < 0.45) {
      if (near.speed > 0.2) { this.friend = near; this.until = between(r, 10, 30); return; }
      const at = this.spot(near, 0.9, 1.3, { room: 0.8 });
      if (at) { this.go(at); this.beside = near; return; }
    }
    const next = pickWeighted(r, [['wander', 6], ['eat', 2], ['sit', 2], ['play', 1], ['sleep', 0.5]] as const);
    if (next === 'wander') { if (!this.wander(3, 11, 20)) this.rest('idle', 1, 3); }
    else this.rest(next, next === 'sleep' ? 12 : 3, next === 'sleep' ? 25 : 7);
  }

  protected arrive() {
    if (this.beside) this.rest('sit', 6, 14);
    else super.arrive();
  }
}

/** Keeps to itself, sleeps through most of the day and is about at night. Runs from dogs. */
class Cat extends Animal {
  protected startled() {
    if (this.goal && this.fast) return false;
    const dog = this.town.all.find((o) => o.kind === 'dog' && far(o, this) < (o.speed > 1.5 ? 4.5 : 1.6));
    const from = dog ?? this.threat(1.2);
    return from ? this.flee(from, 9, true) : false;
  }

  protected decide() {
    const { r, near } = this;
    if (onRoad(this.x, this.z)) { if (!this.go(this.spot(this, 2, 9), true)) this.rest('idle', 0.5, 1); return; }
    const next = pickWeighted(r, [['wander', this.town.dark ? 7 : 4], ['sit', 2], ['play', 2], ['idle', 1], ['eat', 1], ['sleep', this.town.dark ? 0.3 : 1]] as const);
    if (next === 'wander') {
      // Sits near someone who is standing still, but never too near.
      const beside = near && near.speed < 0.1 && this.nearBy < 7 && r() < 0.3 && this.spot(near, 1.3, 2, { room: 1.2, roads: false });
      if (!this.go(beside || null) && !this.wander(2, 9, 16)) this.rest('sit', 2, 5);
    } else this.rest(next, next === 'sleep' ? 20 : 4, next === 'sleep' ? 45 : 9);
  }
}

/** Scratches about one yard, and scatters when someone comes through. */
class Hen extends Animal {
  protected startled() {
    if (this.goal && this.fast) return false;
    const from = this.threat(1.4) ?? this.town.all.find((o) => o.kind === 'dog' && far(o, this) < 1.8);
    return from ? this.flee(from, 5) : false;
  }
  protected decide() {
    if (this.town.dark) { if (far(this, this.home) < 3 || !this.wander(1, 4, 2, false)) this.rest('sleep', 20, 40); return; }
    const next = pickWeighted(this.r, [['eat', 5], ['wander', 4], ['idle', 2], ['play', 0.6], ['sit', 0.6]] as const);
    if (next === 'wander') { if (!this.wander(0.8, 3.5, 4.5, false)) this.rest('eat', 2, 4); }
    else this.rest(next, 2.5, 6);
  }
}

/** Swims about beside the pier and comes ashore now and then. */
class Duck extends Animal {
  get afloat() { return groundHeight(this.x, this.z) < SEA_LEVEL - 0.08; }
  protected canStand(x: number, z: number) { return !this.town.ground.isTaken({ x, z }); }
  protected floor(x = this.x, z = this.z) { return Math.max(SEA_LEVEL, groundHeight(x, z)); }
  protected gait(speed: number) {
    if (this.afloat) this.play('swim', 1.3, 0.4);
    else super.gait(speed);
  }
  protected startled() {
    if (this.goal && this.fast) return false;
    const from = this.threat(1.6);
    // The water is the way out, past those who fish there.
    return from ? this.go(this.place(SHORE_Z + 7), true) : false;
  }
  private place(z0: number): Point | null {
    const { x0, x1, z1 } = DUCK_POND;
    for (let i = 0; i < 10; i++) {
      const p = { x: between(this.r, x0, x1), z: between(this.r, z0, z1) };
      if (far(this, p) < 1.5 || (this.town.fightNear(p) && !this.town.fightNear(this))) continue;
      const n = Math.ceil(far(this, p) / 0.4);
      let free = true;
      for (let k = 1; k <= n && free; k++) free = this.canStand(this.x + ((p.x - this.x) * k) / n, this.z + ((p.z - this.z) * k) / n);
      if (free && this.town.room(p) > 1.8) return p;
    }
    return null;
  }
  protected decide() {
    const { dark } = this.town, ashore = !this.afloat;
    if (dark && ashore) return this.rest('sleep', 20, 40);
    if (this.r() < 0.6 && this.go(this.place(dark ? DUCK_POND.z0 : this.r() < 0.35 ? DUCK_POND.z0 : SHORE_Z + 2.5))) return;
    this.rest(ashore ? pick(this.r, ['eat', 'idle', 'play', 'sit'] as const) : 'swim', 3, 8);
  }
}

/** Chicks, ducklings and the drake: each goes after the one in front, which makes a line. */
class Follower extends Animal {
  private to: Point | null = null;
  private aside = 0;
  constructor(town: Surroundings, kind: AnimalKind, look: number, private lead: Animal, private family: Animal, private gap: number) {
    super(town, kind, { x: lead.x - Math.sin(lead.yaw) * gap, z: lead.z - Math.cos(lead.yaw) * gap }, look);
  }
  protected floor(x = this.x, z = this.z) { return this.swims ? Math.max(SEA_LEVEL, groundHeight(x, z)) : super.floor(x, z); }
  protected canStand() { return true; }
  private get swims() { return this.kind !== 'chick'; }
  protected decide() {}

  protected live(dt: number) {
    const { family, lead, gap, r } = this, { walk, run } = ANIMALS[this.kind];
    const afloat = this.swims && groundHeight(this.x, this.z) < SEA_LEVEL - 0.08;
    const d = far(this, lead), moving = family.speed > 0.05;
    let to: Point | null = moving || d > gap * 2.5 ? lead : null, short = gap;
    // While their mother stands still, chicks run about her feet.
    if (!to && this.kind === 'chick' && family.clip !== 'sleep') {
      if ((this.aside -= dt) < 0) {
        const a = r() * Math.PI * 2, by = between(r, 0.35, 0.95), p = { x: family.x + Math.sin(a) * by, z: family.z + Math.cos(a) * by };
        this.to = this.town.ground.at(p.x, p.z) !== null && !onRoad(p.x, p.z) ? p : null;
        this.aside = between(r, 1.5, 5);
      }
      to = this.to; short = 0.05;
    }
    const left = to ? far(this, to) - short : 0;
    if (to && left > (this.speed ? 0.02 : 0.12)) {
      const speed = clamp(left * 2.5, walk * 0.7, Math.max(run * 1.6, family.speed * 1.4));
      if (afloat) this.play('swim', 1.5, 0.4);
      else this.gait(speed);
      this.step(to, speed, dt);
      return;
    }
    this.speed = 0;
    this.y += clamp(this.floor() - this.y, -dt, dt);
    if (afloat) this.play('swim', 1, 0.4);
    else if (family.clip === 'sleep') this.play('sleep');
    else if ((this.left -= dt) < 0 || this.clip === 'walk' || this.clip === 'run' || this.clip === 'swim') this.rest(pick(r, ['eat', 'idle', 'idle', 'sit', 'play'] as const), 1.5, 5);
  }
}

/** Pecks about the square. Takes off when someone walks through, and sits on a lamp when it is too crowded or dark. */
class Pigeon extends Animal {
  private perch: Point | null = null;
  constructor(town: Surroundings, at: Point, look: number, private square: Point & { r: number }, private lamps: Point[], private flock: Pigeon[]) {
    super(town, 'pigeon', at, look);
    flock.push(this);
  }

  protected startled() {
    if (this.perch) return false;
    const from = this.threat(1.7) ?? this.town.all.find((o) => o.speed > 1.5 && o.kind !== 'pigeon' && !o.flight && far(o, this) < 2.5);
    if (!from) return false;
    this.takeOff();
    // The ones beside it go as well, a moment later.
    for (const o of this.flock) if (o !== this && !o.flight && !o.perch && far(o, this) < 2.5) { o.goal = null; o.left = 0.08 + this.r() * 0.35; o.scared = true; }
    return true;
  }
  private scared = false;

  private takeOff(up = this.town.dark) {
    this.scared = false;
    const { square, r, town } = this;
    let to: (Point & { y: number }) | null = null, best = 1.7;
    // Of a few places in the square, the one with most room.
    for (let i = 0; i < 10 && !up; i++) {
      const a = r() * Math.PI * 2, d = square.r * Math.sqrt(r()), p = { x: square.x + Math.sin(a) * d, z: square.z + Math.cos(a) * d };
      if (town.ground.at(p.x, p.z) === null || onRoad(p.x, p.z) || town.fightNear(p)) continue;
      const room = Math.min(town.room(p), 5 + r() * 2) - (far(p, this) < 3 ? 2 : 0);
      if (room > best) { best = room; to = { ...p, y: this.floor(p.x, p.z) }; }
    }
    this.perch = null;
    if (!to) {
      const lamp = this.lamps.find((l) => !this.flock.some((o) => o.perch === l) && !town.fightNear(l));
      if (!lamp) { this.rest('idle', 1, 2); return; }
      this.perch = lamp;
      to = { x: lamp.x, z: lamp.z, y: LAMP_TOP };
    }
    this.fly(to, 5.5, this.over(to, clamp(far(this, to) * 0.22, 1.2, 4)));
  }

  protected decide() {
    if (this.perch) {
      if (this.town.dark) return this.rest('sleep', 20, 40);
      if (this.r() < 0.5) return this.rest(pick(this.r, ['sit', 'sit', 'idle'] as const), 5, 12);
      // Back down, if there is room.
      return this.takeOff(false);
    }
    if (this.scared || this.town.dark) return this.takeOff();
    const next = pickWeighted(this.r, [['eat', 5], ['walk', 4], ['idle', 2], ['play', 0.5]] as const);
    if (next === 'walk') { if (!this.go(this.spot(this, 0.6, 3, { roads: false, score: (p) => -Math.max(0, far(p, this.square) - this.square.r) }))) this.rest('eat', 1, 3); }
    else this.rest(next, 2, 6);
  }
  protected land() { this.rest(this.perch ? 'sit' : 'idle', 1, 4); }
}

/** Circles over the sea beside the pier, and comes down on the sand or the water. */
class Gull extends Animal {
  private ring: { x: number; z: number; r: number; y: number; at: number } | null = null;
  private flapping = 0;

  protected startled() {
    const from = this.ring ? null : this.threat(2.6);
    if (from) this.up();
    return !!from;
  }
  private get afloat() { return groundHeight(this.x, this.z) < SEA_LEVEL - 0.1; }
  protected canStand(x: number, z: number) { return z > SHORE_Z - 0.3 ? !this.town.ground.isTaken({ x, z }) : super.canStand(x, z); }

  private up() {
    const { r } = this;
    const ring = { x: PIER.x + between(r, -30, 22), z: SHORE_Z + between(r, 13, 20), r: between(r, 8, 13), y: between(r, 5.5, 10), at: r() * 6 };
    const v = 5.5;
    this.fly({ x: ring.x + Math.sin(ring.at) * ring.r, y: ring.y, z: ring.z + Math.cos(ring.at) * ring.r }, 6, 0.5, [0, 0.5, 0], [Math.cos(ring.at) * v, 0, -Math.sin(ring.at) * v]);
    this.ring = ring;
    this.left = between(r, 20, 50);
  }

  protected live(dt: number) {
    const { ring } = this;
    if (!ring || this.flight) return super.live(dt);
    const v = 5.5;
    ring.at += (v / ring.r) * dt;
    this.x = ring.x + Math.sin(ring.at) * ring.r;
    this.z = ring.z + Math.cos(ring.at) * ring.r;
    this.y += (ring.y + Math.sin(ring.at * 2) * 0.5 - this.y) * Math.min(1, dt);
    this.speed = v;
    this.turn(ring.at + Math.PI / 2, dt, 3);
    this.flapping -= dt;
    if (this.flapping < -4) this.flapping = between(this.r, 1, 2.2);
    this.play(this.flapping > 0 ? 'fly' : 'glide', 1, 0.45);
    if ((this.left -= dt) < 0) this.down(ring, v);
  }

  private down(ring: { at: number }, v: number) {
    const { r, town } = this;
    this.left = 5;
    for (let i = 0; i < 8; i++) {
      const water = !town.dark && r() < 0.35;
      const p = { x: PIER.x + between(r, -34, 28), z: water ? SHORE_Z + between(r, 7, 16) : SHORE_Z - between(r, 1.5, 6) };
      if (Math.abs(p.x - PIER.x) < 5 || town.ground.isTaken(p) || town.room(p) < 3.2 || town.fightNear(p, 12) || town.all.some((o) => far(o, p) < 1)) continue;
      this.fly({ ...p, y: water ? SEA_LEVEL : this.floor(p.x, p.z) }, 5.5, 0, [Math.cos(ring.at) * v, 0, -Math.sin(ring.at) * v]);
      this.ring = null;
      return;
    }
  }
  protected land() { if (!this.ring) { this.home = { x: this.x, z: this.z }; this.rest(this.afloat ? 'swim' : 'idle', 1, 4); } }

  protected decide() {
    if (this.afloat) { if (this.clip === 'swim' && this.r() < 0.5) return this.up(); return this.rest('swim', 6, 14); }
    if (this.town.dark) return this.rest('sleep', 20, 40);
    const next = pickWeighted(this.r, [['eat', 2], ['walk', 4], ['idle', 3], ['play', 0.7], ['up', 1.2]] as const);
    if (next === 'up') this.up();
    else if (next === 'walk') { if (!this.wander(1, 5, 7)) this.rest('idle', 2, 4); }
    else this.rest(next, 2, 6);
  }
}

export class Wildlife {
  readonly all: readonly Animal[];
  private town: Surroundings;

  constructor(private herd: Animals, world: World, seed = 11) {
    const town = (this.town = new Surroundings(herd, world, makeRng(seed)));
    this.all = town.all;
    // Wherever the square is, and however big.
    const { square } = world.spots, mid = { x: 0, z: 0, r: 0 };
    for (const s of square) { mid.x += s.x / square.length; mid.z += s.z / square.length; }
    for (const s of square) mid.r = Math.min(24, Math.max(mid.r, far(s, mid)));
    // Homes near the square, where most happens. Not all next door to each other.
    const doors = world.homes.map((n) => world.nodes[n]).sort((a, b) => far(a, mid) - far(b, mid));
    const near = (door: Point) => free(town.ground, door, 1, 4, 0.6) ?? door;
    for (let i = 0; i < 4; i++) {
      new Dog(town, 'dog', near(doors[(i * 2 + 1) % doors.length]), i);
      new Cat(town, 'cat', near(doors[(i * 2 + 2) % doors.length]), i);
    }
    const yard = doors.map((d) => free(town.ground, d, 3, 9, 2.2)).find((p) => p) ?? doors[0];
    const hens = [0, 1, 2].map((i) => new Hen(town, 'chicken', { x: yard.x + Math.sin(i * 2) * 0.9, z: yard.z + Math.cos(i * 2) * 0.9 }, i));
    for (let i = 0, lead: Animal = hens[0]; i < 4; i++) lead = new Follower(town, 'chick', i, lead, hens[0], i ? 0.2 : 0.35);
    const duck = new Duck(town, 'duck', { x: DUCK_POND.x0 + 5, z: SHORE_Z + 4 }, 0);
    let lead: Animal = duck;
    for (let i = 0; i < 4; i++) lead = new Follower(town, 'duckling', i, lead, duck, i ? 0.24 : 0.42);
    new Follower(town, 'duck', 1, lead, duck, 0.7);
    const lamps = world.placements.filter((p) => p.model === 'street_lamp').sort((a, b) => far(a, mid) - far(b, mid)), flock: Pigeon[] = [];
    for (let i = 0; i < 6; i++) new Pigeon(town, free(town.ground, mid, 0, mid.r, 0.3) ?? mid, i, mid, lamps, flock);
    for (let i = 0; i < 4; i++) new Gull(town, 'gull', free(town.ground, { x: PIER.x - 9 - i * 5, z: SHORE_Z - 3 - (i % 2) }, 0, 3, 0.5) ?? { x: PIER.x, z: SHORE_Z + 20 }, i);
  }

  update(dt: number, people: readonly Person[], brawls: readonly BrawlStatus[], engines: Traffic['engines'], night: number) {
    const { town, herd } = this;
    town.people = people; town.brawls = brawls; town.engines = engines;
    town.dark = night > DARK;
    dt = Math.min(dt, 0.1);
    for (const a of town.all) a.update(dt);
    herd.setNight(night);
    herd.update(dt);
  }
}

/** A place off the road with some free ground all round it, near a point. */
function free(ground: Ground, by: Point, lo: number, hi: number, round: number): Point | null {
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, d = lo + ((hi - lo) * i) / 40, p = { x: by.x + Math.sin(a) * d, z: by.z + Math.cos(a) * d };
    if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.45, 0.45], [0.45, -0.45], [-0.45, 0.45], [-0.45, -0.45]].every(([x, z]) => ground.at(p.x + x * round, p.z + z * round) !== null && !onRoad(p.x + x * round, p.z + z * round))) return p;
  }
  return null;
}
