import { MODELS } from '../../../models/catalogue';
import type { BuildPlace } from './kit';

/** How high a seat is for someone sitting with their feet on the ground. */
const SEAT = 0.45;
/** How far in front of the cookhouse's middle people walk behind the stoves. */
const AISLE = 0.4;

/**
 * The kitchen: a cookhouse open to the south, pots over fires on both sides of it for when the stoves are full,
 * and tables in front where people eat. A free lane runs from the gate to the counter.
 */
export const buildKitchen: BuildPlace = (b, plot, gate) => {
  const { r } = b;
  const at = (x: number, z: number) => ({ x: plot.x + x, z: plot.z + z });
  const put = (model: Parameters<typeof b.put>[0], x: number, z: number, yaw = 0) => b.put(model, plot.x + x, plot.z + z, { yaw });
  const back = -plot.d / 2;
  const house = back + MODELS.kitchen.d / 2 + 0.5;
  const front = house + MODELS.kitchen.d / 2;
  const y = plot.y;

  put('kitchen', 0, house);
  const lane = b.node(plot.x, plot.z + plot.d / 2 - 4);
  const yard = b.node(plot.x, plot.z + front + 2.4);
  b.link(gate, lane);
  b.link(lane, yard);

  // Cooks go in between the post and the half wall at either end, and stand behind the stoves, facing out to where the cameras are.
  const { stand } = MODELS.kitchen.anchors;
  const aisle = stand.map((s) => b.node(plot.x + s.x, plot.z + house + AISLE, y + s.y));
  for (let i = 1; i < aisle.length; i++) b.link(aisle[i - 1], aisle[i]);
  stand.forEach((s, i) => b.spot({ ...at(s.x, house + s.z), y: y + s.y, node: aisle[i], heading: 0 }));
  const potX = MODELS.kitchen.w / 2 + 2.7;
  for (const side of [-1, 1]) {
    const beside = b.node(plot.x + side * (MODELS.kitchen.w / 2 + 1), plot.z + front + 1.4);
    b.link(yard, beside);
    const door = b.node(plot.x + side * (MODELS.kitchen.w / 2 + 0.7), plot.z + house + AISLE + 0.3);
    b.link(beside, door);
    b.link(door, aisle[side < 0 ? 0 : aisle.length - 1]);
    for (const z of [front - 0.6, front - 4]) {
      put('cook_pot', side * potX, z);
      for (const s of MODELS.cook_pot.anchors.stand) b.spot({ ...at(side * potX + s.x, z + s.z), node: beside, heading: Math.atan2(-s.x, -s.z) });
    }
    put('log_pile', side * (plot.w / 2 - 0.9), front - 2.3, Math.PI / 2);
  }

  // Tables on both sides of the lane, with the parasols at the outside where they hide nobody at the stoves, and for a full house places to stand along it and at the counter.
  const eat = (x: number, z: number, more: { y?: number; heading: number; sit?: boolean }) =>
    b.extra('kitchen tables', { ...at(x, z), node: z < front + 6 ? yard : lane, ...more });
  for (const side of [-1, 1]) for (const [i, [x, z]] of ([[4.2, front + 4.4], [8.3, front + 3.9], [4.8, front + 8.2], [8.8, front + 7.6]] as const).entries()) {
    const model = i % 2 ? 'parasol_table' : 'table';
    const yaw = r() * Math.PI * 2;
    put(model, side * x, z, yaw);
    for (const s of MODELS[model].anchors.seat)
      eat(side * x + s.x * Math.cos(yaw) + s.z * Math.sin(yaw), z - s.x * Math.sin(yaw) + s.z * Math.cos(yaw), { y: y + s.y - SEAT, heading: Math.atan2(-s.x, -s.z) + yaw, sit: true });
  }
  for (const s of MODELS.kitchen.anchors.counter) eat(s.x, house + s.z, { y: y + s.y, heading: Math.PI });
  for (let z = front + 4; z < plot.d / 2 - 1.5; z += 1.5) for (const side of [-1, 1]) eat(side * 1.9, z, { heading: (-side * Math.PI) / 2 });

  for (const [model, x, z] of [['barrel', 6.7, front - 4.6], ['crate', -6.8, front - 4.6], ['barrel', 6.8, front - 5.4]] as const) put(model, x, z, r());
  for (const side of [-1, 1]) {
    put('planter', side * 2.4, plot.d / 2 - 0.7);
    for (let x = 4.2; x < plot.w / 2 - 0.6; x += 2.05) put('fence', side * x, plot.d / 2 - 0.4);
    put('street_lamp', side * (plot.w / 2 - 0.6), front + 5.8);
  }
};
