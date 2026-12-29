import { PLOTS, type Plot } from '../plots';
import { buildForest } from './forest';
import type { BuildPlace } from './kit';
import { buildKitchen } from './kitchen';
import { buildMeadow } from './meadow';
import { buildMine } from './mine';
import { buildScrapyard } from './scrapyard';

/** Every place that has a plot, and who builds it. Add new ones at the end. */
export const PLACES: { plot: Plot; build: BuildPlace }[] = [
  { plot: PLOTS.forest, build: buildForest },
  { plot: PLOTS.mine, build: buildMine },
  { plot: PLOTS.kitchen, build: buildKitchen },
  { plot: PLOTS.scrapyard, build: buildScrapyard },
  { plot: PLOTS.meadow, build: buildMeadow },
];
