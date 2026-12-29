import { CROW_FIELD, onField } from '../crowField';
import { between } from '../rng';
import type { BuildPlace } from './kit';

/** Crow Field: hedges down both sides and behind the scarecrow, and what the farmer left lying about. The scarecrow itself moves, so view/games/statues.ts draws it. */
export const buildCrowField: BuildPlace = (b, _plot, gate) => {
  const { r } = b, { length, half, back } = CROW_FIELD;
  const PIECE = 3;
  for (const side of [-1, 1]) for (let s = -back + 2; s < length + 7; s += PIECE) {
    const { x, z } = onField(s, side * (half + 0.9));
    b.put('hedge', x, z, { yaw: Math.PI / 2, y: -0.05 });
  }
  for (let u = -half - 0.5 + PIECE / 2; u < half; u += PIECE) {
    const { x, z } = onField(length + 7, u);
    b.put('hedge', x, z, { y: -0.05 });
  }
  // Nothing stands where people run. What there is lies along the hedges.
  for (let i = 0; i < 44; i++) {
    const back = i < 12, s = back ? length + between(r, 3, 5.6) : between(r, 2, length + 4), u = back ? (r() < 0.5 ? -1 : 1) * between(r, 7, 20) : (r() < 0.5 ? -1 : 1) * (half - between(r, 0.4, 1.6));
    const { x, z } = onField(s, u);
    b.put(r() < 0.55 ? 'pumpkin' : r() < 0.4 ? 'hay' : 'grass_tuft', x, z, { yaw: r() * 6.3, scale: between(r, 0.8, 1.5) });
  }
  // The way in, between two banners.
  for (const side of [-1, 1]) b.put('banner', CROW_FIELD.x + side * 5, 34.6, { yaw: 0 });
  // Ways home for people who end up anywhere on the field, and for those who come down on the wrong side of a hedge. They
  // go to whichever point is nearest, so the points on both sides of a hedge are equally far from it: nobody walks through.
  const UP = [-back, -9, 6, 20, 34, 48, length + 2];
  const way = (points: [s: number, u: number][]) => points.reduce((last, [s, u]) => { const { x, z } = onField(s, u), n = b.node(x, z); b.link(last, n); return n; }, gate);
  way(UP.slice(1, -1).map((s) => [s, 0]));
  for (const side of [-1, 1]) for (const off of [-6.5, 6.5]) way(UP.map((s) => [s, side * (half + 0.9 + off)]));
  // Somewhere to stand and wonder about it.
  for (let i = 0; i < 6; i++) b.spot({ x: CROW_FIELD.x - 5 + i * 2, z: 32.6, node: gate, heading: Math.PI });
};
