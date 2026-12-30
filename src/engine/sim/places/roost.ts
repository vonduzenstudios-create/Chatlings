import { RAY_WAITING, ROOST } from '../../wilds/rays';
import { between } from '../rng';
import type { BuildPlace } from './kit';

/** The ray roost behind the last houses: a level lawn where sky rays lie down, and room to wait for the next one. */
export const buildRoost: BuildPlace = (b, plot) => {
  const north = plot.z - plot.d / 2, { x0, x1, z0, z1 } = RAY_WAITING.roost;
  // The way in leads under the arch.
  b.put('ray_arch', 53.4, z0 + 0.4, { yaw: 1.1 });
  for (const x of [x0 - 1.4, (x0 + x1) / 2, x1 + 1.4]) b.put('orb_lamp', x, z1 + 1.2);
  for (const [x, z, yaw] of [[84.4, -96, -0.9], [43.6, -98.4, 0.9]] as const) b.put('banner', x, z, { yaw });
  for (const [m, x, z, yaw] of [['hay', 44, -102.4, 0.4], ['hay', 43.4, -104.4, 1.3], ['barrel', 45.6, -100.4, 0], ['crate', 82.6, -94, 0.4], ['crate', 83.8, -94.6, 1], ['handcart', 43.8, -108, 2.4]] as const) b.put(m, x, z, { yaw });
  // Nothing taller than a flower where the wings go.
  const clear = (x: number, z: number) => Math.hypot(x - ROOST.x, (z - ROOST.z) * 0.7) > 11 && z < z0 - 1.5;
  for (let i = 0; i < 150; i++) {
    const x = between(b.r, plot.x - plot.w / 2 + 1, plot.x + plot.w / 2 - 1), z = between(b.r, north + 1, z0);
    if (clear(x, z)) b.put(i % 3 ? 'grass_tuft' : 'flowers', x, z, { yaw: b.r() * 6, scale: between(b.r, 0.7, 1.15) });
  }
};
