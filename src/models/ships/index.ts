import * as THREE from 'three';
import { type Clock, soloShape } from '../solo';
import type { Lod } from '../kit/sculpt';
import { HULLS, STAGES, type ShipType } from './hulls';
import { furled, jib, jibAt, sail, ship, yardsOf } from './ship';
import { Shipwright } from './wright';

export * from './hulls';
export { createKraken, createTentacle, type Tentacle } from './kraken';

export type { Clock };

/** From these distances on, a ship is drawn with less detail. */
const LEVELS: [Lod, number][] = [[0, 0], [1, 60], [2, 190]];
/** Seconds that it takes to set or furl the sails. */
const SETTING = 4;

/** Ships of a kind share their shapes. */
const shapes = new Map<string, THREE.BufferGeometry>();
function shape(key: string, lod: Lod, build: (s: Shipwright) => void): THREE.BufferGeometry {
  const name = `${key} ${lod}`;
  let g = shapes.get(name);
  if (!g) {
    const s = new Shipwright(lod, {}, 12);
    build(s);
    shapes.set(name, (g = s.build()));
  }
  return g;
}

interface Hung { at: readonly [y: number, z: number]; key: string; set: (s: Shipwright) => void; furled: ((s: Shipwright) => void) | null; order: number }

/** One ship: the origin is in its middle at the water, with the bow towards +z. */
export class ShipModel {
  readonly object = new THREE.Group();
  /** One by one, which is only needed while they are being set or furled. */
  private sails: { set: THREE.Object3D; furled: THREE.Object3D | null; at: number }[] = [];
  private all: { set: THREE.Object3D; furled: THREE.Object3D } | null = null;
  private spread = 0;

  /** `clock` drives flags and lamps. Give all ships the same one. */
  constructor(readonly type: ShipType, readonly stage: number, clock: Clock) {
    const levels = (name: string, build: (s: Shipwright) => void) => {
      const lod = new THREE.LOD();
      for (const [level, distance] of LEVELS) lod.addLevel(soloShape(name, shape(`${name} ${type} ${stage}`, level, build), clock), distance);
      this.object.add(lod);
      return lod;
    };
    levels('ship', (s) => ship(s, type, stage));
    if (stage < STAGES - 1) return;
    const hung = HULLS[type].masts.flatMap(({ z }, i, all) => yardsOf(type, i).map((yard, j): Hung => {
      const main = all.length === 1 || i === (all.length > 2 ? 1 : 0), emblem = main && j === (all.length > 1 ? 1 : 0);
      return { at: [yard.y, z + 0.3], key: `${i} ${j}`, set: (s) => sail(s, type, yard, emblem), furled: (s) => furled(s, type, yard), order: (i * 0.6 + j) / 4 };
    }));
    if (type !== 'tub') hung.push({ at: [jibAt(type).y, jibAt(type).z], key: 'jib', set: (s) => jib(s, type), furled: null, order: 0.1 });
    for (const { at: [y, z], key, set, furled: roll, order } of hung) {
      const one = (name: string, build: (s: Shipwright) => void) => {
        const object = soloShape(name, shape(`${name} ${type} ${key}`, 1, build), clock);
        object.position.set(0, y, z);
        this.object.add(object);
        return object;
      };
      this.sails.push({ set: one('sail', set), furled: roll && one('furled sail', roll), at: order });
    }
    const together = (what: 'set' | 'furled') => (s: Shipwright) => { for (const h of hung) { const build = h[what]; if (build) s.at(0, ...h.at, () => build(s)); } };
    this.all = { set: levels('sails', together('set')), furled: levels('furled sails', together('furled')) };
    this.setSails(0);
  }

  /** Moves the sails on towards being set or furled. */
  trim(under: boolean, dt: number) {
    const next = Math.max(0, Math.min(1, this.spread + (under ? dt : -dt) / SETTING));
    if (next !== this.spread) this.setSails(next);
  }

  /** 1 is under full sail. */
  setSails(k: number) {
    this.spread = k;
    if (!this.all) return;
    this.all.set.visible = k >= 1;
    this.all.furled.visible = k <= 0;
    for (const { set, furled: roll, at } of this.sails) {
      const t = Math.max(0, Math.min(1, k * 1.8 - at * 0.8)), busy = k > 0 && k < 1;
      set.visible = busy && t > 0.02;
      set.scale.set(1, Math.max(0.02, t), 0.3 + 0.7 * t);
      if (roll) roll.visible = busy && t < 0.98;
    }
  }
}

export const makeClock = (): Clock => ({ uTime: { value: 0 }, uNight: { value: 0 } });
