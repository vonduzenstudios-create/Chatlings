import type { ModelId } from '../../../models/catalogue';
import type { Placement } from '../../../shared';
import type { BuildPlace } from './kit';

/** Measured from the middle of the ledge, with the tunnel at the back. Some stand against the slope, some out in the open. */
const ROCKS: [x: number, z: number, turn: number][] = [
  [8, -8, 0], [-8, -8, 0], [11.7, -8.4, -0.1], [-11.7, -8.4, 0.1], [15.5, -7.6, -0.15], [-15.5, -7.6, 0.15],
  [9.8, -1, 0], [-9.8, -1, 0], [14.2, -0.4, -0.15], [-14.2, -0.4, 0.15],
];
/** Three people fit at one rock, this far from its middle. */
const REACH = 1.75;
const ROUND = [0, -0.75, 0.75];

/**
 * The mountain mine: rocks full of ore on a ledge in front of the tunnel, and three places to work at each.
 * Bedtime for miners is in sim.ts, and what they dig up is in mining.ts.
 */
export const buildMine: BuildPlace = (b, plot, gate) => {
  const at = (x: number, z: number) => ({ x: plot.x + x, z: plot.z + z });
  const place = (model: ModelId, x: number, z: number, yaw = 0, more: Partial<Placement> = {}) => b.put(model, plot.x + x, plot.z + z, { yaw, ...more });

  // The tunnel sits back into the slope, with its cart on the rails in front.
  place('mine_entrance', 0, -7);

  // Up the middle, then along the front of either row of rocks.
  const [middle] = b.track(gate, [at(0, 4)], 3);
  b.track(middle, [at(0, -2.4)], 2);
  const aisles = [-1, 1].map((side) => {
    const [front, back] = b.track(middle, [at(side * 6.4, 3.2), at(side * 6.4, -4.2)]);
    return { front, back };
  });

  ROCKS.forEach(([x, z, turn], i) => place('ore_rock', x, z, turn, { seed: SEEDS[i % SEEDS.length] }));
  // One at every rock before anybody has to share.
  for (const angle of ROUND) for (const [x, z, turn] of ROCKS) {
    const a = turn + angle;
    const aisle = aisles[x < 0 ? 0 : 1];
    b.spot({ ...at(x + Math.sin(a) * REACH, z + Math.cos(a) * REACH), node: z < -4 ? aisle.back : aisle.front, heading: a + Math.PI });
  }

  for (const side of [-1, 1]) {
    place('street_lamp', side * 5.6, -0.6);
    place('boulder', side * 15, 4.6, side, { scale: 0.7 });
    place('rock', side * 5.7, -4.6, side * 2);
  }
  place('handcart', 7.8, 6.4, 0.9);
  place('handcart', -12.2, 6.2, -0.7);
  for (const [model, x, z, yaw] of [['crate', -7.6, 7.2, 0.3], ['crate', -8.7, 7.5, 0.1], ['barrel', -6.5, 7.5, 0], ['barrel', 12.4, 6.8, 0], ['crate', 13.4, 7.1, 0.5], ['log_pile', 15, 8.4, 0.4], ['sign', 3.4, 7.6, -0.2]] as const) place(model, x, z, yaw);
};

/** One of each kind of ore, in turn. The seed is what picks the kind. */
const SEEDS = [1, 2, 3, 4];
