import { FLOWERS, GROUNDS, THINGS, TUFTS, WAITS } from '../../taming/meadow';
import { between } from '../rng';
import type { BuildPlace } from './kit';

/** The meadow: where people win over animals. Its plan is in src/engine/taming/meadow.ts, because the animals need it too. */
export const buildMeadow: BuildPlace = (b, _plot, gate) => {
  for (const { model, x, z, yaw, scale } of THINGS) b.put(model, x, z, { yaw: yaw ?? 0, scale: scale ?? 1 });
  const { x0, x1, z0, z1 } = GROUNDS;
  for (let i = 0; i < FLOWERS + TUFTS; i++) b.put(i < FLOWERS ? 'flowers' : 'grass_tuft', between(b.r, x0, x1), between(b.r, z0, z1), { yaw: b.r() * 6, scale: between(b.r, 0.7, 1.15) });
  for (const w of WAITS) b.spot({ ...w, node: gate });
};
