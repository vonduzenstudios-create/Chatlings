import * as THREE from 'three';

/**
 * Shows a model as far as it has been built. Small pieces, such as a window or a beam, appear whole as soon as the
 * building is high enough for them. Tall ones, such as a wall, rise with it.
 */

/** Pieces taller than this rise. The others appear. */
const TALL = 1.2;
const STEPS = 200;

export class Growing {
  readonly geometry: THREE.BufferGeometry;
  private full: Float32Array;
  /** Corners of tall pieces that are above the lowest point, highest last. */
  private rising: number[] = [];
  /** For every triangle in the order they are drawn: how high the building has to be for it. */
  private needs: Float32Array;
  private step = -1;

  /** Takes over the geometry, which nobody else may use. `bottom` and `top` are where building starts and ends. */
  constructor(shape: THREE.BufferGeometry, private bottom: number, private top: number) {
    this.geometry = shape;
    const position = shape.getAttribute('position'), index = shape.index!, corners = position.count;
    this.full = Float32Array.from(position.array);
    const at = (i: number) => this.full[i * 3 + 1];
    // Corners in the same place belong to the same piece, although each side of a box has corners of its own.
    const piece = new Uint32Array(corners);
    const known = new Map<string, number>();
    for (let i = 0; i < corners; i++) {
      const key = [0, 1, 2].map((c) => Math.round(this.full[i * 3 + c] * 500)).join();
      piece[i] = known.get(key) ?? i;
      if (piece[i] === i) known.set(key, i);
    }
    const find = (i: number): number => { while (piece[i] !== i) i = piece[i] = piece[piece[i]]; return i; };
    for (let t = 0; t < index.count; t += 3) {
      const a = find(index.getX(t));
      for (const k of [1, 2]) piece[find(index.getX(t + k))] = a;
    }
    const low = new Float32Array(corners).fill(Infinity), high = new Float32Array(corners).fill(-Infinity);
    for (let i = 0; i < corners; i++) { const p = find(i); low[p] = Math.min(low[p], at(i)); high[p] = Math.max(high[p], at(i)); }
    const isTall = (p: number) => high[p] - low[p] > TALL;
    for (let i = 0; i < corners; i++) if (isTall(find(i))) this.rising.push(i);
    const order = Array.from({ length: index.count / 3 }, (_, t) => { const p = find(index.getX(t * 3)); return { t, need: isTall(p) ? low[p] + 0.02 : high[p] }; }).sort((a, b) => a.need - b.need);
    this.needs = Float32Array.from(order, (o) => o.need);
    const sorted = index.clone();
    order.forEach(({ t }, i) => { for (let k = 0; k < 3; k++) sorted.setX(i * 3 + k, index.getX(t * 3 + k)); });
    shape.setIndex(sorted);
  }

  /** `share` runs from 0, nothing yet, to 1, finished. */
  set(share: number) {
    const step = Math.floor(Math.min(1, Math.max(0, share)) * STEPS);
    if (step === this.step) return;
    this.step = step;
    const { bottom, top, full, needs } = this;
    const height = step === STEPS ? Infinity : bottom + ((top - bottom) * step) / STEPS;
    let drawn = 0;
    while (drawn < needs.length && needs[drawn] <= height) drawn++;
    this.geometry.setDrawRange(0, drawn * 3);
    const position = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (const i of this.rising) position.array[i * 3 + 1] = Math.min(full[i * 3 + 1], height);
    position.needsUpdate = true;
  }
}
