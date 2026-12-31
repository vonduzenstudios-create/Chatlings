import { sheet } from '../atlas';
import { bendAt, CANYON, footAt, rimAt, toWorld } from '../../canyon/land';
import { CANYON_ROAD, CANYON_STAND } from '../../canyon/road';
import { groundHeight } from '../land';
import { makeRng } from '../rng';
import type { Tools } from './glades';

/**
 * What stands about in So Long Canyon: a bus stop, two fires at the edge for each side, and what grows out there. No stands and no
 * fences, because it is a place in the wild. The rock itself is in canyon/land.ts.
 */

const ON = sheet('canyon');

/** The crowd, the rope and everybody's way to it stay clear. */
const clear = (x: number, z: number) => {
  const along = Math.abs(x - CANYON.x), across = z - CANYON.z;
  if (along < 48 && across > -24 && across < 24) return false;
  // Round the arch, and where the buses turn.
  if (across >= 24 && across < 100 && x > CANYON.x - 62 && x < ON.x(-668)) return false;
  return !CANYON_ROAD.nearest(x, z, 9);
};

export function buildCanyon({ put }: Pick<Tools, 'put'>) {
  // Luck of its own, so that it changes nothing in town.
  const r = makeRng(6421), yaw = () => r() * 6.3, on = (x: number, z: number) => groundHeight(x, z) + 0.05;
  put('bus_stop', CANYON_STAND.x + 3, CANYON_STAND.z - 6.2, { y: CANYON.top });
  put('sign', CANYON_STAND.x - 9, CANYON_STAND.z - 5.6, { y: CANYON.top, yaw: 0.3 });
  for (const side of [-1, 1]) for (const across of [-19.6, 19.6]) {
    const { x, z } = toWorld(side * (CANYON.half + 4.2), across);
    put('pit_brazier', x, z, { y: CANYON.top });
  }
  // Behind each side, rocks and dead trees against the sky.
  for (const side of [-1, 1]) for (const [along, across, scale] of [[43, -34, 1.5], [55, -20, 1.2], [58, 4, 1.7], [51, 27, 1.1], [66, -40, 1.8]] as const) {
    const { x, z } = toWorld(side * along, across);
    if (rimAt(side, z) + 4 < along) put('red_rock', x, z, { y: on(x, z) - 0.2, yaw: yaw(), scale });
  }
  for (let i = 0; i < 900; i++) {
    const x = CANYON.x0 + 30 + r() * (CANYON.x1 - CANYON.x0 - 30), z = CANYON.z0 + 14 + r() * (CANYON.z1 - CANYON.z0 - 30), o = x - CANYON.x - bendAt(z), side = o < 0 ? -1 : 1, d = Math.abs(o), y = on(x, z), what = r();
    if (d < footAt(side, z) - 0.6) {
      // On the sand beside the river. Not where people land.
      if (d < CANYON.river + 2.2 || Math.abs(z - CANYON.z) < 24 || what > 0.75) continue;
      put(what < 0.3 ? 'boulder' : what < 0.5 ? 'bush' : what < 0.6 ? 'tree_dead' : 'reeds', x, z, { y, yaw: yaw(), scale: 0.6 + r() * 0.6 });
      continue;
    }
    if (d < rimAt(side, z) + 2.4 || !clear(x, z) || y < CANYON.top - 0.5 || Math.abs(on(x + 2, z) - y) + Math.abs(on(x - 2, z) - y) + Math.abs(on(x, z + 2) - y) + Math.abs(on(x, z - 2) - y) > 0.4) continue;
    if (what < 0.3) put('cactus', x, z, { y, yaw: yaw(), scale: 0.8 + r() * 0.6 });
    else if (what < 0.42) put('bush', x, z, { y, yaw: yaw(), scale: 0.6 + r() * 0.5 });
    else if (what < 0.5) put('red_rock', x, z, { y: y - 0.2, yaw: yaw(), scale: 0.5 + r() * 0.9 });
    else if (what < 0.54) put('tree_dead', x, z, { y, yaw: yaw(), scale: 0.8 + r() * 0.5 });
    else if (what < 0.7) put('grass_tuft', x, z, { y, yaw: yaw(), scale: 0.8 + r() * 0.6 });
  }
  const bones = toWorld(9.5, 34);
  put('beast_bones', bones.x, bones.z, { y: on(bones.x, bones.z), yaw: 0.5, scale: 0.7 });
}
