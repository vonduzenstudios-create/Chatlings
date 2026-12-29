import * as THREE from 'three';
import { solo } from '../solo';
import type { Lod } from '../kit/sculpt';
import { HULLS, STAGES, type ShipType } from './hulls';
import { furled, sail, ship, yardsOf } from './ship';

export * from './hulls';
export { createKraken, createTentacle, type Tentacle } from './kraken';
export { gunsOf } from './ship';

/** Seen from further away than this, a ship is drawn with less detail. */
const FAR = 75;
/** Seconds that it takes to set or furl the sails. */
const SETTING = 4;

/** One ship: the origin is in its middle at the water, with the bow towards +z. */
export class ShipModel {
  readonly object = new THREE.Group();
  private sails: { set: THREE.Object3D; furled: THREE.Object3D; at: number }[] = [];
  private spread = 0;

  /** `clock` drives flags and lamps. Give all ships the same one. */
  constructor(readonly type: ShipType, readonly stage: number, clock: Clock) {
    const lod = new THREE.LOD();
    for (const [level, distance] of [[0, 0], [1, FAR]] as [Lod, number][]) lod.addLevel(solo('ship', (s) => ship(s, type, stage), level, clock), distance);
    this.object.add(lod);
    if (stage < STAGES - 1) return;
    HULLS[type].masts.forEach(({ z }, i, all) => yardsOf(type, i).forEach((yard, j) => {
      const main = all.length === 1 || i === (all.length > 2 ? 1 : 0);
      const set = solo('sail', (s) => sail(s, type, yard, main && j === (all.length > 1 ? 1 : 0)), 0, clock), roll = solo('furled sail', (s) => furled(s, type, yard), 0, clock);
      set.position.set(0, yard.y, z + 0.3);
      roll.position.copy(set.position);
      this.object.add(set, roll);
      this.sails.push({ set, furled: roll, at: (i * 0.6 + j) / 4 });
    }));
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
    for (const { set, furled: roll, at } of this.sails) {
      const t = Math.max(0, Math.min(1, k * 1.8 - at * 0.8));
      set.visible = t > 0.02;
      set.scale.set(1, Math.max(0.02, t), 0.3 + 0.7 * t);
      roll.visible = t < 0.98;
    }
  }
}

export interface Clock { uTime: { value: number }; uNight: { value: number } }
export const makeClock = (): Clock => ({ uTime: { value: 0 }, uNight: { value: 0 } });
