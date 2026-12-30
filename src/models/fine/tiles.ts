import * as THREE from 'three';

/**
 * The surfaces of the better models: cloth, wood, stone and so on. Each is a small picture that repeats, worked out
 * when the page opens. Red and green hold the slope of the surface, blue its shade, alpha its roughness.
 */
export const TILE = { none: 0, skin: 1, knit: 2, denim: 3, leather: 4, hair: 5, wood: 6, plaster: 7, stone: 8, clay: 9, canvas: 10, metal: 11, bark: 12, leaf: 13, fruit: 14, grass: 15, asphalt: 16, sand: 17, soil: 18, fur: 19, feather: 20 } as const;
export type TileId = (typeof TILE)[keyof typeof TILE];
export const LAYERS = 21;
/** How many metres one repeat covers. Knitting counts stitches instead: 8 across and 8 up. */
export const TILE_SIZE = [1, 0.12, 1, 0.045, 0.16, 0.09, 0.9, 1.6, 1.1, 0.6, 0.1, 0.4, 0.5, 0.35, 0.12, 2.2, 1.5, 1.9, 1.7, 0.3, 0.3];

/** Pixels along each side. */
let N = 512;
/** What only houses, plants and the ground are made of. */
const WORLD_ONLY = new Set<number>([7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
let peopleOnly = false;
/** For pages that show only people, and have no loading screen to work all of it out behind. Call it before anything is drawn. */
export function quickTiles() { N = 256; peopleOnly = true; }

/** Smooth noise that repeats after `period` steps. */
function lattice(period: number, seed: number) {
  const v = new Float32Array(period * period);
  let a = (seed * 7919 + 17) >>> 0;
  for (let i = 0; i < v.length; i++) { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; v[i] = ((a ^ (a >>> 13)) >>> 0) / 4294967296; }
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    x = (((x % 1) + 1) % 1) * period; y = (((y % 1) + 1) % 1) * period;
    const i = Math.floor(x), j = Math.floor(y), f = s(x - i), g = s(y - j), i1 = (i + 1) % period, j1 = (j + 1) % period;
    const p = v[j * period + i], q = v[j * period + i1], r = v[j1 * period + i], t = v[j1 * period + i1];
    return p + (q - p) * f + (r - p + (p - q - r + t) * f) * g;
  };
}
function fbm(period: number, seed: number, octaves: number) {
  const l = Array.from({ length: octaves }, (_, i) => lattice(period << i, seed + i * 31));
  return (x: number, y: number) => { let s = 0, w = 0.5, t = 0; for (const f of l) { s += f(x, y) * w; t += w; w *= 0.5; } return s / t; };
}

/** Height (in thousandths of the tile's width), shade (0.5 leaves the colour as it is) and roughness. */
type Surface = (u: number, v: number) => readonly [height: number, shade: number, rough: number];
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tri = (x: number) => Math.abs((((x % 1) + 1) % 1) - 0.5) * 2;

function surfaces(): Surface[] {
  const soft = fbm(4, 1, 5), fine = fbm(16, 2, 4), grit = fbm(64, 3, 2), wide = fbm(3, 4, 4), streak = lattice(64, 5), warp = fbm(2, 6, 3), pores = lattice(48, 7);
  const knots = [[0.23, 0.31, 0.035], [0.71, 0.77, 0.028]] as const;
  return [
    () => [0, 0.5, 0.88],
    // Skin: barely there.
    (u, v) => { const p = pores(u, v); return [fine(u, v) * 1.6 + p * 1.2, 0.48 + soft(u, v) * 0.04, 0.55 + soft(v, u) * 0.12]; },
    // Knitting: 8 by 8 stitches, each a V of two plump strands.
    (u, v) => {
      const x = u * 8, y = v * 8, h = x - Math.floor(x) - 0.5, side = Math.abs(h) * 2;
      const row = y + Math.abs(h) * 1.5, r = row - Math.floor(row);
      const strand = Math.sqrt(Math.max(0, 1 - ((side - 0.52) / 0.5) ** 2)), across = Math.sqrt(Math.max(0, 1 - ((r - 0.5) / 0.56) ** 2));
      const fibre = streak((u * 2 + v * Math.sign(h) * 1.4), v * 0.5) * 0.12, z = strand * across;
      return [z * 34 + fibre * 26, 0.26 + z * 0.27 + fibre * 0.25, 0.95];
    },
    // Denim: slanted ribs with white threads showing.
    (u, v) => { const d = tri((u + v) * 14), w = streak(u * 3, v) , t = tri(u * 28) * tri(v * 28); return [d * 12 + t * 6, 0.36 + d * 0.13 + w * 0.12 + t * 0.06, 0.92]; },
    (u, v) => { const c = 1 - Math.abs(fine(u, v) - 0.5) * 2, w = soft(u, v); return [c * 9 + grit(u, v) * 2, 0.4 + w * 0.2 - smooth(0.93, 1, c) * 0.08, 0.42 + w * 0.22]; },
    // Hair runs along v.
    (u, v) => { const a = streak(u, v * 0.05 + warp(u, v) * 0.01), b = lattice2(u * 1, v); return [a * 13 + b * 4, 0.41 + a * 0.15 + b * 0.04, 0.44 + a * 0.16]; },
    // Wood runs along v, with rings and a knot or two.
    (u, v) => {
      let x = u + (warp(u, v) - 0.5) * 0.16, k = 0;
      for (const [a, b, r] of knots) { const dx = ((u - a + 1.5) % 1) - 0.5, dy = (((v - b + 1.5) % 1) - 0.5) * 0.35, d = Math.hypot(dx, dy); x += Math.exp(-((d / r) ** 2) * 0.6) * 0.05 * Math.sign(dx); k = Math.max(k, 1 - smooth(r * 0.35, r * 0.75, d)); }
      const ring = tri(x * 9), line = streak(u, v * 0.04) , pore = smooth(0.72, 0.9, streak(u * 2 + 0.3, v * 0.12));
      return [ring * 3 + line * 5 - pore * 5 - k * 4, 0.38 + ring * 0.09 + line * 0.13 - pore * 0.1 - k * 0.14, 0.62 + ring * 0.1 + pore * 0.2];
    },
    // Plaster put on by hand.
    (u, v) => { const a = wide(u + warp(u, v) * 0.1, v), b = fine(u, v), t = smooth(0.42, 0.6, soft(u, v)); return [a * 14 + t * 3 + b * 2.6 + grit(u, v) * 0.8, 0.44 + a * 0.09 + t * 0.025, 0.85]; },
    // Stone with a few chips and veins.
    (u, v) => { const a = soft(u, v), b = fine(u, v), pit = smooth(0.68, 0.84, fine(v + 0.37, u)), vein = smooth(0.94, 1, 1 - Math.abs(wide(u, v) - 0.5) * 6); return [a * 16 + b * 7 - pit * 7 - vein * 4 + grit(u, v) * 1.6, 0.4 + a * 0.13 + b * 0.09 - pit * 0.07 - vein * 0.05, 0.74 + b * 0.16]; },
    (u, v) => { const a = soft(u, v), b = fine(u, v); return [a * 9 + b * 5 + grit(u, v) * 1.5, 0.36 + a * 0.2 + b * 0.07, 0.72 + a * 0.15]; },
    (u, v) => { const a = tri(u * 24), b = tri(v * 24), over = (Math.floor(u * 24) + Math.floor(v * 24)) % 2 ? a : b; return [over * 9, 0.42 + over * 0.1 + soft(u, v) * 0.05, 0.93]; },
    (u, v) => { const a = soft(u, v), b = fine(u, v); return [a * 10 + b * 2.4, 0.42 + a * 0.14, 0.3 + b * 0.26]; },
    // Bark: deep cracks along v.
    (u, v) => { const x = u + (warp(u, v) - 0.5) * 0.12, a = tri(x * 7 + (soft(u, v) - 0.5) * 1.6), c = smooth(0.05, 0.5, a), b = fine(u, v); return [c * 34 + b * 12, 0.24 + c * 0.2 + b * 0.14, 0.92]; },
    // A leaf: a rib down the middle and veins to both sides.
    (u, v) => { const x = Math.abs(u - 0.5) * 2, vein = smooth(0.7, 1, tri((v - x * 0.35) * 6)), rib = 1 - smooth(0, 0.09, x); return [-vein * 5 - rib * 12, 0.45 + rib * 0.1 + vein * 0.05 + soft(u, v) * 0.05, 0.55]; },
    (u, v) => { const b = fine(u, v), dots = smooth(0.72, 0.85, pores(u, v)); return [soft(u, v) * 3 + b, 0.44 + soft(u, v * 0.4) * 0.12 + dots * 0.06, 0.38]; },
    drawn(blades),
    // Asphalt: small stones in tar.
    (u, v) => { const p = pores(u, v), q = pores(v + 0.41, u + 0.17), a = smooth(0.35, 0.8, p), b = smooth(0.4, 0.85, grit(u, v)), w = wide(u, v); return [a * 3 + b * 2.2, 0.4 + a * 0.08 + b * 0.09 + w * 0.08 + (q > 0.86 ? 0.1 : 0), 0.9]; },
    // Sand: grains, and soft ripples left by the wind.
    (u, v) => { const r = tri(v * 7 + (warp(u, v) - 0.5) * 2.4 + (soft(u, v) - 0.5) * 0.8), s = r * r * (3 - 2 * r), g = grit(u, v), b = soft(v, u); return [s * 7 + g * 1.6 + b * 6, 0.42 + s * 0.07 + g * 0.07 + b * 0.05, 0.96]; },
    drawn(pebbles),
    drawn(strands),
    drawn(plumes),
  ];
}

/** A surface that is drawn piece by piece instead of worked out point by point. The highest piece wins, and its average shade leaves colours as they are. */
function drawn(draw: (put: (x: number, y: number, height: number, shade: number) => void, random: () => number) => void): Surface {
  let height: Float32Array | null = null, shade: Float32Array;
  const make = () => {
    const h = (height = new Float32Array(N * N)), s = (shade = new Float32Array(N * N).fill(0.3));
    let a = 9157;
    draw((x, y, z, c) => {
      const k = (((Math.floor(y) % N) + N) % N) * N + (((Math.floor(x) % N) + N) % N);
      if (z >= h[k]) { h[k] = z; s[k] = c; }
    }, () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return ((a ^ (a >>> 13)) >>> 0) / 4294967296; });
    const mean = s.reduce((p, q) => p + q, 0) / s.length;
    for (let i = 0; i < s.length; i++) s[i] *= 0.5 / mean;
  };
  return (u, v) => { if (!height) make(); const k = Math.floor(v * N) * N + Math.floor(u * N); return [height![k], shade[k], 0.92]; };
}

/** Grass from above: blades that lie every way, lighter towards their tips. */
const blades: Parameters<typeof drawn>[0] = (put, random) => {
  const k = N / 512;
  for (let i = 0; i < 5200; i++) {
    const x = random() * N, y = random() * N, long = (20 + random() * 34) * k, level = random(), tone = 0.86 + random() * 0.28;
    let way = random() * Math.PI * 2;
    const bend = (random() - 0.5) * 0.05 / k;
    let px = x, py = y;
    for (let d = 0; d < long; d += 0.5) {
      const t = d / long, half = 2.1 * k * (1 - t * t) + 0.3;
      px += Math.cos(way) * 0.5; py += Math.sin(way) * 0.5; way += bend * 0.5;
      for (let w = -half; w <= half; w += 0.6) put(px - Math.sin(way) * w, py + Math.cos(way) * w, 4 + level * 9 + t * 9 - Math.abs(w) * 0.5, (0.34 + t * 0.3 + level * 0.12) * tone);
    }
  }
};

/** Fur in small locks that lie on top of each other, with their tips towards low v. */
const strands: Parameters<typeof drawn>[0] = (put, random) => {
  const k = N / 512;
  for (let i = 0; i < 2600; i++) {
    const x = random() * N, y = N - (i / 2600) * N, long = (46 + random() * 46) * k, wide = (4 + random() * 6) * k, lean = (random() - 0.5) * 0.7, curl = ((random() - 0.5) * 0.02) / k, tone = 0.9 + random() * 0.2, level = random() * 3;
    for (let d = 0; d < long; d += 0.5) {
      const t = d / long, half = wide * Math.sqrt(1 - t) * Math.min(1, 0.4 + t * 3), mid = x + lean * d + curl * d * d;
      for (let w = -half; w <= half; w += 0.5) { const a = w / (half + 0.01); put(mid + w, y - d, 3 + level + t * 9 + (1 - a * a) * 4, (0.36 + t * 0.2 + (1 - a * a) * 0.08 + (Math.sin(w * 2.4 / k + i) > 0.4 ? -0.035 : 0)) * tone); }
    }
  }
};

/** Feathers in rows like roof tiles, with their round ends towards low v. */
const plumes: Parameters<typeof drawn>[0] = (put, random) => {
  const rows = 10, across = 8, w = N / across, h = N / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < across; c++) {
    const x = (c + (r % 2) / 2 + (random() - 0.5) * 0.14) * w, y = r * h, tone = 0.93 + random() * 0.14, turn = (random() - 0.5) * 0.16, long = h * 2.1;
    for (let b = 0; b < long; b += 0.6) {
      const t = b / long, half = w * 0.6 * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.45) / 0.55) ** 2.4));
      for (let a = -half; a <= half; a += 0.6) {
        const e = Math.abs(a) / (w * 0.6), shaft = Math.abs(a) < w * 0.03 ? 1 : 0, barb = Math.sin((b + Math.abs(a) * 0.9) * (0.5 * 512) / N) * 0.5;
        put(x + a + turn * b, y - b, 4 + t * 16 - e * e * 5 + shaft * 1.5 + barb * 0.6, (0.38 + t * 0.2 - e * 0.05 + shaft * 0.07 + barb * 0.018) * tone);
      }
    }
  }
};

/** Trodden earth: crumbs and pebbles in the dust. */
const pebbles: Parameters<typeof drawn>[0] = (put, random) => {
  const k = N / 512, dust = fbm(6, 21, 5);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = dust(i / N, j / N); put(i, j, 0.5 + d * 5, 0.4 + d * 0.2); }
  for (let i = 0; i < 520; i++) {
    const x = random() * N, y = random() * N, r = (1.2 + random() ** 4 * 9) * k, flat = 0.6 + random() * 0.4, turn = random() * 3.2, tone = 0.46 + random() * 0.24;
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const p = a * Math.cos(turn) + b * Math.sin(turn), q = (b * Math.cos(turn) - a * Math.sin(turn)) / flat, d = Math.hypot(p, q) / r;
      if (d < 1) put(x + a, y + b, 4 + Math.sqrt(1 - d * d) * r * 0.9, tone * (0.86 + 0.2 * (1 - d)));
    }
  }
};
const lattice2 = lattice(256, 8);

export function makeTiles(): THREE.DataArrayTexture {
  const data = new Uint8Array(N * N * 4 * LAYERS), h = new Float32Array(N * N);
  surfaces().forEach((f, layer) => {
    if (peopleOnly && WORLD_ONLY.has(layer)) return;
    const at = layer * N * N * 4;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [a, shade, rough] = f((i + 0.5) / N, (j + 0.5) / N), k = j * N + i;
      h[k] = a / 1000;
      data[at + k * 4 + 2] = Math.round(Math.min(1, Math.max(0, shade)) * 255);
      data[at + k * 4 + 3] = Math.round(Math.min(1, Math.max(0, rough)) * 255);
    }
    const slope = (d: number) => Math.round(Math.min(1, Math.max(0, d * N * 0.25 + 0.5)) * 255);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      data[at + k * 4] = slope(h[j * N + ((i + 1) % N)] - h[j * N + ((i + N - 1) % N)]);
      data[at + k * 4 + 1] = slope(h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i]);
    }
  });
  const t = new THREE.DataArrayTexture(data, N, N, LAYERS);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** The pattern knitted into the sweater, one letter for each stitch: . is its main colour. Repeats sideways. */
const CHART = [
  '................', 'w...w...w...w...', '.w.w.w.w.w.w.w.w', '..w...w...w...w.', '................',
  'wwwwwwwwwwwwwwww', 'wwwrwwwwwwwrwwww', 'wwrrrwwwwwrrrwww', 'wrrorrwwwrrorrww', 'rrooorrwrrooorrw', 'wrrorrwwwrrorrww', 'wwrrrwwwwwrrrwww', 'wwwrwwwwwwwrwwww', 'wwwwwwwwwwwwwwww',
  '................', '..w...w...w...w.', '.w.w.w.w.w.w.w.w', 'w...w...w...w...', '................', '................', '........w.......', '................', '................', '................',
  'w...............', '................', '................', '................', '........w.......', '................', '................', '................',
].reverse();
export const CHART_ROWS = CHART.length;
export function makeChart(): THREE.DataTexture {
  const data = new Uint8Array(16 * CHART_ROWS * 4), of: Record<string, number[]> = { '.': [0, 0, 0, 0], w: [242, 233, 210, 255], r: [203, 74, 58, 255], o: [240, 180, 72, 255] };
  CHART.forEach((row, j) => [...row].forEach((c, i) => data.set(of[c], (j * 16 + i) * 4)));
  const t = new THREE.DataTexture(data, 16, CHART_ROWS);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}
