import { HANGS, LINES, MAST, type LineId } from '../../lift/line';
import type { Builder } from './kit';

const MODELS_OF = { crown: { station: 'cable_station', mast: 'cable_mast' }, cheese: { station: 'cheese_station', mast: 'cheese_mast' } } as const;

/** Both stations of a cable car, its masts, and places to stand and look up at the cabins, on both sides of the way in. */
export function buildLine(b: Builder, id: LineId, gate: number) {
  const line = LINES[id], { base, top, heading } = line, { station, mast } = MODELS_OF[id];
  b.put(station, base.x, base.z, { y: base.y, yaw: heading });
  b.put(station, top.x, top.z, { y: top.y, yaw: heading + Math.PI });
  for (const t of line.masts) { const p = line.beside(t, 0, HANGS); b.put(mast, p.x, p.z, { y: p.y - MAST + 0.02, yaw: heading }); }
  for (let i = 0; i < 8; i++) { const { x, z } = line.beside(-8.4 - (i >> 2) * 1.1, -(i % 4 - 1.5) * 1.2); b.spot({ x, z, node: gate, heading }); }
}
