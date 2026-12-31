import { FEET, FLEET, HALT, PITCH, STATION } from '../../coach/roads';
import type { BuildPlace } from './kit';

/** The station of the express: a platform on posts beside the shore street, with stairs at both ends. */
export const buildBusStation: BuildPlace = (b, _plot, gate) => {
  const z = (HALT.z0 + HALT.z1) / 2, y = STATION.y;
  // Up one flight of stairs, along the platform, and down the other.
  const up = [HALT.x0, ...Array.from({ length: FLEET }, (_, i) => STATION.x + (i + 0.5) * PITCH), HALT.x1].map((x) => b.node(x, z, y));
  [gate, ...up, b.node(FEET.east.x, FEET.east.z, 0)].forEach((n, i, all) => { if (i) b.link(all[i - 1], n); });
  // People look at the train.
  for (let i = 0; i < 12; i++) { const x = STATION.x + 2 + i * 2.3; b.spot({ x, y, z: z - 0.5, node: up[1 + Math.min(FLEET - 1, Math.floor((x - STATION.x) / PITCH))], heading: (b.r() - 0.5) * 0.8 }); }
};
