import { BASE, beside, HANGS, HEADING, MAST, MASTS, TOP } from '../../lift/line';
import { between, CROWN, onWay, round, ROWS, STAND_ARC, STANDS, STEPS } from '../crown';
import type { Builder, BuildPlace } from './kit';

/** Turned so that its front looks at the middle of the lake. */
const inwards = (a: number) => a + Math.PI;

/** Everything round the lake in the mountains. It is up there all year, and only the cable car goes to it. */
function buildCrown(b: Builder) {
  const { r } = b, { gate, palace, falls, terrace } = CROWN;
  const put = (model: Parameters<Builder['put']>[0], a: number, d: number, up = 0, more: { yaw?: number; scale?: number; seed?: number } = {}) => {
    const p = round(a, d, up);
    return b.put(model, p.x, p.z, { y: p.y, yaw: inwards(a), ...more });
  };
  put('ice_palace', palace, 87.5, 0.3, { scale: 1.2 });
  put('frozen_falls', falls, 87.5, 0, { scale: 1.12 });
  put('ice_gate', gate, STEPS.top + 2.2, terrace);
  put('ice_steps', gate, STEPS.foot, 0);
  put('ice_terrace', gate, 84.6, terrace + 0.02);
  // The spires: a crown of them, tallest next to the palace and beside the gate.
  const free = (a: number, wide: number) => [[gate, 0.27], [palace, 0.53], [falls, 0.36]].every(([at, room]) => Math.abs(between(at, a)) > room + wide);
  const many = 34;
  for (let i = 0; i < many; i++) {
    const a = gate + ((i + 0.5) / many) * Math.PI * 2;
    if (!free(a, 0)) continue;
    const near = Math.min(...[gate, palace].map((at) => Math.abs(between(at, a)))), tall = near < 0.72;
    put('crown_spire', a + (r() - 0.5) * 0.05, tall ? 87.5 : 86.5 + r() * 4, 0.6, { yaw: inwards(a) + (r() - 0.5) * 0.4, scale: tall ? 0.8 + r() * 0.28 : 0.5 + r() * 0.34, seed: i });
  }
  // Smaller ones where the big ones leave room, and over the edge of the cliff.
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = 80.5 + r() * 14;
    if (free(a, -0.05)) put('ice_shards', a, d, 0.9, { yaw: r() * 6.3, scale: 0.8 + r() * 1.5, seed: i });
  }
  // The stands, with a wall at each end.
  const mid = ROWS.r + (ROWS.rows * ROWS.deep) / 2;
  let seed = 0;
  for (const { from, to } of STANDS) {
    const n = Math.floor((to - from) / STAND_ARC), start = (from + to) / 2 - (n * STAND_ARC) / 2;
    for (let i = 0; i < n; i++) put('ice_stand', start + (i + 0.5) * STAND_ARC, mid, ROWS.y, { seed: seed++ });
    for (const a of [start - 0.007, start + n * STAND_ARC + 0.007]) put('ice_stand_end', a, mid, ROWS.y);
  }
  // Along the avenue from the cable car, and round the edge of the ice.
  for (const out of [78.5, 85, 91.5]) for (const side of [-1, 1]) { const p = onWay(out, side * 7.4, terrace); b.put('ice_lamp', p.x, p.z, { y: p.y }); }
  for (const side of [-1, 1]) {
    const statue = onWay(82, side * 10.6, terrace);
    b.put('ice_statue', statue.x, statue.z, { y: statue.y - 0.1, yaw: gate - side * 1.2, scale: 1.25, seed: side > 0 ? 0 : 2 });
  }
  const hut = onWay(89.5, 11.2, terrace), igloo = onWay(89.5, -11.6, terrace);
  b.put('blanket_hut', hut.x, hut.z, { y: hut.y - 0.1, yaw: gate - Math.PI / 2 });
  b.put('igloo', igloo.x, igloo.z, { y: igloo.y - 0.15, yaw: gate + Math.PI / 2 });
  for (let i = 0; i < 18; i++) { const a = gate + 0.2 + (i / 18) * Math.PI * 2; if (Math.abs(between(gate, a)) > 0.13 && Math.abs(between(palace, a)) > 0.12 && Math.abs(between(falls, a)) > 0.12) put('ice_lamp', a, 66.7, 0.42); }
  for (const [a, d, seed] of [[falls + 0.25, 68.5, 1], [falls - 0.27, 69, 0], [palace + 0.36, 67.8, 2], [palace - 0.37, 68, 1]]) put('snowman', a, d, 0.42, { seed, yaw: inwards(a) + 0.3 });
  for (const [a, seed] of [[palace + 0.24, 1], [palace - 0.24, 1]]) put('ice_statue', a, 68.4, 0.42, { seed });
}

/** The cable car: a station outside the town, two masts, and a station up at the lake. */
export const buildCableCar: BuildPlace = (b, _plot, gate) => {
  b.put('cable_station', BASE.x, BASE.z, { y: BASE.y, yaw: HEADING });
  b.put('cable_station', TOP.x, TOP.z, { y: TOP.y, yaw: HEADING + Math.PI });
  for (const t of MASTS) { const p = beside(t, 0, HANGS); b.put('cable_mast', p.x, p.z, { y: p.y - MAST + 0.02, yaw: HEADING }); }
  // Somewhere to stand and look up at the cabins, on both sides of the way in.
  const side = { x: Math.cos(HEADING), z: -Math.sin(HEADING) }, back = { x: -Math.sin(HEADING), z: -Math.cos(HEADING) };
  const at = (out: number, aside: number) => ({ x: BASE.x + back.x * out + side.x * aside, z: BASE.z + back.z * out + side.z * aside });
  for (let i = 0; i < 8; i++) b.spot({ ...at(8.4 + (i >> 2) * 1.1, (i % 4 - 1.5) * 1.2), node: gate, heading: HEADING });
  for (const k of [-1, 1]) { const p = at(6.2, k * 9.6); b.put('street_lamp', p.x, p.z); const s = at(5.6, k * 7.8); b.put('snowman', s.x, s.z, { yaw: HEADING + Math.PI, seed: k + 1 }); }
  buildCrown(b);
};
