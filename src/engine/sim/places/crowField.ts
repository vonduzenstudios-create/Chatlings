import { AISLE, BAY, bayAt, BAYS, CROW_FIELD, FRONT, INSIDE, onField, ROSE, STOREY, type Bay } from '../crowField';
import { noise } from '../land';
import { between } from '../rng';
import { sheet } from '../atlas';
import type { BuildPlace } from './kit';

const { z: Z } = sheet('cathedral');

/** The flagstones of the floor: rows from the front to the window, 29 across. */
export const FLAGS = { size: 2.35, from: FRONT.s - 0.8, rows: Math.floor((ROSE.s - FRONT.s) / 2.35), across: 14 } as const;
/** Whether a flagstone has gone. More of them are missing towards the sides, where wheat has come through. */
export const isBare = (row: number, i: number) => noise(i * 7.31 + 3, row * 5.17) * 0.5 + noise(i * 0.62 + 11, row * 0.47 + 5) * 0.6 > 0.36 - 0.024 * Math.abs(i) + (i ? 0 : 0.3);

/**
 * The Harvest Cathedral: two rows of pillars, the aisles with their pews outside them, a front with two towers and the wall with the
 * round window. The scarecrow moves and the window lights up, so view/games/statues.ts draws those.
 */
export const buildCrowField: BuildPlace = (b, _plot, gate) => {
  const { r } = b, { length, half } = CROW_FIELD;
  const put = (model: Parameters<typeof b.put>[0], s: number, u: number, more: Parameters<typeof b.put>[3] = {}) => { const { x, z } = onField(s, u); return b.put(model, x, z, { seed: Math.floor(r() * 1e6), ...more }); };
  /** Turns a wall that runs along x so that it runs along the building. Its -x end is the southern one, or the northern one. */
  const SOUTH = Math.PI / 2, NORTH = -Math.PI / 2;

  put('cathedral_front', FRONT.s, 0);
  put('cathedral_stump', FRONT.s, -FRONT.towers);
  put('cathedral_tower', FRONT.s, FRONT.towers);
  put('cathedral_rose', ROSE.s, 0);
  put('cathedral_altar', length + 6.6, 0);
  for (const side of [-1, 1] as const) {
    /** Faces the middle. */
    const inwards = (-side * Math.PI) / 2, stands = (bay: Bay, end: 'south' | 'north') => bay.upper === 'whole' || bay.upper === end;
    BAYS[side].forEach(({ arch, upper }, i) => {
      const s = bayAt(i), middle = s + BAY.long / 2;
      const end = (left: Bay['arch']) => (left === 'north' ? NORTH : SOUTH);
      if (arch !== 'gone') put(arch === 'whole' ? 'cathedral_arch' : 'cathedral_arch_broken', middle, side * AISLE.pillars, { y: STOREY.springs, yaw: end(arch) });
      if (upper !== 'gone') put(upper === 'whole' ? 'cathedral_upper' : 'cathedral_upper_broken', middle, side * AISLE.pillars, { y: STOREY.arcade, yaw: end(upper) });
      put('cathedral_aisle', middle, side * AISLE.wall, { yaw: inwards });
      if (!i) return;
      put('cathedral_pews', middle, side * AISLE.pews, { yaw: inwards });
      // Hedges between the pillars, but not where people go in and out.
      for (const d of [-1.55, 1.55]) put('hedge', middle + d, side * (half + 0.9), { yaw: Math.PI / 2, y: -0.05 });
      // Whatever came down from up there lies in the aisle, out of everybody's way.
      if (arch !== 'whole') put('cathedral_rubble', middle + between(r, -2, 2), side * (AISLE.wall + 2.6), { yaw: r() * 6 });
      // Wheat and pumpkins have taken over the edges of the floor.
      for (let k = 0; k < 5; k++) put('wheat', s + 1.6 + k * 1.45 + r() * 0.5, side * (half - between(r, 0.1, 1.1)), { yaw: r() * 6, scale: between(r, 0.9, 1.25) });
    });
    for (let i = 0; i <= BAY.count; i++) {
      put('cathedral_pier', bayAt(i), side * AISLE.pillars);
      if (i && i < BAY.count) {
        const whole = stands(BAYS[side][i - 1], 'north') || stands(BAYS[side][i], 'south');
        put(whole ? 'cathedral_buttress' : 'cathedral_buttress_broken', bayAt(i), side * (AISLE.wall + (whole ? -3.4 : 0.6)), { yaw: inwards });
      }
      if (i > 1 && i < BAY.count) {
        put('jack_lantern', bayAt(i), side * (AISLE.pillars - 1.95), { yaw: inwards + side * 0.5 });
        put(r() < 0.6 ? 'pumpkin' : 'hay', bayAt(i) - 1.5, side * (AISLE.pillars - 2), { yaw: r() * 6, scale: between(r, 0.8, 1.4) });
      }
    }
    // The end of the aisle, beside the wall with the window.
    put('cathedral_aisle', ROSE.s, side * 30.4);
  }
  // Young wheat in the holes of the floor, too low to hide anybody's feet for long.
  for (let row = 9; row < FLAGS.rows - 4; row++) for (let i = -9; i <= 9; i++) if (i && isBare(row, i) && r() < 0.6) put('wheat', FLAGS.from + (row + 0.5) * FLAGS.size + between(r, -0.6, 0.6), i * FLAGS.size + between(r, -0.6, 0.6), { yaw: r() * 6, scale: between(r, 0.38, 0.52), y: 0 });
  // Behind the altar it stands high.
  for (let i = 0; i < 56; i++) put(r() < 0.8 ? 'wheat' : 'pumpkin', length + between(r, 9.6, 11.4), between(r, -21, 21), { yaw: r() * 6, scale: between(r, 1, 1.5) });
  for (const side of [-1, 1]) for (let i = 0; i < 16; i++) put(i % 5 ? 'wheat' : 'pumpkin', length + between(r, 0, 10), side * between(r, 9, 20.5), { yaw: r() * 6, scale: between(r, 1, 1.5) });

  // The way in: an avenue between burning pumpkins, with wheat on both sides.
  const { x } = CROW_FIELD;
  for (const side of [-1, 1]) {
    for (const z of [22.8, 25.8, 28.8, 31.8]) b.put('jack_lantern', x + side * 5.4, Z(z), { yaw: -side * 0.6, seed: z > 27 ? 1 : 0 });
    b.put('banner', x + side * 7.4, Z(33.6), { yaw: 0 });
    for (const [bx, bz] of [[9.2, 24.4], [9.2, 29.4]]) b.put('bench', x + side * bx, Z(bz), { yaw: (-side * Math.PI) / 2 });
    b.put('street_lamp', x + side * 9.2, Z(26.9), { yaw: (-side * Math.PI) / 2 });
    for (let i = 0; i < 46; i++) b.put(r() < 0.9 ? 'wheat' : r() < 0.6 ? 'pumpkin' : 'hay', x + side * between(r, 11.5, side < 0 ? 26 : 31), Z(between(r, 26.2, 32)), { yaw: r() * 6, scale: between(r, 1, 1.4) });
  }

  // Ways for people who end up anywhere in the building. They go to whichever point is nearest, so the points on both sides of a hedge
  // are equally far from it: nobody walks through. In and out of the aisles they go where the first pews would be.
  const node = (s: number, u: number) => { const p = onField(s, u); return b.node(p.x, p.z); };
  const [porch] = b.track(gate, [{ x, z: Z(27) }], 0), inside = b.node(INSIDE.x, INSIDE.z);
  b.link(porch, inside);
  const middles = Array.from({ length: BAY.count }, (_, i) => bayAt(i) + BAY.long / 2).filter((s) => s < length + 5);
  const way = (u: number, first: number) => middles.reduce((last, s) => { const n = node(s, u); b.link(last, n); return n; }, first);
  way(0, inside);
  for (const side of [-1, 1]) {
    const line = side * (half + 0.9), nave = middles.map((s) => node(s, line - side * 4)), aisle = middles.map((s) => node(s, line + side * 4));
    b.link(inside, nave[0]);
    b.link(nave[0], aisle[0]);
    for (const list of [nave, aisle]) for (let i = 1; i < list.length; i++) b.link(list[i - 1], list[i]);
  }
  // Somewhere to stand and wonder about it.
  for (let i = 0; i < 6; i++) b.spot({ x: x - 3.4 + i * 1.35, z: Z(29.6) + (i % 2) * 1.2, node: porch, heading: Math.PI });
};
