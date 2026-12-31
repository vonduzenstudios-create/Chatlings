import { sheet } from '../sim/atlas';
import * as THREE from 'three';
import { ARCH, archTop, bendAt, CANYON, canyonHeight, footAt, LEDGES, OUTER, rimAt } from '../canyon/land';
import { busRoadAt } from '../coach/roads';
import { offCoast, sandAt } from '../sim/coast';
import { groundHeight, noise, smooth } from '../sim/land';
import { makeRng } from '../sim/rng';
import { MADE, meadow } from './terrain';

/**
 * The ground of So Long Canyon. A grid of squares would make steps of its cliffs, so this one is laid along them: rows from the west to the east,
 * each with a point at every ledge. The bridge of rock between the two sides is in here as well.
 */

const C = (hex: string) => new THREE.Color(hex);
/** The layers of the rock, from the river to the top, and how thick they are in metres. */
const LAYERS: [number, THREE.Color][] = [[5, C('#6e3b35')], [7, C('#8a4634')], [6, C('#a9543a')], [3, C('#e2b184')], [9, C('#c0603c')], [4, C('#d98652')], [8, C('#b0503a')], [3, C('#efc99c')], [7, C('#cf7446')], [5, C('#b8523a')], [7, C('#dd7c56')]];
/** The same along the river, where each cliff between two ledges has three bands that run on without a break. */
const BANDS = ['#74403a', '#8a4634', '#a04b36', '#b8573a', '#e4b488', '#c2603c', '#ad4d38', '#d07847', '#efca9f', '#bd5538', '#d8744f', '#e58a62'].map(C);
const SAND = [C('#dd9a62'), C('#e8ad75'), C('#cd8651')], SCRUB = C('#a9a05c'), BANK = [C('#e9c795'), C('#d9b07b')], WET = C('#8d6b4c'), BED = C('#4b6a5c'), VARNISH = C('#5b332f');

/** Points from the edge to the end of the land. There is a road in the east. */
const WEST = 142, EAST = 62;
/** How far this ground reaches: the arm in the north and the foot in the south-west lie on it as well. */
const ON = sheet('canyon'), REACH = { x0: ON.x(-1376), z0: ON.z(-924), z1: ON.z(218) };

type P = [number, number, number];
const HERE = new THREE.Color();
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where the red land has given way to grass, from 0 to 1. */
const greenAt = (x: number, z: number) => Math.max(smooth(OUTER.east(z) + 2, OUTER.east(z) + 26, x), smooth(ON.z(-430), ON.z(-490), z));

/** The colour of the rock at a height, a little wavy, darker where water has run down. */
function rockAt(to: THREE.Color, x: number, y: number, z: number) {
  let at = y + 1.6 * noise(x * 0.9, z * 0.9) + 0.6 * noise(x * 4, z * 4), i = 0;
  while (i < LAYERS.length - 1 && at > LAYERS[i][0]) at -= LAYERS[i++][0];
  to.copy(LAYERS[i][1]);
  return to.lerp(VARNISH, 0.5 * smooth(0.35, 0.8, noise(x * 5 + z * 2, z * 5 - x * 2)));
}

export function canyonGround(): THREE.BufferGeometry[] {
  const inside = (x: number, z: number) => z < OUTER.south(x) - OUTER.run && z > OUTER.north(x) + OUTER.run;
  const rows: number[] = [], far = (z: number) => Math.abs(z - CANYON.z);
  for (let z = REACH.z0; z < REACH.z1; z += z < ON.z(-446) ? 4 : z > ON.z(158) ? 4 : far(z) < 46 ? 1.6 : z > CANYON.z && z < ON.z(45) ? 2.6 : far(z) < 120 ? 3.4 : 3) rows.push(z);
  rows.push(REACH.z1);
  const r = makeRng(91), color = new THREE.Color(), soft: P = [0, 1, 0];

  /** One row: where its points are, and how high. The cliffs are rough, but not right at the edge where people stand. */
  const line = (z: number): P[] => {
    const middle = CANYON.x + bendAt(z), out: P[] = [];
    for (const side of [-1, 1]) {
      const foot = footAt(side, z), rim = rimAt(side, z), run = rim - foot, half: P[] = [];
      const at = (o: number, y?: number) => { const x = middle + side * o; half.push([x, y ?? (inside(middle, z) ? canyonHeight(x, z, -4) : groundHeight(x, z)), z]); };
      for (const o of [0, 2.2, 3.6, CANYON.river, CANYON.river + 1.4]) at(o);
      if (inside(middle, z)) {
        // One rough number for each layer, so that a whole cliff leans in or out together.
        let o0 = 0, y0 = 0;
        LEDGES.forEach(([s, h], i) => {
          const last = i === LEDGES.length - 1, o = last ? rim : foot + run * s + (r() - 0.5) * Math.min(3.4, run * 0.16), y = last ? canyonHeight(middle + side * rim, z, -4) : Math.max(CANYON.bank - 0.05, CANYON.top * h + (i && i < LEDGES.length - 2 ? (r() - 0.5) * 2.2 : 0));
          if (i % 2) for (const k of [1 / 3, 2 / 3]) at(mix(o0, o, k) + (r() - 0.5) * Math.min(1.3, run * 0.06), mix(y0, y, k) + (r() - 0.5) * 0.9);
          at(o, y);
          [o0, y0] = [o, y];
        });
      } else for (let i = 0; i < LEDGES.length + 8; i++) at(foot + (run * i) / (LEDGES.length + 7));
      const x0 = middle + side * rim, x1 = side < 0 ? REACH.x0 : CANYON.x1, n = side < 0 ? WEST : EAST;
      for (let k = 1; k <= n; k++) {
        const t = k / n, x = mix(x0, x1, t * 0.75 + t * t * 0.25);
        half.push([x, groundHeight(x, z) - (k === n ? 0.5 : 0), z]);
      }
      out.push(...(side < 0 ? half.reverse() : half.slice(1)));
    }
    return out;
  };
  const lines = rows.map(line), HALF = lines[0].length - 1 - (lines[0].length - 1 - WEST + EAST) / 2;

  const pieces: THREE.BufferGeometry[] = [];
  let positions: number[] = [], colors: number[] = [], lies: number[] = [], stones: number[] = [], softs: number[] = [], kinds: number[] = [];
  const triangle = (a: P, b: P, c: P, arch = false, band?: number) => {
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1, up = ny / l;
    if (l < 1e-6) return;
    const y = (a[1] + b[1] + c[1]) / 3, x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3, own = x > OUTER.west(z) - 20 && z > ON.z(-446), steep = up < (own ? 0.78 : 0.68), cliff = steep && (y > 0.6 || band !== undefined || Math.abs(x - CANYON.x - bendAt(z)) > 9) && (arch || band !== undefined || ((x < OUTER.east(z) + 3 || offCoast(x, z) > -26) && !busRoadAt(x, z, 17))), ledge = !cliff && own && y > 4 && y < CANYON.top - 1 && !arch;
    for (const p of [a, b, c]) {
      const n = noise(p[0] * 0.83 + p[2] * 0.31, p[2] * 1.07 - p[0] * 0.23), slow = noise(p[0] * 0.17, p[2] * 0.19);
      if (cliff && band !== undefined) color.copy(BANDS[band]).lerp(VARNISH, 0.4 * smooth(0.45, 0.85, noise(p[0] * 0.5 + p[2] * 0.7, p[2] * 0.5 + 9))).multiplyScalar(0.94 + 0.12 * noise(x * 3, z * 3 + y));
      // Out there the points are far apart, so the colours run into one another.
      else if (cliff) rockAt(color, p[0], p[1], p[2]);
      else {
        color.copy(SAND[0]).lerp(n > 0 ? SAND[1] : SAND[2], Math.min(1, Math.abs(n) * 1.2));
        // Dry grass in patches, but not where people walk all the time.
        const quiet = smooth(26, 60, Math.hypot(p[0] - CANYON.x, p[2] - CANYON.z));
        color.lerp(SCRUB, 0.6 * smooth(0.25, 0.7, slow + n * 0.3) * quiet);
        if (ledge) color.lerp(rockAt(new THREE.Color(), x, y, z), 0.35);
        if (p[1] < 1.2 && Math.abs(x - CANYON.x - bendAt(z)) < 24) color.copy(BANK[0]).lerp(BANK[1], Math.abs(n)).lerp(WET, smooth(0.1, -0.5, p[1])).lerp(BED, smooth(-0.6, -1.6, p[1]));
        // Green hills in the east, where this land ends.
        // So does the arm in the north.
        const green = greenAt(x + n * 5, z + n * 5);
        if (green) color.lerp(meadow(HERE, p[0], p[2], p[1]), green).lerp(BANK[0], green * smooth(-11, -7, offCoast(p[0], p[2]) + n) * sandAt(p[0], p[2]));
      }
      positions.push(...p);
      colors.push(color.r, color.g, color.b);
      lies.push(0, cliff ? 0.28 : 0.95);
      stones.push(cliff ? 1 : ledge && p[0] < OUTER.east(z) + 2 ? 0.4 : 0);
      softs.push(...(cliff ? [0, 0, 0] : soft));
      kinds.push(cliff ? MADE.strata : greenAt(p[0], p[2]) > 0.5 ? MADE.ground : MADE.sand);
    }
  };
  const done = () => {
    if (!positions.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('lie', new THREE.Float32BufferAttribute(lies, 2));
    g.setAttribute('stony', new THREE.Float32BufferAttribute(stones, 1));
    g.setAttribute('soft', new THREE.Float32BufferAttribute(softs, 3));
    g.setAttribute('made', new THREE.Float32BufferAttribute(kinds, 1));
    g.computeVertexNormals();
    pieces.push(g);
    [positions, colors, lies, stones, softs, kinds] = [[], [], [], [], [], []];
  };
  lines.slice(1).forEach((b, j) => {
    const a = lines[j];
    for (let i = 1; i < a.length; i++) {
      // The bottom of the open sea can't be seen.
      if ([a[i], b[i], a[i - 1], b[i - 1]].every(([x, , z]) => offCoast(x, z) > 26)) continue;
      // From the river outwards on either side, five points for the bed, then for each ledge a cliff in three bands and a slope.
      const k = (i > HALF ? i - HALF : HALF + 1 - i) - 6, step = k % 4, band = k >= 0 && k < 16 && step < 3 && inside(b[i][0], rows[j]) && inside(b[i][0], rows[j + 1]) && Math.min(a[i][1], b[i][1], a[i - 1][1], b[i - 1][1]) > -1 ? Math.floor(k / 4) * 3 + step : undefined;
      if ((i + j) % 2) { triangle(a[i - 1], b[i - 1], a[i], false, band); triangle(a[i], b[i - 1], b[i], false, band); }
      else { triangle(a[i - 1], b[i - 1], b[i], false, band); triangle(a[i - 1], b[i], a[i], false, band); }
    }
    if (j % 28 === 27) done();
  });
  done();

  // The arch: a flat top that people walk on, rough sides, and a round belly.
  const spans = 30, ring = 9, reach = ARCH.rim + 7;
  const section = (i: number): P[] => {
    const u = (i / spans) * 2 - 1, x = CANYON.x + u * reach, top = archTop(x) - 0.04, belly = 3 + 25 * Math.abs(u) ** 2.6, wide = ARCH.half + 0.5 + 3.2 * Math.abs(u) ** 3;
    return Array.from({ length: ring }, (_, k): P => {
      if (k === 0 || k === ring - 1) return [x, top, ARCH.z + (k ? 1 : -1) * wide];
      const a = ((k - 0.5) / (ring - 2)) * Math.PI, rough = 0.82 + r() * 0.36;
      return [x + (r() - 0.5) * 0.7, top - 0.5 - Math.sin(a) * belly * rough, ARCH.z - Math.cos(a) * (wide + 0.9) * rough];
    });
  };
  const sections = Array.from({ length: spans + 1 }, (_, i) => section(i));
  for (let i = 1; i <= spans; i++) {
    const a = sections[i - 1], b = sections[i];
    for (let k = 1; k < ring; k++) { triangle(a[k - 1], b[k - 1], a[k], true); triangle(a[k], b[k - 1], b[k], true); }
    triangle(a[ring - 1], b[ring - 1], a[0], true);
    triangle(a[0], b[ring - 1], b[0], true);
  }
  done();
  return pieces;
}
