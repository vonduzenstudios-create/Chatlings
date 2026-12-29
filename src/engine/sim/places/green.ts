import { CASE, HALL, HORN, STEPS, STEPS_END, TIERS } from '../../games/chairs/venue';
import { groundHeight } from '../land';
import type { BuildPlace } from './kit';

/** The Grand Gramophone, out past Barleywick, where musical chairs is played. Whatever moves is in view/games/gramophone.ts. */
export const buildGreen: BuildPlace = (b, plot, gate) => {
  const { r } = b, { x, z } = HALL, front = z + STEPS_END;
  const forecourt = b.node(x - 4, front + 3), foot = b.node(x, front + 0.6);
  b.link(gate, forecourt);
  b.link(forecourt, foot);
  b.put('gramophone_case', x, z);
  b.put('gramophone_shell', x, z);
  b.put('gramophone_forecourt', x, front + 4.4);
  b.put('piano_steps', x, z + (STEPS.from + STEPS_END) / 2);
  // The seats, a wing on either side.
  const wide = (TIERS.to - TIERS.from) / TIERS.bays, tier = (model: 'gramophone_tiers' | 'gramophone_tiers_end', a: number, seed = 0) =>
    b.put(model, x + Math.sin(a) * 45, z + Math.cos(a) * 45, { yaw: a + Math.PI, seed });
  for (const side of [-1, 1]) {
    for (let i = 0; i < TIERS.bays; i++) tier('gramophone_tiers', side * (TIERS.from + (i + 0.5) * wide), i);
    for (const a of [TIERS.from, TIERS.to]) tier('gramophone_tiers_end', side * a);
    // The gate: two tuning forks at the foot of the steps, and lamps from there to the buses.
    b.put('tuning_fork', x + side * 13.4, front + 1.2);
    for (const [dx, dz] of [[7.5, 6.5], [21, 5], [31, 1.5], [40, -6]]) b.put('note_lamp', x + side * dx, front + dz, { yaw: side < 0 ? Math.PI : 0 });
    for (const dx of [17.5, 26, 35]) b.put('bench', x + side * dx, front + 5 - (dx - 17) * 0.22, { yaw: side * -0.2 });
    for (const dx of [11.6, 24, 28.5]) b.put('planter', x + side * dx, front + 4.4 - (dx - 11) * 0.1);
  }
  // Groves in the corners between the seats and the shell, and flowers all round.
  const free = (tx: number, tz: number, room: number) => {
    const dx = tx - x, dz = tz - z, far = Math.hypot(dx, dz), a = Math.abs(Math.atan2(dx, dz));
    if (Math.abs(dx) < CASE.half + 9 + room && dz < CASE.front && dz > CASE.back - room) return false;
    if (dz < HORN.foot.z - 9 && dz > -62 - room) return false;
    if (a < TIERS.to + 0.06 && far < 52 + room) return false;
    // Nobody wants to run into a tree on the way to the bus.
    return !(dz > 0 && Math.abs(dx) < 34 + room && tz > front - 9) && tz < plot.z + plot.d / 2 + 3;
  };
  for (let i = 0; i < 1500; i++) {
    const tx = plot.x + (r() - 0.5) * (plot.w + 8), tz = plot.z + (r() - 0.5) * (plot.d + 6), small = i % 3;
    if (!free(tx, tz, small ? 0.6 : 2.4)) continue;
    const y = groundHeight(tx, tz) + 0.05;
    if (y < -0.4) continue;
    if (small) b.put(r() < 0.65 ? 'flowers' : 'bush', tx, tz, { y, yaw: r() * 6.3 });
    else if (r() < 0.42) b.put(r() < 0.7 ? 'tree_oak' : 'tree_pine', tx, tz, { y, yaw: r() * 6.3, scale: 0.95 + r() * 0.6 });
  }
  for (let i = 0; i < 9; i++) b.spot({ x: x + (i - 4) * 1.6, z: front + 3.4 + (i % 2), node: forecourt, heading: Math.PI });
};
