import { MODELS } from '../../../models/catalogue';
import type { BuildPlace } from './kit';

/** Where people walk behind the anvils, measured from the hall's middle. */
const AISLE = -0.1;
/** Paths between the anvils in the yard, from the gate. The first one is for customers. Each anvil stands halfway between two of them. */
const COLUMNS = [8.8, 5.7, 2.3, -1.1, -4.5, -7.9, -11.3];
/** The lane along the hall, the two rows of anvils, and the path between those, all measured from the front of the hall. */
const LANE = 3.1, ROWS = [6, 9.8], BETWEEN = 7.8;

/**
 * The forge: an open hall at the back with the best anvils and the shop's counter, and a yard full of anvils in front
 * for when it gets busy. In the yard smiths stand sideways to the street, so that the cameras see both of a pair.
 */
export const buildForge: BuildPlace = (b, plot, gate) => {
  const { r } = b;
  const put = (model: Parameters<typeof b.put>[0], x: number, z: number, yaw = 0) => b.put(model, plot.x + x, plot.z + z, { yaw });
  const node = (x: number, z: number, y?: number) => b.node(plot.x + x, plot.z + z, y);
  const chain = (...nodes: number[]) => { for (let i = 1; i < nodes.length; i++) b.link(nodes[i - 1], nodes[i]); };
  const at = (x: number, z: number) => ({ x: plot.x + x, z: plot.z + z });
  const hall = -plot.d / 2 + 4.4, front = hall + MODELS.forge.d / 2, y = plot.y;
  const { stand, counter } = MODELS.forge.anchors;

  put('forge', 0, hall);
  // A lane runs along the front of the hall, and in at both ends of it.
  const lane = b.track(gate, COLUMNS.map((x) => at(x, front + LANE)), 5.6);
  const aisle = stand.map((s) => node(s.x, hall + AISLE, y + s.y));
  const [west, east] = [-1, 1].map((side) => node(side * (MODELS.forge.w / 2 + 0.7), hall + 0.6));
  chain(lane[5], west, ...aisle, node(5, hall + AISLE, y + stand[0].y), east, lane[0]);
  stand.forEach((s, i) => b.spot({ ...at(s.x, hall + s.z), y: y + s.y, node: aisle[i], heading: 0 }));

  // Each of a pair comes from their own side, so nobody walks through the anvil.
  const first = node(COLUMNS[1], front + BETWEEN);
  const between = [first, ...b.track(first, COLUMNS.slice(2).map((x) => at(x, front + BETWEEN)), 5.6)];
  between.forEach((n, i) => b.link(lane[i + 1], n));
  for (const [row, ahead] of ROWS.entries()) for (let i = 1 + row; i < COLUMNS.length - 1; i++) {
    const x = (COLUMNS[i] + COLUMNS[i + 1]) / 2, z = front + ahead;
    put('forge_post', x, z, Math.PI / 2);
    for (const s of MODELS.forge_post.anchors.stand) b.spot({ ...at(x + s.z, z), node: between[s.z < 0 ? i : i - 1], heading: s.z < 0 ? Math.PI / 2 : -Math.PI / 2 });
  }

  // Customers stand at the counter, and behind one another when it is busy.
  for (let row = 0; row < 2; row++) for (const s of counter) b.extra('forge counter', { ...at(s.x + (row % 2) * 0.5, hall + s.z + row * 1.15), node: lane[0], heading: Math.PI });

  put('log_pile', -plot.w / 2 + 1.6, hall + 1.5, Math.PI / 2);
  for (const [model, x, z] of [['crate', 8.2, hall - 1.4], ['barrel', 8.1, hall - 0.3], ['crate', 9.3, hall - 1.8], ['barrel', 5.6, front + 9.9]] as const) put(model, x, z, r());
  for (const x of [-12.2, 7.4]) put('street_lamp', x, front + 7.6);
  for (let x = -11.8; x < 5; x += 2.05) put('fence', x, plot.d / 2 - 0.4);
};
