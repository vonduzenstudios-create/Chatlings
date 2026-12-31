import { TILE } from '../fine/tiles';
import { coat, HOOF, mark, mouth, stare } from './magicKit';
import type { Pelt } from './pelt';
import { fourLegs, Q } from './rig';
import { between, clayLegs } from './shapes';

/** The sheep out in the country. `primary` is the wool, and `secondary` the face and the legs. */
export const SHEEP_RIG = fourLegs({ top: 0.44, side: 0.15, front: 0.26, back: -0.28, knee: 0.24, ankle: 0.05, neck: [0, 0.68, 0.3], head: [0, 0.82, 0.44], ear: [0.15, 0.9, 0.46], tail: [0, 0.66, -0.46], tip: [0, 0.58, -0.54], eyes: [0, 0.86, 0.62], jaw: [0, 0.72, 0.62] });

/** A cloud on four thin legs, with a long face that has never understood anything. Variant 1 is a lamb's, with less wool on its head. */
export function sheep(s: Pelt, v: number) {
  s.melt(0.06, 0.028, () => {
    s.bone(between(Q.body, Q.chest, -0.12, 0.12), () => {
      // Lumps of wool, all round.
      s.tube([[0, 0.66, -0.3], [0, 0.68, 0], [0, 0.68, 0.26]], [0.3, 0.33, 0.29], coat, { smooth: 6 });
      s.both(() => { for (const [x, y, z, r] of [[0.2, 0.72, 0.2, 0.19], [0.24, 0.62, -0.03, 0.2], [0.2, 0.74, -0.24, 0.19], [0.14, 0.88, 0.05, 0.17], [0.12, 0.86, -0.2, 0.16]]) s.ball(x, y, z, r, coat); });
      s.ball(0, 0.62, 0.36, [0.21, 0.22, 0.14], coat); s.ball(0, 0.66, -0.44, [0.2, 0.2, 0.12], coat);
    });
    s.bone(Q.neck, () => s.tube([[0, 0.7, 0.28], [0, 0.8, 0.42]], [0.19, 0.16], coat));
    // A cap of wool over the brow.
    s.bone(Q.head, () => { s.ball(0, 0.98, 0.44, v ? [0.1, 0.07, 0.1] : [0.16, 0.12, 0.14], coat); if (!v) s.both(() => s.ball(0.09, 0.95, 0.5, [0.08, 0.08, 0.08], coat)); });
    s.bone(Q.tail, () => s.ball(0, 0.62, -0.54, [0.07, 0.11, 0.07], coat));
  }, [
    { count: 2600, long: 0.05, wide: 0.05, lift: 0.5, tips: 0.12, where: (_x, y) => (y < 0.42 ? 0 : 1) },
  ]);
  s.melt(0.04, 0.02, () => {
    s.bone(Q.head, () => {
      s.ball(0, 0.86, 0.48, [0.13, 0.135, 0.13], mark, { pow: 2.3 });
      s.tube([[0, 0.84, 0.54], [0, 0.74, 0.68]], [0.105, 0.078], mark);
      s.both(() => s.ball(0.05, 0.745, 0.715, [0.05, 0.05, 0.045], mark));
    });
    // Ears that hang out to the sides.
    [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.tube([[k * 0.12, 0.9, 0.46], [k * 0.23, 0.885, 0.46], [k * 0.32, 0.83, 0.47]], [0.035, 0.052, 0.018], mark)));
    clayLegs(s, SHEEP_RIG, { top: 0.075, knee: 0.045, foot: 0.038, paw: 0.05, thigh: 0.1, paint: mark, high: 0.1 });
  });
  s.bone(Q.head, () => s.both(() => s.ball(0.032, 0.755, 0.762, [0.014, 0.018, 0.01], 0x2a2023, { seg: 8 })));
  s.of(TILE.skin, () => mouth(s, Q.jaw, [0, 0.715, 0.752], 0.045, 0.012));
  // Wide apart, and not quite looking at the same thing.
  stare(s, Q, [0.098, 0.875, 0.575], 0.05, 0.55, { iris: 0xd9a441, slit: false });
  for (const { bone } of SHEEP_RIG.legs) s.bone(bone + 2, () => { const [x, , z] = SHEEP_RIG.joints[bone + 2].at; s.cyl(x, 0, z + 0.015, 0.056, 0.047, 0.05, HOOF, { seg: 10 }); });
}
