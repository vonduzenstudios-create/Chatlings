import { MODELS, type ModelId } from '../../../models/catalogue';
import { roadAt, ROADSIDE } from '../countryRoads';
import { RIDE } from '../../games/triathlon/course';
import { offCoast, shoreAt } from '../coast';
import { fromLine } from '../curve';
import { groundHeight } from '../land';
import { RAIL } from '../rail';
import type { BuildPlace, Builder } from './kit';
import { onPlot, type Plot } from '../plots';

/** The far-off lands on the roads to the west and the east, where people sell their packs. */

/**
 * The trader's shed on the village green, with places to stand in front of it. `side` is where the road comes from: 1 for the east.
 * Everything else in a village has to leave the ground between the gate and the shed free.
 */
function market(b: Builder, plot: Plot, gate: number, side: 1 | -1) {
  const shed = { x: plot.x, z: plot.z - 1 }, front = shed.z + MODELS.trade_shed.d / 2;
  b.put('trade_shed', shed.x, shed.z);
  const green = b.node(plot.x + side * 6, front + 3), counter = b.node(plot.x, front + 2.6);
  b.link(gate, green);
  b.link(green, counter);
  // A half circle round the counter, open in the middle so that they don't hide each other.
  for (const [row, d] of [1.5, 3].entries()) for (let i = 0; i < 6 + row * 2; i++) {
    const x = (i - (5 + row * 2) / 2) * 1.25;
    b.spot({ x: plot.x + x, z: front + d + (row ? 0 : 0.012 * x * x), node: Math.abs(x) > 3 && Math.sign(x) === side ? green : counter, heading: Math.PI - x * 0.09 });
  }
  for (const k of [-1, 1]) b.put('banner', plot.x + k * 5.3, front + 0.6);
  return { front };
}

/** From the road to the station of each village, round its houses. */
export const TO_STATION = { salt: [[-1910, 314], [-1956, 273]], barley: [[1868, 118], [1880, 103], [1904, 100]] } as const;
const onStationPath = (x: number, z: number) => Object.values(TO_STATION).some((way) => way.slice(1).some((b, i) => fromLine({ x, z }, { x: way[i][0], z: way[i][1] }, { x: b[0], z: b[1] }) < 2.4));

/** Trees and bushes round about, along the roads through open country. */
function roadside(b: Builder, plot: Plot, x0: number, x1: number, trees: readonly ModelId[]) {
  const { r } = b;
  for (let i = 0; i < 70; i++) {
    const x = plot.x + x0 + (x1 - x0) * r(), z = plot.z - 33 + r() * 40, big = r() < 0.6;
    if (RAIL.nearest(x, z, 7) || roadAt(x, z, ROADSIDE + 1.8) || RIDE.nearest(x, z, 4) || onPlot(x, z, 2) || onStationPath(x, z) || offCoast(x, z) > -10) continue;
    b.put(big ? trees[Math.floor(r() * trees.length)] : (['bush', 'grass_tuft', 'flowers', 'rock'] as const)[Math.floor(r() * 4)], x, z, { y: groundHeight(x, z) + 0.05, yaw: r() * 6.3, scale: big ? 0.9 + r() * 0.7 : 0.8 + r() * 0.5 });
  }
}

/** Saltmere, in the west: fishers and salt makers, close to the sea. */
export const buildSaltmere: BuildPlace = (b, plot, gate) => {
  const { r } = b;
  const { front } = market(b, plot, gate, 1);
  const put = (model: ModelId, x: number, z: number, yaw = 0, y = plot.y) => b.put(model, plot.x + x, plot.z + z, { yaw, y });
  for (const [model, x, z, yaw] of [['house_4', -12, -8.5, 0.25], ['house_1', -2, -10, -0.05], ['house_6', 9, -9, -0.3], ['house_3', -17, 1, Math.PI / 2 - 0.2], ['house_2', 17.5, -5, -0.9]] as const) put(model, x, z, yaw);
  put('well', -9, front - plot.z + 1);
  for (const [x, z] of [[-16, 7], [7.5, -2], [11, 2.8]]) put('street_lamp', x, z);
  // Boats on the beach and one at sea, in the cove past the road.
  const beach = (at: number) => shoreAt(at, plot.z + 54);
  for (const [x, yaw] of [[-13, 2.9], [-8.5, 3.4], [7, 3.1]] as const) b.put('rowboat', plot.x + x, beach(plot.x + x) - 3.2, { y: -0.3, yaw });
  b.put('fishing_boat', plot.x + 2, beach(plot.x + 2) + 13, { y: -1.35, yaw: 1.9 });
  for (const x of [-20, -16, 3, 14, 21]) b.put('tree_palm', plot.x + x + r(), beach(plot.x + x) - 6.3 + r(), { y: -0.28, yaw: r() * 6, scale: 0.95 + r() * 0.3 });
  for (const [model, x, z] of [['barrel', 5.2, 1.2], ['barrel', 5.9, 0.4], ['crate', -5.4, 0.9], ['crate', -5.6, -0.2], ['barrel', -11.5, -3.2], ['log_pile', 13.6, -10], ['bush', -7, -8], ['bush', 4, -9.4], ['flowers', 13, -4], ['flowers', -14, 5.4]] as const) put(model, x, z, r() * 6);
  roadside(b, plot, -100, 90, ['tree_pine', 'tree_pine', 'tree_oak']);
};

/** Barleywick, in the east: farmers, with a windmill to grind their corn. */
export const buildBarleywick: BuildPlace = (b, plot, gate) => {
  const { r } = b;
  market(b, plot, gate, -1);
  const put = (model: ModelId, x: number, z: number, yaw = 0) => b.put(model, plot.x + x, plot.z + z, { yaw });
  put('windmill', 14, -8, -0.4);
  for (const [model, x, z, yaw] of [['house_5', -13, -8, 0.3], ['house_2', -2.5, -10, 0.05], ['house_1', 18, 3, -Math.PI / 2 + 0.3], ['house_6', -18.3, 1.5, 0.8]] as const) put(model, x, z, yaw);
  // A paddock full of hay.
  for (let i = 0; i < 9; i++) put('hay', 8 + (i % 3) * 2 + r() * 0.5, 7.5 + Math.floor(i / 3) * 1.8 + r() * 0.4, r() * 3);
  for (let x = 7; x < 15; x += 2.05) put('fence', x + 0.5, 6.2);
  for (const z of [7.3, 9.35, 11.4]) put('fence', 14.8, z, Math.PI / 2);
  for (const [x, z] of [[-11, 4.4], [7.5, -2.6]]) put('street_lamp', x, z);
  for (const [model, x, z] of [['handcart', -6.6, 0.4], ['crate', 5.4, 0.6], ['barrel', 6.1, -0.4], ['log_pile', 6.5, -8.4], ['flowers', -8, -4.6], ['flowers', -7, -5.4], ['flowers', 3, -7.6], ['bush', -19, -7], ['bush', 20, -4], ['tree_oak', -20, -10], ['tree_oak', 4, -12.4]] as const) put(model, x, z, r() * 6);
  roadside(b, plot, -90, 80, ['tree_oak', 'tree_oak', 'tree_pine']);
};
