import { MODELS, type ModelId } from '../../../models/catalogue';
import type { Placement } from '../../../shared';
import type { Rng } from '../rng';
import type { Spot } from '../world';

export interface Plot { x: number; z: number; w: number; d: number; /** The path node in the middle of the south edge. */ gate: number }
export interface Builder {
  put(model: ModelId, x: number, z: number, more?: Partial<Placement>): void;
  node(x: number, z: number, y?: number): number;
  link(a: number, b: number): void;
  random: Rng;
}

/** How high a seat is for someone sitting with their feet on the ground. */
const SEAT = 0.45;

/**
 * The kitchen: a cookhouse open to the south, pots over fires on both sides of it for when the stoves are full,
 * and tables in front where people eat. A free lane runs from the gate to the counter.
 */
export function kitchen({ put, node, link, random: r }: Builder, plot: Plot): { cooks: Spot[]; eaters: Spot[] } {
  const cooks: Spot[] = [], eaters: Spot[] = [];
  const at = (x: number, z: number) => [plot.x + x, plot.z + z] as const;
  const back = -plot.d / 2;
  const house = back + MODELS.kitchen.d / 2 + 0.5;
  const front = house + MODELS.kitchen.d / 2;

  put('kitchen', ...at(0, house));
  const yard = node(...at(0, front + 2.4));
  link(plot.gate, yard);
  const spot = (list: Spot[], x: number, y: number, z: number, from: number, heading: number, sit?: boolean) =>
    list.push({ x: plot.x + x, y, z: plot.z + z, node: from, heading, place: 'kitchen', ...(sit && { sit }) });

  for (const s of MODELS.kitchen.anchors.stand) spot(cooks, s.x, s.y, house + s.z, yard, Math.PI);
  const potX = MODELS.kitchen.w / 2 + 2.7;
  for (const side of [-1, 1]) {
    const beside = node(...at(side * (MODELS.kitchen.w / 2 + 1), front + 1.4));
    link(yard, beside);
    for (const z of [front - 0.6, front - 4]) {
      put('cook_pot', ...at(side * potX, z), { yaw: r() * 0.4 });
      for (const s of MODELS.cook_pot.anchors.stand) spot(cooks, side * potX + s.x, s.y, z + s.z, beside, Math.atan2(-s.x, -s.z));
    }
    put('log_pile', ...at(side * (plot.w / 2 - 0.9), back + 1.2), { yaw: r() * 0.5 });
  }

  // Tables on both sides of the lane, and for a full house places to stand along it and at the counter.
  const lane = node(...at(0, plot.d / 2 - 4));
  link(plot.gate, lane);
  link(lane, yard);
  for (const side of [-1, 1]) for (const [i, [x, z]] of ([[4.2, front + 4.4], [8.3, front + 3.9], [4.8, front + 8.2], [8.8, front + 7.6]] as const).entries()) {
    const model = i === 0 || i === 3 ? 'parasol_table' : 'table';
    const yaw = r() * Math.PI * 2;
    put(model, ...at(side * x, z), { yaw });
    for (const s of MODELS[model].anchors.seat)
      spot(eaters, side * x + s.x * Math.cos(yaw) + s.z * Math.sin(yaw), s.y - SEAT, z - s.x * Math.sin(yaw) + s.z * Math.cos(yaw), i < 2 ? yard : lane, Math.atan2(-s.x, -s.z) + yaw, true);
  }
  for (const s of MODELS.kitchen.anchors.counter) spot(eaters, s.x, s.y, house + s.z, yard, Math.PI);
  for (let z = front + 4; z < plot.d / 2 - 1.5; z += 1.5) for (const side of [-1, 1]) spot(eaters, side * 1.9, 0, z, z < front + 6 ? yard : lane, -side * Math.PI / 2);

  // Goods for the cooks, and a garden for when there is no fish.
  for (const [model, x, z] of [['barrel', -2.6, front + 0.7], ['crate', 6.6, front + 0.2], ['barrel', 7.3, front + 0.5]] as const) put(model, ...at(x, z), { yaw: r() });
  for (const side of [-1, 1]) {
    put('planter', ...at(side * 2.4, plot.d / 2 - 0.7));
    for (let x = 4.2; x < plot.w / 2 - 0.6; x += 2.05) put('fence', ...at(side * x, plot.d / 2 - 0.4));
    put('street_lamp', ...at(side * (plot.w / 2 - 0.6), front + 5.8));
  }
  return { cooks, eaters };
}
