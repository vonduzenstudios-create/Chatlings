import { SKY_RAY } from '../catalogue';
import { accent, C, darker, Glow, lighter, lit, mix, primary, pulse, secondary } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';

/** What stands in wild country, and flies there. */

const TAU = Math.PI * 2;

/** Crystals that hum. They have a light of their own in the dark. */
export function crystalSpire(s: Sculpt, v: number) {
  const r = rng(v * 13 + 7), c = [0x6fe0f0, 0xf08ad8, 0xa88bf5][v % 3], n = s.mid ? 7 : 4;
  s.blob(0, -0.1, 0, [1.6, 0.55, 1.5], 0x5d5494, { facet: true, seed: v, detail: 1 });
  for (let i = 0; i < n; i++) {
    const a = i ? (i / (n - 1)) * TAU + r() * 0.5 : 0, out = i ? 0.75 + r() * 0.45 : 0, h = i ? 1.4 + r() * 2.2 : 4.9 + v * 0.4, w = i ? 0.28 + r() * 0.16 : 0.68, tone = i % 3 === 1 ? lighter(c, 0.35) : i % 3 ? mix(c, 0x6a5bd0, 0.35) : c;
    s.at(Math.sin(a) * out, -0.2, Math.cos(a) * out, () => {
      s.cyl(0, 0, 0, w * 0.8, w, h * 0.78, { c: tone, glow: Glow.ice, shine: 0.75 }, { seg: 6, bevel: 0.02 });
      s.cyl(0, h * 0.78, 0, w, 0.02, h * 0.24, { c: lighter(tone, 0.3), glow: Glow.ice, shine: 0.75 }, { seg: 6, bevel: 0 });
    }, { rx: Math.cos(a) * out * 0.38, rz: -Math.sin(a) * out * 0.38 });
  }
  s.grounded(1);
}

/** Half as wide as it is from tip to tip, and how far out a wing starts. */
const TIP = 13, ROOT = 2.7;
/** The top of a wing at rest, from its root (u 0) to its tip and from its front edge (v 0) to its back edge. */
const wing = (u: number, v: number): V3 => {
  const front = 5.4 - 7.9 * u ** 1.6, back = -5.8 + 2.7 * u + 1.1 * Math.sin(u * Math.PI);
  return [ROOT + (TIP - ROOT) * u, 0.12 + 1.75 * (1 - u) ** 0.95 + 0.3 * Math.sin(v * Math.PI) * (1 - u), front + (back - front) * v];
};

/** A sky ray lying on the ground, looking along +z, with benches and a howdah on its back. Its wings beat once it is in the air. */
export function skyRay(s: Sculpt, v: number) {
  const belly = 0xf6ead6, dark = primary(0.72), r = rng(v + 21);
  s.ball(0, 0.95, 0.5, [4.1, 1.12, 7], primary(), { seg: 26, pow: 2.3 });
  s.ball(0, 0.72, 1, [3.9, 0.86, 6.9], belly, { seg: 20, pow: 2.3 });
  s.both(() => {
    s.moving(Motion.soar, [ROOT, 1.2, 0], () => {
      s.cloth(12, 8, wing, primary(), {});
      s.cloth(10, 6, (u, t) => { const [x, y, z] = wing(u, t); return [x, y - 0.1 - 0.75 * Math.sin(t * Math.PI) * (1 - u) ** 1.3, z * 0.99]; }, belly);
      // Rows of spots, larger towards the body, and a bright hem.
      for (let i = 0; i < (s.mid ? 7 : 3); i++) {
        const u = 0.12 + i * 0.12, t = 0.32 + 0.3 * ((i * 7) % 3) / 2, [x, y, z] = wing(u, t);
        s.ball(x, y - 0.02, z, [0.75 - i * 0.07, 0.07, 0.62 - i * 0.05], i % 3 ? secondary() : lit(0xbff6ff, Glow.lamp), { seg: 9 });
      }
      if (s.mid) s.tube(Array.from({ length: 9 }, (_, i) => wing(i / 8, 0.01)), [0.3, 0.28, 0.25, 0.22, 0.19, 0.16, 0.13, 0.1, 0.05], secondary(), { seg: 6 });
    });
    // Two lobes to scoop up the wind, a round cheek, and an eye as large as a cartwheel.
    s.tube([[1.7, 1, 6.7], [2.3, 1.15, 8], [1.9, 1.35, 9], [1.2, 1.6, 8.9]], [0.62, 0.5, 0.36, 0.2], secondary(), { seg: 9, caps: 'round', smooth: 8 });
    s.at(3.05, 1.75, 5.5, () => {
      s.ball(0, -0.05, 0, 0.92, primary(1.08), { seg: 16 });
      s.ball(0.4, 0.1, 0.44, 0.76, C.white, { seg: 20 });
      s.ball(0.66, 0.14, 0.9, [0.4, 0.46, 0.34], C.ink, { seg: 14 });
      if (s.mid) s.ball(0.78, 0.36, 1.17, 0.12, C.white, { seg: 7 });
      // A sleepy lid round the same middle, so that its edge is clean.
      s.ball(0.4, 0.1, 0.44, 0.86, dark, { seg: 20, to: 0.42 });
    });
    if (s.mid) s.ball(2.75, 0.95, 6.35, [0.6, 0.36, 0.3], 0xff9aa8, { seg: 10 });
  });
  // The widest smile in the sky.
  s.tube(Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 8 - 0.5) * 1.5; return [Math.sin(a) * 3, 0.78 + (Math.abs(a) / 0.75) ** 2 * 0.42, 0.62 + 6.86 * Math.cos(a * 0.62)]; }), 0.09, C.ink, { seg: 5, smooth: s.mid ? 14 : 6 });
  // Its tail, with a lantern so that nobody flies into it.
  s.tube([[0, 1.05, -5.6], [0, 1, -8], [0.2, 0.9, -9.6], [0, 1.2, -11]], [0.8, 0.4, 0.24, 0.12], primary(), { seg: 9, smooth: 8 });
  s.ball(0, 1.45, -11.1, 0.34, pulse(0xffd98c), { seg: 10 });
  for (let i = 0; i < (s.mid ? 6 : 0); i++) s.ball((r() - 0.5) * 4.6, 1.4 + r() * 0.2, 4.7 + r() * 1.2, [0.34, 0.5, 0.34], secondary(), { seg: 8 });

  // A rug, boards, and benches in rows.
  s.box(0, 1.5, -0.9, 6, 0.42, 9.8, accent(), { bevel: 0.1 });
  s.box(0, 1.9, -0.9, 5.4, 0.2, 9.2, C.woodLight, { bevel: 0.05 });
  if (s.mid) for (const k of [-1, 1]) for (let i = 0; i < 8; i++) s.ball(k * 3.02, 1.55, -5.3 + i * 1.26, [0.1, 0.24, 0.1], C.gold, { seg: 6 });
  for (const z of new Set(SKY_RAY.seats.map((p) => p.z))) {
    s.box(0, 2.4, z, 4.7, 0.13, 0.55, C.wood, { bevel: 0.04 });
    s.box(0, 2.6, z - 0.34, 4.7, 0.42, 0.09, z > 3 ? C.wood : C.woodLight, { bevel: 0.03 });
    if (s.mid) for (const x of [-2.1, 0, 2.1]) s.box(x, 2.1, z, 0.12, 0.34, 0.4, C.woodDark, { bevel: 0.02 });
  }
  // A rail along the sides, low enough to be seen over.
  for (const k of [-1, 1]) {
    s.tube([[k * 2.6, 2.95, 3.6], [k * 2.6, 2.95, -5.3]], 0.06, C.gold, { seg: 5 });
    for (let i = 0; i < 6; i++) s.box(k * 2.6, 2.05, 3.5 - i * 1.74, 0.1, 0.95, 0.1, C.woodDark, { bevel: 0.02 });
  }
  // The howdah: a little house for whoever is afraid of heights.
  s.at(0, 2.1, -3.7, () => {
    for (const x of [-1.7, 1.7]) for (const z of [-1.2, 1.2]) s.cyl(x, 0, z, 0.1, 0.1, 2.2, C.gold, { seg: 7 });
    s.box(0, 0, -1.2, 3.4, 2, 0.12, accent(0.9), { bevel: 0.04 });
    for (const k of [-1, 1]) { s.box(k * 1.7, 0, 0, 0.12, 2, 2.4, accent(0.9), { bevel: 0.04 }); s.box(k * 1.78, 0.9, 0, 0.08, 0.7, 1.2, lit(C.windowLight), { bevel: 0.03 }); }
    s.box(0, 0, 1.15, 3.4, 2, 0.1, accent(0.8), { bevel: 0.04 });
    s.box(0, 0.1, 1.22, 1.1, 1.7, 0.08, lit(0xe08a3a), { bevel: 0.03 });
    s.lathe(0, 2.05, 0, [[2.55, 0], [2.45, 0.16], [1.5, 0.75], [0.9, 1.5], [0.2, 1.9], [0, 2]], secondary(), { seg: 12, smooth: true, flat: 0.8 });
    s.ball(0, 4.1, 0, 0.2, C.gold, { seg: 8 });
    if (s.mid) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; s.ball(Math.sin(a) * 2.5, 2, Math.cos(a) * 2, 0.13, i % 2 ? pulse(0xffd98c) : C.gold, { seg: 6 }); }
  });
  s.grounded(2);
}

/** A round lamp with a light swimming in it, like something in an orb that wants to come out. It hangs from a crooked stick. */
export function orbLamp(s: Sculpt, v: number) {
  const k = v % 2 ? 1 : -1, c = [0x8fe8ff, 0xffc46b, 0xc79bf0, 0x9df5b4][v % 4];
  s.tube([[0, -0.2, 0], [k * 0.08, 0.9, 0], [-k * 0.05, 1.8, 0], [k * 0.12, 2.5, 0], [k * 0.34, 2.55, 0]], [0.1, 0.085, 0.07, 0.055, 0.04], C.bark, { seg: 6, smooth: 6 });
  s.ball(k * 0.34, 2.18, 0, 0.23, pulse(c), { seg: 12 });
  s.cyl(k * 0.34, 2.36, 0, 0.13, 0.05, 0.12, C.gold, { seg: 7 });
  s.grounded(0.15);
}

/** The arch over the way to the rays: driftwood, lanterns, and a wooden ray that shows where it goes. */
export function rayArch(s: Sculpt) {
  const wood = 0x9c7f63, pale = 0xc4a987;
  for (const k of [-1, 1]) {
    s.tube([[k * 3.5, -0.4, 0], [k * 3.75, 1.6, 0.1], [k * 3.2, 3.6, -0.1], [k * 2.6, 5, 0]], [0.44, 0.36, 0.3, 0.2], wood, { seg: 8, smooth: 8 });
    s.tube([[k * 3.6, 2, 0], [k * 4.3, 3, 0.2], [k * 4.15, 3.9, 0.1]], [0.2, 0.14, 0.05], pale, { seg: 6, smooth: 6 });
    s.blob(k * 3.7, 0, 0.1, [0.95, 0.6, 0.8], 0x8d9a9a, { facet: true, seed: k + 3, detail: 1 });
    s.tube([[k * 2.9, 4.4, 0], [k * 2.9, 3.6, 0]], 0.025, C.ink, { seg: 4 });
    s.ball(k * 2.9, 3.35, 0, 0.3, pulse(0xffc46b), { seg: 10 });
  }
  s.tube([[-4, 4.6, 0], [-1.6, 5.1, 0.1], [1.4, 4.9, -0.1], [4, 5, 0]], [0.18, 0.3, 0.28, 0.16], wood, { seg: 8, smooth: 8 });
  s.at(0, 5.35, 0.25, () => {
    s.slab(0, 0, 0, [[0, 0.9], [0.55, 0.72], [2.1, 0.2], [2.7, -0.35], [1.2, -0.25], [0.35, -0.5], [0, -1.15], [-0.35, -0.5], [-1.2, -0.25], [-2.7, -0.35], [-2.1, 0.2], [-0.55, 0.72]], 0.22, 0x49b6c4, { bevel: 0.05 });
    for (const k of [-1, 1]) { s.ball(k * 0.34, 0.42, 0.14, 0.15, C.white, { seg: 8 }); s.ball(k * 0.36, 0.42, 0.25, 0.07, C.ink, { seg: 6 }); }
  });
  s.grounded(1);
}

/** Where the rangers live: a crooked round hut under a leaf that is far too large for it. Its door looks along +z. */
export function rangerHut(s: Sculpt, v: number) {
  s.lathe(0, -0.3, 0, [[2.75, 0], [2.85, 0.5], [2.6, 2.2], [2.2, 3.3]], primary(), { seg: 16, smooth: true });
  s.lathe(0, -0.3, 0, [[3, 0], [2.95, 0.6], [2.8, 0.75]], C.stone, { seg: 14 });
  s.at(0, 3, 0, () => {
    s.lathe(0, 0, 0, [[3.2, -0.45], [3.15, -0.3], [2.2, 0.7], [1.1, 1.9], [0.45, 2.9]], secondary(), { seg: 14, smooth: true });
    s.tube([[0, 2.6, 0], [0.15, 3.2, 0], [0.6, 3.6, 0.1], [0.95, 3.4, 0.1]], [0.5, 0.3, 0.16, 0.08], secondary(0.85), { seg: 8, smooth: 6, caps: 'round' });
    if (s.mid) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; s.tube([[Math.sin(a) * 3.16, -0.36, Math.cos(a) * 3.16], [Math.sin(a) * 2.24, 0.74, Math.cos(a) * 2.24], [Math.sin(a) * 1.13, 1.94, Math.cos(a) * 1.13]], [0.05, 0.06, 0.05], secondary(1.2), { seg: 4 }); }
  });
  // A round door, a round window on either side, and a paw over the door.
  s.at(0, 0, 2.5, () => {
    s.at(0, 1.05, 0.1, () => { s.cyl(0, 0, 0, 1.08, 1.08, 0.24, C.woodDark, { seg: 16 }); s.cyl(0, 0.1, 0, 0.92, 0.92, 0.24, accent(), { seg: 16 }); }, { rx: Math.PI / 2 });
    s.ball(0.6, 1.05, 0.5, 0.09, C.gold, { seg: 7 });
    s.ball(0, 2.62, 0.18, [0.24, 0.2, 0.12], C.gold, { seg: 9 });
    for (let i = 0; i < 4; i++) s.ball((i - 1.5) * 0.17, 2.88 - Math.abs(i - 1.5) * 0.05, 0.16, 0.085, C.gold, { seg: 7 });
  }, { rx: -0.09 });
  for (const k of [-1, 1]) s.at(Math.sin(k * 1) * 2.6, 1.5, Math.cos(k * 1) * 2.6, () => { s.cyl(0, 0, 0, 0.56, 0.56, 0.16, C.woodDark, { seg: 12 }); s.cyl(0, 0.05, 0, 0.42, 0.42, 0.16, lit(C.windowLight, Glow.window), { seg: 12 }); }, { ry: k * 1, rx: Math.PI / 2 });
  // Orbs on a shelf beside the door, waiting for new friends.
  s.box(1.95, 0.75, 2.35, 1.3, 0.1, 0.5, C.wood, { bevel: 0.03 });
  if (s.mid) for (let i = 0; i < 3; i++) s.ball(1.55 + i * 0.4, 1, 2.38, 0.16, pulse([0x8fe8ff, 0xffc46b, 0xc79bf0][(i + v) % 3]), { seg: 8 });
  s.cyl(-1.3, 4.1, -1, 0.3, 0.36, 1.5, darker(C.stone, 0.1), { seg: 8 });
  s.grounded(2);
}
