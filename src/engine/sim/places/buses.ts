import { FLEET, PITCH, STATION } from '../../coach/roads';
import type { BuildPlace } from './kit';

/** The bus station: a lane beside the shore street, with a sign where the door of each bus is. */
export const buildBusStation: BuildPlace = (b, _plot, gate) => {
  for (let i = 0; i < FLEET; i++) b.put('sign', STATION.x + i * PITCH + 0.3, STATION.z - 1.75, { yaw: Math.PI, scale: 0.8 });
  // People look at the buses.
  for (let i = 0; i < 12; i++) b.spot({ x: STATION.x + 2 + i * 2.3, z: STATION.z - 2.6, node: gate, heading: (b.r() - 0.5) * 0.8 });
};
