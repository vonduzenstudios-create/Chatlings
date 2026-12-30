import { C, darker, lighter, metal, pulse } from '../kit/paint';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';
import { skirtSkin, sleeves, torso, trunk } from './cloth';
import { gem } from './hatKit';
import { B } from './rig';
import { armHoops, buttons, collar, hoodDown, hoop, lapels, onChest, pads, patch, placket, skirt } from './topKit';

/** Rare, Epic and Legendary tops. */
export const FANCY_TOPS = {
  'leather-jacket': (s) => {
    const c = { c: 0x33303a, shine: 0.22 }, zip = metal(C.steel);
    torso(s, C.white, { puff: 0.007 });
    torso(s, c, { puff: 0.015, hem: 0.565 });
    sleeves(s, c, { r: 0.073, cuff: { c: 0x25232b, shine: 0.2 } });
    hoop(s, 0.565, 0.625, { c: 0x25232b, shine: 0.2 }, 0.02);
    if (!s.mid) return;
    // White tee showing in the open neck.
    s.bone(trunk, () => s.cloth(4, 6, (u, v) => { const y = 0.8 + v * 0.2; return onChest((u * 2 - 1) * 0.062 * v, y, 0.013); }, C.white, { centre: [0, 0.8, -0.2] }));
    lapels(s, { c: 0x45424e, shine: 0.25 }, 0.8, 0.08);
    s.bone(trunk, () => s.tube([0.63, 0.7, 0.8].map((y): V3 => onChest(0.004, y, 0.017)), 0.006, zip, { seg: 5 }));
    if (s.fine) s.bone(trunk, () => { s.tube([onChest(0.07, 0.75, 0.021), onChest(0.14, 0.77, 0.021)], 0.005, zip, { seg: 5 }); s.tube([onChest(-0.07, 0.72, 0.021), onChest(-0.14, 0.74, 0.021)], 0.005, zip, { seg: 5 }); });
    s.bone(B.chest, () => s.lathe(0, 0, 0, [[0.112, 1.03], [0.122, 1.05], [0.112, 1.085], [0.09, 1.08]], c, { seg: 16, flat: 0.9, from: 0.7, arc: Math.PI * 2 - 1.4 }));
  },
  raincoat: (s) => {
    const c = { c: 0xf5c52e, shine: 0.3 }, d = { c: 0xd9a51c, shine: 0.3 };
    torso(s, c, { puff: 0.018 });
    skirt(s, 0.36, 0.262, c, { hem: d, puff: 0.014 });
    sleeves(s, c, { r: 0.076, puff: 0.006, cuff: d });
    placket(s, 0.52, 1.0, 0.05, d, 0.021);
    if (s.mid) s.bone(skirtSkin, () => s.cloth(2, 3, (u, v) => { const y = 0.55 - v * 0.18, r = 0.212 + v * 0.045; const x = (u - 0.5) * 0.05; return [x, y, r * 0.8 + 0.02]; }, d));
    buttons(s, [0.6, 0.72, 0.84, 0.95], C.navy, 0, 0.03, 0.017);
    hoodDown(s, c);
    if (s.mid) s.both(() => patch(s, 0.105, 0.64, 0.085, 0.07, d, 0.022));
  },
  'chainmail-shirt': (s) => {
    const mail = metal(0x8d98a5, 0.6), ring = metal(0xb7c1cb, 0.7);
    torso(s, mail, { puff: 0.01 });
    skirt(s, 0.42, 0.225, mail, { puff: 0.006 });
    sleeves(s, mail, { r: 0.069, to: 0.72 });
    // Rows of rings.
    if (s.fine) { for (let i = 0; i < 9; i++) { const y = 0.7 + i * 0.034; if (y < 0.99) hoop(s, y, y + 0.012, ring, 0.0135); } armHoops(s, [0.92, 0.88, 0.84, 0.8, 0.76, 0.73], 0.012, ring, 0.0715); s.bone(skirtSkin, () => { for (const [y, r] of [[0.6, 0.207], [0.56, 0.211], [0.52, 0.216], [0.48, 0.221], [0.44, 0.226]]) s.lathe(0, y, 0, [[r - 0.01, 0], [r + 0.005, 0.002], [r + 0.005, 0.012], [r - 0.01, 0.014]], ring, { seg: 22, flat: 0.8 }); }); }
    s.bone(trunk, () => s.lathe(0, 0.65, 0, [[0.18, 0], [0.212, 0.003], [0.212, 0.04], [0.18, 0.044]], 0x5a3b2a, { seg: 20, flat: 0.8 }));
    if (s.mid) s.bone(trunk, () => s.box(0, 0.645, 0.168, 0.06, 0.052, 0.016, metal(C.gold), { bevel: 0.006 }));
    s.bone(B.chest, () => s.lathe(0, 0, 0, [[0.2, 0.96], [0.196, 1.0], [0.12, 1.06], [0.105, 1.075], [0.09, 1.07]], ring, { seg: 18, flat: 0.8, smooth: true }));
  },
  'pirate-coat': (s) => {
    const c = 0x8e2f3a, gold = metal(C.gold, 0.6);
    torso(s, C.cream);
    torso(s, c, { puff: 0.013 });
    // Frilled shirt front.
    s.bone(trunk, () => s.cloth(4, 8, (u, v) => { const y = 0.66 + v * 0.35; const q = onChest((u * 2 - 1) * 0.05, Math.min(1, y), 0.016); return [q[0], y, q[2] - Math.max(0, y - 1) * 0.6]; }, C.cream, { centre: [0, 0.8, -0.2] }));
    if (s.mid) s.bone(B.chest, () => { for (let i = 0; i < 4; i++) s.ball(0, 1.0 - i * 0.045, 0.148 + Math.min(i, 2) * 0.007, [0.052 - i * 0.006, 0.027, 0.02], i % 2 ? 0xe6dcc4 : C.white, { seg: 10 }); });
    // Open tails.
    s.bone(skirtSkin, () => s.cloth(20, 4, (u, v) => { const a = 0.5 + u * (Math.PI * 2 - 1.0), r = 0.2 + v * 0.065; return [Math.sin(a) * r, 0.67 - v * 0.42, Math.cos(a) * r * 0.82]; }, c, { back: darker(c, 0.35), shade: [0.85, 1] }));
    s.bone(skirtSkin, () => s.both(() => s.tube([[Math.sin(0.5) * 0.2, 0.67, Math.cos(0.5) * 0.165], [Math.sin(0.5) * 0.266, 0.25, Math.cos(0.5) * 0.22]], 0.01, gold, { seg: 5 })));
    sleeves(s, c, { r: 0.071 });
    armHoops(s, [0.612], 0.075, darker(c, 0.3), 0.087); armHoops(s, [0.68], 0.012, gold, 0.09);
    s.bone(trunk, () => { s.lathe(0, 0.645, 0, [[0.176, 0], [0.2, 0.004], [0.2, 0.052], [0.176, 0.056]], 0x3a2a24, { seg: 20, flat: 0.78 }); if (s.mid) s.box(0, 0.64, 0.156, 0.075, 0.066, 0.016, gold, { bevel: 0.008 }); });
    for (const x of [-0.075, 0.075]) buttons(s, [0.75, 0.83, 0.91], gold, x, 0.004, 0.014);
    collar(s, c, 0.112, 0.05);
  },
  'knights-plate': (s) => {
    const steel = metal(0xa9b4c2, 0.85), dark = metal(0x6f7d8f, 0.7), gold = metal(C.gold, 0.75);
    torso(s, dark, { puff: 0.004 });
    sleeves(s, dark, { r: 0.062 });
    s.bone(trunk, () => {
      s.lathe(0, 0, 0, [[0.176, 0.69], [0.194, 0.7], [0.212, 0.84], [0.218, 0.94], [0.19, 1.015], [0.115, 1.05], [0.1, 1.045]], steel, { seg: 20, flat: 0.8, smooth: true });
      if (s.mid) s.cloth(2, 6, (u, v) => { const y = 0.7 + v * 0.32, z = [0.155, 0.167, 0.176, 0.182, 0.184, 0.176, 0.15][Math.round(v * 6)] ?? 0.17; return [(u - 0.5) * 0.02, y, z + 0.004]; }, gold);
    });
    // Skirt of overlapping plates.
    s.bone(skirtSkin, () => { for (const [y, r] of [[0.52, 0.226], [0.585, 0.214], [0.645, 0.202]] as const) s.lathe(0, y, 0, [[r - 0.02, -0.003], [r + 0.006, 0], [r - 0.006, 0.066], [r - 0.026, 0.07]], y === 0.585 ? lighter(0x8b98a8, 0.05) : steel, { seg: 20, flat: 0.8 }); });
    pads(s, steel, [0.106, 0.085, 0.104], gold);
    armHoops(s, [0.745], 0.055, steel, 0.079); armHoops(s, [0.615], 0.1, steel, 0.078); armHoops(s, [0.7], 0.012, gold, 0.081);
    s.bone(B.chest, () => s.lathe(0, 0, 0, [[0.115, 1.03], [0.13, 1.045], [0.122, 1.088], [0.105, 1.09]], gold, { seg: 18, flat: 0.9 }));
    if (s.mid) s.bone(trunk, () => s.at(0.085, 0.92, 0.166, () => { s.slab(0, 0, 0, [[-0.03, 0.032], [0.03, 0.032], [0.028, -0.01], [0, -0.042], [-0.028, -0.01]], 0.014, C.red, { bevel: 0.004 }); s.box(0, -0.028, 0.008, 0.01, 0.055, 0.006, gold, { bevel: 0.002 }); s.box(0, 0.002, 0.008, 0.045, 0.01, 0.006, gold, { bevel: 0.002 }); }, { ry: 0.4 }));
  },
  'royal-robe': (s) => {
    const c = 0x9c2742, fur = 0xf7f3e8, gold = metal(C.gold, 0.7);
    torso(s, 0xf0dfae);
    torso(s, c, { puff: 0.014 });
    sleeves(s, c, { r: 0.074, puff: 0.01 });
    armHoops(s, [0.612], 0.055, fur, 0.093);
    skirt(s, 0.12, 0.31, c, { puff: 0.012 });
    s.bone(skirtSkin, () => {
      s.lathe(0, 0, 0, [[0.285, 0.095], [0.325, 0.105], [0.33, 0.14], [0.316, 0.175], [0.28, 0.18]], fur, { seg: 24, flat: 0.8, smooth: true });
      if (s.fine) for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; s.ball(Math.sin(a) * 0.326, 0.14 + (i % 2) * 0.014, Math.cos(a) * 0.326 * 0.8, [0.01, 0.017, 0.01], C.ink, { seg: 5 }); }
      if (s.mid) s.cloth(2, 5, (u, v) => { const r = 0.206 + v * 0.1; return [(u - 0.5) * (0.05 + v * 0.035), 0.6 - v * 0.42, r * 0.8 + 0.012]; }, gold);
    });
    placket(s, 0.52, 1.0, 0.05, gold, 0.018);
    // Fur mantle on the shoulders.
    s.bone(B.chest, () => {
      s.lathe(0, 0, 0, [[0.235, 0.9], [0.268, 0.925], [0.25, 0.985], [0.17, 1.05], [0.115, 1.075], [0.1, 1.06]], fur, { seg: 22, flat: 0.84, smooth: true });
      if (s.fine) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, k = i % 2; s.ball(Math.sin(a) * (0.264 - k * 0.05), 0.945 + k * 0.062, Math.cos(a) * (0.264 - k * 0.05) * 0.84, [0.011, 0.018, 0.011], C.ink, { seg: 5 }); }
      if (s.mid) { s.ball(0, 0.965, 0.217, [0.034, 0.034, 0.014], gold, { seg: 12 }); gem(s, 0, 0.965, 0.23, 0.02, pulse(0x4aa8ff)); }
    });
    s.bone(trunk, () => s.lathe(0, 0.64, 0, [[0.18, 0], [0.213, 0.004], [0.213, 0.036], [0.18, 0.04]], gold, { seg: 20, flat: 0.78 }));
  },
  'storm-coat': (s) => {
    const c = 0x2b3350, cloud = 0x4b587f, bolt = pulse(0x86d6ff);
    torso(s, c, { puff: 0.015 });
    sleeves(s, c, { r: 0.073 });
    // Tails that stream like weather.
    s.moving(Motion.flag, [0, 0.5, 0], () => s.bone(skirtSkin, () => {
      s.cloth(24, 5, (u, v) => { const a = u * Math.PI * 2, r = 0.2 + v * 0.085 + Math.sin(a * 5) * 0.014 * v; return [Math.sin(a) * r, 0.68 - v * (0.44 + 0.03 * Math.sin(a * 4 + 1)), Math.cos(a) * r * 0.82]; }, c, { closed: true, back: darker(c, 0.3), shade: [1.5, 1] });
    }));
    // Cloud collar and cuffs.
    s.bone(B.chest, () => { const n = s.fine ? 13 : 7; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; s.ball(Math.sin(a) * 0.15, 1.035 + (i % 2) * 0.014, Math.cos(a) * 0.125, [0.058, 0.046, 0.052], i % 2 ? cloud : lighter(cloud, 0.18), { seg: 9 }); } });
    for (const [b, x] of [[B.foreL, 1], [B.foreR, -1]] as const) s.bone(b, () => { const n = s.fine ? 7 : 4; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; s.ball(x * 0.244 + Math.sin(a) * 0.05, 0.632, Math.cos(a) * 0.05, [0.036, 0.03, 0.036], i % 2 ? cloud : lighter(cloud, 0.18), { seg: 7 }); } });
    if (s.mid) s.bone(trunk, () => {
      const pts = [[0.02, 0.17], [-0.052, 0.005], [-0.006, 0.005], [-0.036, -0.145], [0.058, 0.045], [0.012, 0.045], [0.06, 0.17]] as const;
      s.slab(0, 0.8, 0.152, pts, 0.026, bolt, { bevel: 0.005 });
      s.slab(0, 0.8, -0.152, pts, 0.026, bolt, { bevel: 0.005 });
    });
    if (s.mid) for (const [b, x] of [[B.armL, 1], [B.armR, -1]] as const) s.bone(b, () => s.tube([[x * 0.285, 0.97, 0], [x * 0.3, 0.92, 0.02], [x * 0.288, 0.89, -0.015], [x * 0.302, 0.83, 0.01]], 0.009, bolt, { seg: 5 }));
    s.bone(trunk, () => s.lathe(0, 0.652, 0, [[0.18, 0], [0.216, 0.004], [0.216, 0.028], [0.18, 0.032]], bolt, { seg: 24, flat: 0.82 }));
  },
  'dragon-scale-mail': (s) => {
    const c = 0x2c6e58, light = 0x5fc08c, gold = metal(C.gold, 0.7), fire = pulse(0xff8a3c);
    torso(s, { c, shine: 0.3 }, { puff: 0.008 });
    sleeves(s, { c: darker(c, 0.25), shine: 0.2 }, { r: 0.064 });
    skirt(s, 0.4, 0.23, { c: darker(c, 0.2), shine: 0.3 }, { puff: 0.004 });
    // Rows of overlapping scales, lighter towards the top.
    if (s.mid) {
      const rows = s.fine ? 7 : 4;
      for (let j = 0; j < rows; j++) {
        const y = 0.6 + (j / (rows - 1)) * 0.36, n = s.fine ? 16 : 10, z = onChest(0, y)[2] + 0.012, col = { c: [darker(light, 0.45), darker(light, 0.28), darker(light, 0.12)][Math.min(2, Math.floor((j / rows) * 3))], shine: 0.4 };
        s.bone(trunk, () => { for (let i = 0; i < n; i++) { const a = ((i + (j % 2) / 2) / n) * Math.PI * 2; s.at(Math.sin(a) * (z / 0.74), y, Math.cos(a) * z, () => s.ball(0, 0, 0, [0.041, 0.04, 0.013], col, { seg: 8 }), { ry: a, rx: 0.32 }); } });
      }
      s.bone(skirtSkin, () => { const n = s.fine ? 14 : 9; for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const a = ((i + (j % 2) / 2) / n) * Math.PI * 2, r = 0.226 - j * 0.008; s.at(Math.sin(a) * r, 0.43 + j * 0.062, Math.cos(a) * r * 0.8, () => s.ball(0, 0, 0, [0.05, 0.05, 0.014], { c: darker(light, 0.5 - j * 0.03), shine: 0.4 }, { seg: 8 }), { ry: a, rx: 0.25 }); } });
    }
    s.bone(trunk, () => s.lathe(0, 0.655, 0, [[0.18, 0], [0.216, 0.004], [0.216, 0.034], [0.18, 0.038]], gold, { seg: 20, flat: 0.8 }));
    pads(s, { c: darker(light, 0.2), shine: 0.4 }, [0.1, 0.08, 0.1], gold);
    for (const [b, x] of [[B.armL, 1], [B.armR, -1]] as const) s.bone(b, () => { for (let i = 0; i < (s.mid ? 3 : 1); i++) s.at(x * (0.225 + i * 0.03), 1.045 - i * 0.02, 0, () => s.cyl(0, 0, 0, 0.026, 0.002, 0.11 - i * 0.015, C.cream, { seg: 8 }), { rz: -x * (0.35 + i * 0.4) }); });
    armHoops(s, [0.612], 0.07, gold, 0.076);
    s.bone(trunk, () => { s.ball(0, 0.88, 0.166, [0.047, 0.047, 0.018], gold, { seg: 14 }); s.ball(0, 0.88, 0.178, [0.034, 0.034, 0.018], fire, { seg: 12 }); });
    s.bone(B.chest, () => s.lathe(0, 0, 0, [[0.115, 1.03], [0.135, 1.05], [0.125, 1.1], [0.1, 1.095]], gold, { seg: 16, flat: 0.9 }));
  },
} satisfies Record<string, (s: Sculpt) => void>;
