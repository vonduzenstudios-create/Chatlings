import type * as THREE from 'three';
import { groundHeight } from '../view/terrain';

/**
 * How every camera keeps up with people without bobbing along with them.
 *
 * Somebody who runs never goes quite straight or quite evenly: they weave past others, hop over things, slow down and catch up.
 * A camera that copies all of that shakes, and one that only lags behind drops back whenever they run. So a `Dolly` has a speed of its own,
 * and changes that gently: at an even pace it is exactly with them, and it rides over everything shorter than its `seconds`.
 */

const LONGEST = 1 / 20;

/** Goes along with a number, such as the metres that somebody has come. */
export class Dolly {
  speed = 0;
  private waits = 3;
  private gone = 0;
  /** `seconds` is about how long it takes to settle on a new pace. Further off than `cut`, it is there at once. */
  constructor(public at: number, private seconds: number, private cut = 15) {}

  to(goal: number, dt: number): number {
    const off = goal - this.at;
    if (Math.abs(off) > this.cut) { this.at = goal; return goal; }
    if (dt <= 0) return this.at;
    // A shot begins at the pace of whoever it is about, instead of having to catch up with them.
    if (this.waits > 0) {
      this.gone += dt;
      if (off === 0) { this.waits--; return this.at; }
      this.waits = 0;
      if (Math.abs(off / this.gone) < 16) { this.speed = off / this.gone; this.at = goal; return goal; }
    }
    const w = 1 / this.seconds, steps = Math.ceil(Math.min(dt, 1) / LONGEST), h = Math.min(dt, 1) / steps;
    for (let i = 0; i < steps; i++) {
      const by = goal - this.at;
      this.speed += by * w * w * h;
      this.at += (this.speed + 2 * w * by) * h;
    }
    return this.at;
  }
}

/** Goes up and down with somebody: hardly for a hop or a step, but quickly after whoever flies or falls. */
export class Level {
  constructor(public at: number, private seconds = 1.1) {}

  to(goal: number, dt: number): number {
    const off = goal - this.at, k = Math.min(1, Math.max(0, (Math.abs(off) - 0.7) / 2.2)), seconds = this.seconds + (0.22 - this.seconds) * k * k * (3 - 2 * k);
    if (Math.abs(off) > 15) this.at = goal;
    else this.at += off * (1 - Math.exp(-dt / seconds));
    return this.at;
  }
}

interface Body { x: number; z: number; visible: boolean; inEvent: boolean }

/**
 * Lifts a camera over the heads of people that it would otherwise be stuck in. It only ever goes up during a shot, and gently:
 * people come and go below it all the time, and it must not dip after each of them.
 */
export function overHeads(people: readonly Body[], { within = 2.6, each = 0.9, most = 3, from = 0 } = {}) {
  let need = 0, lift = 0, speed = 0;
  return (eye: THREE.Vector3, dt: number) => {
    let near = 0;
    for (const p of people) if (p.visible && Math.abs(p.x - eye.x) < within && Math.abs(p.z - eye.z) < within) near++;
    need = Math.max(need, Math.min(most, Math.max(0, near - from) * each));
    if (dt <= 0) lift = need;
    else {
      const w = 2.4, h = Math.min(dt, 0.1);
      speed += (w * w * (need - lift) - 2 * w * speed) * h;
      lift += speed * h;
    }
    eye.y += lift;
  };
}

/** Goes along with a point: as a `Dolly` over the ground, and as a `Level` up and down. */
export class Mover {
  readonly point: THREE.Vector3;
  private x: Dolly; private y: Level; private z: Dolly;
  constructor(from: THREE.Vector3, seconds: number, cut = 12) {
    this.point = from.clone();
    [this.x, this.y, this.z] = [new Dolly(from.x, seconds, cut), new Level(from.y), new Dolly(from.z, seconds, cut)];
  }
  to({ x, y, z }: { x: number; y: number; z: number }, dt: number): THREE.Vector3 { return this.point.set(this.x.to(x, dt), this.y.to(y, dt), this.z.to(z, dt)); }
}

/**
 * Keeps a camera that goes along with somebody on this side of a cliff. Flying up over it and down again would be a jump of many metres,
 * so where the ground gets more than a little higher than the camera, it comes closer instead.
 */
export function shortOfCliffs(climbs = 1.8) {
  let arm = -1;
  return (eye: THREE.Vector3, at: THREE.Vector3, dt: number) => {
    const far = Math.hypot(eye.x - at.x, eye.z - at.z), steps = Math.max(1, Math.ceil(far));
    let free = 1;
    for (let k = 2; k <= steps; k++) {
      const u = k / steps;
      if (groundHeight(at.x + (eye.x - at.x) * u, at.z + (eye.z - at.z) * u) + 0.6 > Math.max(eye.y, at.y) + climbs) { free = Math.max(Math.min(1, 3 / far), (k - 1.5) / steps); break; }
    }
    arm = arm < 0 ? free : arm + (free - arm) * (1 - Math.exp(-dt / (free < arm ? 0.35 : 1.6)));
    eye.x = at.x + (eye.x - at.x) * arm;
    eye.z = at.z + (eye.z - at.z) * arm;
    eye.y = Math.max(eye.y, groundHeight(eye.x, eye.z) + 0.6);
  };
}
