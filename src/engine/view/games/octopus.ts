import * as THREE from 'three';
import { ARM_POINTS, createOctopus, OCTOPUS_EYE, OctopusArms } from '../../../models';
import { SEA } from '../../games/gauntlet/course';
import { ENGINE, MIDDLE, OCTOPUS, SIDES, TOWER, WHEEL } from '../../games/gauntlet/fortress';

/**
 * The octopus that lives on the Sea Fortress. It sleeps until the gauntlet begins. Then it opens its eyes, lifts its two mallets,
 * turns the wheels that swing the small ones, and follows whoever is in front with its eyes.
 * In the course's own terms: x is `u`, z is `s`, and y is the height in the world.
 */

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const TAU = Math.PI * 2;
const EYE = SIDES.map((k) => new THREE.Vector3(k * OCTOPUS_EYE.x, OCTOPUS_EYE.y, OCTOPUS_EYE.z));
/** How far the lids are turned: up out of the way, and shut. */
const OPEN = -0.62, SHUT = 1.12;
/** Asleep, it now and then has a look with one eye. */
const PEEKS = { every: 37, for: 3.4 };
const BLINKS = 4.3;

export interface Mood {
  /** What it looks at, if anything. */
  at: THREE.Vector3 | null;
  /** Is the event on? */
  up: boolean;
  /** From 0 to 1: somebody has just rung the bell. */
  joy: number;
  /** Radians that the big wheels have turned. */
  wheel: number;
}

export class Octopus {
  readonly object = new THREE.Group();
  private clock = { uTime: { value: 0 }, uNight: { value: 0 } };
  private parts = createOctopus(this.clock);
  private arms = new OctopusArms(8, this.clock);
  /** Its body, eyes and lids, which look towards the beach. */
  private self = new THREE.Group();
  /** 0 asleep, 1 wide awake. */
  private awake = 0;
  private look = new THREE.Vector3(0, 0, 40);
  /** The line that an arm follows: a few points, and the thickness at both ends. */
  private line: THREE.Vector3[] = [];
  private curve = new THREE.CatmullRomCurve3([], false, 'centripetal');
  private spare = Array.from({ length: 40 }, () => new THREE.Vector3());

  constructor() {
    const { body, eyes, lids, mallets } = this.parts;
    this.self.add(body, ...eyes, ...lids);
    [eyes, lids].forEach((list) => list.forEach((o, i) => o.position.copy(EYE[i])));
    this.self.position.set(0, SEA, OCTOPUS.s);
    this.self.rotation.y = Math.PI;
    this.object.add(this.self, this.arms.mesh, ...mallets);
    // It reaches all along the course, so it is always drawn.
    this.arms.mesh.frustumCulled = false;
    this.update(0, 0, 0, { at: null, up: false, joy: 0, wheel: 0 });
  }

  update(dt: number, time: number, night: number, mood: Mood) {
    this.clock.uTime.value = time % 3600;
    this.clock.uNight.value = night;
    this.awake = clamp(this.awake + (mood.up ? dt / 1.7 : -dt / 5));
    const up = ease(this.awake), breath = Math.sin(time * mix(0.9, 2, up)), hop = mood.joy * Math.abs(Math.sin(time * 5.2));
    this.self.scale.set(1 - breath * 0.006, 1 + breath * mix(0.014, 0.008, up), 1 - breath * 0.006);
    this.self.position.y = SEA + hop * 1.1 - (1 - up) * 0.6;
    this.self.rotation.z = Math.sin(time * 0.7) * 0.012 * up + mood.joy * Math.sin(time * 5.2) * 0.05;
    this.see(dt, time, up, mood);
    SIDES.forEach((side, i) => {
      this.hug(i, side, time, up);
      this.hammer(2 + i, side, time, up, mood.joy);
      this.crank(4 + i, side, time, mood.wheel);
      this.wave(6 + i, side, time, up, mood.joy);
    });
    this.arms.send();
  }

  private see(dt: number, time: number, up: number, { at, joy }: Mood) {
    const { look, parts: { eyes, lids } } = this;
    const wanted = at ?? P.set(Math.sin(time * 0.23) * 26, 3, 40 + Math.sin(time * 0.31) * 40);
    look.lerp(wanted, 1 - Math.exp(-dt / 0.35));
    const peek = ease(((time % PEEKS.every) / PEEKS.for) * 4) * ease((1 - (time % PEEKS.every) / PEEKS.for) * 4), who = Math.floor(time / PEEKS.every) % 2;
    const blink = up > 0.95 ? Math.max(0, 1 - Math.abs((time % BLINKS) - 0.12) / 0.12) : 0;
    eyes.forEach((e, i) => {
      // From the eye, in the terms of the body: it looks the other way along both axes.
      const dx = -(look.x + EYE[i].x), dz = OCTOPUS.s - look.z - EYE[i].z, dy = look.y - SEA - EYE[i].y;
      const yaw = clamp(Math.atan2(dx, dz), -0.75, 0.75), pitch = clamp(Math.atan2(-dy, Math.hypot(dx, dz)), -0.4, 0.62);
      e.rotation.set(pitch, yaw, 0, 'YXZ');
      const open = Math.max(up, i === who ? peek * 0.55 : 0) * (1 - blink);
      // Half shut when it has nothing to be excited about.
      lids[i].rotation.set(mix(SHUT, mix(OPEN * 0.45, OPEN, joy), open), 0, (i ? -1 : 1) * mix(0, 0.1, open));
    });
  }

  /** Starts a new line. */
  private begin() { this.line.length = 0; }
  private to(x: number, y: number, z: number) { this.line.push(this.spare[this.line.length].set(x, y, z)); }

  /** Lays an arm along the line. `under` gives a place that the suckers turn to there. */
  private lay(arm: number, thick: [number, number], under: (at: THREE.Vector3, k: number) => THREE.Vector3) {
    this.curve.points = this.line;
    for (let i = 0; i < ARM_POINTS; i++) {
      const k = i / (ARM_POINTS - 1), at = this.curve.getPoint(k, AT);
      this.arms.set(arm, i, at, mix(thick[0], thick[1], k ** 0.8) * (i === ARM_POINTS - 1 ? 0.12 : i === ARM_POINTS - 2 ? 0.7 : 1), under(at, k).sub(at));
    }
  }

  /** Round one of the great towers, holding on. */
  private hug(arm: number, side: number, time: number, up: number) {
    this.begin();
    this.to(side * 7, 7, 124);
    this.to(side * 15, 8.6, 124.5);
    this.to(side * 24, 10.4, 121);
    const n = 20, squeeze = 0.12 * Math.sin(time * mix(0.9, 2, up));
    for (let i = 0; i <= n; i++) {
      const k = i / n, a = -0.35 + k * TAU * 1.52, end = Math.max(0, k - 0.86) / 0.14;
      // The tip taps against the wall while it waits.
      const r = TOWER.round + 0.1 - k * 0.5 + mix(1.55, 0.5, k) + squeeze + end * (0.8 + 0.7 * Math.max(0, Math.sin(time * 5 + side)) * up);
      this.to(side * (TOWER.u + Math.sin(a) * r), 12 + k * 12.5 + end * 0.8, TOWER.s + Math.cos(a) * r);
    }
    this.lay(arm, [2.5, 0.42], (at) => UNDER.set(side * TOWER.u, at.y, TOWER.s));
  }

  /** Holds a giant mallet, and swings it over the towers. */
  private hammer(arm: number, side: number, time: number, up: number, joy: number) {
    const beat = time * mix(2.1, 5.2, joy) + (side > 0 ? 0 : Math.PI), swing = Math.sin(beat) * mix(0.5, 0.62, joy);
    const lean = side * mix(0.16, 0.1, up) + swing * up, nod = mix(0.1, -0.12 + 0.2 * Math.cos(beat), up);
    const hand = HAND.set(side * mix(18.6, 19.4, up) - swing * up * 1.6, mix(19.6, 29.5, up) + up * Math.cos(beat * 2) * 0.7, mix(113.4, 112.4, up));
    const m = this.parts.mallets[side > 0 ? 1 : 0];
    m.position.copy(hand);
    m.rotation.set(-nod, 0, -lean, 'ZXY');
    // Its face looks at the people.
    m.rotateY(Math.PI);
    m.updateMatrix();
    this.begin();
    this.to(side * 7, 10, 123);
    this.to(side * 13, 13, 122);
    this.to(side * 19.5, mix(15, 18, up), 119.6);
    this.to(side * mix(21.5, 23.5, up), mix(17, 24, up), 116.6);
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const k = i / n, a = 0.6 + k * TAU * 1.6, r = 0.5 + mix(1.05, 0.42, k);
      P.set(side * Math.sin(a) * r, -1.6 + k * 3.8, -Math.cos(a) * r).applyMatrix4(m.matrix);
      this.to(P.x, P.y, P.z);
    }
    this.lay(arm, [2.3, 0.36], (at, k) => (k < 0.2 ? UNDER.set(0, at.y - 6, 100) : UNDER.copy(hand).addScaledVector(P.set(0, 1, 0).transformDirection(m.matrix), AT2.copy(at).sub(hand).dot(P))));
  }

  /** Out of the water behind the engine tower, over its roof, and round the crank of the big wheel. */
  private crank(arm: number, side: number, time: number, wheel: number) {
    const slow = Math.sin(time * 0.8 + side) * 0.35, pin = PIN.set(side * (WHEEL.u - 0.55), WHEEL.y + Math.cos(wheel) * WHEEL.crank, WHEEL.s - side * Math.sin(wheel) * WHEEL.crank);
    this.begin();
    this.to(side * 40.5, -5, 17);
    this.to(side * (40.8 + slow), 3.5, 16);
    this.to(side * (39.3 + slow), 11, 13);
    this.to(side * 34.8, 15.3 + slow * 0.6, 10.6);
    this.to(side * 29.5, 15.3 + Math.cos(wheel) * 0.4, 9.8);
    this.to(side * (WHEEL.u - 1.5), mix(13.6, pin.y + 1.8, 0.4), mix(9.5, pin.z, 0.5));
    for (let i = 0; i <= 8; i++) { const k = i / 8, a = k * TAU * 1.2, r = 0.62; this.to(pin.x - side * (0.55 - k * 0.9), pin.y + Math.cos(a) * r, pin.z + Math.sin(a) * r); }
    this.lay(arm, [1.5, 0.3], (_at, k) => (k < 0.62 ? UNDER.set(side * ENGINE.u, 6, ENGINE.s) : UNDER.copy(pin)));
  }

  /** Beside the tower half way, to wave at people. */
  private wave(arm: number, side: number, time: number, up: number, joy: number) {
    const s = MIDDLE.s + 1, high = mix(6.5, 13.5, up) + Math.sin(time * 0.9 + side) * 0.7, sway = Math.sin(time * mix(0.7, mix(1.9, 5, joy), up) + side) * mix(0.6, 2, up);
    this.begin();
    this.to(side * 42, -5, s + 1.5);
    this.to(side * 42.6, 1, s + 1);
    this.to(side * 43, high * 0.45, s + sway * 0.25);
    this.to(side * 42.2, high * 0.8, s + sway * 0.7);
    // The tip is curled up, tighter when it sleeps.
    const n = 12, turns = mix(1.35, 0.7, up);
    for (let i = 0; i <= n; i++) { const k = i / n, a = k * TAU * turns, r = mix(2.4, 0.7, k); this.to(side * (42.2 - 2.4 + Math.cos(a) * r), high + Math.sin(a) * r, s + sway); }
    this.lay(arm, [1.75, 0.28], (at, k) => (k < 0.3 ? UNDER.set(side * 30, at.y, s) : UNDER.set(side * (42.2 - 2.4), high, s + sway)));
  }
}

const P = new THREE.Vector3(), AT = new THREE.Vector3(), AT2 = new THREE.Vector3(), UNDER = new THREE.Vector3(), HAND = new THREE.Vector3(), PIN = new THREE.Vector3();
