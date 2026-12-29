import { EAST, EAST_AISLES, EAST_BAY, FLAME, GATES, WEST, WEST_AISLES, WEST_BAYS } from '../../run/stadium';
import { LAP, onTrack } from '../../run/track';
import { EAST_MIDDLE, WEST_MIDDLE } from '../../../models/world/stadium';
import type { BuildPlace } from './kit';

/** The Town Stadium: the stands on either side of the home straight, the gates over the track, the arch over the line and the tower with the flame. */
export const buildStadium: BuildPlace = (b) => {
  // Everything in the curved stand faces the point that it is curved round.
  const round = (a: number) => [EAST.x + Math.sin(a) * EAST_MIDDLE, EAST.z + Math.cos(a) * EAST_MIDDLE, { yaw: a }] as const;
  for (let i = 0; i < EAST.bays; i++) b.put('stadium_bay', ...round(EAST.from + (i + 0.5) * EAST_BAY));
  for (const a of EAST_AISLES) b.put('stadium_stairs', ...round(a));
  for (const a of [EAST.from, EAST.to]) b.put('stadium_end', ...round(a));
  const wide = (WEST.z1 - WEST.z0) / WEST_BAYS, west = { yaw: Math.PI / 2 };
  for (let i = 0; i < WEST_BAYS; i++) b.put('stadium_west', WEST_MIDDLE, WEST.z0 + (i + 0.5) * wide, west);
  for (const z of WEST_AISLES) b.put('stadium_west_stairs', WEST_MIDDLE, z, west);
  for (const z of [WEST.z0, WEST.z1]) b.put('stadium_west_end', WEST_MIDDLE, z, west);

  const over = (model: 'stadium_gate' | 'finish_arch', s: number) => { const p = onTrack(s < 0 ? s + LAP : s, 0); b.put(model, p.x, p.z, { yaw: p.heading }); };
  for (const s of GATES) over('stadium_gate', s);
  over('finish_arch', 0);
  // The shoe runs the way that everybody runs.
  b.put('flame_tower', FLAME.x, FLAME.z, { yaw: Math.PI });

  // On the way in from town, and between the flame and the stand.
  for (const [x, z, yaw] of [[95.6, 1.4, Math.PI / 2], [95.6, 4.2, Math.PI / 2], [116.6, 6.4, -Math.PI / 2], [128.6, 7.4, Math.PI]] as const) b.put('bench', x, z, { yaw });
  for (const [x, z] of [[96.2, -0.6], [96.4, 7.4], [117.4, 9.2], [115.6, -11.6], [113.8, -46.4]] as const) b.put('street_lamp', x, z);
  for (const [x, z] of [[94.4, 7.2], [128.2, 10.8], [116.2, 11.6]] as const) b.put('planter', x, z, { yaw: b.r() });
  b.put('popcorn_cart', 97.4, 9.4, { yaw: 0.6 });
};
