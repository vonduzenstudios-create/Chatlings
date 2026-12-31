import type { ModelId } from '../../../models/catalogue';
import type { Placement } from '../../../shared';
import { FARHAVEN, farHeight, JETTIES, JETTY, mirrored, OVERSEAS, QUAY } from '../../sea/charts';
import { sheet } from '../atlas';
import type { BuildPlace } from './kit';

const { x: X, z: Z } = sheet('harbour');

/** How far apart people stand while they wait for a ship. */
const APART = 1.55;

/**
 * The harbour: a quay on posts with two jetties, where people wait to sign on, and the harbour and village overseas,
 * which nobody can walk to. What happens aboard is in src/engine/sea.
 */
export const buildHarbour: BuildPlace = (b, plot, gate) => {
  const { x, z, y } = plot;
  b.put('harbour_quay', x, z, { y: 0 });
  for (const j of JETTIES) b.put('jetty', j, (QUAY.z1 + JETTY.z1) / 2, { y: 0 });

  // Along the middle of the quay from end to end, so that everybody has a short way to their place.
  // The first one is round the corner of the harbour office.
  const row = [b.node(X(101.8), Z(54.2), y), ...[104, 111, 118, 125, 132, 139].map((at) => b.node(X(at), Z(51), y))];
  row.slice(1).forEach((n, i) => b.link(row[i], n));
  b.link(gate, row[3]);
  const by = (at: number) => row[Math.max(0, Math.min(6, Math.round((at - X(97)) / 7)))];
  // Between the jetties first, looking out to sea. The way to each jetty stays open.
  const places: { x: number; z: number }[] = [];
  for (let line = 0; line < 4; line++) for (let at = 96; at <= 140; at += APART) {
    const px = X(at) + (line % 2) * 0.7, pz = Z(57.8) - line * 1.45;
    if (JETTIES.every((j) => Math.abs(j - px) > 2.6) && !(Math.abs(px - x) < 3 && line === 3)) places.push({ x: px, z: pz });
  }
  places.sort((p, q) => Math.abs(p.x - x) - Math.abs(q.x - x) + (q.z - p.z) * 3);
  for (const p of places) b.spot({ ...p, node: by(p.x), heading: 0 });

  const thing = (model: ModelId, px: number, pz: number, yaw = 0, more: Partial<Placement> = {}) => b.put(model, X(px), Z(pz), { yaw, ...more });
  thing('harbour_office', 97.6, 50.6, 0);
  thing('harbour_crane', 139.4, 57, 0);
  for (const [model, px, pz, yaw] of [['crate', 137, 50, 0.3], ['crate', 136, 50.3, 0.1], ['crate', 136.6, 50.1, 0.6], ['barrel', 135, 49.8, 0], ['barrel', 134.4, 50.5, 0], ['handcart', 130, 49.6, 1.4], ['bench', 109, 49.1, 0], ['bench', 126, 49.1, 0], ['sign', 113.6, 48.7, Math.PI]] as const) thing(model, px, pz, yaw, model === 'crate' && px === 136.6 ? { y: y + 0.8 } : {});
  for (const at of [101, 111, 124.5, 135]) thing('street_lamp', at, 59.3, Math.PI);

  // Overseas everything is on the other side, as in a mirror, with the village of Farhaven behind it.
  const far = (model: ModelId, dx: number, dz: number, yaw = 0, more: Partial<Placement> = {}) => {
    const px = FARHAVEN.x + dx, pz = FARHAVEN.z + dz;
    return b.put(model, px, pz, { y: Math.max(-0.2, farHeight(px, pz)), yaw, ...more });
  };
  b.put('harbour_quay', mirrored(x), z + OVERSEAS, { y: 0 });
  for (const j of JETTIES) b.put('jetty', mirrored(j), (QUAY.z1 + JETTY.z1) / 2 + OVERSEAS, { y: 0 });
  b.put('harbour_crane', mirrored(X(140)), Z(57) + OVERSEAS, { y });
  for (const at of [101, 111, 124.5, 135]) b.put('street_lamp', mirrored(X(at)), Z(59.3) + OVERSEAS, { y, yaw: Math.PI });
  for (const [model, dx, dz, yaw] of [
    ['warehouse', 14, 30, 0], ['market_stall', -2.5, 34.5, 0], ['market_stall', -7, 34.5, 0], ['market_stall', 2, 34.5, 0], ['tavern', -16, 29, 0],
    ['house_2', -27, 21, 0.5], ['house_5', 27, 20, -0.4], ['house_3', -3, 22, 0], ['house_6', -14, 17, 0.2], ['house_1', 11, 15, -0.2], ['house_4', -30, 8, 1.1], ['house_2', 29, 6, -1.2],
    ['windmill', 6, -14, 0.5], ['shrine', -6, -20, 0.2], ['boathouse', -32, 33, -0.4], ['campfire', 24, 36, 0], ['well', 3.5, 27.5, 0], ['fountain', -9.5, 25, 0],
  ] as const) far(model, dx, dz, yaw);
  for (const [dx, dz] of [[-20, 38], [-12, 39.5], [19, 38], [28, 31], [-37, 22], [38, 16], [40, 2], [-41, 4], [-38, -14], [36, -18], [20, -34], [-14, -39], [4, -40], [-28, -29]]) far('tree_palm', dx, dz, b.r() * 6, { scale: 1 + b.r() * 0.5 });
  for (let i = 0; i < 46; i++) {
    const a = b.r() * Math.PI * 2, d = 12 + b.r() * 21, dx = Math.sin(a) * d, dz = Math.cos(a) * d - 6;
    if (dz > 8 || Math.hypot(dx - 6, dz + 14) < 8 || Math.hypot(dx + 6, dz + 20) < 5) continue;
    far(b.r() < 0.5 ? 'tree_oak' : b.r() < 0.5 ? 'bush' : 'flowers', dx, dz, b.r() * 6, { scale: 0.8 + b.r() * 0.6 });
  }
  for (const [model, dx, dz] of [['crate', 8, 36.5], ['crate', 9, 36.7], ['barrel', 10, 36.4], ['barrel', -12, 35], ['chest', 6.4, 36.8], ['handcart', -20, 34]] as const) far(model, dx, dz, b.r() * 6);
};
