import { accent, C, darker, Glow, metal, primary, secondary, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { bulbs } from './guildHouses';
import { clock, column } from './landmarks';
import { door, hipRoof, lantern, ROOF, window } from './parts';

const GOLD = metal(C.gold, 0.75), DEEP_GOLD = metal(darker(C.gold, 0.25), 0.6);
const WALL: Paint = { ...primary(), glow: Glow.flood }, STONE: Paint = { ...accent(), glow: Glow.flood };
/** How far its front and its back are from the middle, and how high its floors are. */
const FRONT = 4.2, BACK = -6.4, W = 25, BASE = 1, FIRST = 6.4, EAVES = 13;
const DEEP = FRONT - BACK, MID = (FRONT + BACK) / 2;
/** Half the width of the middle part, which stands out a little and carries the tower. */
const HALL = 5.6;

/** A tall slim turret on a corner, with a pointed roof. */
function turret(s: Sculpt, x: number, z: number) {
  s.at(x, 0, z, () => {
    s.cyl(0, 0, 0, 1.5, 1.42, EAVES + 2.6, WALL, { seg: 12, bevel: 0.04 });
    for (const y of [BASE, FIRST, EAVES]) s.cyl(0, y - 0.2, 0, 1.66, 1.66, 0.34, STONE, { seg: 12, bevel: 0.05 });
    if (s.mid) for (const y of [FIRST + 0.16, EAVES + 0.16]) s.cyl(0, y, 0, 1.56, 1.56, 0.1, GOLD, { seg: 12, bevel: 0.02 });
    for (const a of [-0.5, 0.5]) for (const y of [3.4, 9.2]) window(s, Math.sin(a) * 1.42, y, Math.cos(a) * 1.42, 0.62, 1.9, { arch: true }, a);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; if (s.mid) window(s, Math.sin(a) * 1.38, EAVES + 1.5, Math.cos(a) * 1.38, 0.5, 1.1, { arch: true, sill: false }, a); }
    s.cyl(0, EAVES + 2.55, 0, 1.75, 1.75, 0.3, STONE, { seg: 12, bevel: 0.06 });
    const rows = s.mid ? 6 : 1, r = (t: number) => 1.8 * (1 - t) ** 1.15;
    for (let i = 0; i < rows; i++) s.cyl(0, EAVES + 2.84 + (i * 4.4) / rows, 0, r(i / rows) + 0.05, r((i + 1) / rows) + 0.02, 4.4 / rows + 0.01, i % 2 ? secondary(0.88) : ROOF, { seg: 12, bevel: 0.02 });
    s.ball(0, EAVES + 7.3, 0, 0.24, GOLD, { seg: 10 });
    s.cyl(0, EAVES + 7.4, 0, 0.05, 0.02, 1, GOLD, { seg: 6 });
  });
}

/** The belfry: a clock on every side, bells behind open arches, a copper dome, and on top the golden speech bubble that the town answers to. */
function tower(s: Sculpt) {
  const half = 3, top = 23.4;
  s.at(0, 0, -0.9, () => {
    s.box(0, EAVES - 0.5, 0, half * 2, top - EAVES + 0.5, half * 2, WALL, { bevel: 0.05 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * half * 0.95, EAVES, z * half * 0.95, 0.8, top - EAVES, 0.8, STONE, { bevel: 0.05 });
    for (let k = 0; k < 4; k++) s.at(0, 0, 0, () => {
      for (const x of [-1, 1]) window(s, x, 16, half, 0.8, 2.6, { arch: true });
      s.at(0, 20.5, half + 0.02, () => clock(s, 1.75));
      if (s.mid) s.tube([[-2.2, 18.1, half + 0.1], [0, 17.7, half + 0.2], [2.2, 18.1, half + 0.1]], 0.1, GOLD, { seg: 6, smooth: 8 });
    }, { ry: (k * Math.PI) / 2 });
    s.box(0, top, 0, half * 2 + 1.1, 0.5, half * 2 + 1.1, STONE, { bevel: 0.1 });
    if (s.mid) s.box(0, top + 0.46, 0, half * 2 + 0.8, 0.14, half * 2 + 0.8, GOLD, { bevel: 0.03 });
    // The bells.
    s.at(0, top + 0.6, 0, () => {
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        s.box(x * 2.2, 0, z * 2.2, 0.85, 3.4, 0.85, STONE, { bevel: 0.06 });
        s.lathe(x * 2.9, 0, z * 2.9, [[0.26, 0], [0.2, 0.3], [0.34, 0.8], [0.12, 1.15], [0, 1.6]], GOLD, { seg: 9, smooth: true });
      }
      if (s.mid) {
        s.lathe(0, 0.75, 0, [[1.15, 0], [1.02, 0.16], [0.78, 0.95], [0.66, 1.45], [0.3, 1.7], [0, 1.74]], metal(C.brass, 0.7), { seg: 18 });
        s.ball(0, 0.75, 0, 0.22, metal(C.steelDark), { seg: 8 });
        s.box(0, 2.46, 0, 4.2, 0.24, 0.24, C.woodDark, { bevel: 0.03 });
        for (let k = 0; k < 4; k++) s.at(0, 0, 0, () => s.slab(0, 0, 2.2, [[-1.9, 3.4], [1.9, 3.4], [1.9, 2.3], [1.6, 2.75], [1, 3.05], [0, 3.15], [-1, 3.05], [-1.6, 2.75], [-1.9, 2.3]], 0.5, STONE, { bevel: 0.03 }), { ry: (k * Math.PI) / 2 });
      } else s.box(0, 0, 0, 3.6, 3.4, 3.6, C.ink);
      s.box(0, 3.35, 0, 5.9, 0.42, 5.9, STONE, { bevel: 0.1 });
      s.lathe(0, 3.74, 0, [[2.75, 0], [2.72, 0.5], [2.35, 1.5], [1.55, 2.35], [0.95, 2.7], [0.72, 3], [0.78, 3.15], [0.78, 3.25], [0.5, 3.35], [0.5, 4], [0.66, 4.1], [0.4, 4.45], [0.14, 5], [0, 5.02]], ROOF, { seg: 16, smooth: true });
      if (s.mid) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; s.tube(([[2.76, 0.1], [2.72, 0.6], [2.37, 1.55], [1.57, 2.4], [0.96, 2.78]] as V2[]).map(([r, y]): V3 => [Math.sin(a) * r, 3.74 + y, Math.cos(a) * r]), 0.07, GOLD, { seg: 5, smooth: 10 }); }
      s.cyl(0, 8.6, 0, 0.08, 0.05, 1.3, GOLD, { seg: 7 });
      s.moving(Motion.spinY, [0, 0, 0], () => s.at(0, 10.2, 0, () => {
        s.ball(0, 0, 0, [1, 0.66, 0.3], GOLD, { seg: 18, pow: 3.6 });
        s.slab(0.25, -0.52, 0, [[-0.22, 0], [0.2, 0], [0.34, -0.44]], 0.26, GOLD, { bevel: 0.04 });
      }));
      bulbs(s, [[-2.9, 3.4, 2.98], [2.9, 3.4, 2.98]], 0.8, 0.09);
      for (const k of [-1, 1]) bulbs(s, [[k * 2.98, 3.4, 2.9], [k * 2.98, 3.4, -2.9]], 0.8, 0.09);
    });
  });
}

/**
 * The town hall. Broad steps lead up to a hall of columns with a balcony for speeches on top, and the tower can be seen
 * from everywhere in town. Its front is as wide as the gap that the guild houses leave.
 */
export function townHall(s: Sculpt) {
  s.box(0, 0, MID, W + 0.8, BASE, DEEP + 0.8, C.stone, { bevel: 0.08 });
  s.box(0, 0, MID, W, EAVES, DEEP, WALL, { bevel: 0.05 });
  // The middle stands out.
  s.box(0, 0, FRONT - 0.5, HALL * 2, EAVES + 1.4, 1.9, WALL, { bevel: 0.05 });
  const front = FRONT + 0.45;
  for (const [y, out] of [[FIRST, 0.3], [EAVES, 0.5]] as const) {
    s.box(0, y - 0.3, MID, W + out, 0.42, DEEP + out, STONE, { bevel: 0.07 });
    s.box(0, y - 0.3, FRONT - 0.5, HALL * 2 + out, 0.42, 1.9 + out, STONE, { bevel: 0.07 });
    if (s.mid) for (const [x, w, z] of [[-(W / 2 + HALL) / 2, W / 2 - HALL, FRONT], [(W / 2 + HALL) / 2, W / 2 - HALL, FRONT], [0, HALL * 2, front]]) s.box(x, y - 0.42, z + 0.04, w, 0.13, 0.2, GOLD, { bevel: 0.02 });
  }
  // Drawn at two thirds of its size, so that the tiles are large enough for a roof like this.
  s.at(0, EAVES, MID, () => hipRoof(s, (W - 0.4) / 1.6, (DEEP - 0.4) / 1.6, 0, 4.6 / 1.6, 0.46), { s: 1.6 });
  for (const side of [-1, 1]) for (const x of [7.2, 9.9]) s.at(side * x, EAVES + 0.3, FRONT - 1.1, () => {
    s.box(0, 0, 0, 1.5, 1.9, 1.5, STONE, { bevel: 0.05 });
    window(s, 0, 1, 0.75, 0.85, 1.25, { arch: true, sill: false });
    s.cyl(0, 1.85, 0, 1.1, 0.06, 0.95, ROOF, { seg: 4, bevel: 0.03 });
    if (s.mid) s.ball(0, 2.85, 0, 0.13, GOLD, { seg: 8 });
  });

  // The wings: tall arched windows between pilasters, with long banners.
  for (const side of [-1, 1]) {
    for (const x of [7, 9, 11]) {
      window(s, side * x, 3.6, FRONT, 1.05, 3.1, { arch: true, panes: [2, 4] });
      window(s, side * x, 9.6, FRONT, 1.15, 4, { arch: true, panes: [2, 4] });
    }
    for (const x of [6, 8, 10]) {
      s.box(side * x, FIRST, FRONT + 0.06, 0.42, EAVES - FIRST - 0.4, 0.3, STONE, { bevel: 0.04 });
      if (s.mid) s.box(side * x, EAVES - 1.05, FRONT + 0.1, 0.58, 0.4, 0.4, GOLD, { bevel: 0.08 });
    }
    for (const x of [6.6, 9.2]) for (const y of [3.4, 9.4]) window(s, side * x, y, BACK, 1, 2.4, { panes: [2, 3] }, Math.PI);
    for (const z of [-3.6, -0.6]) for (const y of [3.4, 9.4]) window(s, (side * W) / 2, y, z, 1, 2.6, { arch: true, panes: [2, 3] }, (side * Math.PI) / 2);
    turret(s, side * 11.55, FRONT - 0.9);
  }

  // The hall of columns, with the doors behind it.
  s.at(0, BASE, 0, () => {
    door(s, 0, 0, front, { w: 2.2, h: 3.6, double: true, steps: 0, paint: secondary(0.7) });
    for (const x of [-3.4, 3.4]) window(s, x, 2.2, front, 1.3, 3, { arch: true, panes: [2, 3] });
    for (const x of [-5.1, -3.1, -1.5, 1.5, 3.1, 5.1]) column(s, x, 0, FRONT + 2, FIRST - BASE + 0.3, 0.3, STONE);
    if (s.mid) for (const x of [-1.65, 1.65]) lantern(s, x, 3.2, front + 0.25);
  });
  s.box(0, FIRST + 0.5, FRONT + 1.2, HALL * 2 + 0.4, 0.6, 2.6, STONE, { bevel: 0.08 });
  if (s.mid) s.box(0, FIRST + 0.62, FRONT + 2.5, HALL * 2 + 0.2, 0.2, 0.12, GOLD, { bevel: 0.03 });
  const rails = s.fine ? 29 : 15;
  if (s.mid) for (let i = 0; i < rails; i++) s.cyl(-5.4 + (i / (rails - 1)) * 10.8, FIRST + 1.1, FRONT + 2.3, 0.12, 0.08, 0.85, STONE, { seg: 7 });
  s.box(0, FIRST + 1.9, FRONT + 2.3, HALL * 2 + 0.3, 0.18, 0.34, STONE, { bevel: 0.04 });
  for (const k of [-1, 1]) s.box(k * 5.6, FIRST + 1.1, FRONT + 1.3, 0.3, 0.9, 2.2, STONE, { bevel: 0.04 });
  window(s, 0, 9.9, front, 1.9, 4.4, { arch: true, panes: [2, 4], sill: false });
  for (const x of [-3.3, 3.3]) window(s, x, 9.9, front, 1.4, 4, { arch: true, panes: [2, 4], sill: false });
  // The gable over the middle, with the arms of the town.
  s.slab(0, EAVES + 1.3, FRONT - 0.45, [[-HALL - 0.5, 0], [HALL + 0.5, 0], [0, 3.1]], 2.3, STONE, { bevel: 0.1 });
  s.slab(0, EAVES + 1.62, FRONT + 0.72, [[-HALL + 1, 0], [HALL - 1, 0], [0, 2.3]], 0.1, secondary(0.95), { bevel: 0.03 });
  s.at(0, EAVES + 2.45, FRONT + 0.8, () => { s.ball(0, 0, 0, [0.95, 0.62, 0.2], GOLD, { seg: 16, pow: 3.4 }); s.slab(0.2, -0.5, 0, [[-0.2, 0], [0.2, 0], [0.34, -0.36]], 0.2, GOLD, { bevel: 0.03 }); });
  for (const x of [-HALL - 0.2, HALL + 0.2]) s.lathe(x, EAVES + 1.4, FRONT, [[0.3, 0], [0.22, 0.25], [0.45, 0.8], [0.4, 1.05], [0.15, 1.3], [0, 1.9]], GOLD, { seg: 10, smooth: true });
  tower(s);

  if (s.mid) s.moving(Motion.flag, [0, EAVES - 1, FRONT + 0.6], () => {
    for (const x of [-5, -1.75, 1.75, 5]) {
      s.slab(x, 12.4, front + 0.24, [[-0.5, 0], [0.5, 0], [0.5, -3.3], [0, -3.9], [-0.5, -3.3]], 0.05, secondary(1), { bevel: 0.01 });
      s.ball(x, 11.1, front + 0.3, [0.3, 0.2, 0.05], DEEP_GOLD, { seg: 9, pow: 3 });
    }
  });
  // Broad steps down to the square.
  const steps = 6;
  for (let i = 0; i < steps; i++) s.box(0, 0, FRONT + 1.5 + (i * 1.5) / steps / 2, 12.6 + i * 0.5, BASE - (i * BASE) / steps, 2.2 + (i * 1.5) / steps, C.stoneLight, { bevel: 0.03 });
  bulbs(s, [[-W / 2, EAVES + 0.2, FRONT + 0.3], [-HALL, EAVES + 0.2, FRONT + 0.3]], 0.85, 0.09);
  bulbs(s, [[HALL, EAVES + 0.2, FRONT + 0.3], [W / 2, EAVES + 0.2, FRONT + 0.3]], 0.85, 0.09);
  bulbs(s, [[-HALL - 0.5, EAVES + 1.35, FRONT + 0.8], [0, EAVES + 4.5, FRONT + 0.8], [HALL + 0.5, EAVES + 1.35, FRONT + 0.8]], 0.8, 0.09);
  s.grounded(1.6);
}
