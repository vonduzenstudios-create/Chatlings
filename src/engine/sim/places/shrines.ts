import type { ModelId } from '../../../models/catalogue';
import { COURT, IDOL, onShrine, SHRINES } from '../../faith/shrines';
import type { BuildPlace } from './kit';

/** How far from the middle of the idol people kneel, row after row, and the room between two of them. */
const ROWS = [12.6, 14.4, 16.2, 18, 19.8, 21.6, 23.4], BESIDE = 1.7;
/** Half the width of the way that stays open up to the idol. */
const AISLE = 1.5;

/** What stands about at each of them: how many metres to the right, how far out, and how large. */
const AROUND: Record<keyof typeof SHRINES, readonly (readonly [model: ModelId, right: number, out: number, scale: number])[]> = {
  helix: [['boulder', -19, -8, 1.3], ['boulder', 18.5, -13, 1.6], ['boulder', 19.5, 1, 0.9], ['boulder', -18.5, 14, 0.8], ['crystal_spire', -16, -17, 0.9], ['crystal_spire', 15, -18.5, 1.1], ['crystal_spire', 19, 16, 0.6]],
  duck: [['tree_palm', -18, -9, 1.2], ['tree_palm', 18.5, -14, 1.3], ['tree_palm', 19, 4, 1], ['cactus', -19, 8, 1], ['reeds', -12, -18, 1], ['reeds', 12, -19, 1.1], ['reeds', -18, -16, 1]],
  cheese: [['flowers', -18, -6, 1.2], ['flowers', 18, -9, 1.2], ['flowers', 18.5, 6, 1.1], ['flowers', -18.5, 10, 1.1], ['bush', -18, -15, 1.2], ['bush', 17.5, -17, 1.2], ['barrel', 11, -15, 1.2], ['barrel', 12.5, -14, 1.2], ['crate', -11.5, -14.5, 1.2]],
};

/** A shrine: the idol at the back, and in front of it a round court where people kneel in rows that curve round it. */
const shrine = (id: keyof typeof SHRINES): BuildPlace => (b, plot, gate) => {
  const site = SHRINES[id], { yaw } = site, at = (right: number, out: number) => onShrine(site, right, out);
  const put = (model: ModelId, right: number, out: number, scale = 1, turn = 0) => { const p = at(right, out); b.put(model, p.x, p.z, { yaw: yaw + turn, scale, y: model === site.court ? plot.y : plot.y - 0.05 }); };
  put(site.idol, 0, IDOL);
  put(site.court, 0, COURT.out);

  /** On the flagstones. */
  const floor = plot.y + 0.05;
  const node = (right: number, out: number) => { const p = at(right, out); return b.node(p.x, p.z, floor); };
  const edge = node(0, COURT.out + COURT.r - 2), middle = node(0, COURT.out), front = node(0, COURT.out - 6.5);
  b.link(gate, edge);
  b.link(edge, middle);
  b.link(middle, front);

  // Those in front are the best ones. Everybody turns to the idol.
  for (const r of ROWS) {
    const many = Math.floor((r * 1.5) / BESIDE), row: { right: number; out: number }[] = [];
    for (let i = 0; i <= many; i++) {
      const a = (i - many / 2) * (BESIDE / r), right = Math.sin(a) * r, out = IDOL + Math.cos(a) * r;
      if (Math.abs(right) > AISLE && Math.hypot(right, out - COURT.out) < COURT.r - 0.9) row.push({ right, out });
    }
    for (const { right, out } of row.sort((p, q) => Math.abs(p.right) - Math.abs(q.right))) {
      const p = at(right, out), idol = at(0, IDOL);
      b.spot({ ...p, y: floor, node: out < COURT.out - 3.5 ? front : out < COURT.out + 5 ? middle : edge, heading: Math.atan2(idol.x - p.x, idol.z - p.z) });
    }
  }

  // Candles at the feet of the idol, lamps round the court, and a bench on either side of the way in.
  for (const side of [-1, 1]) {
    put('prayer_candles', side * 3.4, -2.2);
    put('prayer_candles', side * 6.2, -2.9, 1, side * 0.35);
    for (const a of [0.75, 1.75]) put('street_lamp', side * Math.sin(a) * (COURT.r + 0.7), COURT.out + Math.cos(a) * (COURT.r + 0.7));
    put('bench', side * 5.4, COURT.out + COURT.r + 0.6, 1, Math.PI);
  }
  for (const [model, right, out, scale] of AROUND[id]) put(model, right, out, scale, right);
};

export const buildHelixShrine = shrine('helix'), buildDuckShrine = shrine('duck'), buildCheeseShrine = shrine('cheese');
