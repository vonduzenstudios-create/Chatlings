import { expect, it } from 'vitest';
import { ROADSIDE, roadAt } from '../sim/countryRoads';
import { groundHeight } from '../sim/land';
import { RAIL } from '../sim/rail';
import { PATCH, sower, TUFT } from './cover.sow';
import { dice, edgesIn, fieldAt } from './fields';
import { groundMaker, TILE_WIDE } from './groundTile';
import { gardener, PLANT } from './plants';

/** A tile with a small town, its fields and some roads: Haybury. */
const TILE = [Math.floor(-2000 / TILE_WIDE), Math.floor(-1500 / TILE_WIDE)] as const;

it('finds the edges of fields where the fields say they end', () => {
  const edges = edgesIn(-2300, -1700, 512, 4);
  expect(edges.length).toBeGreaterThan(300);
  for (const { x, z } of edges) expect(fieldAt(x, z).edge).toBeLessThan(0.6);
  for (let k = 0; k < 500; k++) { const d = dice(k * 3 - 700, k * 7 - 900); expect(d >= 0 && d < 1).toBe(true); }
});

it('plants the country the same way every time, and nothing on roads, rails or in what is taken', () => {
  const [i, j] = TILE, x = (i + 0.5) * TILE_WIDE, z = (j + 0.5) * TILE_WIDE, taken = new Float32Array([x, z, 60]), { data, groves } = gardener(taken).plantsOn(i, j);
  expect(data).toEqual(gardener(taken).plantsOn(i, j).data);
  expect(data.length / PLANT).toBeGreaterThan(300);
  expect(groves.reduce((sum, n, k) => sum + (k % 3 === 1 ? n : 0), 0)).toBe(data.length / PLANT);
  for (let k = 0; k < data.length; k += PLANT) {
    const [px, , pz] = data.subarray(k + 1, k + 4);
    expect(roadAt(px, pz, ROADSIDE)).toBeFalsy();
    expect(RAIL.nearest(px, pz, 3)).toBeFalsy();
    expect(Math.hypot(px - x, pz - z)).toBeGreaterThan(60);
  }
});

it('sows grass on the ground as it is drawn, off the roads, and only once the ground is there', () => {
  const [i, j] = TILE, maker = groundMaker([], new Float32Array()), { free } = gardener(new Float32Array()), sow = sower(maker, free), n = TILE_WIDE / PATCH;
  expect(sow(i * n, j * n)).toBeNull();
  maker.near(i, j);
  let tufts = 0;
  for (let a = 0; a < n; a += 5) for (let b = 0; b < n; b += 5) {
    const { data, grass, flowers } = sow(i * n + a, j * n + b)!;
    expect(data.length).toBe((grass + flowers) * TUFT);
    tufts += grass + flowers;
    let rank = 0;
    for (let k = 0; k < grass; k++) {
      const [x, y, z, both] = data.subarray(k * TUFT, k * TUFT + 4);
      expect(roadAt(x, z, ROADSIDE)).toBeFalsy();
      expect(Math.abs(y - groundHeight(x, z))).toBeLessThan(1.5);
      expect(Math.floor(both / 8)).toBeGreaterThanOrEqual(rank);
      rank = Math.floor(both / 8);
    }
  }
  expect(tufts).toBeGreaterThan(5000);
}, 30_000);
