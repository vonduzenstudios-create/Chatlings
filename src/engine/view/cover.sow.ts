import { smooth } from '../sim/bareLand';
import { offCoast } from '../sim/coast';
import { openAt, regionsAt } from '../sim/country';
import { makeRng } from '../sim/rng';
import { cloudy, dice, fieldAt, UNCUT, woodAt } from './fields';
import type { groundMaker } from './groundTile';
import { TILE_WIDE } from './groundTile';

/** Which grass and flowers grow where. The worker of the ground makes them, patch by patch, in the colours that the shader gives the ground there. */

/** Metres along each side of a patch, and the most tufts in it. */
export const PATCH = 16, MOST = 900;
/** Numbers for each tuft: x, y, z, its rank and heading, its colour, how wide and how tall it is, and one that is free. */
export const TUFT = 8;
/** Tufts of grass come first, and then flowers. In both, the first ones are spread evenly, so any number of them will do. */
export interface Patch { i: number; j: number; data: Float32Array; grass: number; flowers: number; /** How high the ground is. */ y: number }
/** Rank and heading share a number: the rank from 0 to 1, in 255 steps of 8. */
const both = (rank: number, yaw: number) => Math.floor(rank * 255) * 8 + yaw;
const packed = (r: number, g: number, b: number) => { const c = (v: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255); return c(r) * 65536 + c(g) * 256 + c(b); };

type Rgb = readonly [number, number, number];
const PETALS: readonly Rgb[] = [[0.93, 0.9, 0.82], [0.94, 0.68, 0.06], [0.52, 0.28, 0.68], [0.86, 0.3, 0.34]];
const HEATHER: Rgb = [0.5, 0.21, 0.5];
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Metres between two points of the grid that colours are looked up in. */
const GRID = 2, W = PATCH / GRID + 1;

export function sower({ paint, heightOn, has }: ReturnType<typeof groundMaker>, free: (x: number, z: number, room: number) => boolean) {
  const grid = Array.from({ length: W * W }, () => new Float32Array(7)), here = new Float32Array(7);

  return function sow(i: number, j: number): Patch | null {
    const x0 = i * PATCH, z0 = j * PATCH;
    // Not before the ground is there in full, or it would stand in the air.
    if (!has(Math.floor(x0 / TILE_WIDE), Math.floor(z0 / TILE_WIDE))) return null;
    const r = makeRng(i * 7919 + j * 104_729 + 11), grass: number[] = [], flowers: number[] = [], cx = x0 + PATCH / 2, cz = z0 + PATCH / 2, y = heightOn(cx, cz), empty = { i, j, data: new Float32Array(), grass: 0, flowers: 0, y };
    const [region] = regionsAt(cx, cz)[0], open = openAt(cx, cz);
    if (open < 0.1 || offCoast(cx, cz) > 6 || region === 'snow') return empty;
    for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) {
      const x = x0 + a * GRID, z = z0 + b * GRID, h = heightOn(x, z), p = paint(x, z, h, Math.hypot(heightOn(x + 1, z) - h, heightOn(x, z + 1) - h));
      grid[b * W + a].set([p.color.r, p.color.g, p.color.b, p.grass, p.rock, p.crops, p.grazed]);
    }
    const wood = woodAt(cx, cz, region, open, offCoast(cx, cz)), dunes = region === 'dunes' || region === 'redrock', heath = region === 'moor';
    // How much of the ground is covered: less in the shade, and only a tuft here and there on sand.
    const thick = dunes ? 0.09 : mix(region === 'steppe' ? 0.7 : 1, 0.5, wood), tall = region === 'steppe' ? 1.25 : region === 'marsh' ? 1.35 : region === 'pastures' ? 0.8 : 1;
    for (let k = 0; k < MOST; k++) {
      const luck = r(), size = r(), yaw = r() * 6.28, rank = k / MOST;
      if (luck > thick) continue;
      // Points of a sequence that fills the square evenly from the first one on.
      let u = (0.5 + k * 0.7548776662 + i * 0.31) % 1, v = (0.5 + k * 0.569840291 + j * 0.47) % 1;
      if (u < 0) u += 1;
      if (v < 0) v += 1;
      let x = x0 + u * PATCH, z = z0 + v * PATCH;
      const a = Math.min(W - 2, Math.floor((u * PATCH) / GRID)), b = Math.min(W - 2, Math.floor((v * PATCH) / GRID)), s = (u * PATCH) / GRID - a, t = (v * PATCH) / GRID - b, at = b * W + a;
      for (let q = 0; q < 7; q++) here[q] = mix(mix(grid[at][q], grid[at + 1][q], s), mix(grid[at + W][q], grid[at + W + 1][q], s), t);
      let [red, green, blue] = here;
      const [, , , lawn, rock, crops, grazed] = here;
      if (rock > 0.3 || (!dunes && lawn < 0.35 + luck * 0.4)) continue;
      const px = x + 500, pz = z + 500;
      let wide = 0.75 + size * 0.5, high = tall * (0.7 + size * 0.6);
      if (crops > 0.52) {
        const f = fieldAt(x, z);
        if (f.edge > 2.9) {
          const crop = dice(f.strip + 3.7, f.row + 3.7), turned = dice(f.strip + 11, f.row + 11) > 0.5, often = crop < 0.7 && crop >= 0.55 ? 5 : 3.2;
          // Nothing grows on ploughed soil.
          if (crop >= 0.55 && crop < 0.7) continue;
          // They stand in the rows that the shader draws.
          const across = turned ? f.across : f.along, to = (Math.round((across * often) / 6.2832 - 0.25) * 6.2832 + 1.5708) / often - across, near = 0.75 * to;
          if (crop < 0.8) { x += near * (turned ? 0.93 : 0.37); z += near * (turned ? -0.37 : 0.93); }
          if (!free(x, z, 0.2)) continue;
          const row = [x, heightOn(x, z), z, both(rank, yaw)], light = 0.85 + size * 0.3;
          if (crop < 0.24) grass.push(...row, packed(0.74 * light, 0.52 * light, 0.17 * light), wide * 0.9, -2.3 - size * 0.4, 0);
          else if (crop < 0.4) flowers.push(...row, packed(0.9 * light, 0.72 * light, 0.05), 1.1, 1.5 + size * 0.4, 0);
          else if (crop < 0.55) grass.push(...row, packed(0.2 * light, 0.4 * light, 0.08), wide * 1.5, -0.95, 0);
          else if (crop < 0.8) flowers.push(...row, packed(0.4 * light, 0.26 * light, 0.66 * light), 0.8, 1.3 + size * 0.3, 0);
          else grass.push(...row, packed((crop < 0.9 ? 0.46 : red) * light, (crop < 0.9 ? 0.53 : green) * light, (crop < 0.9 ? 0.18 : blue) * light), wide, -0.5, 0);
          continue;
        }
      }
      if (!free(x, z, 0.35)) continue;
      // The same patches as in `surface` in terrain.ts.
      const damp = smooth(0.3, 0.7, cloudy(px * 0.013 + 55, pz * 0.013 + 55) * 0.6 + cloudy(px * 0.047 + 17, pz * 0.047 + 17) * 0.4), much = lawn * 0.75;
      red *= mix(1, mix(1.2, 0.76, damp), much); green *= mix(1, mix(1.05, 0.94, damp), much); blue *= mix(1, mix(0.72, 0.84, damp), much);
      let bloom = 1;
      if (grazed > 0.45) {
        const f = fieldAt(x, z);
        if (f.edge > 1.6) {
          const own = dice(f.strip + 19, f.row + 19);
          if (dice(f.strip + 7, f.row + 23) > UNCUT) { red *= mix(1.06, 0.86, own); green *= mix(1.1, 0.97, own); blue *= mix(0.9, 0.84, own); high *= 0.5; bloom = 0.35; }
          else { const k_ = 0.16 + 0.34 * own; red = mix(red, 0.52, k_); green = mix(green, 0.47, k_); blue = mix(blue, 0.16, k_); high *= 1.55; bloom = 1.5; }
        } else high *= 1.5;
      }
      const row = [x, heightOn(x, z), z, both(rank, yaw)];
      if (heath && luck < 0.5) { flowers.push(...row, packed(HEATHER[0] * (0.8 + size * 0.5), HEATHER[1], HEATHER[2] * (0.8 + size * 0.4)), 1.15, 0.85 + size * 0.4, 0); continue; }
      // The same drifts of flowers, and a few that stand by themselves.
      const drift = smooth(0.56, 0.8, cloudy(px * 0.023 + 7, pz * 0.023 + 7) * 0.6 + cloudy(px * 0.083 + 31, pz * 0.083 + 31) * 0.4) * bloom * (1 - wood * 0.7);
      const which = dice(k + 0.5, i * 3 + j * 7 + 0.5);
      if (!dunes && which < drift * 0.34 + 0.012) {
        const hue = cloudy(px * 0.006 + 90, pz * 0.006 + 90) + (cloudy(px * 0.05 + 13, pz * 0.05 + 13) - 0.5) * 0.5, petal = PETALS[drift < 0.05 ? k % 4 : hue < 0.36 ? 0 : hue < 0.52 ? 1 : hue < 0.66 ? 2 : 3];
        flowers.push(...row, packed(...petal), 0.9 + size * 0.3, high * (0.95 + size * 0.3), 0);
        continue;
      }
      if (dunes) { red = 0.42; green = 0.4; blue = 0.16; high = 1.2 + size * 0.7; wide *= 1.2; }
      const light = 0.94 + size * 0.2;
      grass.push(...row, packed(red * light, green * light, blue * light), wide, high, 0);
    }
    const data = new Float32Array(grass.length + flowers.length);
    data.set(grass);
    data.set(flowers, grass.length);
    return { i, j, data, grass: grass.length / TUFT, flowers: flowers.length / TUFT, y };
  };
}
