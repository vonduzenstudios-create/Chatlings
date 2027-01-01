import { BAY, DEEP_END } from '../../models/catalogue';
import type { Placement } from '../../shared';
import { sheet } from '../sim/atlas';
import type { Blocker } from '../sim/world';
import { askew } from '../run/stadium';
import { FORECOURT, JUDGES, LIFT, POOL, STAIRS, TOWER } from './pool';

/** What the Deep End is built of, for the pictures and for the cameras, which have to keep out of it. */

const BAY_ARC = (Math.PI * 2) / BAY.count, AS_IT_IS = { scale: 1, seed: 0 };
/** The sign over the foot of the stairs. */
export const GATE = { x: POOL.x, z: STAIRS.foot - 0.6 };
/** The screen in the east: its size, how high it hangs, and metres from the middle of the pool. */
export const SCREEN = { wide: 17, high: 8.4, y: 24, out: 62.5 };
/** The giant tap in the south: metres from the middle to the end of its spout and to its foot, and how high they are. */
export const TAP = { out: 34.5, y: 19.4, base: 48.6, handles: [-5.2, 5.2], high: 17 };

const EDGE = { x: POOL.x - TOWER.edge, y: 0, z: POOL.z, yaw: 0, ...AS_IT_IS };
export const PIECES: readonly Placement[] = [
  ...DEEP_END.pieces.map((piece, i) => {
    const a = i * BAY_ARC;
    return { model: `deep_end_${piece}`, x: POOL.x + Math.sin(a) * BAY.origin, y: 0, z: POOL.z + Math.cos(a) * BAY.origin, yaw: a + Math.PI, ...AS_IT_IS };
  }),
  { model: 'deep_end_tower', ...EDGE },
  { model: 'deep_end_ramp', ...EDGE },
  { model: 'deep_end_stairs', x: POOL.x, y: 0, z: STAIRS.foot, yaw: 0, ...AS_IT_IS },
  { model: 'deep_end_gateway', x: GATE.x, y: FORECOURT.y, z: GATE.z, yaw: 0, ...AS_IT_IS },
  { model: 'deep_end_yard', x: (FORECOURT.x0 + FORECOURT.x1) / 2, y: 0, z: FORECOURT.z0, yaw: 0, ...AS_IT_IS },
  ...JUDGES.map((j) => ({ model: 'judge_chair', x: POOL.x + Math.sin(j.a) * j.r, y: POOL.rim, z: POOL.z + Math.cos(j.a) * j.r, yaw: j.a + Math.PI, ...AS_IT_IS })),
  ...sheet('deepend').line([[-358, 47.6, 1], [-331, 47.4, 2], [-292, 47.4, 3], [-284, 58.2, 4], [-256.4, 47.6, 5], [-363.6, 57, 6]]).map(([x, z, seed]) => ({ model: 'tree_palm', x, y: FORECOURT.y - 0.1, z, yaw: seed * 1.3, scale: 1.25, seed })),
];

/** The ring under the deck and the steps are solid, and view/games/skate.ts adds the tap, the screen and the foot of the lift. */
export const poolBlockers = (): Blocker[] => {
  const { x, z, r, rim, deck, wall } = POOL, { half, foot, top } = STAIRS, steps = 8, long = (top - foot) / steps;
  return [
    ...DEEP_END.pieces.map((piece, i) => askew(x, z, i * BAY_ARC, r + 0.6, piece === 'landing' ? deck : wall, BAY_ARC, rim - 0.1)),
    // No higher than the feet of whoever walks up, and the ledges on both sides.
    ...Array.from({ length: steps }, (_, i) => [0, -1, 1].map((side) => {
      const z0 = foot + i * long, w = side ? 1 : half, mid = x + side * (half + 0.9);
      return { x0: mid - w, x1: mid + w, z0, z1: z0 + long, h: FORECOURT.y + ((rim - FORECOURT.y) * (i + (side ? 0.5 : 0))) / steps + (side ? 0.9 : 0.1) };
    })).flat(),
    { x0: x - 1.7, x1: x + 1.7, z0: z + TAP.base - 1.7, z1: z + TAP.base + 1.7, h: TAP.high + 6 },
    { x0: x - 1.4, x1: x + 1.4, z0: z + TAP.out - 1.2, z1: z + TAP.base, from: TAP.high + 4.4, h: TAP.high + 9 },
    { x0: x + SCREEN.out - 1, x1: x + SCREEN.out + 1, z0: z - SCREEN.wide / 2 - 0.8, z1: z + SCREEN.wide / 2 + 0.8, from: SCREEN.y - 1, h: SCREEN.y + SCREEN.high + 0.7 },
    { x0: LIFT.x - LIFT.half - 1, x1: LIFT.x + LIFT.half + 1, z0: LIFT.z - LIFT.half - 1, z1: LIFT.z + LIFT.half + 0.6, h: rim },
  ];
};
