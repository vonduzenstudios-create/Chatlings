import type { ModelId } from '../../../models/catalogue';
import { rng } from '../../../models/kit/rng';
import type { Placement } from '../../../shared';
import { BAYS, BENCHES, BOWL, byHill, HILL, hillAt, SPANS, STAND_BAY, steepness, TRAP_AT } from '../cheeseHill';
import { LINES } from '../../lift/line';
import { groundHeight } from '../land';
import { buildLine } from './cableCar';
import type { BuildPlace } from './kit';
import { makeRng } from '../rng';

/** Everything that stands on Cheese Mountain, all year round. The shape of the mountain itself, and all its measurements, are in cheeseHill.ts. */

/** Which look a tower gets. The seed picks it, so these are seeds that lead to each of the four. */
const TOWERS = { red: 0, tall: 1, blue: 2, highest: 3 } as const;

/** The lower station of the cable car to the castle. */
export const buildCheeseLift: BuildPlace = (b, _plot, gate) => {
  const line = LINES.cheese;
  buildLine(b, 'cheese', gate);
  for (const k of [-1, 1]) {
    const lamp = line.beside(-6.4, k * 9.4), hay = line.beside(-4.8, k * 9);
    b.put('cheese_lamp', lamp.x, lamp.z, { yaw: line.heading + Math.PI });
    b.put('barrel', hay.x, hay.z);
  }
};

export function buildCheeseMountain(placements: Placement[]) {
  const luck = makeRng(4711);
  const put = (model: ModelId, p: { x: number; y: number; z: number }, yaw: number, more: Partial<Placement> = {}) =>
    placements.push({ model, x: p.x, y: p.y, z: p.z, yaw, scale: 1, seed: Math.floor(luck() * 1e6), ...more });
  /** `turn` is away from facing down the hill, to the left. */
  const onRun = (model: ModelId, s: number, u: number, turn = 0, more: Partial<Placement> = {}) => { const p = byHill(s, u); put(model, p, p.heading + turn, more); };
  const level = (s: number, u: number) => { const p = byHill(s, u); return { ...p, y: groundHeight(p.x, p.z) }; };

  // The castle.
  onRun('cheese_gate', -1.5, 0, 0, { y: 72 });
  for (const side of [-1, 1]) {
    for (const s of [-10, -18, -26]) onRun('cheese_wall', s, side * 16.9, side * Math.PI / 2, { y: 73 });
    // On the south side it is open, for whoever comes from the cable car.
    if (side > 0) onRun('cheese_wall', -33, side * 11.6, 0, { y: 72 });
  }
  const tower = (look: keyof typeof TOWERS, s: number, u: number, y: number, scale = 1) => onRun('cheese_tower', s, u, luck() * 6, { y, scale, seed: seedOf(TOWERS[look]) });
  onRun('cheese_keep', -45, 0, 0, { y: 71.8 });
  tower('tall', -33, -18.5, 72);
  tower('red', -33, 18.5, 72);
  tower('highest', -57, -14, 72);
  tower('blue', -58, 13, 72, 1.1);
  // Two more down on the cliff, for those who look up from the town.
  tower('blue', -19, -27, 61, 0.9);
  tower('red', -65, -26, 57, 0.95);

  // Over the run, and beside it.
  for (const { s } of SPANS) onRun('cheese_span', s, 0);
  for (const s of BENCHES.at) onRun('cheese_benches', s, BENCHES.u, Math.PI / 2);
  onRun('cheese_mouse', 75, 28.4, Math.PI / 2, { y: byHill(75, 15).y + 5.4 });
  for (const side of [-1, 1]) for (let s = 8, i = 0; s < HILL.finish - 6; s += 7, i++) {
    if (SPANS.some((o) => Math.abs(o.s - s) < 4) || (side > 0 && s > 60 && s < 90 && i % 2)) continue;
    onRun(i % 2 ? 'banner' : 'cheese_lamp', s, side * (HILL.half + 1), i % 2 ? Math.PI : side > 0 ? 0 : Math.PI);
  }

  // The finish, and the bowl round it.
  onRun('cheese_arch', HILL.finish + 0.4, 0, Math.PI);
  for (const side of [-1, 1]) {
    for (let i = 0; i < BAYS; i++) {
      const a = BOWL.heading + side * (BOWL.from + (i + 0.5) * STAND_BAY);
      put('cheese_stand', { x: BOWL.x + Math.sin(a) * BOWL.inner, y: BOWL.y, z: BOWL.z + Math.cos(a) * BOWL.inner }, a + Math.PI);
    }
    for (const u of [HILL.half - 0.4, HILL.half - 3]) onRun('hay', HILL.end - 7, side * u, side * u);
    onRun('barrel', HILL.finish + 2.5, side * 11.6);
    onRun('table', HILL.finish + 5.5, side * 13.6);
  }
  // Something soft for the cheese.
  for (let i = -4; i <= 4; i++) onRun('hay', HILL.finish + 23 + Math.abs(i) * -0.35, i * 1.3, i);
  for (let i = -3; i <= 3; i++) onRun('hay', HILL.finish + 23.5, i * 1.3 + 0.2, i * 2, { y: byHill(HILL.finish + 23.5, 0).y + 1.12 });
  put('mousetrap', TRAP_AT, TRAP_AT.heading + Math.PI);

  // Flowers and tufts to rush past, and thick beds of flowers on the terraces below the run.
  for (let i = 0; i < 170; i++) {
    const s = luck() * (HILL.end - 4), u = (luck() * 2 - 1) * HILL.half;
    onRun(luck() < 0.45 ? 'flowers' : 'grass_tuft', s, u, 0, { scale: 0.7 + luck() * 0.6, tilt: Math.atan(steepness(s)) });
  }
  for (let i = 0; i < 900; i++) {
    const p = level(4 + luck() * 160, -17 - luck() * 16), over = byHill(hillAt(p.x, p.z)?.s ?? 0, -16);
    const steep = Math.hypot(groundHeight(p.x + 0.8, p.z) - groundHeight(p.x - 0.8, p.z), groundHeight(p.x, p.z + 0.8) - groundHeight(p.x, p.z - 0.8)) / 1.6;
    if (steep > 0.62 || over.y - p.y > 26) continue;
    put(luck() < 0.8 ? 'flowers' : 'bush', p, luck() * 6, { scale: 1.2 + luck() * 1.1 });
  }
  // Pines on the crags, and round the bowl.
  for (let i = 0; i < 260; i++) {
    const s = 10 + luck() * 215, u = (luck() < 0.75 ? 1 : -1) * (24 + luck() * 34), p = level(s, u);
    const steep = Math.abs(groundHeight(p.x + 1, p.z) - groundHeight(p.x - 1, p.z)) + Math.abs(groundHeight(p.x, p.z + 1) - groundHeight(p.x, p.z - 1));
    if (steep > 1 || p.z > BOWL.z + 20 || Math.hypot(p.x - BOWL.x, p.z - BOWL.z) < BOWL.outer + 4 || Math.hypot(p.x - TRAP_AT.x, p.z - TRAP_AT.z) < 26 || inMilk(s, u)) continue;
    put('tree_pine', { ...p, y: p.y - 0.05 }, luck() * 6, { scale: 0.9 + luck() * 0.9 });
  }
}

const inMilk = (s: number, u: number) => s > 116 && s < 172 && u < 60;

/** The first seed whose thing comes out as this variant of four. */
function seedOf(variant: number): number {
  for (let seed = 0; ; seed++) if (Math.floor(rng(seed)() * 4) === variant) return seed;
}
