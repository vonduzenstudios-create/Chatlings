import type { BuildPlace } from './kit';

/** The kitchen: where people cook. A few spots stand in until it is built. */
export const buildKitchen: BuildPlace = (b, plot, gate) => {
  for (let i = 0; i < 6; i++) b.spot({ x: plot.x - 5 + i * 2, z: plot.z, node: gate, heading: 0 });
};
