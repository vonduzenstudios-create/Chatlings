import { ISLE, isleHeight } from '../isle';
import { BRIDGE, GUEST_HOUSE, SITES } from '../sites';
import { beside, LIBRARY } from '../square';
import type { Builder, BuildPlace } from './kit';

/** Where people stand to build. What rises there is in sites.ts, because it isn't there from the start. */

/** How far from a wall somebody with a hammer stands, and how much room they need along it. */
const REACH = 0.95, ELBOW = 1.25;

/** People side by side along a wall, facing it. `yaw` is the way the wall looks, and `out` how far they are from its middle. */
function row(b: Builder, node: number, x: number, z: number, yaw: number, out: number, count: number, leaveOut = (_along: number) => false) {
  for (let i = 0; i < count; i++) {
    const along = (i - (count - 1) / 2) * ELBOW;
    if (leaveOut(along)) continue;
    b.spot({ x: x + Math.sin(yaw) * out + Math.cos(yaw) * along, z: z + Math.cos(yaw) * out - Math.sin(yaw) * along, node, heading: yaw + Math.PI });
  }
}

/** Two at each trestle, on the side that leaves the way to the wall open. */
function trestles(b: Builder, node: number, site: keyof typeof SITES, side: number) {
  for (const t of SITES[site].yard) if (t.model === 'trestle') for (const k of [-0.42, 0.42]) {
    const yaw = t.yaw + (side > 0 ? 0 : Math.PI);
    b.spot({ x: t.x + Math.sin(yaw) * 0.62 + Math.cos(yaw) * k, z: t.z + Math.cos(yaw) * 0.62 - Math.sin(yaw) * k, node, heading: yaw + Math.PI });
  }
}

export const buildGuestHouse: BuildPlace = (b, _plot, gate) => {
  const { x, z } = GUEST_HOUSE;
  row(b, gate, x, z, Math.PI, 3.4 + REACH, 10);
  trestles(b, gate, 'guesthouse', -1);
  // Round the corners, by way of a point from where the side is in view.
  for (const side of [-1, 1]) {
    const front = b.node(x + side * 8.8, 20.2), corner = b.node(x + side * 9, 23.9);
    b.link(gate, front);
    b.link(front, corner);
    row(b, corner, x, z + 0.3, (side * Math.PI) / 2, 6.65 + REACH, 4);
  }
};

export const buildLibrary: BuildPlace = (b, _plot, gate) => {
  const { x, z, yaw } = LIBRARY;
  row(b, gate, x, z, yaw, 2.7 + REACH, 8);
  for (const side of [-1, 1]) {
    const at = beside(LIBRARY, side * 6.6, 3.3), corner = b.node(at.x, at.z);
    b.link(gate, corner);
    row(b, corner, x, z, yaw + (side * Math.PI) / 2, 5.4 + REACH, 3);
  }
};

export const buildWatchtower: BuildPlace = (b, _plot, gate) => {
  const { x, z } = SITES.watchtower;
  row(b, gate, x, z, Math.PI, 2 + REACH, 3);
  const corner = b.node(88.2, 22.4), south = b.node(88.4, 25.2);
  b.link(gate, corner);
  b.link(corner, south);
  row(b, corner, x, z, -Math.PI / 2, 2 + REACH, 3);
  row(b, south, x, z, 0, 2 + REACH, 3);
};

export const buildSkyTower: BuildPlace = (b, plot, gate) => {
  const at = (i: number) => ({ x: plot.x + Math.sin((i * Math.PI) / 2 + Math.PI / 4) * 10.6, z: plot.z + Math.cos((i * Math.PI) / 2 + Math.PI / 4) * 10.6 });
  // A path all the way round, with a corner between every two sides.
  const corners = [0, 1, 2, 3].map((i) => b.node(at(i).x, at(i).z));
  corners.forEach((n, i) => b.link(n, corners[(i + 1) % 4]));
  b.link(gate, corners[0]);
  b.link(gate, corners[1]);
  for (const [out, count] of [[5 + REACH, 7], [6.9, 6]] as const) for (const i of [1, 0, 2, 3]) row(b, corners[i], plot.x, plot.z, (i * Math.PI) / 2, out, count);
  trestles(b, corners[1], 'skytower', 1);
};

/** Along both sides of the ramp, and at the planks beside it. */
export const buildBridge: BuildPlace = (b, _plot, gate) => {
  for (const [out, first] of [[2.2, 47.9], [3.2, 48.4]]) for (let i = 0; i < 3; i++) for (const side of [-1, 1])
    b.spot({ x: BRIDGE.x + side * out, z: first + i * 1.1, node: gate, heading: (-side * Math.PI) / 2 });
  trestles(b, gate, 'footbridge', -1);
};

/** Fishing spots all round the island, and something to look at in the middle. The way over the bridge is laid in world.ts. */
export const buildIsland: BuildPlace = (b, plot, gate) => {
  const { x, z } = plot;
  const AROUND = 12, WALK = Math.hypot(plot.gate.x - x, plot.gate.z - z);
  const at = (a: number, d: number) => ({ x: x + Math.sin(a) * d, z: z + Math.cos(a) * d });
  // The path goes round where the grass ends. The first node of it is the gate, in the north.
  const ring = [gate, ...Array.from({ length: AROUND - 1 }, (_, i) => {
    const p = at(Math.PI + ((i + 1) / AROUND) * Math.PI * 2, WALK);
    return b.node(p.x, p.z, isleHeight(WALK));
  })];
  ring.forEach((n, i) => b.link(n, ring[(i + 1) % AROUND]));
  // One row at the water's edge, and another that casts between them from further out.
  for (const [d, count, turn] of [[ISLE.r, 54, 0], [ISLE.r + 1.6, 54, 0.5]]) for (let i = 0; i < count; i++) {
    const a = ((i + turn) / count) * Math.PI * 2;
    // The bridge is there.
    if (Math.abs(a - Math.PI) * d < 3.6) continue;
    const k = Math.round(((a - Math.PI) / (Math.PI * 2)) * AROUND);
    b.spot({ ...at(a, d), y: isleHeight(d), node: ring[(k + AROUND) % AROUND], heading: a });
  }
  b.put('ruin', x + 0.5, z + 0.5, { y: ISLE.top - 0.1, yaw: 0.5 });
  for (const [a, d, scale] of [[0.5, 6.8, 1.1], [1.9, 6.4, 0.95], [2.5, 7, 1.15], [4.1, 6.6, 1], [5.3, 6.9, 1.2]]) b.put('tree_palm', at(a, d).x, at(a, d).z, { y: isleHeight(d) - 0.05, yaw: a * 5, scale });
  for (const [a, d] of [[1.2, 7], [3.6, 7.1], [4.7, 6.2]]) b.put('rock', at(a, d).x, at(a, d).z, { y: isleHeight(d) - 0.05, yaw: a * 3 });
  for (const [a, d] of [[0.1, 10.4], [2.2, 10.6], [3.9, 10.2], [5.8, 10.5]]) b.put('shell', at(a, d).x, at(a, d).z, { y: isleHeight(d), yaw: a * 7, scale: 0.7 });
};
