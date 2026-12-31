import type { ModelId } from '../../../models/catalogue';
import { MODELS } from '../../../models/catalogue';
import { COASTER_AT } from '../../fair/coaster';
import { CAROUSEL, DECK, EXITS, WHEEL } from '../../fair/rides';
import { sheet } from '../atlas';
import type { BuildPlace } from './kit';

/** Between two people in line. */
const APART = 1.15;
const { x: X, z: Z } = sheet('pier');
/** Where the ways to the rides and the stalls leave the promenade. The fourth is at the gate. */
const PROMENADE = [217.5, 224, 232, 240, 248, 256, 264, 272, 280, 288, 294.5].map(X);

/**
 * Whirligig Pier: a boardwalk over the sea with a rollercoaster, a Ferris wheel and a carousel. What moves is drawn by
 * view/fair.ts, and how the rides go is in src/engine/fair. The way in is in the north, from the road past Barleywick.
 */
export const buildPark: BuildPlace = (b, plot, gate) => {
  const W = (DECK.x1 - DECK.x0) / 2;
  for (const side of [-1, 1]) b.put('pier_deck', plot.x + (side * W) / 2, plot.z, { y: 0 });
  b.put('park_gate', plot.gate.x, DECK.z0 + 0.3);
  b.put('coaster_track', COASTER_AT.x, COASTER_AT.z, { y: 0 });
  b.put('coaster_station', X(278), Z(77.5));
  b.put('ferris_stand', WHEEL.x, WHEEL.z);
  b.put('carousel_base', CAROUSEL.x, CAROUSEL.z);

  // The promenade, from end to end, with a way off it to each ride.
  const walk = PROMENADE.map((x) => b.node(x, Z(54.5)));
  walk.slice(1).forEach((n, i) => b.link(walk[i], n));
  b.link(gate, walk[3]);
  const by = (x: number) => walk.reduce((best, n, i) => { const d = Math.abs(PROMENADE[i] - x); return d < best.d ? { n, d } : best; }, { n: walk[0], d: Infinity }).n;
  const beside = b.node(X(294.5), Z(62));
  b.link(walk[10], beside);
  const exits = [b.node(EXITS.coaster[1].x, EXITS.coaster[1].z), b.node(EXITS.wheel[0].x, EXITS.wheel[0].z), b.node(EXITS.carousel[0].x, EXITS.carousel[0].z)];
  b.link(exits[0], beside);
  b.link(exits[1], walk[4]);
  b.link(exits[2], walk[1]);
  b.link(exits[2], walk[2]);

  // Lines, whoever is first nearest to the ride. Everybody looks at what they are waiting for.
  for (let row = 0; row < 9; row++) for (let i = 0; i < 16; i++) {
    const x = X(269.6) + i * APART + (row % 2) * 0.4, z = Z(74.2) - row * 1.35;
    b.extra('coaster line', { x, z, node: by(x), heading: 0, ride: 'coaster' });
  }
  for (let row = 0; row < 6; row++) for (let i = 0; i < 9; i++) {
    const x = WHEEL.x + 1.2 + (i - 4) * APART + (row % 2) * 0.5, z = WHEEL.z - 3.8 - row * 1.3;
    if (Math.hypot(x - EXITS.wheel[0].x, z - EXITS.wheel[0].z) > 1.6) b.extra('wheel line', { x, z, node: by(x), heading: 0, ride: 'wheel' });
  }
  for (const [far, count] of [[7.7, 26], [9.1, 30], [10.4, 36]]) for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI * 2, x = CAROUSEL.x + Math.sin(a) * far, z = CAROUSEL.z + Math.cos(a) * far;
    // The way out in the north stays open.
    if (z < Z(56) || z > DECK.z1 - 0.9 || x < DECK.x0 + 0.9 || (Math.abs(x - EXITS.carousel[0].x) < 1.3 && z < CAROUSEL.z)) continue;
    b.extra('carousel line', { x, z, node: by(x), heading: a + Math.PI, ride: 'carousel' });
  }

  const thing = (model: ModelId, x: number, z: number, yaw = 0, y = plot.y) => b.put(model, x, z, { yaw, y });
  // Stalls along the north side, where the way in from land leaves room.
  for (const [model, x] of [['prize_stall', 250.5], ['popcorn_cart', 256], ['market_stall', 261], ['prize_stall', 267.5], ['market_stall', 273.5], ['popcorn_cart', 279], ['market_stall', 284.5], ['popcorn_cart', 229.5], ['market_stall', 223]] as const) {
    thing(model, X(x), Z(50.4));
    for (const dx of [-0.8, 0.1, 1]) b.spot({ x: X(x) + dx, z: Z(52.6), node: by(X(x)), heading: Math.PI });
  }
  // Leaning on the railing, watching the sea, the rides and each other.
  for (const [x, z, heading] of [[215.4, 55, -Math.PI / 2], [215.4, 57.4, -Math.PI / 2], [215.4, 60, -Math.PI / 2], [240.4, 76.8, 0], [241.8, 76.8, 0], [243.4, 76.8, 0], [245, 76.8, 0], [246.2, 76.8, 0], [296.7, 57, Math.PI / 2], [296.7, 59, Math.PI / 2], [296.7, 65, Math.PI / 2], [242, 62, 0.8], [243.2, 63, -2.4], [241.4, 63.4, 1.9], [263.6, 57.6, 0.3], [264.8, 58.4, -1.8]] as const)
    b.spot({ x: X(x), z: Z(z), node: by(X(x)), heading });
  const seat = MODELS.bench.anchors.seat;
  for (const [x, z, yaw] of [[236, 57.6, 0], [245.6, 57.6, 0], [240, 71, 0], [246, 71, 0], [268.4, 56.9, Math.PI], [285, 56.9, Math.PI]] as const) {
    thing('bench', X(x), Z(z), yaw);
    for (const s of seat) b.spot({ x: X(x) + s.x * Math.cos(yaw) + s.z * Math.sin(yaw), z: Z(z) - s.x * Math.sin(yaw) + s.z * Math.cos(yaw), y: plot.y + s.y - 0.45, node: by(X(x)), heading: yaw, sit: true });
  }

  // Railings all round, open at the gate and where the trains stand.
  const rail = (x: number, z: number, yaw = 0) => thing('fence', x, z, yaw);
  for (let x = DECK.x0 + 1.1; x < DECK.x1; x += 2.05) {
    if (Math.abs(x - plot.gate.x) > 4.6) rail(x, DECK.z0 + 0.2);
    if (x < X(264) || x > X(292.5)) rail(x, DECK.z1 - 0.2);
  }
  for (let z = DECK.z0 + 1.3; z < DECK.z1 - 0.6; z += 2.05) for (const x of [DECK.x0 + 0.2, DECK.x1 - 0.2]) rail(x, z, Math.PI / 2);
  for (const x of [220, 234, 246, 258, 270.5, 282, 291]) thing('street_lamp', X(x), Z(56.6));
  for (const [x, z] of [[216, 76.4], [240, 76.6], [262, 76.4], [296.2, 70]]) thing('street_lamp', X(x), Z(z));
  for (let x = 247.5; x < 293; x += 6.2) thing('bunting', X(x), Z(49));
  for (const [x, z] of [[243.6, 60.2], [235.6, 71.5], [268, 60], [289.6, 60]]) thing('planter', X(x), Z(z));
  for (const [x, z] of [[233.6, 52], [246.4, 52], [292.6, 52]]) thing('banner', X(x), Z(z));
};
