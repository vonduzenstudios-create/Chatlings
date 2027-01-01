import type { Person } from '../feed';
import type { Vec3 } from '../../shared';

/**
 * Keeps two who belong together apart in the picture, so that neither stands in front of the other:
 * two fighters, two people who talk, or somebody and the creature in front of them.
 */

/** Somebody or something in the picture: where its feet are, half as wide as it is, and how tall. */
export interface Figure { x: number; y: number; z: number; half: number; h: number }

/** More than this much of somebody behind somebody else, and the two look like one. */
export const TOO_MUCH = 1 / 3;
const LYING = new Set<Person['pose']>(['down', 'sleep']);

export const figureOf = (p: Person): Figure => ({ x: p.x, y: p.y, z: p.z, half: 0.36, h: LYING.has(p.pose) ? 0.4 : 1.8 });

/** How much the one in front hides of the other, from 0 to 1, as seen from `eye`. What the camera looks at makes next to no difference. */
export function hiddenPart(eye: Vec3, one: Figure, other: Figure): number {
  // Along the ground towards the middle of the two.
  const mx = (one.x + other.x) / 2 - eye.x, mz = (one.z + other.z) / 2 - eye.z, far = Math.hypot(mx, mz) || 1, sin = mx / far, cos = mz / far;
  // How steeply it looks down on them.
  const down = Math.atan2(eye.y - (one.y + other.y) / 2 - 0.9, far), sd = Math.sin(down), cd = Math.cos(down);
  const boxOf = (f: Figure) => {
    const along = (f.x - eye.x) * sin + (f.z - eye.z) * cos, side = (f.x - eye.x) * cos - (f.z - eye.z) * sin;
    const at = (y: number) => { const up = y - eye.y, d = Math.max(0.3, along * cd - up * sd); return { d, v: (up * cd + along * sd) / d }; };
    const feet = at(f.y), head = at(f.y + f.h), d = (feet.d + head.d) / 2;
    return { d, x0: (side - f.half) / d, x1: (side + f.half) / d, y0: feet.v, y1: Math.max(head.v, feet.v + 0.01) };
  };
  const a = boxOf(one), b = boxOf(other), [near, behind] = a.d < b.d ? [a, b] : [b, a];
  const wide = Math.min(near.x1, behind.x1) - Math.max(near.x0, behind.x0), high = Math.min(near.y1, behind.y1) - Math.max(near.y0, behind.y0);
  return wide <= 0 || high <= 0 ? 0 : (wide * high) / ((behind.x1 - behind.x0) * (behind.y1 - behind.y0));
}

/** From further apart than this, they are hardly in the same picture. With more than this many, some of them always overlap. */
const TOGETHER = 14, A_FEW = 4;

/** The most that one of these people hides of another. */
export function mostHidden(eye: Vec3, people: readonly Person[]): number {
  if (people.length < 2 || people.length > A_FEW) return 0;
  let most = 0;
  for (let i = 1; i < people.length; i++) for (let k = 0; k < i; k++) {
    const a = people[i], b = people[k];
    if (Math.hypot(a.x - b.x, a.z - b.z) < TOGETHER) most = Math.max(most, hiddenPart(eye, figureOf(a), figureOf(b)));
  }
  return most;
}

/** Metres that there should be between the two from left to right, and at most how far to their side it goes for that, as a sine. */
const ROOM = 0.95, ASIDE = 0.9;
/** How fast it goes round, in radians a second, and the seconds until it does. */
const ROUND = 0.9, EASES = 0.3;

/**
 * Keeps a camera beside two people who move about, such as two who fight and circle round each other. It leaves the camera alone for as long
 * as both can be seen, and else goes round them, the shorter way.
 */
export class Beside {
  private by = 0;
  private speed = 0;
  private first = true;

  /** The angle to film them from, if nothing but the picture itself asks for `angle`. */
  from(angle: number, a: { x: number; z: number }, b: { x: number; z: number }, dt: number): number {
    const far = Math.hypot(b.x - a.x, b.z - a.z), need = Math.min(ASIDE, ROOM / Math.max(far, 0.5));
    const off = angle + this.by - Math.atan2(b.x - a.x, b.z - a.z), is = Math.abs(Math.sin(off));
    const turn = far > 0.2 && is < need ? (Math.asin(need) - Math.asin(is) + 0.06) * (Math.sin(off) * Math.cos(off) < 0 ? -1 : 1) : 0;
    if (this.first) this.by += turn;
    else {
      this.speed += (Math.max(-ROUND, Math.min(ROUND, turn * 2.5)) - this.speed) * (1 - Math.exp(-dt / EASES));
      this.by += this.speed * dt;
    }
    this.first = false;
    return angle + this.by;
  }
}
