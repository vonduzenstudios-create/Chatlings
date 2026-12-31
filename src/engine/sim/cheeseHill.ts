import { sheet } from './atlas';
import type { Vec3 } from '../../shared';
import { Curve } from './curve';

/**
 * Cheese Mountain: the long green slope on the mountain that the cheese roll goes down. It is there all year round.
 * Places on it are given as `s`, metres down the hill from the starting line, and `u`, metres to the right of its middle.
 */

const ON = sheet('cheese');
const P = (x: number, z: number) => ON.at(x, 0, z);
/** From the back of the summit to the end of the field at the bottom. */
const LINE = new Curve([P(50, -258), P(20, -255), P(-10, -249), P(-45, -236), P(-80, -220), P(-115, -206), P(-150, -197), P(-184, -195)]);
/** Metres along the line that the start is. Behind it is the summit, where everybody gathers. */
const SUMMIT = 30;

export const HILL = {
  name: 'Cheese Mountain',
  /** How wide the grass is, on either side of the middle. */
  half: 13,
  /** How far behind the start there is level ground. */
  back: 28,
  finish: 178,
  /** How far from the middle people can go through the gate at the finish. */
  gate: 6.4,
  /** Where the level field below the finish ends. */
  end: 208,
  /** The two level stretches on the way down. */
  ledges: [{ from: 66, to: 82 }, { from: 122, to: 136 }],
  /** Humps that throw whatever comes over them at speed into the air. */
  humps: [24, 48, 100, 152],
} as const;

/** The height of the middle of the slope, at some places along it. */
const PROFILE: [s: number, y: number][] = [
  [-60, 72.3], [-6, 72], [3, 70.8], [30, 57.5], [62, 43.6], [68, 42.3], [80, 41.7], [88, 38.6], [118, 25.6], [124, 24.4], [134, 23.9], [142, 20.8], [164, 9.8], [173, 8.2], [215, 8],
];
const SLOPES = PROFILE.map(([s, y], i) => {
  const [a, b] = [PROFILE[Math.max(0, i - 1)], PROFILE[Math.min(PROFILE.length - 1, i + 1)]];
  const before = (y - a[1]) / (s - a[0] || 1), after = (b[1] - y) / (b[0] - s || 1);
  // The gentler of the two, so that the ground never dips below a ledge and comes up again.
  return Math.max(before || -9, after || -9);
});

function middle(s: number): number {
  const next = PROFILE.findIndex(([at]) => at >= s), i = next < 0 ? PROFILE.length - 1 : Math.max(1, next);
  const [a, b] = [PROFILE[i - 1], PROFILE[i]], w = b[0] - a[0], t = Math.max(0, Math.min(1, (s - a[0]) / w)), t2 = t * t, t3 = t2 * t;
  let y = (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * w * SLOPES[i - 1] + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * w * SLOPES[i];
  for (const h of HILL.humps) y += 0.75 * Math.exp(-(((s - h) / 2.2) ** 2));
  return y;
}

/** What people walk on. The sides curve up a little, which keeps everybody and the cheese on the hill, until it gets level at the finish. So is the yard of the castle, behind those who line up. */
export const hillHeight = (s: number, u: number) => middle(s) + 0.011 * u * u * Math.max(0, Math.min(1, (HILL.finish - 4 - s) / 14, (s + 30) / 4));

/** How steep it is, as metres down for every metre along. */
export const steepness = (s: number) => (middle(s - 2) - middle(s + 2)) / 4;

/** A place on the hill in the world, and the way down from there. */
export function onHill(s: number, u: number): Vec3 & { heading: number } {
  const p = LINE.at(s + SUMMIT), a = p.heading;
  // To the right of somebody who looks down the hill.
  return { x: p.x - Math.cos(a) * u, y: hillHeight(s, u), z: p.z + Math.sin(a) * u, heading: a };
}

/** The same for places that are off the run as well, straight on beyond its ends. The height is that of the ground beside the run, not of whatever lies further out. */
export function byHill(s: number, u: number): Vec3 & { heading: number } {
  const from = Math.max(-SUMMIT, Math.min(LINE.length - SUMMIT, s)), p = onHill(from, u), a = p.heading;
  return { x: p.x + Math.sin(a) * (s - from), y: hillHeight(from, Math.max(-BANK, Math.min(BANK, u))), z: p.z + Math.cos(a) * (s - from), heading: a };
}

/** The ground beside the grass keeps to the slope up to here. */
const BANK = HILL.half + 2;
/** How far from the middle of the slope the mountain is made of cheese. */
const REACH = 66;
const BOX = { x0: ON.x(-184) - REACH, x1: ON.x(50) + REACH, z0: ON.z(-258) - REACH, z1: ON.z(-195) + REACH };

/** The hill at a point of the world, or null when that is somewhere else. `d` is the distance to the middle of it, sideways or beyond its ends. */
export function hillAt(x: number, z: number): { s: number; u: number; d: number; y: number } | null {
  if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return null;
  const near = LINE.nearest(x, z, REACH);
  if (!near) return null;
  const s = near.s - SUMMIT, u = near.d * near.side;
  return { s, u, d: near.d, y: hillHeight(s, Math.max(-BANK, Math.min(BANK, u))) };
}

// --- Cheese Mountain ----------------------------------------------------------
// Everything round the run: the castle on the summit, crags on the uphill side, terraces on the other, and the bowl at the bottom.

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Reads a height or width off a list of places along the run. */
function along(list: readonly (readonly [s: number, v: number])[], s: number): number {
  const i = list.findIndex(([at]) => at >= s);
  if (i <= 0) return list[i < 0 ? list.length - 1 : 0][1];
  const [a, b] = [list[i - 1], list[i]];
  return mix(a[1], b[1], smooth(a[0], b[0], s));
}

/** The castle stands behind the start, on level ground as far as `r` from its middle. */
export const CASTLE = { ...byHill(-40, 0), s: -40, r: 25 };
/** Where the cable car from town arrives: a bastion on the south side of the castle, level with it. This is the middle of its big wheel. */
export const LANDING = { ...byHill(-46, -27), s: -46, u: -27, y: 72, r: 7 };
/** The bowl round the finish. Its stands begin `inner` metres from the middle and end at `outer`. */
export const BOWL = { ...byHill(190, 0), s: 190, inner: 17, outer: 30.6, rows: 13, /** Where the stands begin and end, as angles from straight down the hill. */ from: 0.62, to: 2.16 };
/** The stands are slices of a wheel, so many on either side, each this wide as an angle. */
export const BAYS = 7;
export const STAND_BAY = (BOWL.to - BOWL.from) / BAYS;
/** Their rows: how deep and how high each is, and how high the first one lies. */
export const TIER = { deep: (BOWL.outer - 1 - BOWL.inner) / BOWL.rows, rise: 0.6, first: 1.3 } as const;
/** The giant mousetrap below the finish: where its foot is, how far it leans back, and where the hinge of its bar is, measured up along the wood and out from it. */
export const TRAP_AT = byHill(207.5, 0);
export const TRAP = { lean: 0.42, hinge: 12.4, out: 0.9, thick: 1.4 } as const;
/** The trap goes off so many seconds after the first is home. Its bar takes `down` to land, and is wound up again in `up` once everybody has gone. */
export const SNAP = { after: 1.5, down: 0.17, up: 9 } as const;
/** The benches on the upper ledge: the middle of each, and how far from the middle of the run. */
export const BENCHES = { at: [66, 74, 82], u: 16.4 } as const;
/** Where arches of rock span the run, and how much room there is under them: to either side, and up to the top. */
export const SPANS = [{ s: 57, half: 16, high: 15 }, { s: 143, half: 16, high: 15 }] as const;
/** Where the fall of milk comes down onto the lower ledge, and the pool that it lands in. */
export const FALL = { s: 129, wide: 7, pool: { ...byHill(129, 25.5), r: 8 } };

/** Metres from the bank to the foot of the crags, on the uphill side, and how high those rise above the run. */
const SHELF = [[0, 3], [44, 4], [62, 10], [84, 10], [94, 6], [110, 7], [120, 18], [137, 18], [147, 12], [160, 10]] as const;
const CRAGS = [[-6, 0], [8, 5], [22, 15], [44, 19], [58, 15], [74, 12], [92, 19], [108, 24], [122, 30], [134, 28], [146, 14], [156, 5], [164, 0]] as const;
/** How much of the mountain's own shape the downhill side takes at once, and how much in steps. */
const STEPS = 3;

/** Uneven, but always the same: -1 to 1. */
const rough = (x: number, z: number) => (Math.sin(x * 0.31 + 1) * Math.cos(z * 0.27) + Math.sin(x * 0.13 - z * 0.17) + 0.6 * Math.sin(x * 0.7 + z * 0.55)) / 2.6;

/** The ground of the mountain, where `h` is what it would be without the hill. Everything near the run is made here. */
export function cheeseMountain(x: number, z: number, h: number): number {
  // The rest of the world asks as well, and very often.
  if (z > BOX.z1 || x < BOX.x0 || x > BOX.x1) return h;
  const top = Math.hypot(x - CASTLE.x, z - CASTLE.z), low = Math.hypot(x - BOWL.x, z - BOWL.z), n = rough(x, z);
  if (top < CASTLE.r + 22) h = mix(72, h, smooth(CASTLE.r, CASTLE.r + 13, top + n * 3));
  h = mix(LANDING.y, h, smooth(LANDING.r, LANDING.r + 6, Math.hypot(x - LANDING.x, z - LANDING.z) + n));
  if (low < BOWL.outer + 30) h = mix(8, h, smooth(BOWL.outer + 4, BOWL.outer + 28, low + n * 3));
  const hill = hillAt(x, z);
  if (!hill) return h;
  const { s, u, y, d } = hill, out = d - BANK;
  if (out <= 0) return y;
  // Level all round the bowl and the castle, which takes over from the slope there.
  const own = smooth(172, 158, s) * smooth(-26, -8, s);
  // Beyond those, the bank just runs out into the level ground.
  const near = mix(y, h, smooth(0, 5, out));
  if (u > 0) {
    const foot = along(SHELF, s) * (1 + n * 0.12), high = along(CRAGS, s) * (1 + n * 0.22);
    const crag = mix(near, mix(y + high * smooth(foot, foot + 4.5, out), h, smooth(foot + 12, foot + 34, out + n * 4)), own);
    const { pool } = FALL;
    return mix(pool.y - 0.7, crag, smooth(pool.r - 2.5, pool.r + 0.8, Math.hypot(x - pool.x, z - pool.z)));
  }
  // Down in terraces, and then over the edge.
  const t = Math.min(0.999, Math.max(0, (out - 2.5 + n) / 16)) * STEPS, down = (Math.floor(t) + smooth(0.5, 1, t % 1)) / STEPS;
  const side = mix(y, h, out > 18 ? 1 : down);
  return mix(near, side, own);
}

/** How much of the ground here is cheese rather than ordinary rock, from 0 to 1. */
export function cheesiness(x: number, z: number): number {
  if (z > BOX.z1 + 20 || z < BOX.z0 - 20 || x < BOX.x0 - 20 || x > BOX.x1 + 20) return 0;
  const castle = Math.hypot(x - CASTLE.x, z - CASTLE.z), hill = hillAt(x, z), n = rough(x * 1.7, z * 1.7) * 7;
  // Not on the hills round the bowl, nor on the railway's side of the valley.
  const wide = hill ? 48 - 26 * smooth(150, 175, hill.s) : 0;
  return Math.max(1 - smooth(44, 60, castle + n), hill ? 1 - smooth(wide, wide + 14, hill.d + n) : 0) * smooth(ON.z(-172), ON.z(-180), z + n * 0.6);
}
