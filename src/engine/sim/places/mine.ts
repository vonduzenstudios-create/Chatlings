import type { ModelId } from '../../../models/catalogue';
import type { Placement, Vec3 } from '../../../shared';
import type { Spot } from '../world';

/**
 * The yard of the mountain mine: rocks full of ore on a ledge in front of the tunnel, and a place to stand at each.
 * The world plan decides where the ledge is. It has to be flat and clear for YARD.w by YARD.d metres.
 */
export const YARD = { w: 34, d: 22 };

/** Middle of the ledge. STAND-IN until the world plan says. */
export const MINE = { x: 80, y: 22, z: -186 };

export interface Ledge extends Vec3 {
  /** Which way the tunnel looks out. At 0 it faces +z. */
  yaw: number;
  /** The path node that people arrive by, somewhere along the open side. */
  node: number;
}

interface Builder {
  put(model: ModelId, x: number, z: number, more?: Partial<Placement>): void;
  node(x: number, z: number, y: number): number;
  link(a: number, b: number): void;
}

/** Measured from the middle of the ledge, with the tunnel at the back. Some stand against the slope, some out in the open. */
const ROCKS: [x: number, z: number, turn: number][] = [
  [8, -8, 0], [-8, -8, 0], [11.7, -8.4, -0.1], [-11.7, -8.4, 0.1], [15.5, -7.6, -0.15], [-15.5, -7.6, 0.15],
  [9.8, -1, 0], [-9.8, -1, 0], [14.2, -0.4, -0.15], [-14.2, -0.4, 0.15],
];
/** Three people fit at one rock, this far from its middle. */
const REACH = 1.75;
const ROUND = [0, -0.75, 0.75];

/** Puts everything in its place and returns where people can work, the best spots first. */
export function layOutMine(ledge: Ledge, { put, node, link }: Builder): Spot[] {
  const sin = Math.sin(ledge.yaw), cos = Math.cos(ledge.yaw);
  const at = (x: number, z: number) => ({ x: ledge.x + x * cos + z * sin, z: ledge.z - x * sin + z * cos });
  const place = (model: ModelId, x: number, z: number, yaw = 0, more: Partial<Placement> = {}) => {
    const p = at(x, z);
    put(model, p.x, p.z, { y: ledge.y, yaw: ledge.yaw + yaw, ...more });
  };
  const stop = (x: number, z: number) => {
    const p = at(x, z);
    return node(p.x, p.z, ledge.y);
  };

  // The tunnel sits back into the slope, with its cart on the rails in front.
  place('mine_entrance', 0, -7);

  // Up the middle, then along the front of either row of rocks.
  const middle = stop(0, 4);
  link(ledge.node, middle);
  const aisles = [-1, 1].map((side) => {
    const front = stop(side * 6.4, 3.2), back = stop(side * 6.4, -4.2);
    link(middle, front);
    link(front, back);
    return { front, back };
  });

  const spots: Spot[] = [];
  ROCKS.forEach(([x, z, turn], i) => place('ore_rock', x, z, turn, { seed: SEEDS[i % SEEDS.length] }));
  // One at every rock before anybody has to share.
  for (const angle of ROUND) for (const [x, z, turn] of ROCKS) {
    const a = turn + angle;
    const aisle = aisles[x < 0 ? 0 : 1];
    spots.push({ ...at(x + Math.sin(a) * REACH, z + Math.cos(a) * REACH), y: ledge.y, node: z < -4 ? aisle.back : aisle.front, heading: ledge.yaw + a + Math.PI, place: 'mine' });
  }

  for (const side of [-1, 1]) {
    place('street_lamp', side * 5.6, -0.6);
    place('boulder', side * 15, 4.6, side, { scale: 0.7 });
    place('rock', side * 5.7, -4.6, side * 2);
  }
  place('handcart', 7.8, 6.4, 0.9);
  place('handcart', -12.2, 6.2, -0.7);
  for (const [model, x, z, yaw] of [['crate', -7.6, 7.2, 0.3], ['crate', -8.7, 7.5, 0.1], ['barrel', -6.5, 7.5, 0], ['barrel', 12.4, 6.8, 0], ['crate', 13.4, 7.1, 0.5], ['log_pile', 15, 8.4, 0.4], ['sign', 3.4, 7.6, -0.2]] as const) place(model, x, z, yaw);
  return spots;
}

/** One of each kind of ore, in turn. The seed is what picks the kind. */
const SEEDS = [1, 2, 3, 4];
