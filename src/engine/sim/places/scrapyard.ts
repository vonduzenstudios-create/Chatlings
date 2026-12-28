import { YARD } from '../../sneak/yard';
import type { BuildPlace } from './kit';

/** The scrapyard: where people learn to sneak. Its plan is in src/engine/sneak/yard.ts, because the dog and the sneaking need it too. */
export const buildScrapyard: BuildPlace = (b, _plot, gate) => {
  for (const { model, x, z, yaw, scale } of YARD.things) b.put(model, x, z, { yaw, scale });
  for (const w of YARD.waits) b.spot({ ...w, node: gate });
};
