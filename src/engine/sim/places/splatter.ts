import type { ModelId } from '../../../models/catalogue';
import { COVERS, isFree, PARK } from '../../games/paintball/field';
import { CROW_FIELD } from '../crowField';
import { groundHeight } from '../land';
import type { BuildPlace } from './kit';

/** Splatter Park: the paintball field with a net round it, a gate in the south, and stands to watch from. What people hide behind is in games/paintball/field.ts. */
export const buildSplatterPark: BuildPlace = (b, plot, gate) => {
  const { r } = b, at = (angle: number, out: number) => ({ x: PARK.x + Math.sin(angle) * out, z: PARK.z + Math.cos(angle) * out });
  for (const c of COVERS) b.put(c.model as ModelId, c.x, c.z, { yaw: c.yaw });
  // Paint that never came off.
  for (let i = 0; i < 260; i++) {
    const { x, z } = at(r() * 6.3, 4 + Math.sqrt(r()) * (PARK.r - 3));
    if (isFree(x, z, 0.5)) b.put('paint_splat', x, z, { yaw: r() * 6, scale: 0.6 + r() * 1.1, y: 0.004 + (i % 7) * 0.001 });
  }

  const many = Math.round((Math.PI * 2 * PARK.fence) / 4);
  for (let i = 0; i < many; i++) {
    const a = ((i + 0.5) / many) * Math.PI * 2, p = at(a, PARK.fence);
    if (Math.abs(p.x - PARK.x) > PARK.gap + 1.6 || p.z < PARK.z) b.put('splat_net', p.x, p.z, { yaw: a });
  }
  b.put('splat_gate', PARK.x, PARK.z + PARK.fence);
  for (const k of [-1, 1]) {
    const stand = at(k * 0.72, PARK.fence + 5);
    b.put('grandstand', stand.x, stand.z, { yaw: k * 0.72 + Math.PI });
    b.put('street_lamp', PARK.x + k * 14, plot.gate.z - 0.4, { yaw: 0 });
    b.put('barrel', PARK.x + k * 15.4, plot.gate.z - 0.6);
    b.put('crate', PARK.x + k * 16.5, plot.gate.z - 0.8, { yaw: k * 0.3 });
    for (const a of [0.5, 1.25, 1.95, 2.7]) { const lamp = at(k * a, PARK.fence + 0.8); b.put('street_lamp', lamp.x, lamp.z, { yaw: k * a + Math.PI, scale: 1.5 }); }
  }
  // Through the gate, and up to the big paint can.
  const inside = b.node(PARK.x, PARK.z + PARK.fence - 4), middle = b.node(PARK.x, PARK.z + 3.2);
  b.link(gate, inside);
  b.link(inside, middle);
  b.spot({ x: PARK.x, z: PARK.z + 3.2, node: middle, heading: Math.PI });

  // Woods on the slopes all round.
  for (let i = 0; i < 420; i++) {
    const a = r() * Math.PI * 2, out = PARK.fence + 4 + r() ** 1.3 * 34, p = at(a, out);
    // Not on the road, nor where the bus turns, nor on Crow Field and the way round it, nor in the sea of hills beyond the edge of the ground.
    if (p.z > 0 || p.x < -374 || p.x > CROW_FIELD.x - CROW_FIELD.half - CROW_FIELD.beside - 2 || (Math.abs(Math.abs(a > Math.PI ? a - Math.PI * 2 : a) - 0.72) < 0.14 && out < PARK.fence + 10)) continue;
    b.put(r() < 0.72 ? 'tree_pine' : 'tree_oak', p.x, p.z, { y: groundHeight(p.x, p.z) - 0.05, yaw: r() * 6.3, scale: 0.9 + r() * 0.9 });
  }
};
