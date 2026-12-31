import { APRON, BIKE_GATE, DECK, FOOT_Z, HEAP, KICKER, PENNY, RAILS, RAMP, RIDE, STAND, WAY_IN, WHALE } from '../../games/triathlon/course';
import { sheet } from '../atlas';
import type { BuildPlace } from './kit';

const { x: X, z: Z } = sheet('whalebay');

/** Whale Bay: the deck over the water with the racks for a thousand bikes, and the giant whale that people swim round. The course is in games/triathlon/course.ts. */
export const buildWhaleBay: BuildPlace = (b, _plot, gate) => {
  const foot = b.node(WAY_IN.x, FOOT_Z - 0.4, -0.3), middle = b.node(APRON.x, Z(64)), edge = b.node(APRON.x, Z(76)), racks = b.node(X(-62), Z(78.2)), ramp = b.node(RAMP.x, Z(78.2));
  for (const [a, c] of [[gate, foot], [gate, middle], [middle, edge], [edge, racks], [racks, ramp]]) b.link(a, c);
  // Along the edge, to look out over the bay.
  for (let i = 0; i < 9; i++) b.spot({ x: APRON.x - 10 + i * 2.5, z: Z(78.4), node: i < 3 ? racks : edge, heading: (4 - i) * 0.06 });
  b.put('bay_deck', (DECK.x0 + DECK.x1) / 2, (DECK.z0 + DECK.z1) / 2, { y: DECK.y });
  b.put('bay_ramp', RAMP.x, DECK.z1, { y: DECK.y });
  b.put('bay_whale', WHALE.x, WHALE.z, { y: 0, yaw: Math.PI / 2 });
  b.put('bay_stand', STAND.x, STAND.z, { y: 0, yaw: -Math.PI / 2 });
  const long = (RAILS.z1 - RAILS.z0) / 4;
  for (const x of RAILS.x) for (let i = 0; i < 4; i++) b.put('bike_rack', x, RAILS.z0 + (i + 0.5) * long, { yaw: Math.PI / 2 });
  b.put('bay_arch', WAY_IN.x, DECK.z0 + 0.5, { yaw: Math.PI });
  b.put('bike_arch', BIKE_GATE.x, DECK.z0 + 0.5, { yaw: Math.PI });
  for (const [x, z] of [[-60.6, 52], [-34.6, 52], [-94.6, 52], [-60.6, 78.4], [-34.6, 78.4]] as const) b.put('street_lamp', X(x), Z(z));
  for (const x of [-57, -54.6, -39.4, -37]) b.put('banner', X(x), Z(51));
  for (const [x, z, yaw] of [[-35, 58, -Math.PI / 2], [-35, 63, -Math.PI / 2], [-35, 68, -Math.PI / 2]] as const) b.put('bench', X(x), Z(z), { yaw });
  for (const [x, z] of [[-35, 55.4], [-35, 70.6]] as const) b.put('planter', X(x), Z(z), { yaw: Math.PI / 2 });
};

/** The bike yard: a kicker, a penny-farthing as tall as a church across the lane, and room for the heap. */
export const buildBikeYard: BuildPlace = (b, _plot, gate) => {
  const lane = b.node(-142, 35.4);
  b.link(gate, lane);
  for (const [x, z] of [[-143.5, 34.6], [-141.2, 34.6], [-138.8, 34.6]]) b.spot({ x, z, node: lane, heading: Math.PI });
  const lip = RIDE.at(KICKER.to), from = RIDE.at(KICKER.from);
  b.put('kicker', lip.x, lip.z, { yaw: Math.atan2(lip.x - from.x, lip.z - from.z) });
  b.put('penny_farthing', PENNY.x, PENNY.z);
  b.put('bike_sign', HEAP.x + 5.6, HEAP.z + 2.4, { yaw: -Math.PI * 0.75 });
  for (const [x, z] of [[-152.6, 23.4], [-152.6, 30.4], [-139, 23], [-139, 31.4]] as const) b.put('banner', x, z, { yaw: Math.PI / 2 });
  for (const [x, z] of [[-150.6, 21.6], [-150, 20.8], [-138.4, 21.4]] as const) b.put('barrel', x, z, { yaw: b.r() * 6 });
  for (const [x, z] of [[-152, 12], [-150, 9.6]] as const) b.put('tree_oak', x, z, { yaw: b.r() * 6, scale: 0.8 });
};
