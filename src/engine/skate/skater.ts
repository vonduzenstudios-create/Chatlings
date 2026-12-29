import type { Rng } from '../sim/rng';
import { between } from '../sim/rng';
import { clamp, ease, FLAT, FOAM, inPool, LIP, POOL, profile, SPOUT, turnBetween, waterQ, type At } from './pool';

/**
 * How people skate in the Deep End, for the event and for everybody who comes by on an ordinary day. The whole pack goes round
 * the bowl the same way. Everyone swings in and out on their own: over the floor, up the wall, out over the rim if they have the
 * speed for a trick, and back down.
 */

export type SkatePose =
  | 'skate' | 'skate-low' | 'skate-cool' | 'skate-wobble'
  /** In the air: a hand on the board, arms and legs flung out, the board spinning under the feet, head over heels, and lying down as on a sofa. */
  | 'skate-grab' | 'skate-spread' | 'skate-kick' | 'skate-flip' | 'skate-sofa';

export interface Trick { name: string; pose: SkatePose; /** Whole turns to the side, on top of the turn that everybody makes. */ spins: number; /** 0 is easy, 1 is next to impossible. */ hard: number }
/** Between the rim and the rim: small ones that take a second or two. */
export const TRICKS: Trick[] = [
  { name: 'a rail grab', pose: 'skate-grab', spins: 0, hard: 0.1 },
  { name: 'a starfish', pose: 'skate-spread', spins: 0, hard: 0.2 },
  { name: 'a pancake flip', pose: 'skate-kick', spins: 0, hard: 0.35 },
  { name: 'a spinning grab', pose: 'skate-grab', spins: 1, hard: 0.5 },
  { name: 'a lazy sofa', pose: 'skate-sofa', spins: 0, hard: 0.6 },
];

/** Gravity on the wall and in the air, how strongly the floor turns them back outwards, and radians per second round the middle. */
const G = 8.6, TURNS = 0.6, ROUND = 0.17, WHIRL = 0.33;
/** Height of the wall from where it begins. */
const WALL = POOL.rim - profile(FLAT).y;
const TAU = Math.PI * 2;

export interface Skater {
  q: number; a: number;
  /** Metres per second out from the middle, and round it. */
  vq: number; va: number;
  /** Where in the pack they belong, from -1 to 1. */
  off: number;
  /** How high they go this time, in metres from the rim. Below 0 they turn back before it. */
  high: number;
  /** The trick they are doing, and the time in the air that has passed and that it takes. */
  trick: Trick | null; air: number; flies: number;
  /** Seconds left of a little jump over somebody, and metres off the ground from it. */
  hop: number; lift: number;
  heading: number;
  style: 'skate' | 'skate-low' | 'skate-cool';
}

export function newSkater(random: Rng, a: number, q = LIP): Skater {
  const style = random();
  return { q, a, vq: 0, va: 0, off: between(random, -1, 1), high: between(random, -5, -1), trick: null, air: 0, flies: 0, hop: 0, lift: 0, heading: a, style: style < 0.5 ? 'skate' : style < 0.86 ? 'skate-low' : 'skate-cool' };
}

export interface Pack {
  /** The middle of the pack, and half of how wide it is, both in radians. */
  a: number; half: number;
  /** Height of the water, or null. Then they hold on to the wall above it. */
  water: number | null;
  /** 0 to 1: how bold they are. */
  bold: number;
}
/** A small crowd stays together, and hundreds fill the whole pool. */
export const halfFor = (n: number) => clamp(0.3 + n * 0.0125, 0.4, Math.PI);
/** The pack moves on. */
export function roll(pack: Pack, dt: number) { pack.a = (pack.a + (pack.water === null ? ROUND : WHIRL) * dt) % TAU; }

/** Moves somebody on by themselves, without looking at the others. */
export function skate(s: Skater, pack: Pack, random: Rng, dt: number) {
  const { r } = profile(s.q), behind = turnBetween(s.a, pack.a + s.off * pack.half), inAir = s.q > LIP;
  const wants = pack.water === null ? Math.max(3.4, r * ROUND) : r * WHIRL;
  // On the floor they can speed up or slow down to get back to their place. In the air nobody can.
  if (!inAir) s.va += clamp(wants + clamp(behind * 7, -4, 4.5) - s.va, -9 * dt, 9 * dt);
  s.a += (s.va / Math.max(r, 7)) * dt;
  const was = s.q;
  if (pack.water !== null) {
    // The faster they go, the better they stick to it. Everybody has their own height, and waves a little.
    const low = Math.min(LIP - 1.6, waterQ(pack.water) + 1.3), at = Math.max(FLAT - 3, low + (LIP - 0.7 - low) * (0.5 + 0.5 * s.off * Math.sin(s.off * 91 + pack.a * 3)));
    s.vq += ((at - s.q) * 2.2 - s.vq * 2.1) * dt;
    if (inAir) s.vq -= G * dt;
    s.trick = null;
  } else if (inAir) s.vq -= G * dt;
  else if (s.q > FLAT) s.vq -= G * Math.sin((s.q - FLAT) / POOL.bend) * dt;
  else s.vq += (FLAT - s.q) * TURNS * TURNS * dt;
  s.q = Math.max(4.6, s.q + s.vq * dt);
  if (pack.water === null) {
    if (was < FLAT && s.q >= FLAT && s.vq > 0) {
      // Off to the wall. How fast they are says how high they will get.
      s.high = random() < 0.35 + 0.35 * pack.bold ? between(random, 0.7, 1.6 + 2.4 * pack.bold) : between(random, -5.4, -0.8);
      s.vq = Math.sqrt(2 * G * (WALL + s.high));
    }
    if (was <= LIP && s.q > LIP && s.vq > 0.6) {
      s.air = 0;
      s.flies = (2 * s.vq) / G;
      const daring = s.flies > 1.25 ? TRICKS.length : 3;
      s.trick = TRICKS[Math.floor(random() * daring)];
    }
  }
  if (s.q > LIP) s.air += dt;
  else s.trick = null;
  if (s.hop > 0) {
    s.hop = Math.max(0, s.hop - dt);
    s.lift = 1.1 * Math.sin(Math.PI * Math.min(1, s.hop / HOP));
  } else s.lift = 0;
  // Along the way they go, with a trick's turns on top.
  const turned = s.trick && s.trick.spins ? ease(s.air / s.flies) * s.trick.spins * TAU : 0;
  s.heading = s.a + Math.atan2(s.va, s.vq) + turned;
}
export const HOP = 0.75;

/** Where a skater is in the world. */
export function whereIs({ q, a, lift }: Skater): At {
  const at = inPool(q, a);
  at.y += lift;
  return at;
}

export function poseFor(s: Skater): SkatePose {
  if (s.trick) return s.trick.pose;
  if (s.hop > 0) return 'skate-grab';
  // Everybody bends their knees for the wall.
  return s.q > FLAT + 2 ? 'skate-low' : s.style;
}

/** Somebody who has fallen: off the wall, along the floor, and slowly round to the plughole. `age` is seconds since they fell. */
export function slideDown(s: Skater, age: number, dt: number): At {
  const wall = s.q > FLAT;
  if (wall) s.vq -= 9.8 * (s.q > LIP ? 1 : Math.sin((s.q - FLAT) / POOL.bend)) * dt;
  else {
    // Down the slope to the plughole, slowly at first and round and round at the end.
    s.vq += (clamp(-(3 + age * 1.1), -8.5, 0) - s.vq) * Math.min(1, 1.5 * dt);
    s.va += (2.6 - s.va) * Math.min(1, 1.1 * dt);
  }
  s.q += s.vq * dt;
  s.a += (s.va / Math.max(1.6, profile(s.q).r)) * dt;
  s.heading = s.a + Math.atan2(s.va, s.vq);
  const at = inPool(Math.max(0.5, s.q), s.a);
  if (!wall && age < 0.7) at.y += 1.1 * Math.sin((Math.PI * age) / 0.7);
  return at;
}

/** Out of the overflow in a high curve, and into the foam. `way` is how far to the side, from -1 to 1, and `k` how far along. */
export function outOfThePipe(id: number, way: number, k: number): At {
  const side = way * FOAM.r * 0.55, far = 0.55 + 0.35 * ((id * 0.37) % 1);
  const to = { x: SPOUT.x + (FOAM.x - SPOUT.x) * 2 * far + Math.cos(SPOUT.a) * side, z: SPOUT.z + (FOAM.z - SPOUT.z) * 2 * far - Math.sin(SPOUT.a) * side };
  return { x: SPOUT.x + (to.x - SPOUT.x) * k, y: SPOUT.y - 0.6 + (0.7 - SPOUT.y) * k + 8.8 * k * (1 - k), z: SPOUT.z + (to.z - SPOUT.z) * k };
}

const CELL = 1.6, ROOM = 1.25;
const cell = (x: number, y: number, z: number) => (Math.floor((x - POOL.x) / CELL) + 64) * 65536 + (Math.floor((z - POOL.z) / CELL) + 64) * 256 + Math.floor(y / CELL) + 8;
/** Keeps people from skating through each other. `near` hears about every pair that got really close. */
export function spread(all: readonly Skater[], near?: (a: Skater, b: Skater) => void) {
  const cells = new Map<number, Skater[]>(), at = new Map<Skater, At>();
  for (const s of all) {
    const p = whereIs(s), k = cell(p.x, p.y, p.z), list = cells.get(k);
    at.set(s, p);
    if (list) list.push(s);
    else cells.set(k, [s]);
  }
  for (const s of all) {
    const p = at.get(s)!;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const o of cells.get(cell(p.x + i * CELL, p.y + k * CELL, p.z + j * CELL)) ?? []) {
      if (o === s || o.off < s.off) continue;
      const e = at.get(o)!, d = Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z);
      if (d >= ROOM) continue;
      const push = (ROOM - d) * 0.22, r = Math.max(7, profile(s.q).r), round = turnBetween(s.a, o.a) * r || 0.01, out = o.q - s.q, far = Math.hypot(round, out) || 1;
      s.a -= ((round / far) * push) / r;
      o.a += ((round / far) * push) / r;
      // On the way up the wall, everybody has their own height.
      if (s.q < FLAT && o.q < FLAT) { s.q -= (out / far) * push; o.q += (out / far) * push; }
      if (d < 0.75) near?.(s, o);
    }
  }
}
