import { royaleHeight } from '../../arena/royale/land';
import { ROYALE_GROUNDS } from '../../arena/royale/grounds';
import { Trail } from '../../arena/royale/walk';
import { ISLE_GLADES } from '../../wilds/land';
import { RAY_WAITING } from '../../wilds/rays';
import { roundOf, settle, type Tools } from './glades';

/**
 * Where magic creatures live on Last Laugh Island while nobody fights there. The island stays just as the battle needs it: the
 * glades are places that were open and level anyway, and people find their way to them between the trees without a path.
 */

/** Metres from one path node to the next. The land is rough, and people's feet go by the nodes. */
const PACE = 3;

/** Gives the path node on the ice where the rays land. */
export function buildLaughGlades(tools: Tools): number {
  const { node, link } = tools, { x0, x1, z0 } = RAY_WAITING.lake, on = (x: number, z: number) => node(x, z, royaleHeight(x, z) + 0.05);
  const start = { x: (x0 + x1) / 2, z: z0 }, landing = on(start.x, start.z);
  for (const g of ISLE_GLADES) {
    const round = roundOf(g, { node, link }), trail = new Trail(g);
    let at = start, last = landing;
    const entry = () => Math.hypot(at.x - g.x, at.z - g.z) < 13;
    for (let k = 0; k < 200 && !entry(); k++) {
      const next = trail.next(at), d = Math.hypot(next.x - at.x, next.z - at.z), steps = Math.max(1, Math.ceil(d / PACE)), from = at;
      for (let i = 1; i <= steps && !entry(); i++) {
        at = beside({ x: from.x + ((next.x - from.x) * i) / steps, z: from.z + ((next.z - from.z) * i) / steps });
        const n = on(at.x, at.z);
        link(last, n);
        last = n;
      }
    }
    const k = (Math.round(Math.atan2(at.x - g.x, at.z - g.z) / (Math.PI / 4)) + 8) % 8;
    link(last, round[k]);
    settle(tools, g, round, at);
  }
  return landing;
}

/** The same place, or a step to the side of whatever grows there. */
function beside(p: { x: number; z: number }) {
  for (const o of ROYALE_GROUNDS.near(p.x, p.z)) {
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1, room = o.r + 0.7;
    if (d < room) p = { x: o.x + (dx / d) * room, z: o.z + (dz / d) * room };
  }
  return p;
}

/** What a camera can't look through round the glades. During a battle the director asks about all of the island. */
export const isleBlockers = () => ROYALE_GROUNDS.blockers.filter((b) => ISLE_GLADES.some((g) => Math.hypot((b.x0 + b.x1) / 2 - g.x, (b.z0 + b.z1) / 2 - g.z) < 34));
