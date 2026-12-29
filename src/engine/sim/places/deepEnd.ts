import { POOL, STAIRS } from '../../skate/pool';
import type { BuildPlace } from './kit';

/** The Deep End: a skatepark in a drained seaside pool. The pool itself, with everything round it, is in view/games/skate.ts. Its measurements are in skate/pool.ts. */
export const buildDeepEnd: BuildPlace = (b, _plot, gate) => {
  const foot = b.node(POOL.x, STAIRS.foot), top = b.node(POOL.x, STAIRS.top, POOL.rim);
  b.link(gate, foot);
  b.link(foot, top);
  b.spot({ x: POOL.x, y: POOL.rim, z: STAIRS.top + 1.2, node: top, heading: 0 });
};
