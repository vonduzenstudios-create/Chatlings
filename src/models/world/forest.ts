import { C, darker, lighter, lit, primary, pulse, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';
import { boughs } from './nature';

/**
 * The forest: trees for felling. Each stands on the origin with a straight, bare trunk up to at least 2 m,
 * so it can be chopped at from close by, tip over about its foot and grow again from small.
 * `v` picks one of a few shapes, and `primary` is the leaf colour.
 */

const leaf = primary();
const TAU = Math.PI * 2;
const around = (a: number, d: number, y: number): V3 => [Math.sin(a) * d, y, Math.cos(a) * d];
/** The part above the reach of an axe leans in the wind. The rest keeps still. */
const crown = (s: Sculpt, fn: () => void, from = 2.2) => s.moving(Motion.sway, [0, from, 0], fn);

/** A cloud of leaves with smaller tufts on it, so that a big crown doesn't look like a balloon. */
function cloud(s: Sculpt, [x, y, z]: V3, [rx, ry, rz]: V3, paint: Paint, seed: number, { tuft = paint, lumps = 0.13 }: { tuft?: Paint; lumps?: number } = {}) {
  s.blob(x, y, z, [rx, ry, rz], paint, { seed, lumps, shade: [0.62, 1.12] });
  if (!s.mid) return;
  const k = rng(seed * 13 + 1);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + k() * 0.6, e = -0.35 + (i / 4) * 1.3, q = 0.32 + k() * 0.15;
    s.blob(x + Math.sin(a) * Math.cos(e) * rx * 0.86, y + Math.sin(e) * ry * 0.86, z + Math.cos(a) * Math.cos(e) * rz * 0.86, [rx * q, ry * q, rz * q], i % 2 ? tuft : paint, { seed: seed + i, detail: 1, shade: [0.78 + e * 0.12, 1.08 + e * 0.12] });
  }
}

/** A cloud that falls off in winter, for the trees that aren't green all year. */
const falling: typeof cloud = (s, at, r, paint, seed, o) => { s.shedding(at, () => cloud(s, at, r, paint, seed, o)); };

/** A branch with twigs at its end, which show in winter. */
function branch(s: Sculpt, from: V3, elbow: V3, to: V3, r: V3, paint: Paint) {
  s.tube([from, elbow, to], r, paint, { seg: 6 });
  if (!s.mid) return;
  const [dx, dy, dz] = [to[0] - elbow[0], to[1] - elbow[1], to[2] - elbow[2]];
  for (const k of [-0.7, 0.1, 0.75]) s.tube([to, [to[0] + (dx * 0.5 + dz * k) * 0.58, to[1] + (dy * 0.7 + 0.5 - Math.abs(k) * 0.35) * 0.66, to[2] + (dz * 0.5 - dx * k) * 0.58]], [r[2], 0.012], paint, { seg: 4 });
  for (const k of [-0.6, 0.6]) s.tube([elbow, [elbow[0] + dx * 0.45 + dz * k, elbow[1] + dy * 0.8 + 0.2, elbow[2] + dz * 0.45 - dx * k]], [r[1] * 0.55, 0.015], paint, { seg: 4 });
}

/** A trunk with a flared foot and roots. */
function trunk(s: Sculpt, h: number, r: number, paint: Paint, { top = 0.45, roots = 5, turn = 0 } = {}) {
  s.lathe(0, 0, 0, [[r * 1.55, -0.1], [r * 1.2, r * 0.5], [r, r * 1.6], [r * 0.92, h * 0.4], [r * top, h]], paint, { seg: 11, smooth: true, shade: [0.72, 1.08] });
  if (s.mid) for (let i = 0; i < roots; i++) {
    const a = (i / roots) * TAU + turn;
    s.tube([around(a, r * 0.8, r * 1.1), around(a + 0.12, r * 1.6, r * 0.28), around(a + 0.05, r * 2.5, -0.08)], [r * 0.34, r * 0.26, r * 0.08], paint, { seg: 6, shade: [0.72, 1] });
  }
}

/** Strips of darker bark, close up. */
function bark(s: Sculpt, r: number, h: number, c: number, seed: number, n = 16) {
  if (!s.fine) return;
  const k = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = k() * TAU, y = 0.35 + k() * (h - 0.9), L = 0.35 + k() * 0.55, d = r * (1.0 - (0.1 * y) / h);
    s.tube([around(a, d * 0.96, y), around(a + 0.06, d * 0.985, y + L * 0.5), around(a, d * 0.95, y + L)], [0.012, 0.03, 0.012], c, { seg: 4 });
  }
}

export function tallPine(s: Sculpt, v: number) {
  const r = rng(v * 41 + 3), c = 0x7d4f35;
  trunk(s, 3.6, 0.32, c, { top: 0.8, turn: v });
  bark(s, 0.31, 3.1, darker(c, 0.3), v + 5);
  crown(s, () => {
    s.cyl(0, 3.5, 0, 0.25, 0.05, 5.4, c, { seg: 7 });
    // A few dead snags below the green.
    if (s.mid) for (let i = 0; i < 4; i++) { const a = r() * TAU, y = 2.5 + i * 0.22; s.tube([around(a, 0.2, y), around(a, 0.75, y + 0.12)], [0.045, 0.012], darker(c, 0.15), { seg: 4 }); }
    // Always in its own shadow, so it needs a bright colour not to look black.
    const under = primary(1.6);
    const tiers = s.lod === 2 ? 4 : 6, pts = s.fine ? 11 : s.mid ? 9 : 6;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, y = 2.75 + t * 5.6, R = 2.05 * (1 - t * 0.78), h = 2.0 - t * 0.5, turn = r() * 3;
      // Boughs under each skirt, for when somebody looks up into it, or into the open end of a felled one.
      if (s.mid && i < 4) for (let b = 0; b < 6; b++) { const a = b * (TAU / 6) + turn; s.tube([around(a, 0.12, y + h * 0.42), around(a, R * 0.72, y + 0.02)], [0.05, 0.018], c, { seg: 4 }); }
      s.at(0, y, 0, () => s.cloth(pts * 2, 3, (u, q) => {
        const tip = Math.round(u * pts * 2) % 2 === 0, k = tip ? 1 : 0.76, rad = R * (1 - q) ** 0.85 * (1 - (1 - k) * (1 - q)), a = u * TAU + turn;
        return [Math.sin(a) * rad, q * h - (tip ? 0.32 : 0) * (1 - q), Math.cos(a) * rad] as V3;
      }, s.mid ? primary(0.78) : leaf, { shade: [0.62, 1.12], back: under }), { rx: (r() - 0.5) * 0.07, rz: (r() - 0.5) * 0.07 });
      s.at(0, y - 0.12, 0, () => boughs(s, r, R * 1.04, h, i % 2 ? leaf : primary(0.88)));
    }
  });
}

export function birch(s: Sculpt, v: number) {
  const r = rng(v * 29 + 7), white = 0xf1ece0, ink = 0x3a3a40;
  const lean = (r() - 0.5) * 0.3;
  trunk(s, 3, 0.2, white, { top: 0.82, roots: 4, turn: v });
  // The dark scars that make it a birch show from the street as well.
  if (s.mid) for (let i = 0; i < (s.fine ? 17 : 8); i++) {
    const a = r() * TAU, y = 0.25 + r() * 2.7, w = 0.22 + r() * 0.4, d = 0.2 - y * 0.012;
    s.tube([around(a - w, d * 0.985, y), around(a, d * 1.02, y + 0.015), around(a + w, d * 0.985, y)], [0.008, 0.026, 0.008], ink, { seg: 4 });
  }
  crown(s, () => {
    s.tube([[0, 2.9, 0], [lean * 0.5, 4.6, 0], [lean, 7, 0]], [0.17, 0.11, 0.03], white, { seg: 7 });
    const n = s.mid ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = i * 2.4 + r(), y = 3.4 + t * 3.9, d = 0.95 * (1 - t) + 0.12, k = 1.08 - t * 0.42;
      if (i < n - 1) branch(s, [lean * t, y - 0.9, 0], around(a, d * 0.5, y - 0.55), around(a, d * 0.95, y - 0.05), [0.07, 0.05, 0.03], i % 2 ? white : ink);
      falling(s, [Math.sin(a) * d + lean * t, y, Math.cos(a) * d], [k * 0.92, k, k * 0.92], leaf, v * 9 + i, { tuft: primary(0.9) });
    }
    // Hanging sprays.
    if (s.mid) for (let i = 0; i < 6; i++) { const [x, y, z] = around(i * 1.05 + v, 1.2, 2.85 + (i % 3) * 0.35); s.shedding([x, y, z], () => s.blob(x, y, z, [0.3, 0.62, 0.3], leaf, { seed: i + v, detail: 1, shade: [0.72, 1.05] })); }
  });
}

export function maple(s: Sculpt, v: number) {
  const r = rng(v * 53 + 2), c = 0x6d4a3a;
  trunk(s, 2.7, 0.33, c, { top: 0.78, turn: v });
  bark(s, 0.33, 2.6, darker(c, 0.3), v + 15);
  crown(s, () => {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r() * 0.4, d = 1.45 + r() * 0.25, y = 4.1 + r() * 0.7, k = 1.25 + r() * 0.2;
      branch(s, [0, 2.4, 0], around(a, d * 0.45, 3.1), around(a, d, y), [0.2, 0.14, 0.06], c);
      falling(s, around(a, d, y), [k, k * 0.82, k], leaf, v * 7 + i, { tuft: i % 2 ? 0xf0953a : 0xd9492f });
    }
    s.tube([[0, 2.5, 0], [0.05, 5, 0], [0.15, 6.7, -0.05]], [0.24, 0.1, 0.02], c, { seg: 7 });
    for (const a of [0.6, 3.7]) branch(s, [0, 4.1, 0], around(a, 0.4, 4.9), around(a, 0.8, 5.7), [0.1, 0.07, 0.035], c);
    falling(s, [0, 5.35, 0], [1.65, 1.35, 1.65], leaf, v + 30, { tuft: 0xf2a83c });
    falling(s, [0.2, 6.55, -0.1], [1.05, 0.85, 1.05], leaf, v + 33, { tuft: 0xf0953a });
  });
  if (s.fine) for (let i = 0; i < 9; i++) { const a = r() * TAU, d = 0.8 + r() * 1.1; s.at(Math.sin(a) * d, 0.02, Math.cos(a) * d, () => star(s, 0.13, i % 2 ? 0xf0913a : 0xd9483b), { ry: r() * 6 }); }
}
/** A flat maple leaf, lying down. */
function star(s: Sculpt, r: number, c: number) {
  const pts = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, d = i % 2 ? r * 0.5 : r; return [Math.sin(a) * d, Math.cos(a) * d] as [number, number]; });
  s.at(0, 0, 0, () => s.slab(0, 0, 0, pts, 0.012, c, { bevel: 0.002 }), { rx: Math.PI / 2 });
}

export function yew(s: Sculpt, v: number) {
  const r = rng(v * 61 + 9), c = 0x7a4a3c;
  // Old and thick: several stems grown together.
  trunk(s, 2.5, 0.52, c, { top: 0.9, roots: 7, turn: v });
  if (s.mid) for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + v; s.tube([around(a, 0.42, 0), around(a + 0.35, 0.4, 1.1), around(a + 0.75, 0.42, 2.3)], [0.24, 0.17, 0.19], i % 2 ? c : lighter(c, 0.12), { seg: 7, smooth: 6, shade: [0.72, 1.08] }); }
  crown(s, () => {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r() * 0.35, d = 2 + r() * 0.35, y = 3.35 + r() * 0.55, k = 1.35 + r() * 0.2;
      if (s.mid) s.tube([around(a, 0.25, 2.1), around(a + 0.1, d * 0.5, 2.85), around(a, d, y)], [0.27, 0.19, 0.07], c, { seg: 6 });
      cloud(s, around(a, d, y), [k, k * 0.62, k], i % 2 ? leaf : primary(0.84), v * 5 + i, { lumps: 0.16, tuft: primary(0.92) });
    }
    cloud(s, [0, 4.7, 0], [2.2, 1.15, 2.2], leaf, v + 50, { tuft: primary(0.88) });
    cloud(s, [-0.3, 5.8, 0.2], [1.3, 0.85, 1.3], primary(0.92), v + 52, { tuft: leaf });
    // Red berries.
    if (s.fine) for (let i = 0; i < 34; i++) { const a = (i % n / n) * TAU + r() * 0.9, d = 2.5 + r() * 0.95; s.ball(...around(a, d, 2.95 + r() * 0.9), 0.07, C.red, { seg: 6 }); }
  });
}

export function moonwood(s: Sculpt, v: number) {
  const r = rng(v * 67 + 4), c = 0xb9c4da, pale = 0xcfe6f2, glow = lit(0x7fb4d0);
  trunk(s, 2.9, 0.27, c, { top: 0.75, roots: 6, turn: v });
  // Veins of light run up the bark.
  if (s.mid) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + v, d = 0.265; s.tube([around(a, d * 1.25, 0.2), around(a + 0.35, d * 1.02, 0.9), around(a + 0.05, d * 0.97, 1.7), around(a + 0.5, d * 0.88, 2.7)], [0.012, 0.026, 0.02, 0.01], pulse(0x8fe3f5), { seg: 5, smooth: 8 }); }
  crown(s, () => {
    // It grows in a slow spiral, with its leaves in flat clouds.
    const at = (t: number): V3 => [Math.sin(t * 5 + v) * 0.42 * t, 2.8 + t * 4.9, Math.cos(t * 5 + v) * 0.42 * t - 0.42 * t * Math.cos(v)];
    s.tube([[0, 2.75, 0], at(0.3), at(0.6), at(1)], [0.2, 0.15, 0.1, 0.03], c, { seg: 7, smooth: 9 });
    const n = s.mid ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const t = 0.14 + (i / n) * 0.86, p = at(t), a = i * 2.5 + v, d = 1.3 * (1.15 - t), k = 1.25 - t * 0.5, q: V3 = [p[0] + Math.sin(a) * d, p[1] + 0.25, p[2] + Math.cos(a) * d];
      if (s.mid) s.tube([p, q], [0.09, 0.03], c, { seg: 5 });
      cloud(s, q, [k, k * 0.5, k], i % 2 ? pale : 0xb7d3ee, v + i, { tuft: glow });
      if (s.fine) for (let j = 0; j < 4; j++) s.ball(q[0] + (r() - 0.5) * k * 1.6, q[1] - k * 0.42 - r() * 0.3, q[2] + (r() - 0.5) * k * 1.6, 0.045, pulse(0xc8f6ff), { seg: 6 });
    }
    cloud(s, [at(1)[0], 7.9, at(1)[2]], [0.75, 0.5, 0.75], pale, v + 9, { tuft: glow });
  });
}

export function forestOak(s: Sculpt, v: number) {
  const r = rng(v * 73 + 6), c = C.bark;
  trunk(s, 3, 0.45, c, { top: 0.85, roots: 6, turn: v });
  bark(s, 0.46, 2.9, darker(c, 0.3), v + 25, 22);
  crown(s, () => {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r() * 0.4, d = 1.9 + r() * 0.35, y = 4.5 + r() * 0.9, k = 1.4 + r() * 0.3;
      branch(s, [0, 2.6, 0], around(a, d * 0.5, 3.5), around(a, d, y), [0.27, 0.18, 0.07], c);
      falling(s, around(a, d, y), [k, k * 0.84, k], i % 2 ? leaf : primary(0.9), v * 3 + i, { tuft: primary(0.95) });
    }
    s.tube([[0, 2.9, 0], [0, 5.4, 0], [0.25, 7.4, 0.1]], [0.36, 0.16, 0.03], c, { seg: 7 });
    for (const a of [0.4, 2.5, 4.6]) branch(s, [0, 4.5, 0], around(a, 0.5, 5.5), around(a, 1.05, 6.6), [0.14, 0.1, 0.045], c);
    falling(s, [0, 5.9, 0], [2.1, 1.6, 2.1], leaf, v + 60, { tuft: primary(0.9) });
    falling(s, [0.3, 7.4, 0.1], [1.35, 1.05, 1.35], leaf, v + 63, { tuft: primary(0.93) });
  });
}

/** The oldest tree of all. There is something of a face in its bark, and it is not impressed. */
export function elder(s: Sculpt) {
  const c = 0x77553f, dark = darker(c, 0.35), r = rng(19);
  s.lathe(0, 0, 0, [[2.05, -0.15], [1.72, 0.5], [1.5, 1.3], [1.36, 3], [1.3, 5], [1.45, 6.6], [1.1, 7.6]], c, { seg: 20, smooth: true, shade: [0.66, 1.08] });
  // Roots reach out low between the people round it.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.18, L = 4.1 + r() * 1.1, w = (r() - 0.5) * 0.35;
    s.tube([around(a, 1.1, 1.9), around(a, 1.62, 0.7), around(a + w * 0.3, 2.35, 0.12), around(a + w, L * 0.8, 0.02), around(a + w * 1.4, L, -0.22)], [0.5, 0.42, 0.24, 0.17, 0.06], i % 2 ? c : lighter(c, 0.07), { seg: 8, smooth: 9, shade: [0.7, 1.05] });
  }
  // Ridges twist up the trunk.
  if (s.mid) for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU, t = 0.5;
    if (Math.cos(a) > 0.86) continue;
    s.tube([around(a, 1.55, 0.7), around(a + t * 0.4, 1.38, 2.5), around(a + t * 0.8, 1.3, 4.6), around(a + t * 1.2, 1.4, 6.6)], [0.16, 0.13, 0.11, 0.16], i % 2 ? darker(c, 0.12) : lighter(c, 0.06), { seg: 6, smooth: 8 });
  }
  // The face looks along +z.
  s.at(0, 0, 0, () => {
    s.both(() => {
      s.at(0.5, 4.45, 1.2, () => {
        s.ball(0, 0, 0, [0.3, 0.2, 0.16], dark, { seg: 12 });
        if (s.mid) { s.ball(0.02, -0.02, 0.1, [0.13, 0.12, 0.1], lit(0xf3d27a), { seg: 10 }); s.ball(-0.01, -0.02, 0.185, [0.05, 0.055, 0.03], C.ink, { seg: 8 }); }
        s.tube([[-0.34, 0.13, 0.1], [0, 0.25, 0.2], [0.4, 0.42, 0]], [0.09, 0.15, 0.08], c, { seg: 7, smooth: 5 });
      });
    });
    s.tube([[0, 4.35, 1.25], [0, 3.85, 1.52], [0, 3.62, 1.42]], [0.14, 0.21, 0.16], lighter(c, 0.08), { seg: 8, smooth: 5 });
    s.tube([[-0.62, 2.98, 1.2], [-0.2, 3.17, 1.36], [0.25, 3.16, 1.36], [0.62, 3.02, 1.2]], [0.05, 0.11, 0.11, 0.05], dark, { seg: 7, smooth: 8 });
    if (s.mid) for (let i = 0; i < 5; i++) s.tube([[-0.5 + i * 0.25, 2.8 - Math.abs(i - 2) * 0.05, 1.3], [-0.4 + i * 0.2, 2.2 - (i % 2) * 0.15, 1.52], [-0.3 + i * 0.15, 1.35 + Math.abs(i - 2) * 0.3, 1.62]], [0.17, 0.16, 0.03], i % 2 ? 0x86a85e : 0x7a9c54, { seg: 6 });
  });
  if (s.mid) {
    // Moss, and mushrooms like steps.
    for (let i = 0; i < 9; i++) { const a = 0.9 + r() * 4.6; s.blob(...around(a, 1.55 + r() * 0.2, 0.7 + r() * 1), [0.42, 0.2, 0.3], 0x86a85e, { seed: i, detail: 1 }); }
    for (let i = 0; i < 6; i++) { const a = 1.7 + i * 0.13; s.at(...around(a, 1.42, 2.4 + i * 0.42), () => s.cyl(0, 0, 0, 0.3 - i * 0.02, 0.24 - i * 0.02, 0.09, i % 2 ? 0xe8a25c : 0xf0c07a, { seg: 10 })); }
  }
  // Great limbs with clouds of leaves. Each cloud leans by itself, or the top would swing by metres.
  const puff = (x: number, y: number, z: number, k: number, seed: number, paint: Paint) => s.moving(Motion.sway, [x, y - 3.5, z], () => cloud(s, [x, y, z], [k, k * 0.74, k], paint, seed, { tuft: primary(0.93) }));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + r() * 0.3, d = 4 + r() * 0.7, y = 10 + r() * 1.7, p = around(a, d, y);
    s.tube([around(a, 0.5, 6.4), around(a, 1.9, 8.2), p], [0.62, 0.42, 0.16], c, { seg: 8, smooth: 6 });
    puff(...p, 2.3 + r() * 0.4, i, i % 2 ? leaf : primary(0.9));
    if (s.mid) puff(...around(a + 0.42, d + 0.7, y - 1.3), 1.3 + r() * 0.3, i + 20, primary(0.95));
  }
  s.tube([[0, 7.2, 0], [0.2, 10.5, 0], [0, 14, 0]], [1.0, 0.6, 0.25], c, { seg: 9, smooth: 5 });
  for (let i = 0; i < 4; i++) puff(...around(i * 1.57 + 0.5, 2.1, 13.6 + (i % 2) * 0.8), 2.5, i + 40, i % 2 ? leaf : primary(0.94));
  puff(0, 12.3, 0, 3.6, 50, leaf);
  puff(0.3, 16.5, 0.2, 2.5, 51, leaf);
}

export function bigStump(s: Sculpt) {
  const c = 0x77553f, wood = lighter(C.woodLight, 0.2), r = rng(8);
  s.lathe(0, 0, 0, [[2.05, -0.15], [1.72, 0.45], [1.56, 0.95], [1.5, 1.1], [0, 1.1]], c, { seg: 20, shade: [0.68, 1.05] });
  s.cyl(0, 1.08, 0, 1.38, 1.38, 0.05, wood, { seg: 20, bevel: 0.01 });
  // Its rings: more than anyone has counted.
  if (s.mid) for (const [k, q] of [[1.12, 0], [0.84, 1], [0.55, 0], [0.28, 1]]) s.cyl(0.05, 1.12 + (1.38 - k) * 0.008, 0.04, k, k, 0.018, q ? wood : C.woodLight, { seg: 20, bevel: 0.002 });
  // Where the last of it tore instead of being cut.
  if (s.mid) for (let i = 0; i < 6; i++) { const a = 2.6 + i * 0.16; s.at(...around(a, 1.34, 1.05), () => s.cyl(0, 0, 0, 0.12, 0.015, 0.3 + r() * 0.35, i % 2 ? wood : C.woodLight, { seg: 5 }), { ry: a, rx: 0.12 }); }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.18, L = 3.3 + r() * 0.8;
    s.tube([around(a, 1.35, 0.8), around(a, 1.75, 0.45), around(a, 2.4, 0.12), around(a + 0.1, L, -0.2)], [0.36, 0.32, 0.22, 0.06], i % 2 ? c : lighter(c, 0.07), { seg: 8, smooth: 7, shade: [0.7, 1.05] });
  }
  if (s.mid) for (let i = 0; i < 5; i++) s.blob(...around(i * 1.3, 1.6, 0.6), [0.4, 0.18, 0.28], 0x86a85e, { seed: i, detail: 1 });
}

/** A felled trunk, lying along x with its thick end at -x. */
export function longLog(s: Sculpt, v: number) {
  const c = [C.bark, 0x7d4f35, 0xf1ece0, 0xb9c4da][v % 4], end = lighter(C.woodLight, 0.2), r = rng(v + 3);
  s.at(0, 0.34, 0, () => {
    s.cyl(0, -2.25, 0, 0.27, 0.35, 4.5, c, { seg: 11, bevel: 0.04 });
    for (const [y, k] of [[-2.265, 0.22], [2.235, 0.29]]) { s.cyl(0, y, 0, k, k, 0.03, end, { seg: 11, bevel: 0.004 }); if (s.fine) s.cyl(0, y - 0.004, 0, k * 0.55, k * 0.55, 0.038, C.woodLight, { seg: 11, bevel: 0.002 }); }
    // Stubs where the branches were.
    if (s.mid) for (let i = 0; i < 5; i++) { const a = -0.9 + r() * 2.6, y = -1.7 + i * 0.8; s.tube([[Math.sin(a) * 0.2, y, Math.cos(a) * 0.2], [Math.sin(a) * 0.47, y - 0.08, Math.cos(a) * 0.47]], [0.075, 0.06], c, { seg: 6, caps: 'flat' }); }
    if (v === 2 && s.mid) for (let i = 0; i < 14; i++) { const a = r() * TAU, y = -2 + i * 0.29; s.tube([around(a - 0.3, 0.3, y), around(a, 0.325, y), around(a + 0.3, 0.3, y)], [0.01, 0.03, 0.01], 0x3a3a40, { seg: 4 }); }
  }, { rz: Math.PI / 2 });
}
