import type { ModelId } from '../../../models/catalogue';
import { busRoadAt } from '../../coach/roads';
import { groundHeight } from '../land';
import { RAIL } from '../rail';
import { depthOf, HIGH, LOW, outOfPit, PIT, pitToWorld, STAND_PIECES, worldToPit } from '../titansPit';
import type { BuildPlace } from './kit';

/**
 * The Titans' Pit, off the coast road on the way to Barleywick, where the tug of war is held. Two stone titans with a rope between
 * them, stands cut from the rock, and in the middle the mud, which is drawn by view/games/pull.ts because it gets bigger with the
 * number of people. Everybody comes in from the south, between the legs of the blue titan. The measurements are in sim/titansPit.ts.
 */
export const buildPit: BuildPlace = (b, plot, gate) => {
  const { r } = b;
  const put = (model: ModelId, along: number, across: number, yaw = 0, scale = 1, y: number = plot.y) => { const { x, z } = pitToWorld(along, across); return b.put(model, x, z, { yaw, scale, y }); };
  const node = (along: number, across: number) => { const { x, z } = pitToWorld(along, across); return b.node(x, z); };

  put('titan_orange', -PIT.titan, 0, 0);
  put('titan_blue', PIT.titan, 0, Math.PI);
  put('titan_rope', 0, 0);
  for (const { tier, end, along, across, yaw } of STAND_PIECES) put(`pit_stand_${tier}${end ? '_bend' : ''}`, along, across, yaw);
  // Rock closes the gaps between the stands and the titans.
  for (const end of [-1, 1]) for (const [tier, side] of [[HIGH, -1], [LOW, 1]] as const) {
    const wall = PIT.half + depthOf(tier);
    for (let out = PIT.half + 2.6; out < wall + 2; out += 4.4) {
      const a = 0.83 + r() * 0.05, high = (out - PIT.half) / (tier === HIGH ? 14 : 8);
      // The road to Barleywick goes past the corner in the south-east.
      const tight = end > 0 && tier === HIGH && out > wall - 3;
      put('pit_crag', end * (PIT.straight + Math.sin(a) * out), side * Math.cos(a) * out, r() * 6, tight ? 0.8 : 0.5 + Math.min(1, high) * (tier === HIGH ? 0.75 : 0.3), plot.y - 0.5);
    }
  }
  // Behind the titan in the north the mountain goes up.
  for (const [along, across, scale] of [[-76, 17, 1.1], [-78, -18, 1.4], [-70, 22, 0.9], [-69, -25, 1.2]] as const) put('pit_crag', along, across, r() * 6, scale, plot.y - 0.6);
  for (const [along, across] of [[62.5, 6.6], [62.5, -6.6], [68, 6.6], [68, -6.6], [44.8, 16.6], [44.8, -16.6], [-44.8, 16.6], [-44.8, -16.6], [-62, 7], [-62, -7]] as const) put('pit_brazier', along, across);

  // In between the titan's legs, and along both walls, so that nobody has to wade.
  const inside = [66, 57, 47].reduce((last, along) => { const n = node(along, 0); b.link(last, n); return n; }, gate);
  const north = node(-46, 0);
  for (const side of [-1, 1]) {
    let last = inside;
    for (const along of [35, 23, 11, 0, -11, -23, -35]) {
      const n = node(along, side * 18.6);
      b.link(last, n);
      // Somewhere to stand and look at the mud.
      for (const dx of [-1.2, 0, 1.2]) { const { x, z } = pitToWorld(along + dx, side * 19.4); b.spot({ x, z, node: n, heading: side * (Math.PI / 2) }); }
      last = n;
    }
    b.link(last, north);
  }

  // Woods and rocks on the slopes all round. The low side stays open, for those who look in from the train and the town.
  for (let i = 0; i < 520; i++) {
    const { x, z } = { x: PIT.x - 38 + r() * 92, z: PIT.z - 92 + r() * 140 }, { along, across } = worldToPit(x, z), out = outOfPit(along, across);
    const wall = PIT.half + depthOf(across < 0 ? HIGH : LOW) + (across < 0 ? 5 : 9);
    if (out < wall || (Math.abs(along) > PIT.titan - 16 && Math.abs(across) < 26 && along > -80) || z > 14 || RAIL.nearest(x, z, 7) || busRoadAt(x, z, 8) || (across > 0 && along > -50 && r() < 0.8)) continue;
    const what = r(), y = groundHeight(x, z) - 0.05;
    b.put(what < 0.62 ? 'tree_pine' : what < 0.84 ? 'tree_oak' : 'boulder', x, z, { y, yaw: r() * 6.3, scale: 0.9 + r() * 0.8 });
  }
};
