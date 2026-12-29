import type { ItemId } from '../../shared';
import { C, metal, type Paint } from '../kit/paint';
import type { Sculpt, V2 } from '../kit/sculpt';
import { sash } from './backs';
import { putAway } from './held';
import { B } from './rig';
import { WEAPONS } from './weapons';

type Build = (s: Sculpt) => void;

/** Across the back, from the left hip up over the right shoulder. `middle` is the height on the weapon that lies between the shoulder blades. */
const acrossBack = (id: keyof typeof WEAPONS, middle: number, o: { turn?: number; size?: number; out?: number; tilt?: number } = {}): Build => (s) => {
  sash(s, 0x6b4630);
  s.bone(B.chest, () => putAway(() => WEAPONS[id](s), (fn) =>
    s.at(0, 0.8, -(o.out ?? 0.2), () => s.at(0, 0, 0, () => s.at(0, -middle, 0, fn), { ry: o.turn ?? 0 }), { rz: o.tilt ?? 0.9, s: o.size ?? 1 })));
};

/** On the left hip, with the point down behind them. `sheath` is drawn in the weapon's own terms. */
const onHip = (id: keyof typeof WEAPONS, sheath?: Build): Build => (s) => {
  const hang = (fn: () => void) => s.at(0.232, 0.6, 0.08, fn, { rx: Math.PI + 0.95, rz: 0, s: 0.95 });
  s.bone(B.hips, () => {
    putAway(() => WEAPONS[id](s), hang);
    if (sheath) hang(() => sheath(s));
  });
};

/** Leather round a blade. The outline is as in `blade` in weapons.ts, a little wider than what is in it. */
function sheath(s: Sculpt, outline: V2[], from: number, to: number, paint: Paint, trim: Paint) {
  s.at(0, 0.1, 0, () => s.slab(0, 0, 0, outline, 0.045, paint, { bevel: 0.014 }), { ry: Math.PI / 2 });
  if (s.mid) for (const y of [from, to]) s.box(0, y, 0, 0.055, 0.035, 0.1, trim, { bevel: 0.01 });
}

const curve = (n: number, width: number): V2[] => {
  const bend = (t: number) => 0.075 * t * t, up = Array.from({ length: n + 1 }, (_, i) => i / n);
  return [...up.map((t): V2 => [bend(t) - width, t * 0.76]), ...up.reverse().map((t): V2 => [bend(t) + width, t * 0.78])];
};

/** Every weapon in SLUNG in src/shared/items.ts, the way it looks when its owner isn't using it. */
export const SLUNG_SHAPES: Partial<Record<ItemId, Build>> = {
  'wooden-sword': onHip('wooden-sword'),
  'iron-sword': onHip('iron-sword', (s) => sheath(s, [[-0.048, 0], [0.048, 0], [0.042, 0.52], [0, 0.65], [-0.042, 0.52]], 0.105, 0.5, 0x6b4630, metal(C.brass))),
  katana: onHip('katana', (s) => sheath(s, curve(s.fine ? 9 : 4, 0.034), 0.11, 0.3, 0x2b2d38, metal(C.gold))),
  slingshot: (s) => s.bone(B.hips, () => putAway(() => WEAPONS.slingshot(s), (fn) => s.at(0.235, 0.52, -0.02, fn, { rx: Math.PI / 2, ry: Math.PI / 2, s: 0.95 }))),
  spear: acrossBack('spear', 0.44, { size: 0.9 }),
  bow: acrossBack('bow', 0, { turn: Math.PI / 2 }),
  'war-hammer': acrossBack('war-hammer', 0.2, { turn: Math.PI / 2, size: 1.05 }),
  'battle-axe': acrossBack('battle-axe', 0.2, { turn: Math.PI / 2, size: 1.05 }),
  'wizard-staff': acrossBack('wizard-staff', 0.36, { size: 0.9 }),
  trident: acrossBack('trident', 0.44, { size: 0.9 }),
  'tide-hook': acrossBack('tide-hook', 0.2, { turn: Math.PI / 2 }),
  // Hilt up, ready to be drawn.
  'sun-blade': acrossBack('sun-blade', 0.3, { turn: Math.PI / 2, tilt: 0.9 + Math.PI }),
};
