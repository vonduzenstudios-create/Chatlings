import { DECK, inWorld, SEA, START } from '../../games/gauntlet/course';
import { CORNER, DUCKS, ENGINE, facing, GATE, KEEP, MIDDLE, SIDES, STAND, STANDS, TOWER } from '../../games/gauntlet/fortress';
import { sheet } from '../atlas';
import type { BuildPlace } from './kit';

const { z: Z } = sheet('wallop');

/** Wallop Bay: a beach far down the road to the west, and the Sea Fortress in the water in front of it. The course itself and the octopus are in view/games/gauntlet.ts. */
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
  const put = (model: Parameters<typeof b.put>[0], x: number, z: number, yaw = 0) => b.put(model, plot.x + x, Z(z), { yaw, y: sand });
  put('sign', 4.6, 46.9, Math.PI);
  for (const x of [-7, 7]) put('banner', x, 47.4);
  for (const x of [-17, 17]) put('parasol_table', x, 48.6, r() * 6);
  for (const [model, x, z] of [['bench', -10.5, 46.9], ['bench', 10.6, 46.9], ['barrel', -13.4, 48.6], ['crate', 13, 48.8], ['crate', 13.8, 48.1]] as const) put(model, x, z, model === 'bench' ? 0 : r() * 6);
  put('rowboat', -26, 49.8, 2.8);
  for (const x of [-30, -22, 22.5, 29.5]) b.put('tree_palm', plot.x + x + r(), Z(45.6) + r(), { y: -0.25, yaw: r() * 6, scale: 0.95 + r() * 0.3 });
  fortress();

  /** All of it stands in the sea, and counts from the water. */
  function fortress() {
    let seed = 40;
    const stand = (model: Parameters<typeof b.put>[0], s: number, u: number, yaw: number, scale = 1) => { const { x, z } = inWorld(s, u); b.put(model, x, z, { y: SEA, yaw, scale, seed: seed++ }); };
    stand('sea_gate', GATE.s, 0, Math.PI);
    stand('sea_keep', KEEP.s, 0, Math.PI);
    for (const side of SIDES) {
      for (const u of [16, 24]) stand('sea_wall', GATE.s + 1, side * u, 0);
      stand('sea_turret', CORNER.s, side * CORNER.u, side * 0.9);
      stand('sea_wall', -6.6, side * CORNER.u, Math.PI / 2);
      stand('sea_engine', ENGINE.s, side * ENGINE.u, facing(side));
      stand('sea_turret', MIDDLE.s, side * MIDDLE.u, -side * 0.7, MIDDLE.scale);
      stand('sea_tower', TOWER.s, side * TOWER.u, side * 2.6);
    }
    for (const { side, bays } of STANDS) for (const s of bays) stand('sea_stand', s, side * STAND.u, facing(side));
    for (const { s, u, yaw } of DUCKS) stand('duck_boat', s, u, yaw);
  }
};
