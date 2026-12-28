import type { BuildPlace } from './kit';

/** The mountain mine. A few spots stand in until it is built. */
export const buildMine: BuildPlace = (b, plot, gate) => {
  const [middle] = b.track(gate, [{ x: plot.x, z: plot.z + 4 }]);
  b.put('mine_entrance', plot.x, plot.z - 6);
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, x = plot.x + side * (8 + Math.floor(i / 4) * 5), z = plot.z - 3 + (Math.floor(i / 2) % 2) * 6;
    b.put('ore_rock', x, z - 1.5);
    b.spot({ x, z, node: middle, heading: Math.PI });
  }
};
