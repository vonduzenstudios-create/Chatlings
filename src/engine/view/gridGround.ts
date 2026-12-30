import * as THREE from 'three';

/** Ground on a grid of heights, as Last Laugh Island and the Wilds have: the same squares that people walk on. */
export interface Grid {
  SIDE: number; CORNERS: number; CELL: number;
  heights: ArrayLike<number>;
  /** How far each corner is from anything that has to stay level. */
  rocks: ArrayLike<number>;
  cornerX(i: number): number;
  cornerZ(j: number): number;
  /** Which way a square is cut in two. */
  odd(i: number, j: number): boolean;
}
/** What the ground is like in one place. `made` is one of `MADE` in terrain.ts, and `stony` says how much rock comes through. */
export interface Ground { color: THREE.Color; grass: number; holds: number; stony: number; made: number }

type Paint = (x: number, y: number, z: number, steep: number, rock: number) => Ground;

/** In pieces of so many squares along each side. The renderer leaves out the pieces that nobody sees. */
export function gridGround(grid: Grid, PIECE: number, paint: Paint): THREE.BufferGeometry[] {
  const steps = gridGroundInSteps(grid, PIECE, paint);
  for (;;) { const { done, value } = steps.next(); if (done) return value; }
}

/** The same, a few rows of squares at a time, for ground that is laid while the picture goes on. */
export function* gridGroundInSteps({ SIDE, CORNERS, CELL, heights, rocks, cornerX, cornerZ, odd }: Grid, PIECE: number, paint: Paint): Generator<void, THREE.BufferGeometry[]> {
  const out: THREE.BufferGeometry[] = [];
  /** Colours and the way it faces belong to the corners, so that the ground is soft and only the rock has edges. */
  const corners_ = new Float32Array(CORNERS * CORNERS * 9);
  const high = (i: number, j: number) => heights[Math.max(0, Math.min(CORNERS - 1, j)) * CORNERS + Math.max(0, Math.min(CORNERS - 1, i))];
  for (let j = 0; j < CORNERS; j++, yield) for (let i = 0; i < CORNERS; i++) {
    if (high(i, j) < -9) continue;
    const at = j * CORNERS + i, east = (high(i + 1, j) - high(i - 1, j)) / (2 * CELL), south = (high(i, j + 1) - high(i, j - 1)) / (2 * CELL), l = Math.hypot(east, 1, south);
    const { color, grass, holds, stony } = paint(cornerX(i), high(i, j), cornerZ(j), Math.hypot(east, south), rocks[at]);
    corners_.set([color.r, color.g, color.b, grass * (1 - stony), holds * (1 - stony * 0.4), stony, -east / l, 1 / l, -south / l], at * 9);
  }
  for (let pj = 0; pj < SIDE; pj += PIECE) for (let pi = 0; pi < SIDE; pi += PIECE) {
    const positions: number[] = [], colors: number[] = [], lies: number[] = [], stones: number[] = [], softs: number[] = [], kinds: number[] = [];
    const triangle = (...corners: [number, number][]) => {
      const p = corners.map(([i, j]) => [cornerX(i), heights[j * CORNERS + i], cornerZ(j)]), mid = (a: number) => (p[0][a] + p[1][a] + p[2][a]) / 3;
      if (Math.max(p[0][1], p[1][1], p[2][1]) < -5.5) return;
      const [a, b, c] = p, nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const { made } = paint(mid(0), mid(1), mid(2), Math.hypot(nx, nz) / (CELL * CELL), Math.min(...corners.map(([i, j]) => rocks[j * CORNERS + i])));
      p.forEach((q, k) => {
        const at = (corners[k][1] * CORNERS + corners[k][0]) * 9;
        positions.push(...q);
        colors.push(corners_[at], corners_[at + 1], corners_[at + 2]);
        lies.push(corners_[at + 3], corners_[at + 4]);
        stones.push(corners_[at + 5]);
        softs.push(corners_[at + 6], corners_[at + 7], corners_[at + 8]);
        kinds.push(made);
      });
    };
    for (let j = pj; j < Math.min(SIDE, pj + PIECE); j++, yield) for (let i = pi; i < Math.min(SIDE, pi + PIECE); i++) {
      // The same diagonals as for the height that people walk at.
      if (odd(i, j)) { triangle([i, j], [i, j + 1], [i + 1, j]); triangle([i + 1, j], [i, j + 1], [i + 1, j + 1]); }
      else { triangle([i, j], [i, j + 1], [i + 1, j + 1]); triangle([i, j], [i + 1, j + 1], [i + 1, j]); }
    }
    if (!positions.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('lie', new THREE.Float32BufferAttribute(lies, 2));
    g.setAttribute('stony', new THREE.Float32BufferAttribute(stones, 1));
    g.setAttribute('soft', new THREE.Float32BufferAttribute(softs, 3));
    g.setAttribute('made', new THREE.Float32BufferAttribute(kinds, 1));
    g.computeVertexNormals();
    out.push(g);
    yield;
  }
  return out;
}
