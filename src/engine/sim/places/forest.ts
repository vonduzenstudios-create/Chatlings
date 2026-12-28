import type { BuildPlace } from './kit';

/** The forest: where people cut wood. A few spots stand in until it is built. */
export const buildForest: BuildPlace = (b, plot, gate) => {
  const glade = { x: plot.x + 6, z: plot.z - plot.d / 2 + 8 };
  const path = b.track(gate, [{ x: plot.x + 3, z: plot.z + 22 }, { x: plot.x - 8, z: plot.z + 13 }, { x: plot.x - 10, z: plot.z + 3 }, { x: plot.x + 2, z: plot.z - 7 }, { x: plot.x + 9, z: plot.z - 15 }, glade]);
  b.put('sawmill', plot.x - 12, plot.z + 23, { yaw: 0.4 });
  for (const node of path) b.spot({ x: plot.x + (b.r() - 0.5) * 30, z: plot.z + (b.r() - 0.5) * 40, node, heading: b.r() * 6 });
  for (let i = 0; i < 170; i++) {
    const x = plot.x + (b.r() - 0.5) * plot.w, z = plot.z - 6 + (b.r() - 0.5) * (plot.d - 14);
    b.put(b.r() < 0.7 ? 'tree_pine' : 'tree_oak', x, z, { yaw: b.r() * 6, scale: 1 + b.r() * 0.9 });
  }
};
