import { C, primary } from '../kit/paint';
import type { Sculpt } from '../kit/sculpt';
import { skirtSkin, trunk } from './cloth';
import { toque } from './hats';
import { B } from './rig';
import { hoop, onChest } from './topKit';

/** What a cook wears in the cook-off, over their plain shirt: a tall hat in the colour of the team, which is what shows from above, and a white apron. */
export const CREW = {
  hat: (s: Sculpt) => s.bone(B.head, () => toque(s, C.white, primary())),
  apron: (s: Sculpt) => {
    const c = 0xf4f0e6, seam = primary(0.9);
    s.bone(trunk, () => s.cloth(8, 6, (u, v) => onChest((u * 2 - 1) * (0.14 - v * 0.05), 0.62 + v * 0.35, 0.03), c, { centre: [0, 0.8, -0.2] }));
    s.bone(skirtSkin, () => s.cloth(12, 4, (u, v) => { const a = (u * 2 - 1) * 1.35, r = 0.202 + v * 0.032; return [Math.sin(a) * r, 0.68 - v * 0.38, Math.cos(a) * r * 0.8 + 0.006]; }, c));
    hoop(s, 0.65, 0.692, seam, 0.024);
    if (!s.mid) return;
    s.bone(B.chest, () => s.both(() => s.tube([[0.085, 0.965, 0.15], [0.1, 1.047, 0.077], [0.075, 1.072, -0.05]], 0.012, seam, { seg: 5, smooth: 7 })));
    // A towel tucked in at the waist.
    s.bone(skirtSkin, () => s.cloth(3, 4, (u, v) => { const a = 0.75 + u * 0.4, r = 0.226 + v * 0.03; return [Math.sin(a) * r, 0.67 - v * 0.24, Math.cos(a) * r * 0.8 + 0.01]; }, seam));
  },
};
