import { accent, C, darker, Glow, primary, secondary, Slot, type Paint } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { Q } from './rig';

/** What the magic creatures of the Wilds have in common. `primary` is the coat, `secondary` the markings and `accent` whatever is magic about one. */

export const INK = 0x26212b, HOOF = 0x4a3d3a, TOOTH = 0xfff6e2, GUMS = 0x8c3b4a;
export const coat = primary(), mark = secondary(), magic = accent();
/** The magic colour, giving off light by day and night. */
export const glowing = (shade = 1): Paint => ({ ...accent(shade), glow: Glow.always });
/** The same, coming and going slowly. */
export const pulsing = (shade = 1): Paint => ({ c: 0xffffff, slot: Slot.accent, glow: Glow.pulse, shine: 0.3 * shade });

export const neckBend = (from: number, to: number, neck: number = Q.neck, head: number = Q.head) => (_x: number, y: number) => [neck, head, Math.min(1, Math.max(0, (y - from) / (to - from)))] as const;

/** Big round eyes that look at you. `lid` droops over them by `sleepy`, and `cross` slants it down to the middle. */
export function stare(s: Sculpt, bones: { eyes: number; head: number }, [x, y, z]: V3, r: number, turn: number, o: { iris?: Paint; white?: Paint; lid?: Paint; sleepy?: number; cross?: number; slit?: boolean } = {}) {
  s.bone(bones.eyes, () => s.both(() => s.at(x, y, z, () => {
    s.ball(0, 0, 0, [r, r * 1.06, r * 0.62], o.white ?? C.white, { seg: 14 });
    s.ball(-r * 0.1, 0, r * 0.3, [r * 0.68, r * 0.74, r * 0.4], o.iris ?? INK, { seg: 12 });
    if (o.iris !== undefined) s.ball(-r * 0.1, 0, r * 0.42, [r * (o.slit ? 0.16 : 0.42), r * (o.slit ? 0.6 : 0.46), r * 0.31], INK, { seg: 9 });
    if (s.mid) s.ball(-r * 0.34, r * 0.32, r * 0.62, [r * 0.2, r * 0.2, r * 0.1], C.white, { seg: 6 });
  }, { ry: turn })));
  if (o.lid !== undefined) s.bone(bones.head, () => s.both(() => s.at(x, y, z, () => s.ball(0, 0, 0, [r * 1.14, r * 1.18, r * 0.86], o.lid!, { seg: 12, from: 0, to: 0.2 + (o.sleepy ?? 0.2) }), { ry: turn, rz: o.cross ?? 0, rx: -0.12 })));
}

/** A cone from one place to another. */
export const spike = (s: Sculpt, from: V3, to: V3, r: number, paint: Paint, seg = 6) => s.tube([from, to], [r, r * 0.06], paint, { seg, caps: 'flat' });

/** A flame that licks upwards and back: red-orange outside, yellow in the middle. */
export function flame(s: Sculpt, [x, y, z]: V3, h: number, r: number, lean = -0.4) {
  s.tube([[x, y, z], [x, y + h * 0.4, z + lean * h * 0.15], [x, y + h * 0.8, z + lean * h * 0.6], [x, y + h, z + lean * h]], [r * 0.7, r, r * 0.45, r * 0.04], glowing(), { seg: 8, smooth: 6 });
  if (s.mid) s.tube([[x, y, z + r * 0.3], [x, y + h * 0.35, z + r * 0.42 + lean * h * 0.1], [x, y + h * 0.66, z + r * 0.35 + lean * h * 0.42]], [r * 0.5, r * 0.62, r * 0.04], { c: 0xffe27a, glow: Glow.always }, { seg: 7, smooth: 4 });
}

/** A wide mouth: a dark line that curls up, or down when `grin` is negative. */
export function mouth(s: Sculpt, bone: number, [x, y, z]: V3, wide: number, grin: number, r = 0.007, deep = 0.35) {
  if (!s.mid) return;
  s.bone(bone, () => s.tube(Array.from({ length: 7 }, (_, i): V3 => { const t = i / 3 - 1; return [x + t * wide, y + t * t * grin, z - t * t * wide * deep]; }), r, darker(GUMS, 0.35), { seg: 5 }));
}

/** Draws something larger, from a point that stays where it is. For heads, mostly. */
export const bigger = (s: Sculpt, [x, y, z]: V3, k: number, fn: () => void) => s.at(x, y, z, () => s.at(-x, -y, -z, fn), { s: k });
