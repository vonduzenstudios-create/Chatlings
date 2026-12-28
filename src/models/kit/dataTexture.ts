import * as THREE from 'three';

const WIDTH = 1024;

/** A table of numbers on the graphics card: a few four-number cells for every instance. */
export class DataTable {
  readonly uniform: { value: THREE.DataTexture };
  data: Float32Array;
  private rows: number;
  private readonly perRow: number;
  private dirty: Uint8Array;
  private anyDirty = false;

  constructor(readonly cells: number, capacity = 256) {
    this.perRow = Math.floor(WIDTH / cells);
    this.rows = Math.max(1, Math.ceil(capacity / this.perRow));
    this.data = new Float32Array(WIDTH * this.rows * 4);
    this.dirty = new Uint8Array(this.rows);
    this.uniform = { value: this.texture() };
  }

  private texture() {
    const t = new THREE.DataTexture(this.data as Float32Array<ArrayBuffer>, WIDTH, this.rows, THREE.RGBAFormat, THREE.FloatType);
    t.needsUpdate = true;
    return t;
  }

  /** Makes room for instance numbers below n. */
  ensure(n: number) {
    const need = Math.ceil(n / this.perRow);
    if (need <= this.rows) return;
    this.rows = Math.max(need, this.rows * 2);
    const bigger = new Float32Array(WIDTH * this.rows * 4);
    bigger.set(this.data);
    this.data = bigger;
    // The new texture starts empty on the graphics card, so every row has to be sent again.
    this.dirty = new Uint8Array(this.rows).fill(1);
    this.anyDirty = true;
    this.uniform.value.dispose();
    this.uniform.value = this.texture();
  }

  /** Where a cell starts in `data`. Call `touch` after writing there. */
  offset(i: number, cell: number) {
    return (Math.floor(i / this.perRow) * WIDTH + (i % this.perRow) * this.cells + cell) * 4;
  }
  set(i: number, cell: number, x: number, y: number, z: number, w: number) {
    const o = this.offset(i, cell);
    this.data[o] = x;
    this.data[o + 1] = y;
    this.data[o + 2] = z;
    this.data[o + 3] = w;
    this.touch(i);
  }
  touch(i: number) {
    this.dirty[Math.floor(i / this.perRow)] = 1;
    this.anyDirty = true;
  }

  /** Sends the rows that changed. */
  flush() {
    if (!this.anyDirty) return;
    const t = this.uniform.value;
    for (let r = 0; r < this.rows; r++) {
      if (!this.dirty[r]) continue;
      t.addUpdateRange(r * WIDTH * 4, WIDTH * 4);
      this.dirty[r] = 0;
    }
    t.needsUpdate = true;
    this.anyDirty = false;
  }

  dispose() {
    this.uniform.value.dispose();
  }
}

export const DATA_GLSL = /* glsl */ `
vec4 cell( highp sampler2D t, float i, int cells, int k ) {
  int n = int( i + 0.5 );
  int perRow = ${WIDTH} / cells;
  return texelFetch( t, ivec2( ( n % perRow ) * cells + k, n / perRow ), 0 );
}
`;
