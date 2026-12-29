import type { ModelId } from '../../../models/catalogue';
import type { BuildPlace } from './kit';

/**
 * The mud pit, off the coast road on the way to Barleywick: level grass with a wallow in the middle, which is where the
 * tug of war is held. The mud itself is drawn by view/games/pull.ts, because it gets bigger with the number of people.
 * Everything here stands at the northern edge, out of the way of the rope and of the cameras.
 */
export const buildPit: BuildPlace = (b, plot, gate) => {
  const { r } = b, south = plot.z + plot.d / 2 - 2, north = plot.z - plot.d / 2;
  // A way along the southern edge, to either side of the mud.
  for (const side of [-1, 1]) {
    let last = gate;
    for (const x of side < 0 ? [-25, -37] : [9, 21, 33]) {
      const n = b.node(plot.x + x, south);
      b.link(last, n);
      // Somewhere to stand and look at the mud.
      for (const dx of [-1.2, 0, 1.2]) b.spot({ x: plot.x + x + dx, z: south - 1, node: n, heading: Math.PI });
      last = n;
    }
  }
  for (let x = -40; x <= 40; x += 10) b.put('banner', plot.x + x, north + 0.6);
  const things: readonly ModelId[] = ['hay', 'hay', 'barrel', 'crate', 'bench', 'hay', 'log_pile'];
  for (let x = -36; x <= 36; x += 4.5) {
    const model = things[Math.floor(r() * things.length)];
    if (Math.abs(x % 10) > 1.6) b.put(model, plot.x + x + r(), north + 1.1 + r() * 0.5, { yaw: model === 'bench' ? 0 : r() * 6 });
  }
  for (const [x, z, yaw] of [[-12.6, 18.4, 0.4], [8, 18.6, 2.2]] as const) b.put('handcart', plot.x + x, plot.z + z, { yaw });
};
