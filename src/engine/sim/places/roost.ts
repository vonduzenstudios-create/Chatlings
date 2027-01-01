import type { Placement } from '../../../shared';
import { NESTS, type RayStop } from '../../wilds/nests';
import { RAY_WAITING, ROOST } from '../../wilds/rays';
import type { ModelId } from '../../../models/catalogue';
import { between } from '../rng';
import type { BuildPlace } from './kit';

/** The ray roost behind the last houses: a level lawn where sky rays lie down, and room to wait for the next one. */
export const buildRoost: BuildPlace = (b, plot) => {
  const north = plot.z - plot.d / 2, { x0, x1, z0, z1 } = RAY_WAITING.roost;
  // The way in leads under the arch.
  b.put('ray_arch', 53.4, z0 + 0.4, { yaw: 1.1 });
  for (const x of [x0 - 1.4, (x0 + x1) / 2, x1 + 1.4]) b.put('orb_lamp', x, z1 + 1.2);
  for (const [x, z, yaw] of [[84.4, 14, -0.9], [43.6, 11.6, 0.9]] as const) b.put('banner', x, plot.z + z, { yaw });
  for (const [m, x, z, yaw] of [['hay', 44, 7.6, 0.4], ['hay', 43.4, 5.6, 1.3], ['barrel', 45.6, 9.6, 0], ['crate', 82.6, 16, 0.4], ['crate', 83.8, 15.4, 1], ['handcart', 43.8, 2, 2.4]] as const) b.put(m, x, plot.z + z, { yaw });
  // Nothing taller than a flower where the wings go.
  const clear = (x: number, z: number) => Math.hypot(x - ROOST.x, (z - ROOST.z) * 0.7) > 11 && z < z0 - 1.5;
  for (let i = 0; i < 150; i++) {
    const x = between(b.r, plot.x - plot.w / 2 + 1, plot.x + plot.w / 2 - 1), z = between(b.r, north + 1, z0);
    if (clear(x, z)) b.put(i % 3 ? 'grass_tuft' : 'flowers', x, z, { yaw: b.r() * 6, scale: between(b.r, 0.7, 1.15) });
  }
};

type Out = Exclude<RayStop, 'roost' | 'lake'>;
/** The nests on the ray meadow and out in the wild country: an arch, some lamps, and a node where people wait. */
export function buildPerches({ put, node }: { put(model: ModelId, x: number, z: number, more?: Partial<Placement>): void; node(x: number, z: number, y?: number): number }): Record<Out, number> {
  return Object.fromEntries((['forsnow', 'snow', 'forred', 'red', 'fordunes', 'dunes'] as const).map((stop) => {
    const { x0, x1, z0, z1, y } = RAY_WAITING[stop], south = NESTS[stop].side > 0, at = south ? z1 : z0, out = south ? 1 : -1, x = (x0 + x1) / 2;
    put('ray_arch', x0 - 2.6, (z0 + z1) / 2, { y, yaw: Math.PI / 2 });
    for (const lx of [x0 - 1, x1 + 1.6]) put('orb_lamp', lx, at + out * 1.4, { y });
    put('banner', x1 + 3, at + out * 0.4, { y, yaw: south ? 0 : Math.PI });
    put('hay', x1 + 4.4, (z0 + z1) / 2, { y, yaw: 0.7 });
    return [stop, node(x, at + out * 0.6, y)];
  })) as Record<Out, number>;
}
