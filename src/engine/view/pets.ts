import * as THREE from 'three';
import { ANIMALS } from '../../models/catalogue';
import { PET_KINDS, PET_LOOKS, type AnimalClip, type Animals, type PetKind } from '../../shared';
import type { Ground } from '../brawl/ground';
import type { Person, Pose, TownStatus } from '../feed';
import { whereIs, type WildAnimal } from '../taming/taming';
import type { Celebration } from './celebration';
import { gradeColor } from './finds';
import { groundHeight } from './terrain';

/**
 * The animals in the meadow, and the pets that go along with their owners.
 * The town says where the wild ones go. It only says who has which pet: each page walks the pets itself, and only near its cameras.
 */

/** Pets farther from every camera than this aren't there at all. In a crowd with more than so many of them, it is nearer. */
const NEAR = 85, MOST = 220;
/** Farther behind than this, it catches up at once, unseen. */
const LOST = 14;
/** The poses during which a pet stays out of the way. */
const WAITS = new Set<Pose>(['stalk', 'hold-still', 'offer', 'floored', 'get-up', 'panic', 'sneak', 'freeze', 'hide', 'box', 'run', 'rummage']);
/** On their backs, about as far in front of where they stood as behind it. */
const LYING = new Set<Pose>(['sleep', 'floored', 'out-cold']);
/** How far behind its owner it walks. */
const gapOf = (kind: PetKind) => 0.95 + ANIMALS[kind].h * 0.35;
/** Enough coats of each kind to have every shape ready before anybody needs it. */
const READY = 6;

const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface Shown {
  kind: PetKind; key: string; handle: number;
  x: number; y: number; z: number; yaw: number;
  clip: AnimalClip; speed: number;
  seen: boolean;
  /** For pets: where it settles while its owner stands still, and when it thinks of something else to do there. */
  rest: { x: number; z: number; of: { x: number; z: number; lying: boolean } } | null;
  until: number;
}

export class Pets {
  private wild = new Map<number, Shown>();
  private pets = new Map<number, Shown>();
  /** Animals that nobody needs now, by kind and coat. */
  private spare = new Map<string, number[]>();
  private hearts = -Infinity;
  private near = NEAR;

  constructor(private herd: Animals, private celebration: Celebration, private ground: Ground) {
    // One of each, so that their shapes are ready before the first one walks into the picture.
    for (const kind of PET_KINDS) for (let look = 0; look < READY; look++) this.putAway(keyOf(kind, look), herd.add(kind, look));
  }

  /** Everything there is to hear. */
  get all(): Shown[] { return [...this.wild.values(), ...this.pets.values()]; }

  update(dt: number, time: number, people: readonly Person[], { herd, won }: TownStatus['meadow'], eyes: readonly THREE.Vector3[], night: number) {
    dt = Math.min(dt, 0.1);
    for (const a of [...this.wild.values(), ...this.pets.values()]) a.seen = false;
    for (const w of herd) this.roam(w, time, dt);
    this.walkPets(people, eyes, time, dt, night);
    for (const list of [this.wild, this.pets]) for (const [id, a] of list) {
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

  // --- Pets ---------------------------------------------------------------

  private walkPets(people: readonly Person[], eyes: readonly THREE.Vector3[], time: number, dt: number, night: number) {
    const { near } = this;
    let count = 0;
    for (const p of people) {
      if (!p.pet || !p.visible) continue;
      if (!eyes.some((e) => Math.abs(e.x - p.x) < near && Math.abs(e.z - p.z) < near)) continue;
      count++;
      const { kind, look } = p.pet;
      let a = this.pets.get(p.id);
      if (a && (a.key !== keyOf(kind, look) || Math.hypot(a.x - p.x, a.z - p.z) > LOST)) {
        this.putAway(a.key, a.handle);
        a = undefined;
      }
      if (!a) {
        // Straight from the meadow it is right in front of them. Otherwise it was behind them all along.
        const by = p.pose === 'cheer' && p.place === 'The meadow' ? gapOf(kind) : -gapOf(kind);
        a = this.take(kind, look, p.x + Math.sin(p.yaw) * by, p.z + Math.cos(p.yaw) * by, by > 0 ? p.yaw + Math.PI : p.yaw);
        a.y = p.y;
        this.pets.set(p.id, a);
      }
      a.seen = true;
      this.follow(a, p, people, time, dt, night);
    }
    if (count > MOST) this.near *= 0.96;
    else if (count < MOST * 0.75) this.near = Math.min(NEAR, this.near + 8 * dt);
  }

  private follow(a: Shown, p: Person, people: readonly Person[], time: number, dt: number, night: number) {
    const gap = gapOf(a.kind), d = Math.hypot(p.x - a.x, p.z - a.z);
    if (WAITS.has(p.pose) && d < LOST) return this.settle(a, p, time, dt, night);
    if (p.speed > 0.15) {
      a.rest = null;
      // Behind them on a loose lead, which makes it cut corners the way animals do.
      if (d > gap) this.step(a, p.x, p.z, Math.min(d - gap, Math.max(p.speed, 0.6) * clamp(0.6 + (d - gap) * 0.9, 0.6, 2.2) * dt), dt, p);
      else { a.speed = 0; this.play(a, 'idle'); }
      return;
    }
    if (!a.rest || a.rest.of.lying !== LYING.has(p.pose) || Math.hypot(a.rest.of.x - p.x, a.rest.of.z - p.z) > 0.8) a.rest = this.placeBeside(a, p, people, gap);
    const { rest } = a, left = Math.hypot(rest.x - a.x, rest.z - a.z);
    if (left > (a.speed ? 0.05 : 0.35)) {
      this.step(a, rest.x, rest.z, Math.min(left, ANIMALS[a.kind].walk * 1.6 * dt), dt, p);
      a.until = 0;
    } else this.settle(a, p, time, dt, night);
  }

  /** At their owner's side, where there is ground to stand on and nobody else. */
  private placeBeside(a: Shown, p: Person, people: readonly Person[], gap: number): NonNullable<Shown['rest']> {
    const others = people.filter((o) => o.visible && (o !== p || LYING.has(p.pose)) && Math.abs(o.x - p.x) < 4 && Math.abs(o.z - p.z) < 4);
    const of = { x: p.x, z: p.z, lying: LYING.has(p.pose) }, side = p.id % 2 ? 1 : -1;
    for (const turn of [side * 1.25, -side * 1.25, side * 2.1, -side * 2.1, Math.PI, 0]) for (const far of [gap, gap * 0.8]) {
      const x = p.x + Math.sin(p.yaw + turn) * far, z = p.z + Math.cos(p.yaw + turn) * far, y = this.ground.at(x, z);
      if (y !== null && Math.abs(y - p.y) < 0.35 && !others.some((o) => isOver(o, x, z))) return { x, z, of };
    }
    // Hemmed in: it stays where it is, if that is near enough.
    return Math.hypot(a.x - p.x, a.z - p.z) < 3 ? { x: a.x, z: a.z, of } : { x: p.x - Math.sin(p.yaw) * 0.7, z: p.z - Math.cos(p.yaw) * 0.7, of };
  }

  /** What it does with itself while nothing happens. */
  private settle(a: Shown, p: Person, time: number, dt: number, night: number) {
    a.speed = 0;
    if (p.pose === 'sleep') return this.play(a, 'sleep');
    if (p.pose === 'cheer' || p.pose === 'show-off' || p.pose === 'offer') {
      a.yaw += clamp(turnBetween(a.yaw, Math.atan2(p.x - a.x, p.z - a.z)), -4 * dt, 4 * dt);
      if (p.pose === 'cheer') return this.play(a, 'play');
    }
    if (time < a.until) return;
    const luck = Math.random();
    a.until = time + 4 + Math.random() * 8;
    this.play(a, luck < 0.36 ? 'sit' : luck < 0.62 ? 'idle' : luck < 0.82 ? 'eat' : luck < (night > 0.5 ? 0.98 : 0.88) ? 'sleep' : 'play');
  }

  private step(a: Shown, x: number, z: number, by: number, dt: number, p: Person) {
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz) || 1;
    a.yaw += clamp(turnBetween(a.yaw, Math.atan2(dx, dz)), -8 * dt, 8 * dt);
    a.x += (dx / d) * by;
    a.z += (dz / d) * by;
    const floor = this.ground.at(a.x, a.z) ?? p.y;
    a.y += clamp((Math.abs(floor - p.y) < 1 ? floor : p.y) - a.y, -2.5 * dt, 2.5 * dt);
    if (dt > 0) this.gait(a, by / dt);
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

  private take(kind: PetKind, look: number, x: number, z: number, yaw: number): Shown {
    const key = keyOf(kind, look), handle = this.spare.get(key)?.pop() ?? this.herd.add(kind, look % PET_LOOKS);
    this.herd.setVisible(handle, true);
    return { kind, key, handle, x, y: groundHeight(x, z), z, yaw, clip: 'idle', speed: 0, seen: true, rest: null, until: 0 };
  }

  private putAway(key: string, handle: number) {
    this.herd.setVisible(handle, false);
    const list = this.spare.get(key);
    if (list) list.push(handle);
    else this.spare.set(key, [handle]);
  }
}

/** Whether an animal there would stand on somebody. */
function isOver(o: Person, x: number, z: number): boolean {
  const s = Math.sin(o.yaw), c = Math.cos(o.yaw), dx = x - o.x, dz = z - o.z;
  const along = LYING.has(o.pose) ? clamp(-(dx * s + dz * c), -0.8, 1.1) : 0;
  return Math.hypot(dx + s * along, dz + c * along) < 0.6;
}

const keyOf = (kind: PetKind, look: number) => `${kind} ${look % PET_LOOKS}`;
