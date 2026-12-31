import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ANIMALS } from '../../models/catalogue';
import { GRADES, MOB_KINDS, MOB_LOOKS, MOBS, type AnimalClip, type Animals, type MobKind } from '../../shared';
import type { Ground } from '../brawl/ground';
import type { Person, TownStatus } from '../feed';
import { BACK_IN, ORB, type Bout, type Summon } from '../taming/summons';
import { whereIs, type WildAnimal } from '../taming/taming';
import type { Celebration } from './celebration';
import { gradeColor } from './finds';
import { groundHeight } from './terrain';

/**
 * The magic creatures in wild country, and the mobs that people let out of their orbs.
 * The town says where the wild ones go. About a mob it only says who lets it out, when, and at whom: each page does the rest itself, and only near its cameras.
 */

/** Mobs farther from every camera than this aren't there at all, and there are never more than so many. */
const NEAR = 85, MOST = { work: 24, battle: 60 };
const MOST_ORBS = MOST.work + MOST.battle;
/** Seconds into the throw that the orb leaves the hand. */
const LETS_GO = 0.22;
/** In a mob battle: how close to the other one's middle a mob gets, for each metre that both are tall. */
const TOUCHING = 0.42;
/** Things that are in the air at once, at most. */
const MOST_THROWN = 16;
/** Enough coats of each kind to have every shape ready before anybody needs it. */
const READY = 6;

const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface Point3 { x: number; y: number; z: number }
interface Shown extends Point3 { kind: MobKind; key: string; handle: number; yaw: number; clip: AnimalClip; speed: number; seen: boolean; until: number }
/** A mob out of its orb: when that was thrown, and which of its two flashes have been. */
interface Out extends Shown { since: number; open: boolean; shut: boolean; /** Blows up to this time have been seen. */ landed: number; /** The ship it is on, as that lay in the last frame. */ ship: Afloat | null }
interface Afloat { x: number; z: number; yaw: number }

/** Wild creatures further from every camera than this, in metres, are left out: most of the time nobody looks at most of them. */
const TOO_FAR = 230;

export class Mobs {
  /** The orbs. */
  readonly object = new THREE.Group();
  private wild = new Map<number, Shown>();
  private out = new Map<number, Out>();
  /** Animals that nobody needs now, by kind and coat. */
  private spare = new Map<string, number[]>();
  private hearts = -Infinity;
  private balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 2), new THREE.MeshStandardMaterial({ roughness: 0.15 }), MOST_ORBS);
  /** Two gold hoops, one across the other. */
  private rings = new THREE.InstancedMesh(mergeGeometries([new THREE.TorusGeometry(0.135, 0.018, 6, 20), new THREE.TorusGeometry(0.135, 0.018, 6, 20).rotateY(Math.PI / 2)]), new THREE.MeshStandardMaterial({ color: 0xe9b949, metalness: 0.4, roughness: 0.35 }), MOST_ORBS);
  /** Eggs, mud and whatever else they throw. */
  private thrown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 1), new THREE.MeshStandardMaterial({ roughness: 0.5 }), MOST_THROWN);
  private ball = new THREE.Object3D();

  constructor(private herd: Animals, private celebration: Celebration, private ground: Ground) {
    // One of each, so that their shapes are ready before the first one walks into the picture.
    for (const kind of MOB_KINDS) for (let look = 0; look < READY; look++) this.putAway(keyOf(kind, look), herd.add(kind, look));
    this.balls.setColorAt(0, gradeColor(0));
    this.thrown.setColorAt(0, gradeColor(0));
    for (const m of [this.balls, this.rings, this.thrown]) {
      m.count = 0;
      m.frustumCulled = false;
      this.object.add(m);
    }
  }

  /** Everything there is to hear. */
  get all(): Shown[] { return [...this.wild.values(), ...[...this.out.values()].filter((a) => a.open && !a.shut)]; }

  update(dt: number, time: number, people: readonly Person[], { herd, won }: TownStatus['wilds'], eyes: readonly THREE.Vector3[]) {
    dt = Math.min(dt, 0.1);
    for (const a of [...this.wild.values(), ...this.out.values()]) a.seen = false;
    for (const w of herd) if (eyes.some((e) => Math.hypot(e.x - w.to.x, e.z - w.to.z) < TOO_FAR)) this.roam(w, time, dt);
    this.showMobs(people, eyes, time, dt);
    for (const list of [this.wild, this.out]) for (const [id, a] of list) {
      if (a.seen) this.herd.setTransform(a.handle, a.x, a.y, a.z, a.yaw);
      else { this.putAway(a.key, a.handle); list.delete(id); }
    }
    for (const w of won) {
      if (w.at <= this.hearts || time - w.at > 2) continue;
      this.hearts = w.at;
      this.celebration.hearts({ x: w.x, y: groundHeight(w.x, w.z) + 0.8, z: w.z }, time, 9 + w.grade * 5, gradeColor(w.grade));
    }
  }

  // --- The herd -----------------------------------------------------------

  private roam(w: WildAnimal, time: number, dt: number) {
    const at = whereIs(w, time);
    let a = this.wild.get(w.id);
    if (!a) this.wild.set(w.id, (a = this.take(w.kind, w.look, at.x, at.z, w.face ?? at.heading)));
    a.seen = true;
    // News comes twice a second, so it may turn out to be somewhere else than it seemed.
    const k = 1 - Math.exp(-dt * 7), d = Math.hypot(at.x - a.x, at.z - a.z);
    a.x += (at.x - a.x) * k;
    a.z += (at.z - a.z) * k;
    a.y = groundHeight(a.x, a.z);
    const goal = at.moving ? at.heading : (w.face ?? at.heading);
    a.yaw += clamp(turnBetween(a.yaw, goal), -5 * dt, 5 * dt);
    if (at.moving || d > 0.5) this.gait(a, at.moving ? w.speed : Math.min(d * 7, ANIMALS[a.kind].run));
    else this.play(a, w.clip);
  }

  // --- Mobs ---------------------------------------------------------------

  /** Whose mobs get drawn: near a camera, those in battles first, and never a whole crowd of them. */
  private choose(people: readonly Person[], eyes: readonly THREE.Vector3[]): Person[] {
    const near: { p: Person; d: number }[] = [];
    for (const p of people) {
      if (!p.summon || !p.visible) continue;
      const d = Math.min(...eyes.map((e) => Math.hypot(e.x - p.x, e.z - p.z)));
      // What is out already stays, or they would come and go with every step of the camera.
      if (d < NEAR) near.push({ p, d: this.out.has(p.id) ? d - NEAR : d });
    }
    near.sort((a, b) => a.d - b.d);
    let work = MOST.work, battle = MOST.battle;
    return near.filter(({ p }) => (p.summon!.charge || p.summon!.caught || p.summon!.bout ? battle-- : work--) > 0).map(({ p }) => p);
  }

  private showMobs(people: readonly Person[], eyes: readonly THREE.Vector3[], time: number, dt: number) {
    let orbs = 0;
    this.thrown.count = 0;
    for (const p of this.choose(people, eyes)) {
      const ship = shipUnder(p), s = inWorld(p, ship), { kind, look } = s.mob;
      let a = this.out.get(p.id);
      if (a && a.since !== s.at) {
        this.putAway(a.key, a.handle);
        a = undefined;
      }
      if (!a) {
        const at = s.caught ?? s.bout ?? this.landing(p, s, people, ship);
        // It looks where it is going. At work, it looks at its owner first.
        a = { ...this.take(kind, look, at.x, at.z, s.bout ? Math.atan2(s.bout.foe.x - at.x, s.bout.foe.z - at.z) : s.charge ? Math.atan2(s.charge.x - p.x, s.charge.z - p.z) : Math.atan2(p.x - at.x, p.z - at.z)), since: s.at, open: time > s.at + ORB.opens + 0.3, shut: false, ship, landed: time };
        a.y = this.floor(at.x, at.z, p.y);
        this.out.set(p.id, a);
      }
      a.seen = true;
      // A ship takes everything along that stands on it.
      if (ship && a.ship) this.carry(a, a.ship, ship);
      a.ship = ship;
      const opens = s.at + ORB.opens, closes = s.until - ORB.back;
      // The orb, on its way out and on its way home.
      const leaves = s.caught ? closes - ORB.opens : s.at + LETS_GO, there = s.caught ? closes : opens;
      const hand = { x: p.x + Math.sin(p.yaw) * 0.35, y: p.y + 1.25, z: p.z + Math.cos(p.yaw) * 0.35 };
      if (orbs < MOST_ORBS) {
        if (time >= leaves && time < there) this.orb(orbs++, hand, a, (time - leaves) / (there - leaves), 1.1, time, kind);
        else if (time >= closes && time < s.until) this.orb(orbs++, a, hand, Math.max(0, (time - closes - 0.2) / (ORB.back - 0.2)), 0.7, time, kind);
      }
      if (time >= opens && !a.open) { a.open = true; this.flash(a, kind, time); }
      if (time >= closes && !a.shut) { a.shut = true; this.flash(a, kind, time); }
      const size = Math.min(clamp((time - opens) / 0.28, 0, 1), clamp((closes + 0.2 - time) / 0.2, 0, 1));
      // A little too big for a moment, the way things pop out of small places.
      this.herd.setSize(a.handle, size < 1 ? size * (1 + Math.sin(size * Math.PI) * 0.35) : 1);
      this.herd.setVisible(a.handle, size > 0);
      if (size === 0) continue;
      if (s.bout) this.battle(a, s.bout, time);
      else if (s.charge) this.charge(a, p, s.charge, opens, time, dt);
      else this.settle(a, p, time, dt);
      if (ship && s.charge) a.y = p.y + (s.charge.y - p.y) * clamp(Math.hypot(a.x - p.x, a.z - p.z) / (Math.hypot(s.charge.x - p.x, s.charge.z - p.z) || 1), 0, 1);
    }
    this.balls.count = this.rings.count = orbs;
    this.thrown.instanceMatrix.needsUpdate = this.thrown.instanceColor!.needsUpdate = this.balls.instanceMatrix.needsUpdate = this.balls.instanceColor!.needsUpdate = this.rings.instanceMatrix.needsUpdate = true;
  }

  private carry(a: Out, from: Afloat, to: Afloat) {
    const turn = to.yaw - from.yaw, x = a.x - from.x, z = a.z - from.z;
    a.x = to.x + x * Math.cos(turn) + z * Math.sin(turn);
    a.z = to.z - x * Math.sin(turn) + z * Math.cos(turn);
    a.yaw += turn;
  }

  private flash(at: Shown, kind: MobKind, time: number) {
    const color = gradeColor(GRADES.indexOf(MOBS[kind].grade));
    this.celebration.burst({ x: at.x, y: at.y + 0.35, z: at.z }, time, color, 0.13, color);
  }

  private orb(i: number, from: Point3, to: Point3, k: number, high: number, time: number, kind: MobKind) {
    const { ball } = this;
    ball.position.set(from.x + (to.x - from.x) * k, from.y + (to.y + 0.13 - from.y) * k + Math.sin(k * Math.PI) * high, from.z + (to.z - from.z) * k);
    ball.rotation.set(time * 9, time * 4, 0);
    ball.updateMatrix();
    this.balls.setMatrixAt(i, ball.matrix);
    this.rings.setMatrixAt(i, ball.matrix);
    this.balls.setColorAt(i, gradeColor(GRADES.indexOf(MOBS[kind].grade)));
  }

  /** Where the orb opens: right in front of somebody who fights, and out of the way of somebody who works. */
  private landing(p: Person, { mob, charge }: Summon, people: readonly Person[], ship: Afloat | null): { x: number; z: number } {
    const gap = 0.95 + ANIMALS[mob.kind].h * 0.35;
    if (charge) {
      const dx = charge.x - p.x, dz = charge.z - p.z, d = Math.hypot(dx, dz) || 1, by = Math.min(1.3, d * 0.4), side = p.id % 2 ? 1 : -1;
      // Toe to toe there is no room between the two, so it comes in from the side.
      if (d < 2.4) {
        const from = (s: number) => ({ x: p.x + (dx * by - dz * 1.3 * s) / d, z: p.z + (dz * by + dx * 1.3 * s) / d });
        if (!ship) return from(side);
        // On a ship, from the side where there is the most deck.
        const off = ({ x, z }: { x: number; z: number }) => Math.abs((x - ship.x) * Math.cos(ship.yaw) - (z - ship.z) * Math.sin(ship.yaw));
        return [from(1), from(-1)].reduce((a, b) => (off(b) < off(a) ? b : a));
      }
      return { x: p.x + (dx / d) * by, z: p.z + (dz / d) * by };
    }
    const others = people.filter((o) => o.visible && o !== p && Math.abs(o.x - p.x) < 4 && Math.abs(o.z - p.z) < 4), side = p.id % 2 ? 1 : -1;
    for (const turn of [side * 1.25, -side * 1.25, side * 2.1, -side * 2.1, Math.PI, 0]) for (const far of [gap, gap * 0.8]) {
      const x = p.x + Math.sin(p.yaw + turn) * far, z = p.z + Math.cos(p.yaw + turn) * far, y = this.ground.at(x, z);
      if (y !== null && Math.abs(y - p.y) < 0.35 && !others.some((o) => Math.hypot(o.x - x, o.z - z) < 0.6)) return { x, z };
    }
    // Hemmed in.
    return { x: p.x - Math.sin(p.yaw) * 0.7, z: p.z - Math.cos(p.yaw) * 0.7 };
  }

  /** The ground there, if it is about where the owner stands. Out at sea, on the arena's island, that is all there is to go by. */
  private floor(x: number, z: number, y: number): number {
    const at = this.ground.at(x, z);
    return at !== null && Math.abs(at - y) < 1 ? at : y;
  }

  /** Straight at them, and there on time. Then it trots back a little, looking pleased. */
  private charge(a: Out, p: Person, { lands, ...to }: NonNullable<Summon['charge']>, opens: number, time: number, dt: number) {
    const dx = to.x - a.x, dz = to.z - a.z, d = Math.hypot(dx, dz) || 1;
    if (time < lands) {
      const by = Math.min(d, (d * dt) / Math.max(dt, lands - time));
      if (time < opens + 0.15) return this.play(a, 'idle');
      a.x += (dx / d) * by;
      a.z += (dz / d) * by;
      a.y += (this.floor(a.x, a.z, to.y) - a.y) * Math.min(1, dt / Math.max(dt, lands - time));
      a.yaw += clamp(turnBetween(a.yaw, Math.atan2(dx, dz)), -9 * dt, 9 * dt);
      return this.gait(a, dt > 0 ? Math.max(by / dt, ANIMALS[a.kind].walk * 2.2) : 0);
    }
    a.speed = 0;
    if (time - lands < 0.35) {
      a.x -= (dx / d) * 1.6 * dt;
      a.z -= (dz / d) * 1.6 * dt;
    }
    a.yaw += clamp(turnBetween(a.yaw, time - lands < 0.6 ? Math.atan2(dx, dz) : Math.atan2(p.x - a.x, p.z - a.z)), -6 * dt, 6 * dt);
    this.play(a, 'play');
  }

  /** One step of a battle with another mob. It all follows from what the town said and the time, so nobody drifts away. */
  private battle(a: Out, { x, y, z, foe, foeKind, act }: Bout, time: number) {
    const dx = foe.x - x, dz = foe.z - z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    /** Metres towards the other one, to the side, and up. */
    let on = 0, by = 0, up = 0, turn = 0, clip: AnimalClip = 'guard', speed = 1;
    const age = time - act.at, reach = d - (ANIMALS[a.kind].h + ANIMALS[foeKind].h) * TOUCHING;
    const comesHome = (left: number) => { on = reach * left * left * (3 - 2 * left); clip = left > 0 ? 'walk' : 'guard'; speed = 1.6; };
    if (act.kind === 'won' && act.near && age < 0) comesHome(clamp(-age / BACK_IN, 0, 1));
    else if (age >= 0) switch (act.kind) {
      case 'strike': {
        const { lands, style } = act, k = age / (lands - act.at);
        if (style === 'throw') {
          // Up on its toes, and off it goes.
          const flies = clamp((k - 0.5) / 0.5, 0, 1);
          clip = k < 0.7 ? 'play' : 'guard';
          up = k > 0.35 && k < 0.7 ? Math.sin(((k - 0.35) / 0.35) * Math.PI) * 0.25 : 0;
          if (k > 0.5 && k < 1) this.throwAt({ x: x + ux * 0.3, y: a.y + ANIMALS[a.kind].h * 0.7, z: z + uz * 0.3 }, { x: foe.x, y: y + ANIMALS[foeKind].h * 0.5, z: foe.z }, flies, act.hard ? act.color ?? 0xffffff : 0xffffff);
        } else if (k < 1) {
          // Back a step first, to get up speed.
          const weaves = style === 'zigzag', crouch = weaves ? 0.15 : 0.4, go = clamp((k - crouch) / (1 - crouch), 0, 1), fast = weaves ? go : go * go;
          on = go ? -0.25 + (reach + 0.25) * fast : -0.25 * Math.sin((k / crouch) * (Math.PI / 2));
          if (go) { clip = 'run'; speed = style === 'leap' ? 0.4 : 1.8; }
          if (style === 'leap') up = Math.sin(fast * Math.PI) * 1.05;
          if (weaves && go) {
            // From one side to the other, looking where it goes.
            const wide = 1.15, bend = go * Math.PI * 2;
            by = Math.sin(bend) * wide;
            turn = -Math.atan2(Math.cos(bend) * wide * Math.PI * 2, reach + 0.25) * Math.min(1, (1 - go) * 8);
          }
        } else comesHome(clamp(1 - (time - lands) / BACK_IN, 0, 1));
        break;
      }
      case 'hurt':
        if (age < 0.6) {
          on = -0.42 * Math.sin(clamp(age / 0.6, 0, 1) * Math.PI) ** 0.7;
          up = Math.max(0, Math.sin((age / 0.3) * Math.PI)) * (age < 0.3 ? 0.16 : 0);
          clip = age < 0.45 ? 'flinch' : 'guard';
        }
        break;
      case 'dodge':
        if (age < 0.7) {
          by = Math.sin((age / 0.7) * Math.PI) * 0.75;
          up = Math.max(0, Math.sin((age / 0.35) * Math.PI)) * (age < 0.35 ? 0.3 : 0);
          clip = 'run';
        }
        break;
      case 'faint': {
        const k = clamp(age / 0.55, 0, 1);
        on = -0.6 * (1 - (1 - k) ** 2);
        up = Math.sin(k * Math.PI) * 0.45;
        clip = k < 0.35 ? 'flinch' : 'faint';
        break;
      }
      case 'won':
        // Three jumps for joy first.
        clip = age < 2.25 ? 'guard' : 'play';
        up = age < 2.25 ? Math.max(0, Math.sin(age * 8.4)) * 0.28 : 0;
    }
    a.x = x + ux * on - uz * by;
    a.z = z + uz * on + ux * by;
    a.y = this.floor(a.x, a.z, y) + up;
    a.yaw = Math.atan2(ux, uz) + turn;
    a.speed = clip === 'run' ? ANIMALS[a.kind].run : 0;
    this.play(a, clip, speed);
    if (act.kind === 'strike' && act.hits && a.landed < act.lands && time >= act.lands) {
      a.landed = act.lands;
      if (time - act.lands < 0.3) this.impact({ x: foe.x - ux * 0.2, y: y + ANIMALS[foeKind].h * 0.55, z: foe.z - uz * 0.2 }, act.hard, act.color, time);
    }
  }

  private throwAt(from: Point3, to: Point3, k: number, hex: number) {
    const { ball, thrown } = this;
    if (thrown.count >= MOST_THROWN) return;
    ball.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * 0.6, from.z + (to.z - from.z) * k);
    ball.rotation.set(k * 9, k * 5, 0);
    ball.updateMatrix();
    thrown.setMatrixAt(thrown.count, ball.matrix);
    thrown.setColorAt(thrown.count++, tint.setHex(hex));
  }

  private impact(at: Point3, hard: boolean, hex: number | null, time: number) {
    this.celebration.burst(at, time, tint.setHex(hex ?? 0xffd45e).clone(), hard ? 0.16 : 0.1, tint.setHex(hex ?? 0xfff3c4).clone());
  }

  /** What it does with itself while its owner works. */
  private settle(a: Out, p: Person, time: number, dt: number) {
    a.speed = 0;
    if (time < a.until) return;
    if (!a.until) {
      // Out at last.
      a.until = time + 2.2;
      return this.play(a, 'play');
    }
    a.yaw += clamp(turnBetween(a.yaw, p.yaw), -2 * dt, 2 * dt);
    const luck = Math.random();
    a.until = time + 3 + Math.random() * 6;
    this.play(a, luck < 0.3 ? 'sit' : luck < 0.6 ? 'idle' : luck < 0.8 ? 'eat' : 'play');
  }

  // --- Both ---------------------------------------------------------------

  private gait(a: Shown, speed: number) {
    const { walk, run } = ANIMALS[a.kind];
    a.speed = speed;
    if (speed < 0.05) return this.play(a, 'idle');
    const clip = speed < walk * (a.clip === 'run' ? 1.6 : 2) ? 'walk' : 'run';
    this.play(a, clip, clamp(speed / (clip === 'walk' ? walk : run), 0.4, 2.2));
  }

  private play(a: Shown, clip: AnimalClip, speed = 1) {
    a.clip = clip;
    this.herd.play(a.handle, clip, { speed, fade: clip === 'play' ? 0.12 : 0.25 });
  }

  private take(kind: MobKind, look: number, x: number, z: number, yaw: number): Shown {
    const key = keyOf(kind, look), handle = this.spare.get(key)?.pop() ?? this.herd.add(kind, look % MOB_LOOKS);
    this.herd.setVisible(handle, true);
    this.herd.setSize(handle, 1);
    return { kind, key, handle, x, y: groundHeight(x, z), z, yaw, clip: 'idle', speed: 0, seen: true, until: 0 };
  }

  private putAway(key: string, handle: number) {
    this.herd.setVisible(handle, false);
    const list = this.spare.get(key);
    if (list) list.push(handle);
    else this.spare.set(key, [handle]);
  }
}

const tint = new THREE.Color();
const keyOf = (kind: MobKind, look: number) => `${kind} ${look % MOB_LOOKS}`;

/** How the ship lies that somebody stands on, or null on land. */
function shipUnder({ x, z, yaw, deck }: Person): Afloat | null {
  if (!deck) return null;
  const way = yaw - deck.yaw, sin = Math.sin(way), cos = Math.cos(way);
  return { x: x - deck.x * cos - deck.z * sin, z: z + deck.x * sin - deck.z * cos, yaw: way };
}

/** On board, the spot that a mob charges at is in the ship's own terms. */
function inWorld({ summon, y, deck }: Person, ship: Afloat | null): Summon {
  const { charge } = summon!;
  if (!ship || !charge) return summon!;
  const sin = Math.sin(ship.yaw), cos = Math.cos(ship.yaw);
  return { ...summon!, charge: { ...charge, x: ship.x + charge.x * cos + charge.z * sin, y: y + charge.y - deck!.y, z: ship.z - charge.x * sin + charge.z * cos } };
}
