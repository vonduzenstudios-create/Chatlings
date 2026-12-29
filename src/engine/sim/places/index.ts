import { PLOTS, type Plot } from '../plots';
import { buildForest } from './forest';
import type { BuildPlace } from './kit';
import { buildKitchen } from './kitchen';
import { buildMine } from './mine';
import { buildBridge, buildGuestHouse, buildIsland, buildLibrary, buildSkyTower, buildWatchtower } from './projects';
import { buildScrapyard } from './scrapyard';

/** Every place that has a plot, and who builds it. Add new ones at the end. */
export const PLACES: { plot: Plot; build: BuildPlace }[] = [
  { plot: PLOTS.forest, build: buildForest },
  { plot: PLOTS.mine, build: buildMine },
  { plot: PLOTS.kitchen, build: buildKitchen },
  { plot: PLOTS.scrapyard, build: buildScrapyard },
  { plot: PLOTS.guesthouse, build: buildGuestHouse },
  { plot: PLOTS.bridge, build: buildBridge },
  { plot: PLOTS.island, build: buildIsland },
  { plot: PLOTS.watchtower, build: buildWatchtower },
  { plot: PLOTS.library, build: buildLibrary },
  { plot: PLOTS.skytower, build: buildSkyTower },
];
