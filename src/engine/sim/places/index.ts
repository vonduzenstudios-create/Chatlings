import { PLOTS, type Plot } from '../plots';
import { buildForest } from './forest';
import { buildHarbour } from './harbour';
import type { BuildPlace } from './kit';
import { buildKitchen } from './kitchen';
import { buildMine } from './mine';
import { buildScrapyard } from './scrapyard';
import { buildShipyard } from './shipyard';
import { buildTradePost } from './tradePost';
import { buildBarleywick, buildSaltmere } from './villages';

/** Every place that has a plot, and who builds it. Add new ones at the end. */
export const PLACES: { plot: Plot; build: BuildPlace }[] = [
  { plot: PLOTS.forest, build: buildForest },
  { plot: PLOTS.mine, build: buildMine },
  { plot: PLOTS.kitchen, build: buildKitchen },
  { plot: PLOTS.scrapyard, build: buildScrapyard },
  { plot: PLOTS.harbour, build: buildHarbour },
  { plot: PLOTS.shipyard, build: buildShipyard },
  { plot: PLOTS.depot, build: buildTradePost },
  { plot: PLOTS.saltmere, build: buildSaltmere },
  { plot: PLOTS.barleywick, build: buildBarleywick },
];
