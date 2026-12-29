import { FLEET, PITCH, STATION } from '../../coach/roads';
import { groundHeight } from '../land';
import type { BuildPlace } from './kit';

/** The bus station: a lane beside the shore street, with a sign where the door of each bus is. */
export const buildBusStation: BuildPlace = (b, _plot, gate) => {
  for (let i = 0; i < FLEET; i++) b.put('sign', STATION.x + i * PITCH + 0.3, STATION.z - 1.75, { yaw: Math.PI, scale: 0.8 });
  // People look at the buses.
  for (let i = 0; i < 12; i++) b.spot({ x: STATION.x + 2 + i * 2.3, z: STATION.z - 2.6, node: gate, heading: (b.r() - 0.5) * 0.8 });
};

/** Musical chairs is played over the middle of the lawn, and the gramophone looks on from the north. The stage is in games/chairs. */
export const LAWN = { x: 0, z: 2, r: 37 };

/** The lawn with the giant gramophone, out past Barleywick. */
export const buildGreen: BuildPlace = (b, plot, gate) => {
  const { r } = b, x = plot.x + LAWN.x, z = plot.z + LAWN.z;
  const entrance = b.node(plot.gate.x + 3, plot.gate.z - 9), middle = b.node(x, z + 9);
  b.link(gate, entrance);
  b.link(entrance, middle);
  b.put('record_stage', x, z);
  b.put('gramophone', x, plot.z - plot.d / 2 + 9, { scale: 3.7 });
  for (const k of [-1, 1]) {
    b.put('banner', plot.gate.x + 3 + k * 3.2, plot.gate.z - 7);
    for (const a of [0.75, 1.35, 2.2]) b.put('street_lamp', x + Math.sin(k * a) * 35, z + Math.cos(a) * 32);
    for (const a of [0.95, 1.15]) b.put('bench', x + Math.sin(k * a) * 34, z + Math.cos(a) * 31, { yaw: k * a + Math.PI });
  }
  // A ring of trees round the lawn, open towards the buses, and flowers at their feet.
  for (let a = 0.72; a < Math.PI * 2 - 0.72; a += 0.115) {
    const far = LAWN.r + 1.5 + r() * 5, tx = x + Math.sin(a) * far * 1.04, tz = z + Math.cos(a) * far * 0.96;
    if (tz < plot.z - plot.d / 2 + 17 && Math.abs(tx - x) < 11) continue;
    b.put(r() < 0.75 ? 'tree_oak' : 'tree_pine', tx, tz, { y: groundHeight(tx, tz) + 0.05, yaw: r() * 6.3, scale: 0.95 + r() * 0.55 });
    b.put(r() < 0.6 ? 'flowers' : 'bush', x + Math.sin(a) * (far - 2.6), z + Math.cos(a) * (far - 2.6) * 0.92, { yaw: r() * 6.3 });
  }
  for (let i = 0; i < 9; i++) b.spot({ x: x + (i - 4) * 1.6, z: z + 12 + (i % 2), node: middle, heading: Math.PI });
};
