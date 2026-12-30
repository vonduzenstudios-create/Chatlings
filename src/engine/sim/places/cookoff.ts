import { OUT } from '../../../models/world/gorgon';
import { COUNTERS, DOORS, KITCHEN, LANES, LOW, polar, POT, SHELVES, SLICE, wrap } from '../../games/cookoff/kitchen';
import { WASH } from '../../games/cookoff/gaze';
import { dyed } from './splatter';
import type { BuildPlace } from './kit';

/** A seed that gives a model this shape. */
const shaped = (shape: number, of: number) => dyed(0, shape, of);

/** The Gorgon's Kitchen. What only stands there during the event, such as the counters of the teams, is drawn by view/games/cookoff.ts. */
export const buildCookoff: BuildPlace = (b, _plot, gate) => {
  const { x, z } = KITCHEN;
  b.put('gk_floor', x, z);
  b.put('gk_stage', x, z);
  for (const u of COUNTERS) b.put(u.kind, u.x, u.z, { yaw: u.a });
  for (const s of SHELVES) { const p = polar(LANES[s.lane], s.a); b.put('gk_shelf', p.x, p.z, { yaw: s.a + Math.PI / 2 }); }

  // The pot, slice by slice. The way in takes the place of three of them.
  const inwards = (model: 'gk_bay' | 'gk_low' | 'gk_end' | 'gk_gate', a: number) => { const p = polar(OUT, a); b.put(model, p.x, p.z, { yaw: a + Math.PI }); };
  inwards('gk_gate', 0);
  for (let i = 2; i < POT.slices - 1; i++) inwards(Math.abs(wrap(i * SLICE)) < (LOW + 0.5) * SLICE ? 'gk_low' : 'gk_bay', i * SLICE);
  for (const side of [-1, 1]) inwards('gk_end', side * (LOW + 0.5) * SLICE);
  for (const a of DOORS) {
    const p = polar((WASH.from + WASH.to) / 2 - 0.2, a), h = polar(KITCHEN.rim + 1.4, a);
    b.put('gk_washer', p.x, p.z, { yaw: a + Math.PI });
    b.put('gk_handle', h.x, h.z, { yaw: a });
  }
  // The lights lean in over the rim.
  for (let i = 0; i < 12; i++) {
    const a = wrap((LOW + 2 + i * ((POT.slices - 2 * LOW - 4) / 11)) * SLICE);
    if (DOORS.some((d) => Math.abs(wrap(a - d)) < 0.12)) continue;
    const p = polar(KITCHEN.rim + 0.6, a);
    b.put('gk_utensil', p.x, p.z, { yaw: a + Math.PI, seed: shaped(i % 4, 4) });
  }

  // The yard in front of the way in.
  for (const side of [-1, 1]) {
    b.put('gk_shaker', x + side * 17.5, z + 46.5, { yaw: 0.4 * side, seed: shaped(side > 0 ? 1 : 0, 2) });
    for (const dz of [44, 52]) b.put('street_lamp', x + side * 12.8, z + dz);
    b.put('gk_crates', x + side * 21.5, z + 50.5, { yaw: side * 0.35 });
    b.put('bench', x + side * 15.4, z + 50.5, { yaw: -side * Math.PI / 2 });
  }
  const inside = b.node(x, z + KITCHEN.wall - 2.3);
  b.link(gate, inside);
  b.spot({ x, z: z + KITCHEN.wall - 2.3, node: inside, heading: Math.PI });
};
