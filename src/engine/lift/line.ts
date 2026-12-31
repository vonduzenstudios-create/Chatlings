import type { Vec3 } from '../../shared';
import { byHill, LANDING } from '../sim/cheeseHill';
import { CROWN, onWay } from '../sim/crown';

/**
 * The cable cars: one from the edge of town up to the Frozen Crown, and one to the castle on Cheese Mountain. They run all day and
 * all year. Where a cabin is follows from the time alone, like the trains, so the simulation, the cameras and the drawing all agree.
 */

/** Metres from the middle of a line to either cable. On the way up cabins hang from the right one. */
export const ASIDE = 2.7;
/** From the floor of a cabin up to the cable, and from the ground to the floor of a station. */
export const HANGS = 5.1, FLOOR = 0.3;
/** The cable stays level for this many metres from each wheel, so that cabins pass the platforms evenly. */
const LEVEL = 8;
/** Height of a mast. As much of it as it takes is underground. */
export const MAST = 34;
/** How far the cable hangs down between two of them, for each metre from one to the other. */
const SAG = 0.027;
/** Metres per second past the platforms and out on the line, and how quickly cabins change from one to the other. */
const CREEP = 1.8, CRUISE = 16, PULL = 2.4;
const BEND = Math.PI * ASIDE;

export interface CabinPlace extends Vec3 { yaw: number; /** Metres along the line. */ t: number; /** On its way up. */ up: boolean }

interface Plan {
  /** The middles of the big wheels that the cable goes round, on the ground of each station. */
  base: Vec3; top: Vec3;
  /** Where the masts stand, in metres from the lower wheel, and how high the floor of a cabin is there. In between the cable hangs down a little. */
  masts: [t: number, y: number][];
  cabins: number;
}

export class CableLine {
  readonly base: Vec3;
  readonly top: Vec3;
  readonly masts: number[];
  readonly cabins: number;
  /** From one wheel to the other, seen from above. */
  readonly span: number;
  /** The way up. */
  readonly heading: number;
  /** Metres once round: up on the right, round the wheel, down on the left, and round the other wheel. */
  readonly round: number;
  /** Seconds once round, and from one cabin to the next. */
  readonly lap: number;
  readonly every: number;
  /** Where people get on and off, in metres along the cable. */
  readonly marks: Record<Way, { on: number; off: number }>;
  /** Seconds from one platform to the other. */
  readonly ride: Record<Way, number>;
  readonly ahead: { x: number; z: number };
  readonly right: { x: number; z: number };
  /** Where the cable is held up, and how high that is. */
  private holds: [t: number, y: number][];
  /** Seconds that it takes from the lower wheel to each quarter of a metre. */
  private times: number[] = [0];
  /** Exactly how long those are, so that they add up to one round. */
  private step: number;
  private at: Record<Way, { on: number; off: number }>;

  constructor({ base, top, masts, cabins }: Plan) {
    [this.base, this.top, this.masts, this.cabins] = [base, top, masts.map(([t]) => t), cabins];
    const dx = top.x - base.x, dz = top.z - base.z, span = (this.span = Math.hypot(dx, dz));
    this.heading = Math.atan2(dx, dz);
    this.ahead = { x: dx / span, z: dz / span };
    this.right = { x: -this.ahead.z, z: this.ahead.x };
    this.holds = [[LEVEL, base.y + FLOOR], ...masts, [span - LEVEL, top.y + FLOOR]];
    this.round = 2 * span + 2 * BEND;
    const { times } = this, steps = Math.round(this.round * 4), step = (this.step = this.round / steps);
    for (let i = 0; i < steps; i++) {
      const { t } = this.onCable(i * step), open = Math.max(0, Math.min(t - 6, span - 6 - t));
      times.push(times[times.length - 1] + step / Math.min(CRUISE, Math.sqrt(CREEP ** 2 + 2 * PULL * open)));
    }
    this.lap = times[times.length - 1];
    this.every = this.lap / cabins;
    const m = (this.marks = { up: { on: 3, off: span - 2 }, down: { on: span + BEND + 3, off: 2 * span + BEND - 2 } });
    const secondsTo = (s: number) => { const k = s / step, i = Math.floor(k); return times[i] + (times[i + 1] - times[i]) * (k - i); };
    this.at = { up: { on: secondsTo(m.up.on), off: secondsTo(m.up.off) }, down: { on: secondsTo(m.down.on), off: secondsTo(m.down.off) } };
    this.ride = { up: this.at.up.off - this.at.up.on, down: this.at.down.off - this.at.down.on };
  }

  /** Height of the floor of a cabin, some metres along the line. */
  floorAt(t: number): number {
    const { base, top, span, holds } = this, low = base.y + FLOOR, high = top.y + FLOOR;
    if (t <= LEVEL) return low;
    if (t >= span - LEVEL) return high;
    const i = holds.findIndex(([at]) => at >= t), [a, from] = holds[i - 1], [b, to] = holds[i], k = (t - a) / (b - a);
    return from + (to - from) * k - 4 * SAG * (b - a) * k * (1 - k);
  }

  /** A point beside the line: metres along it, to the right of it, and above the floor of the cabins. */
  beside(t: number, right: number, up = 0): Vec3 {
    const { base, ahead: a, right: r } = this;
    return { x: base.x + a.x * t + r.x * right, y: this.floorAt(t) + up, z: base.z + a.z * t + r.z * right };
  }

  /** A place on the cable, and the way it goes there. */
  private onCable(s: number): Vec3 & { yaw: number; t: number } {
    const { span, heading } = this;
    if (s < span) return { ...this.beside(s, ASIDE), yaw: heading, t: s };
    if (s < span + BEND) {
      const a = (s - span) / ASIDE;
      return { ...this.beside(span + Math.sin(a) * ASIDE, Math.cos(a) * ASIDE), yaw: heading + a, t: span };
    }
    if (s < 2 * span + BEND) return { ...this.beside(2 * span + BEND - s, -ASIDE), yaw: heading + Math.PI, t: 2 * span + BEND - s };
    const a = (s - 2 * span - BEND) / ASIDE;
    return { ...this.beside(-Math.sin(a) * ASIDE, -Math.cos(a) * ASIDE), yaw: heading + Math.PI + a, t: 0 };
  }

  private placeAt(seconds: number): number {
    const { lap, times } = this, u = ((seconds % lap) + lap) % lap;
    let lo = 0, hi = times.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= u) lo = mid; else hi = mid; }
    return (lo + (u - times[lo]) / (times[hi] - times[lo])) * this.step;
  }

  /** Where the floor of a cabin is. */
  cabinAt(cabin: number, time: number): CabinPlace {
    const s = this.placeAt(time - cabin * this.every);
    return { ...this.onCable(s), up: s < this.span };
  }

  /** The first cabin to pass the platform at some moment or later, and when it does. */
  nextCabin(way: Way, from: number): { cabin: number; at: number } {
    const { on } = this.at[way], n = Math.ceil((from - on) / this.every);
    return { cabin: ((n % this.cabins) + this.cabins) % this.cabins, at: on + n * this.every };
  }
}

export type Way = 'up' | 'down';

export const LINES = {
  // High enough over the railway by the mine, which it crosses at about 330 metres.
  crown: new CableLine({ base: { x: 115, y: 0, z: -78 }, top: onWay(104, 0, CROWN.terrace), masts: [[32, 13], [122, 33], [212, 38], [296, 39], [384, 47], [470, 44], [560, 43], [650, 42], [740, 47.6]], cabins: 12 }),
  /** It goes over the railway and the peaks along the north coast to a bastion on the south side of the castle. */
  cheese: new CableLine({ base: { x: 27, y: 0, z: -107 }, top: { ...byHill(LANDING.s, LANDING.u), y: LANDING.y }, masts: [[36, 16], [112, 25], [216, 26], [316, 27], [400, 36], [470, 50], [540, 44], [608, 60], [690, 56], [780, 47], [862, 71]], cabins: 16 }),
};
export type LineId = keyof typeof LINES;

/** Is a tree here in the way of the cabins, or of a camera that flies beside them? Not where they are high up. */
export function underLift(x: number, z: number, room: number, ground: number): boolean {
  return Object.values(LINES).some((line) => {
    const { base, ahead, right, span } = line, dx = x - base.x, dz = z - base.z, t = dx * ahead.x + dz * ahead.z;
    return t > -6 && t < span + 6 && Math.abs(dx * right.x + dz * right.z) < 9 + room && line.floorAt(t) - ground < 14;
  });
}
