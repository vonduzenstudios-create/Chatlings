import type { AnimalClip } from '../../shared';
import { AnimalPose, F, Q, type Rig } from './rig';

/** Poses for every moment of every clip. `u` runs from 0 to 1. All clips loop, so they end where they start. */
export interface AnimalClipInfo { seconds: number; pose(p: AnimalPose, u: number): void }
export type ClipSet = Record<AnimalClip, AnimalClipInfo>;

const TAU = Math.PI * 2;
const sin = (u: number, turns = 1, shift = 0) => Math.sin((u * turns + shift) * TAU);
const cos = (u: number, turns = 1, shift = 0) => Math.cos((u * turns + shift) * TAU);
const soft = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
/** Goes smoothly through a list of moments and values. */
function key(u: number, ...ks: [number, number][]): number {
  if (u <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (u <= ks[i][0]) return ks[i - 1][1] + (ks[i][1] - ks[i - 1][1]) * soft((u - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0]));
  return ks[ks.length - 1][1];
}
const blink = (p: AnimalPose, eyes: number, u: number, ...at: number[]) => { for (const b of at) if (Math.abs(u - b) < 0.012) p.t[eyes].sy = 0.12; };

/** One foot through a step. On the ground it slides back evenly, which keeps it planted at the right speed. */
function step(phase: number, reach: number, lift: number, ground: number) {
  const q = ((phase % 1) + 1) % 1;
  if (q < ground) return { y: 0, z: reach * (1 - (2 * q) / ground), pitch: 0 };
  const k = (q - ground) / (1 - ground);
  return { y: lift * Math.sin(Math.PI * k), z: reach * (-1 + 2 * soft(k)), pitch: 0.7 * Math.sin(Math.PI * k) };
}

// ---- four legs -----------------------------------------------------------------------------

/** What sets a cat apart from a dog: `k` is its size next to a dog, and speeds are in metres per second. */
export interface Build {
  k: number; top: number; walk: number; run: number; feline: boolean;
  /** What it does for fun, or when it has had enough of somebody. Without this, cats wash and dogs bow. */
  fun?: 'butt' | 'beg' | 'rear';
  /** How much it wags, next to a dog. */
  wags?: number;
  /** Half its width, which is how high it lies on its side. */
  flank?: number;
  /** Keeps its mouth shut, unlike a dog. */
  calm?: boolean;
}

export function fourLegClips({ k, top, walk, run, feline, fun, wags = 1, flank = 0.13 * k, calm }: Build): ClipSet {
  const wag = (p: AnimalPose, u: number, turns: number, wide: number) => { p.t[Q.tail].y += sin(u, turns) * wide * wags; p.t[Q.tip].y += sin(u, turns, -0.12) * wide * wags * 0.7; };
  const pant = (p: AnimalPose, open: number) => { if (!calm) p.t[Q.jaw].x = open; };
  /** A cat's tail hangs low behind it and sways. A dog's is already up. */
  const tail = (p: AnimalPose, u: number, up = 0) => {
    if (feline) { p.t[Q.tail].x = -0.25 + up; p.t[Q.tip].x = 0.5 - up * 0.2; }
    wag(p, u, 1, feline ? 0.16 : 0.12);
  };
  const breathe = (p: AnimalPose, u: number, turns = 2) => { const b = 1 + 0.018 * sin(u, turns); p.t[Q.chest].sx = b; p.t[Q.chest].sy = b; };
  const seated = (p: AnimalPose) => {
    // The back end goes down between the hind feet, and the front legs stay straight.
    p.t[Q.body].dy = -top * 0.56;
    p.t[Q.body].dz = 0.05 * k;
    p.t[Q.body].x = -0.82;
    p.t[Q.chest].x = 0.05;
    p.t[Q.neck].x = 0.42;
    p.t[Q.head].x = 0.35;
    const front = -0.15 * k;
    p.feet[0] = { y: 0, z: front };
    p.feet[1] = { y: 0, z: front };
    p.feet[2] = { x: 0.045 * k, y: 0, z: 0.15 * k };
    p.feet[3] = { x: 0.045 * k, y: 0, z: 0.15 * k };
    p.t[Q.tail].x = feline ? 0.45 : 0.1;
    if (feline) { p.t[Q.tail].y = 0.7; p.t[Q.tip].set(0.3, 0.9); }
  };
  const walkSeconds = feline ? 0.8 : 0.72, onGround = 0.6;
  const reach = (walk * walkSeconds * onGround) / 2;
  const runSeconds = 0.42, runGround = 0.32, runReach = (run * runSeconds * runGround) / 2;
  return {
    idle: {
      seconds: 7,
      pose(p, u) {
        breathe(p, u, 3);
        const look = key(u, [0, 0], [0.12, 0.55], [0.3, 0.5], [0.4, -0.1], [0.58, -0.5], [0.76, -0.45], [0.88, 0], [1, 0]);
        p.t[Q.neck].y = look * 0.4;
        p.t[Q.head].set(-0.04 + 0.04 * sin(u, 2), look * 0.7, look * 0.12);
        p.t[Q.earL].x = -0.12 * Math.max(0, sin(u, 5));
        p.t[Q.earR].x = -0.12 * Math.max(0, sin(u, 4, 0.3));
        tail(p, u, feline ? 0.3 + 0.1 * sin(u, 2) : 0);
        if (!feline) { wag(p, u, 14, 0.28 * key(u, [0.05, 0], [0.12, 1], [0.42, 1], [0.5, 0])); pant(p, 0.16 + 0.05 * sin(u, 21)); }
        blink(p, Q.eyes, u, 0.2, 0.47, 0.8);
      },
    },
    walk: {
      seconds: walkSeconds,
      pose(p, u) {
        // Front left, back right, front right, back left, each a little after the other.
        [0, 0.5, 0.75, 0.25].forEach((at, i) => (p.feet[i] = step(u + at, reach, 0.055 * k, onGround)));
        p.t[Q.body].dy = 0.006 * k * cos(u, 2);
        p.t[Q.body].set(0, 0.06 * sin(u), 0.03 * sin(u));
        p.t[Q.chest].y = -0.1 * sin(u);
        p.t[Q.neck].x = 0.05 * sin(u, 2);
        p.t[Q.head].set(0.04 - 0.05 * sin(u, 2), 0.05 * sin(u));
        tail(p, u, feline ? 0.85 : 0);
        if (!feline) { wag(p, u, 2, 0.22); pant(p, 0.14); }
      },
    },
    run: {
      seconds: runSeconds,
      pose(p, u) {
        // A gallop: both hind feet, then both front feet, with the back folding and stretching.
        [0.5, 0.58, 0, 0.08].forEach((at, i) => (p.feet[i] = step(u + at, runReach, 0.12 * k, runGround)));
        const fold = sin(u, 1, 0.1);
        p.t[Q.body].dy = 0.035 * k * sin(u, 1, 0.55) - 0.02 * k;
        p.t[Q.body].x = 0.1 * fold;
        p.t[Q.chest].x = -0.2 * fold;
        p.t[Q.neck].x = 0.32 + 0.12 * fold;
        p.t[Q.head].x = -0.3;
        for (const e of [Q.earL, Q.earR]) p.t[e].x = feline ? -0.5 : -0.35 + 0.35 * sin(u);
        p.t[Q.tail].x = feline ? 0.1 + 0.15 * fold : -0.4 + 0.2 * fold;
        if (!feline) pant(p, 0.3);
      },
    },
    sit: {
      seconds: 6,
      pose(p, u) {
        seated(p);
        breathe(p, u, 3);
        const look = key(u, [0, 0], [0.1, 0.6], [0.3, 0.55], [0.42, 0], [0.6, -0.55], [0.8, -0.5], [0.92, 0], [1, 0]);
        p.t[Q.head].y = look * 0.8;
        p.t[Q.head].z = look * 0.18;
        p.t[Q.earR].x = -0.14 * Math.max(0, sin(u, 4));
        if (feline) p.t[Q.tip].y += 0.35 * sin(u, 2);
        else { wag(p, u, 12, 0.32); pant(p, 0.18 + 0.05 * sin(u, 18)); }
        blink(p, Q.eyes, u, 0.35, 0.52, 0.55, 0.86);
      },
    },
    sleep: {
      seconds: 4.5,
      pose(p, u) {
        // Down on the belly with the chin on the paws.
        const b = sin(u);
        p.t[Q.body].dy = -top * (feline ? 0.6 : 0.63);
        p.t[Q.body].sy = p.t[Q.chest].sy = 1 + 0.03 * b;
        p.t[Q.body].sx = p.t[Q.chest].sx = 1.03 + 0.02 * b;
        p.t[Q.chest].y = 0.22;
        p.t[Q.neck].set(feline ? 0.8 : 0.95, 0.3);
        p.t[Q.head].set(feline ? -0.45 : -0.6, 0.25, 0.16);
        p.feet[0] = { y: 0, z: 0.26 * k };
        p.feet[1] = { y: 0, z: 0.2 * k };
        p.feet[2] = { x: 0.05 * k, y: 0, z: 0.13 * k };
        p.feet[3] = { x: 0.05 * k, y: 0, z: 0.13 * k };
        p.t[Q.tail].set(feline ? 0.15 : -0.7, 1.05);
        p.t[Q.tip].set(feline ? 0.25 : 0, 1.0);
        p.t[Q.eyes].sy = 0.1;
        p.t[Q.earL].x = -0.2 * Math.max(0, sin(u, 1, 0.3)) ** 8;
      },
    },
    eat: {
      seconds: 3.2,
      pose(p, u) {
        // Nose to the ground, sniffing from side to side.
        breathe(p, u);
        const low = key(u, [0, 0.9], [0.4, 1], [0.7, 1], [1, 0.9]);
        p.t[Q.body].x = 0.1 * low;
        p.t[Q.chest].x = 0.14 * low;
        p.t[Q.neck].set(0.95 * low, 0.18 * sin(u));
        p.t[Q.head].set(-0.25 + 0.05 * sin(u, 9), 0.25 * sin(u, 1, -0.06));
        tail(p, u, feline ? 0.2 : 0);
        if (!feline) wag(p, u, 6, 0.25);
        blink(p, Q.eyes, u, 0.5);
      },
    },
    play: fun ? FUN[fun](k, top) : feline
      ? {
          // Washing: licks a paw and rubs it over the face.
          seconds: 3.6,
          pose(p, u) {
            seated(p);
            const rub = sin(u, 4);
            p.feet[0] = { x: -0.035, y: 0.2 + 0.025 * rub, z: 0.045 + 0.012 * rub, pitch: -0.6 };
            p.t[Q.neck].set(0.5, 0.12);
            p.t[Q.head].set(0.5 + 0.12 * rub, 0.1, 0.22 + 0.05 * rub);
            p.t[Q.tip].y += 0.3 * sin(u);
            p.t[Q.eyes].sy = 0.12;
          },
        }
      : {
          // A play bow with a couple of barks.
          seconds: 2.4,
          pose(p, u) {
            const down = key(u, [0, 0.75], [0.15, 1], [0.8, 1], [1, 0.75]);
            const bark = Math.max(0, Math.sin(((u - 0.25) / 0.14) * Math.PI)) * (u > 0.25 && u < 0.39 ? 1 : 0) + Math.max(0, Math.sin(((u - 0.5) / 0.14) * Math.PI)) * (u > 0.5 && u < 0.64 ? 1 : 0);
            p.t[Q.body].x = 0.5 * down;
            p.t[Q.body].dy = 0.02 + bark * 0.02;
            p.t[Q.neck].x = -0.5 * down - bark * 0.2;
            p.t[Q.head].set(-0.1 - bark * 0.2, 0.12 * sin(u, 2));
            p.feet[0] = { y: 0, z: 0.1 };
            p.feet[1] = { y: 0, z: 0.1 };
            p.t[Q.jaw].x = 0.12 + bark * 0.5;
            p.t[Q.tail].x = -0.3;
            wag(p, u, 8, 0.6);
          },
        },
    // Four-legged animals don't fly. Swimming is a walk with the body low.
    fly: { seconds: 1, pose: () => {} },
    glide: { seconds: 1, pose: () => {} },
    guard: {
      seconds: 0.9,
      pose(p, u) {
        // Low at the front and bouncing on its toes.
        const b = sin(u, 2);
        p.t[Q.body].x = 0.1;
        p.t[Q.body].dy = -top * 0.1 + 0.014 * k * b;
        p.t[Q.body].y = 0.05 * sin(u);
        p.t[Q.chest].x = 0.08;
        p.t[Q.neck].x = 0.16;
        p.t[Q.head].set(-0.3, 0, 0.06 * sin(u));
        for (const e of [Q.earL, Q.earR]) p.t[e].x = -0.25;
        p.feet[0] = { x: 0.025 * k, y: 0, z: 0.05 * k };
        p.feet[1] = { x: 0.025 * k, y: 0, z: 0.02 * k };
        p.feet[2] = p.feet[3] = { x: 0.02 * k, y: 0, z: -0.03 * k };
        p.t[Q.tail].x = feline ? 0.7 : 0;
        wag(p, u, 1, 0.25);
      },
    },
    flinch: {
      seconds: 0.5,
      pose(p, u) {
        p.t[Q.body].dz = -0.06 * k;
        p.t[Q.body].dy = -top * 0.12;
        p.t[Q.body].x = -0.1;
        p.t[Q.body].z = 0.08 * sin(u, 2);
        p.t[Q.neck].x = -0.3;
        p.t[Q.head].set(-0.1, 0.45 + 0.1 * sin(u, 2), 0.3);
        for (const e of [Q.earL, Q.earR]) p.t[e].x = -0.6;
        p.t[Q.eyes].sy = 0.1;
        p.feet[0] = p.feet[1] = { x: 0.03 * k, y: 0, z: 0.07 * k };
        if (!calm) p.t[Q.jaw].x = 0.35;
        p.t[Q.tail].x = -0.4;
      },
    },
    faint: {
      seconds: 1.6,
      pose(p, u) {
        // Flat on its side, legs out, with a last little kick.
        p.t[Q.body].z = -Math.PI / 2;
        p.t[Q.body].dy = -top + flank;
        p.t[Q.body].sx = 1 + 0.02 * sin(u);
        p.t[Q.neck].set(0.2, 0, -0.12);
        p.t[Q.head].set(-0.15, 0, -0.1);
        p.t[Q.eyes].sy = 0.1;
        if (!calm) p.t[Q.jaw].x = 0.3;
        p.feet = p.feet.map(() => null);
        const kick = Math.max(0, sin(u, 1)) * sin(u, 5);
        Q.legs.forEach((bone, i) => { p.t[bone].x = (i < 2 ? -0.25 : 0.25) + 0.12 * kick * (i % 2 ? 1 : -1); });
        p.t[Q.tail].x = -0.3;
      },
    },
    swim: { seconds: 1, pose(p, u) { p.t[Q.body].dy = -top * 0.7; [0, 0.5, 0.5, 0].forEach((at, i) => (p.feet[i] = step(u + at, reach, 0.05 * k, 0.5))); p.t[Q.neck].x = -0.3; } },
  };
}

/** `k` is its size next to a dog, and `top` the height of its legs. */
const FUN: Record<NonNullable<Build['fun']>, (k: number, top: number) => AnimalClipInfo> = {
  // Head down, a step back, and forwards with everything it has.
  butt: (k, top) => ({
    seconds: 1.5,
    pose(p, u) {
      const back = key(u, [0, 0], [0.28, 1], [0.42, 1], [0.52, -1.1], [0.66, -0.9], [1, 0]), low = key(u, [0, 0.5], [0.3, 1], [0.66, 1], [1, 0.5]);
      p.t[Q.body].dz = -0.13 * k * back;
      p.t[Q.body].dy = -top * 0.06 * Math.abs(back);
      p.t[Q.body].x = -0.06 * back;
      p.t[Q.chest].x = 0.1 * low;
      p.t[Q.neck].x = 0.55 * low - 0.15 * Math.max(0, -back);
      p.t[Q.head].x = 0.45 * low;
      for (const e of [Q.earL, Q.earR]) p.t[e].x = -0.4 * low;
      // One front hoof scrapes the ground first.
      const scrape = u < 0.3 ? Math.max(0, sin(u, 6.7)) : 0;
      p.feet[0] = { y: 0.05 * k * scrape, z: -0.08 * k * scrape, pitch: 0.5 * scrape };
    },
  }),
  // Up on its hind legs with the front paws hanging, looking for more.
  beg: (k, top) => ({
    seconds: 3,
    pose(p, u) {
      const up = key(u, [0, 0.9], [0.1, 1], [0.9, 1], [1, 0.9]);
      p.t[Q.body].x = -1.0 * up;
      p.t[Q.body].dy = -top * 0.32;
      p.t[Q.body].dz = 0.04 * k;
      p.t[Q.neck].x = 0.45 * up;
      p.t[Q.head].set(0.5 * up + 0.06 * sin(u, 6), 0.35 * sin(u), 0.1 * sin(u, 2));
      const paw = 0.02 * k * sin(u, 6);
      p.feet[0] = { y: top * 1.5 + paw, z: -0.02 * k, pitch: 0.9 };
      p.feet[1] = { y: top * 1.5 - paw, z: -0.02 * k, pitch: 0.9 };
      p.feet[2] = p.feet[3] = { x: 0.03 * k, y: 0, z: 0.06 * k };
      p.t[Q.tail].x = 0.6;
      p.t[Q.earR].x = -0.3 * Math.max(0, sin(u, 3));
    },
  }),
  // Rears and paws the air, once every few seconds.
  rear: (k, top) => ({
    seconds: 2.6,
    pose(p, u) {
      const up = key(u, [0, 0], [0.16, -0.12], [0.36, 1], [0.62, 1], [0.8, 0], [1, 0]), paw = sin(u, 6);
      p.t[Q.body].x = -0.72 * up;
      p.t[Q.body].dy = -top * 0.06 * Math.abs(up);
      p.t[Q.neck].x = 0.25 * up;
      p.t[Q.head].set(0.3 * up, 0, 0.06 * sin(u, 2));
      const lift = Math.max(0, up);
      p.feet[0] = { y: top * lift * (1.25 + 0.16 * paw), z: 0.1 * k * lift, pitch: 0.8 * lift };
      p.feet[1] = { y: top * lift * (1.25 - 0.16 * paw), z: 0.1 * k * lift, pitch: 0.8 * lift };
      p.t[Q.tail].x = 0.5 * lift;
      p.t[Q.tail].y = 0.35 * sin(u, 2);
    },
  }),
};

// ---- birds ---------------------------------------------------------------------------------

export interface Feathers { k: number; hip: number; walk: number; run: number; /** How far the neck reaches down to peck. */ peck: number; beats: number; web: boolean; sit: number }

export function birdClips({ k, hip, walk, run, peck, beats, web, sit }: Feathers): ClipSet {
  /** Swaps the folded wings for spread ones. */
  const spread = (p: AnimalPose, open: boolean) => {
    for (const b of [F.wingL, F.tipL, F.wingR, F.tipR]) p.t[b].size(open ? 1 : 0.001);
    for (const b of [F.foldL, F.foldR]) p.t[b].size(open ? 0.001 : 1);
  };
  const flap = (p: AnimalPose, up: number, late: number) => { p.t[F.wingL].z = up; p.t[F.tipL].z = late; p.t[F.wingR].z = -up; p.t[F.tipR].z = -late; };
  const settle = (p: AnimalPose) => {
    p.t[F.body].dy = -hip * sit;
    p.feet[0] = p.feet[1] = null;
    // The legs fold away under the feathers.
    for (const b of F.legs) { p.t[b].x = -1.2; p.t[b + 1].x = 2.3; p.t[b + 2].x = -1.1; p.t[b].size(0.6); p.t[b + 1].size(0.6); p.t[b + 2].size(0.6); }
  };
  const gait = (speed: number, seconds: number, ground: number, lift: number): AnimalClipInfo => ({
    seconds,
    pose(p, u) {
      spread(p, false);
      const reach = (speed * seconds * ground) / 2;
      p.feet[0] = step(u, reach, lift * k, ground);
      p.feet[1] = step(u + 0.5, reach, lift * k, ground);
      p.t[F.body].dy = 0.012 * k * cos(u, 2);
      // Webbed feet waddle; the others bob the head.
      p.t[F.body].z = (web ? 0.13 : 0.05) * sin(u);
      p.t[F.body].y = (web ? 0.12 : 0.05) * sin(u, 1, 0.25);
      const bob = sin(u, 2);
      p.t[F.neck].x = (web ? 0.04 : 0.2) * bob;
      p.t[F.head].set((web ? -0.04 : -0.2) * bob, 0, web ? -0.12 * sin(u) : 0);
      p.t[F.tail].y = (web ? 0.25 : 0.05) * sin(u);
    },
  });
  return {
    idle: {
      seconds: 5,
      pose(p, u) {
        spread(p, false);
        // Birds look about in jerks.
        const at = [0, 0.7, 0.6, -0.2, -0.8, -0.7, 0.2, 0][Math.floor(u * 8)], next = [0.7, 0.6, -0.2, -0.8, -0.7, 0.2, 0, 0][Math.floor(u * 8)];
        const look = at + (next - at) * soft(((u * 8) % 1) * 5 - 4);
        p.t[F.head].set(0.03 * sin(u, 3), look, look * 0.15);
        p.t[F.body].sy = 1 + 0.015 * sin(u, 3);
        p.t[F.tail].x = 0.1 * Math.max(0, sin(u, 6)) ** 6;
        blink(p, F.eyes, u, 0.15, 0.44, 0.7);
      },
    },
    walk: gait(walk, 0.16 / walk + 0.18, 0.6, 0.035),
    run: { ...gait(run, 0.3, 0.45, 0.05), pose(p, u) { gait(run, 0.3, 0.45, 0.05).pose(p, u); spread(p, true); for (const b of [F.wingL, F.tipL, F.wingR, F.tipR]) p.t[b].size(0.75); flap(p, 0.35 + 0.5 * sin(u, 2), 0.2 * sin(u, 2, -0.15)); p.t[F.body].x = 0.15; p.t[F.neck].x += 0.2; } },
    sit: { seconds: 5, pose(p, u) { spread(p, false); settle(p); p.t[F.head].set(0, 0.7 * sin(u), 0.1 * sin(u, 2)); p.t[F.body].sx = 1.04 + 0.015 * sin(u, 2); blink(p, F.eyes, u, 0.2, 0.55, 0.6); } },
    sleep: {
      seconds: 4,
      pose(p, u) {
        // Puffed up, with the beak tucked back over the shoulder.
        spread(p, false);
        settle(p);
        const b = sin(u);
        p.t[F.body].sx = 1.08 + 0.025 * b;
        p.t[F.body].sy = 1.02 + 0.03 * b;
        p.t[F.neck].set(-0.45, 0.5);
        p.t[F.neck].dy = -0.05 * k;
        p.t[F.head].set(0.45, 1.9);
        p.t[F.eyes].sy = 0.1;
      },
    },
    eat: {
      seconds: 2.6,
      pose(p, u) {
        spread(p, false);
        // Three quick pecks, then a look up.
        const down = key(u, [0, 0], [0.1, 1], [0.66, 1], [0.78, 0], [1, 0]), tap = u > 0.12 && u < 0.66 ? Math.max(0, sin((u - 0.12) / 0.54, 3)) : 0;
        p.t[F.body].x = down * 0.55;
        p.t[F.neck].x = down * peck - tap * 0.25;
        p.t[F.head].set(down * 0.25 + tap * 0.12, (1 - down) * 0.5 * sin(u, 1, 0.1));
        p.t[F.tail].x = -0.2 * down;
        blink(p, F.eyes, u, 0.86);
      },
    },
    play: {
      seconds: 1.8,
      pose(p, u) {
        // Stretches up, beats its wings and settles again.
        const up = key(u, [0, 0], [0.2, 1], [0.7, 1], [0.9, 0], [1, 0]);
        spread(p, up > 0.5);
        flap(p, 0.35 + 0.75 * sin(u, 6), 0.35 * sin(u, 6, -0.15));
        p.t[F.body].x = -0.5 * up;
        p.t[F.neck].x = -0.1 * up;
        p.t[F.head].set(0.45 * up, 0, 0.15 * sin(u, 6) * up);
        p.t[F.tail].y = 0.4 * sin(u, 8);
      },
    },
    guard: {
      seconds: 0.9,
      pose(p, u) {
        // Neck out and wings half open, to look twice the size.
        spread(p, true);
        for (const b of [F.wingL, F.tipL, F.wingR, F.tipR]) p.t[b].size(0.8);
        flap(p, 0.5 + 0.18 * sin(u, 2), 0.25);
        p.t[F.body].x = 0.2;
        p.t[F.body].dy = 0.012 * k * sin(u, 2);
        p.t[F.body].y = 0.08 * sin(u);
        p.t[F.neck].x = 0.35;
        p.t[F.head].x = -0.5;
        p.t[F.tail].x = 0.3;
      },
    },
    flinch: {
      seconds: 0.5,
      pose(p, u) {
        spread(p, true);
        flap(p, 0.9 + 0.4 * sin(u, 3), 0.3 * sin(u, 3, -0.15));
        p.t[F.body].x = -0.45;
        p.t[F.body].dy = -hip * 0.2;
        p.t[F.neck].x = -0.35;
        p.t[F.head].set(-0.1, 0.4, 0.3);
        p.t[F.eyes].sy = 0.1;
      },
    },
    faint: {
      seconds: 1.6,
      pose(p, u) {
        // On its back, feet in the air.
        spread(p, true);
        flap(p, -0.1, 0.1);
        p.t[F.body].x = -Math.PI / 2 - 0.9;
        p.t[F.body].dy = -hip + 0.05 * k;
        p.t[F.neck].x = -0.3;
        p.t[F.eyes].sy = 0.1;
        p.feet = p.feet.map(() => null);
        F.legs.forEach((bone, i) => { p.t[bone].x = 0.15 * (i ? 1 : -1) + 0.1 * Math.max(0, sin(u, 1)) * sin(u, 5); });
      },
    },
    fly: {
      seconds: 1 / beats,
      pose(p, u) {
        spread(p, true);
        settle(p);
        p.t[F.body].dy = 0.03 * k * sin(u, 1, 0.5);
        for (const b of F.legs) { p.t[b].x = 1.3; p.t[b + 1].x = 0.2; p.t[b + 2].x = 0.8; }
        p.t[F.body].x = 0.05;
        p.t[F.neck].x = 0.35;
        p.t[F.head].x = -0.35;
        flap(p, 0.12 + 0.72 * sin(u), 0.55 * sin(u, 1, -0.2));
      },
    },
    glide: {
      seconds: 4,
      pose(p, u) {
        // Leaning into a wide turn to the left, which is the only way they circle.
        spread(p, true);
        settle(p);
        for (const b of F.legs) { p.t[b].x = 1.3; p.t[b + 1].x = 0.2; p.t[b + 2].x = 0.8; }
        p.t[F.body].set(0.04, 0, -0.3 + 0.05 * sin(u));
        p.t[F.neck].x = 0.35;
        p.t[F.head].set(-0.3, 0.25 * sin(u, 1, 0.2), 0.2);
        flap(p, 0.16 + 0.03 * sin(u, 2), -0.12 + 0.04 * sin(u, 2, 0.2));
      },
    },
    swim: {
      seconds: 3,
      pose(p, u) {
        // The water hides the feet. The origin is at the surface.
        spread(p, false);
        p.t[F.body].dy = -hip * (k < 0.5 ? 0.6 : 0.95) + 0.008 * k * sin(u, 2);
        p.t[F.body].set(0.02 * sin(u, 2, 0.2), 0, 0.03 * sin(u));
        p.t[F.head].set(0.05 * sin(u, 2), 0.3 * sin(u));
        p.t[F.tail].y = 0.3 * Math.max(0, sin(u, 1)) * sin(u, 8);
      },
    },
  };
}

export type { Rig };
