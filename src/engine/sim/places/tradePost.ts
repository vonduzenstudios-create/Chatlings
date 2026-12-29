import { MODELS } from '../../../models/catalogue';
import type { BuildPlace } from './kit';

/**
 * The trade post: a wooden quay beside the beach, where people tie up their packs before the long walk or the voyage.
 * They stand behind two rows of tables, facing the town, with the shed and the sea at their backs. A lane runs from the sand up the middle.
 */
export const buildTradePost: BuildPlace = (b, plot, gate) => {
  const { r } = b;
  const at = (x: number, z: number) => ({ x: plot.x + x, z: plot.z + z });
  const put = (model: Parameters<typeof b.put>[0], x: number, z: number, yaw = 0, y = plot.y) => b.put(model, plot.x + x, plot.z + z, { yaw, y });

  put('quay', 0, 0, 0, plot.y - MODELS.quay.h);
  put('trade_shed', 0, plot.d / 2 - MODELS.trade_shed.d / 2 - 0.3, Math.PI);

  // The nearer row fills last, so that it doesn't hide the other one.
  let last = gate;
  const rows = [-2.7, 0.3].map((z) => { const n = b.node(plot.x, plot.z + z + 1.15); b.link(last, n); return { z, n: (last = n) }; }).reverse();
  for (const { z, n } of rows) for (const x of [3.3, 7.4]) for (const side of [-1, 1]) {
    put('pack_table', side * x, z);
    for (const s of MODELS.pack_table.anchors.stand) b.spot({ ...at(side * x + s.x, z + s.z), node: n, heading: Math.PI });
  }

  for (const side of [-1, 1]) {
    put('banner', side * 2.1, -plot.d / 2 + 0.6);
    put('street_lamp', side * (plot.w / 2 - 0.6), -plot.d / 2 + 0.6, Math.PI);
  }
  // Goods that wait for a ship.
  for (const [model, x, z] of [['crate', -9.8, 3.2], ['crate', -8.8, 3.4], ['crate', -9.4, 4.4], ['barrel', -8.2, 4.5], ['barrel', -7.4, 4.3], ['log_pile', 8.6, 3.9], ['barrel', 9.9, 2.4], ['crate', 6.4, 4.5], ['handcart', -6.4, 3.2]] as const) put(model, x, z, model === 'log_pile' ? Math.PI / 2 : (r() - 0.5) * 0.7);
};
