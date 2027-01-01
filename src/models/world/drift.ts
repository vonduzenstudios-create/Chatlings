import * as THREE from 'three';
import type { Drift } from '../../shared';
import type { ModelId } from '../catalogue';
import { blossoms, LOW } from './foliage';

/**
 * Where leaves fall, where petals drift and where fireflies dance: near the plants they come from, and so never out at sea.
 * It counts plants in squares, and hands the graphics card a small picture of how much there is round a camera.
 */

/** Metres along a square, and squares along each side of the picture. */
const CELL = 8, ACROSS = 8;
/** How many squares away a plant still counts. */
const FAR = 3;
/** In the picture and in the counts, in this order. */
const LEAVES = 0, PETALS = 1, FIREFLIES = 2, KINDS = 3;

/** How much there is this many metres from a plant: everything close by, and nothing from 24 m on. */
const SHARES = Array.from({ length: (2 * FAR + 1) ** 2 }, (_, k) => 1 - THREE.MathUtils.smoothstep(CELL * Math.hypot((k % (2 * FAR + 1)) - FAR, Math.floor(k / (2 * FAR + 1)) - FAR), 10, 24));
const keyOf = (i: number, j: number) => (i + 32768) * 65536 + j + 32768;

/** What comes off a plant, as [leaves, petals, fireflies]. `own` is its own number from 0 to 1, and `seasonal` says whether its leaves change. */
function gives(id: ModelId, own: number, seasonal: boolean): readonly [boolean, boolean, boolean] {
  const tree = id.startsWith('tree_');
  return [seasonal && tree && !LOW.has(id), blossoms(id, own), seasonal || id === 'tree_pine' || id === 'fern' || id === 'reeds' || id === 'hedge'];
}

export class Drifting implements Drift {
  /** Red is leaves, green petals and blue fireflies. */
  readonly map = new THREE.DataTexture(new Uint8Array(ACROSS * ACROSS * 4), ACROSS, ACROSS);
  /** The corner of the map in the world, and how many metres it is across. */
  readonly area = new THREE.Vector3(0, 0, ACROSS * CELL);
  readonly any: [boolean, boolean, boolean] = [false, false, false];
  private counts = new Map<number, [number, number, number]>();
  private changed = true;

  constructor() {
    this.map.minFilter = this.map.magFilter = THREE.LinearFilter;
  }

  /** `by` is 1 for a new plant and -1 for one that goes. */
  count(id: ModelId, own: number, seasonal: boolean, x: number, z: number, by: 1 | -1) {
    const what = gives(id, own, seasonal);
    if (!what.includes(true)) return;
    // Rounded the way positions are kept, so that a plant goes from the same square that it came to.
    const key = keyOf(Math.floor(Math.fround(x) / CELL), Math.floor(Math.fround(z) / CELL));
    let n = this.counts.get(key);
    if (!n) this.counts.set(key, (n = [0, 0, 0]));
    for (let k = 0; k < KINDS; k++) if (what[k]) n[k] += by;
    this.changed = true;
  }

  look(x: number, z: number) {
    const i0 = Math.round(x / CELL) - ACROSS / 2, j0 = Math.round(z / CELL) - ACROSS / 2, { area, any, counts } = this;
    if (!this.changed && area.x === i0 * CELL && area.y === j0 * CELL) return;
    this.changed = false;
    area.x = i0 * CELL;
    area.y = j0 * CELL;
    any.fill(false);
    const data = this.map.image.data as Uint8Array, wide = 2 * FAR + 1;
    data.fill(0);
    for (let j = -FAR; j < ACROSS + FAR; j++) for (let i = -FAR; i < ACROSS + FAR; i++) {
      const n = counts.get(keyOf(i0 + i, j0 + j));
      if (!n) continue;
      // Each square with plants in it spreads to those around it.
      for (let b = Math.max(0, j - FAR); b <= Math.min(ACROSS - 1, j + FAR); b++) for (let a = Math.max(0, i - FAR); a <= Math.min(ACROSS - 1, i + FAR); a++) {
        const share = Math.round(255 * SHARES[(b - j + FAR) * wide + a - i + FAR]), o = (b * ACROSS + a) * 4;
        if (share) for (let k = 0; k < KINDS; k++) if (n[k] > 0) { any[k] = true; if (data[o + k] < share) data[o + k] = share; }
      }
    }
    this.map.needsUpdate = true;
  }

  /** From 0 to 1 at a place on the map, the way the graphics card reads it. */
  at(x: number, z: number, kind: 'leaves' | 'petals' | 'fireflies'): number {
    const { area } = this, data = this.map.image.data as Uint8Array, k = { leaves: LEAVES, petals: PETALS, fireflies: FIREFLIES }[kind];
    const u = (x - area.x) / CELL - 0.5, v = (z - area.y) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const cell = (i: number, j: number) => data[(Math.min(ACROSS - 1, Math.max(0, j)) * ACROSS + Math.min(ACROSS - 1, Math.max(0, i))) * 4 + k] / 255;
    return (cell(i, j) * (1 - a) + cell(i + 1, j) * a) * (1 - b) + (cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a) * b;
  }
}
