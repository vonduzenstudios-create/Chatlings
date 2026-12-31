import { SLIP } from '../../sea/charts';
import { sheet } from '../atlas';
import type { BuildPlace } from './kit';

const { z: Z } = sheet('harbour');

/** The shipyard: a slip with whatever ship is being built on it, and places to work along its side. The ship itself is drawn by view/sea.ts. */
export const buildShipyard: BuildPlace = (b, _plot, gate) => {
  b.put('slipway', SLIP.x, Z(55), { y: 0 });
  const row = [-14, -7, 0, 7, 14].map((dx) => b.node(SLIP.x + dx, Z(48.1)));
  row.slice(1).forEach((n, i) => b.link(row[i], n));
  b.link(gate, row[2]);
  const by = (dx: number) => row[Math.max(0, Math.min(4, Math.round(dx / 7) + 2))];
  // Shoulder to shoulder along the hull, the middle first, because a small ship is no longer than that.
  const along = Array.from({ length: 19 }, (_, i) => (i - 9) * 1.75).sort((p, q) => Math.abs(p) - Math.abs(q));
  for (const dx of along) b.spot({ x: SLIP.x + dx, z: Z(49), node: by(dx), heading: 0 });
  // Timber past the end of the slip, out of the way of the road along the shore.
  for (const [dx, z, yaw] of [[22.5, 48.6, 0.1], [25.2, 49, -0.05], [23.4, 53.4, 0.3]]) b.put('timber_stack', SLIP.x + dx, Z(z), { yaw });
  b.put('harbour_crane', SLIP.x + 19.6, Z(51.2), { yaw: -Math.PI / 2 });
  for (const [model, dx, dz] of [['barrel', -18, 49], ['crate', -18.3, 50.4], ['anvil', -17.6, 47.9], ['barrel', 18.2, 48.4]] as const) b.put(model, SLIP.x + dx, Z(dz), { yaw: b.r() * 6 });
  for (const dx of [-17.6, 17.6]) b.put('street_lamp', SLIP.x + dx, Z(47.7));
};
