import { POOL, round, STAIRS } from '../../skate/pool';
import type { BuildPlace } from './kit';

/** The Deep End: a skatepark in a drained seaside pool. The pool itself, with everything round it, is in view/games/skate.ts. Its measurements are in skate/pool.ts. */
export const buildDeepEnd: BuildPlace = (b, _plot, gate) => {
  const foot = b.node(POOL.x, STAIRS.foot), top = b.node(POOL.x, STAIRS.top, POOL.rim);
  b.link(gate, foot);
  b.link(foot, top);
  b.spot({ x: POOL.x, y: POOL.rim, z: STAIRS.top + 1.2, node: top, heading: 0 });
  // Where people wait for their turn, on both sides of the stairs, the nearest first.
  for (let i = 0; i < 26; i++) {
    const a = Math.PI + (i % 2 ? 1 : -1) * (Math.floor(i / 2) + 0.7) * 0.03;
    b.spot({ ...round(a, POOL.r + 1.2), node: top, heading: a + Math.PI });
  }
};
