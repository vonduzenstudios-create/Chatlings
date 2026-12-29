import { DECK, inWorld, START } from '../../games/gauntlet/course';
import type { BuildPlace } from './kit';

/** Wallop Bay: a beach on the coast road with the obstacle course floating in front of it. The course itself is in view/games/gauntlet.ts. */
export const buildGauntlet: BuildPlace = (b, plot, gate) => {
  const { r } = b, sand = -0.3, { from, to } = START;
  // Up the ramp and onto the first float.
  const foot = node(from - 1.6, sand), top = node(from + 1, DECK), middle = node((from + to) / 2, DECK);
  b.link(gate, foot);
  b.link(foot, top);
  b.link(top, middle);
  function node(s: number, y: number) {
    const { x, z } = inWorld(s, 0);
    return b.node(x, z, y);
  }
  b.spot({ ...inWorld((from + to) / 2, 0), y: DECK, node: middle, heading: 0 });
  const put = (model: Parameters<typeof b.put>[0], x: number, z: number, yaw = 0) => b.put(model, plot.x + x, z, { yaw, y: sand });
  put('sign', 4.6, 47.6, Math.PI);
  for (const x of [-7, 7]) put('banner', x, 49.4);
  for (const x of [-13, 13]) put('parasol_table', x, 49.5, r() * 6);
  for (const [model, x, z] of [['bench', -9.5, 47.6], ['bench', 9.6, 47.6], ['barrel', -5.4, 50.6], ['crate', 5.8, 50.8], ['crate', 6.6, 50.1]] as const) put(model, x, z, model === 'bench' ? 0 : r() * 6);
  put('rowboat', -20, 50.2, 2.8);
  for (const x of [-23, -17, 17.5, 22.5]) b.put('tree_palm', plot.x + x + r(), 45.6 + r(), { y: -0.25, yaw: r() * 6, scale: 0.95 + r() * 0.3 });
};
