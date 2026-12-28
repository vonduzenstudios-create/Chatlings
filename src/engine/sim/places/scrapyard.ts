import type { BuildPlace } from './kit';

/** The scrapyard: where people learn to sneak. A few spots stand in until it is built. */
export const buildScrapyard: BuildPlace = (b, plot, gate) => {
  for (let i = 0; i < 6; i++) b.spot({ x: plot.x + plot.w / 2 - 3, z: plot.z - 5 + i * 2, node: gate, heading: -Math.PI / 2 });
};
