import { PLOTS, type Plot } from '../plots';
import { buildBusStation } from './buses';
import { buildGreen } from './green';
import { buildForge } from './forge';
import { buildForest } from './forest';
import { buildGauntlet } from './gauntlet';
import { buildHarbour } from './harbour';
import { buildClinic, buildClinicWithCourt } from './clinic';
import { buildCookoff } from './cookoff';
import { buildCrowField } from './crowField';
import { buildCheeseLift } from './cheeseMountain';
import { buildCableCar } from './crown';
import type { BuildPlace } from './kit';
import { buildKitchen } from './kitchen';
import { buildMine } from './mine';
import { buildPark } from './park';
import { buildBridge, buildGuestHouse, buildIsland, buildLibrary, buildSkyTower, buildWatchtower } from './projects';
import { buildDeepEnd } from './deepEnd';
import { buildPit } from './pit';
import { buildCheeseShrine, buildDuckShrine, buildHelixShrine } from './shrines';
import { buildRoost } from './roost';
import { buildScrapyard } from './scrapyard';
import { buildBullring } from './bullring';
import { buildStadium } from './stadium';
import { buildPaintWorks } from './splatter';
import { buildShipyard } from './shipyard';
import { buildBikeYard, buildWhaleBay } from './triathlon';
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
  { plot: PLOTS.roost, build: buildRoost },
  { plot: PLOTS.depot, build: buildTradePost },
  { plot: PLOTS.saltmere, build: buildSaltmere },
  { plot: PLOTS.barleywick, build: buildBarleywick },
  { plot: PLOTS.clinic, build: buildClinic },
  { plot: PLOTS.forge, build: buildForge },
  { plot: PLOTS.guesthouse, build: buildGuestHouse },
  { plot: PLOTS.bridge, build: buildBridge },
  { plot: PLOTS.island, build: buildIsland },
  { plot: PLOTS.watchtower, build: buildWatchtower },
  { plot: PLOTS.library, build: buildLibrary },
  { plot: PLOTS.skytower, build: buildSkyTower },
  { plot: PLOTS.park, build: buildPark },
  { plot: PLOTS.busstation, build: buildBusStation },
  { plot: PLOTS.green, build: buildGreen },
  { plot: PLOTS.gauntlet, build: buildGauntlet },
  { plot: PLOTS.crowfield, build: buildCrowField },
  { plot: PLOTS.splatter, build: buildPaintWorks },
  { plot: PLOTS.pit, build: buildPit },
  { plot: PLOTS.stadium, build: buildStadium },
  { plot: PLOTS.bullring, build: buildBullring },
  { plot: PLOTS.whalebay, build: buildWhaleBay },
  { plot: PLOTS.bikeyard, build: buildBikeYard },
  { plot: PLOTS.deepend, build: buildDeepEnd },
  { plot: PLOTS.cablecar, build: buildCableCar },
  { plot: PLOTS.cheeselift, build: buildCheeseLift },
  { plot: PLOTS.cookoff, build: buildCookoff },
  { plot: PLOTS.clinicWest, build: buildClinicWithCourt },
  { plot: PLOTS.clinicNorth, build: buildClinicWithCourt },
  { plot: PLOTS.clinicBeach, build: buildClinicWithCourt },
  { plot: PLOTS.helixshrine, build: buildHelixShrine },
  { plot: PLOTS.duckshrine, build: buildDuckShrine },
  { plot: PLOTS.cheeseshrine, build: buildCheeseShrine },
];
