import * as THREE from 'three';
import type { V3 } from '../kit/sculpt';
import { type ClipInfo, cos, key, sin, soft, TAU } from './clipKit';
import type { Pose, Reach } from './rig';

/**
 * How people fight with their bare hands: a way of standing for every style in src/shared/fighting.ts, its blows,
 * and what a blow does to whoever gets it. When each blow lands is in src/engine/fight/moves.ts, and
 * models.test.ts checks that something touches the other one at that moment.
 *
 * A blow is a list of moments. Each says what is different from the stance it starts from, so that it
 * begins and ends there by itself and blows can follow each other.
 */

/** A whole body in a few numbers. Angles are in radians, lengths in metres. */
interface Body {
  /** Steps ahead, hops up, and shifts to their left. */
  step: number; hop: number; aside: number;
  /** The whole body: which way it is turned (a full circle for a spin), how far it leans forward, and to the side. */
  turn: number; lean: number; roll: number;
  /** How far the knees are bent. */
  sink: number;
  hips: V3; chest: V3;
  /** On top of looking straight at the other one, which `watch` sees to when it is 1. */
  head: V3; watch: number;
  /** Fists, measured from the feet of someone who stands straight, and which way the elbows point. */
  L: V3; R: V3; elbowL: V3; elbowR: V3;
  /** Feet, on the ground wherever the body goes. With `air` at 1 they go along with the body. */
  footL: V3; footR: V3; air: number;
  /** Toes down, and how far the foot points along the leg instead of lying flat. */
  toesL: number; toesR: number; looseL: number; looseR: number;
  brows: number; lids: number;
}

const BASE: Body = {
  step: 0, hop: 0, aside: 0, turn: 0, lean: 0, roll: 0, sink: 0.07,
  hips: [0, -0.35, 0], chest: [0.08, -0.15, 0], head: [0, 0, 0], watch: 1,
  L: [0.1, 1.06, 0.28], R: [-0.13, 1.03, 0.2], elbowL: [0.7, -0.8, -0.2], elbowR: [-0.7, -0.8, -0.2],
  footL: [0.12, 0.1, 0.14], footR: [-0.13, 0.1, -0.13], air: 0, toesL: 0, toesR: 0, looseL: 0, looseR: 0,
  brows: -0.012, lids: 1,
};
const body = (b: Partial<Body>): Body => ({ ...BASE, ...b });

/** How each style stands. */
const STANCES = {
  /** Straight-backed, like a boxer with a moustache in an old photograph. */
  box: body({ sink: 0.045, hips: [0, -0.42, 0], chest: [-0.06, -0.2, 0], head: [-0.1, 0, 0], L: [0.05, 1.02, 0.36], R: [-0.08, 0.98, 0.24], elbowL: [0.5, -1, 0], elbowR: [-0.5, -1, 0] }),
  /** Low and wide, side on, an open hand ahead and a fist at the hip. */
  dojo: body({ sink: 0.135, hips: [0, -0.75, 0], chest: [0, -0.1, 0], L: [0.02, 1.0, 0.36], R: [-0.2, 0.74, 0.06], elbowL: [0.5, -1, 0], elbowR: [-0.5, -0.3, -1], footL: [0.09, 0.1, 0.25], footR: [-0.13, 0.1, -0.22] }),
  /** Up on the toes, hands low, ready to hop. */
  kicks: body({ sink: 0.05, hips: [-0.05, -0.6, 0], chest: [0.1, -0.1, 0], L: [0.17, 0.86, 0.26], R: [-0.12, 0.98, 0.2], footL: [0.09, 0.13, 0.13], footR: [-0.1, 0.12, -0.13], toesL: 0.3, toesR: 0.3 }),
  /** Square, broad and hunched. Arms like a gorilla. */
  heavy: body({ sink: 0.1, hips: [0.1, -0.12, 0], chest: [0.24, -0.05, 0], head: [-0.2, 0, 0], L: [0.38, 0.76, 0.17], R: [-0.38, 0.76, 0.17], elbowL: [1, 0.1, -0.3], elbowR: [-1, 0.1, -0.3], footL: [0.2, 0.1, 0.06], footR: [-0.2, 0.1, -0.05] }),
  /** Ducked down behind busy fingers. */
  sly: body({ sink: 0.16, hips: [0.3, -0.3, 0], chest: [0.3, -0.1, 0], head: [-0.42, 0, 0], L: [0.12, 0.84, 0.34], R: [-0.13, 0.8, 0.28], footL: [0.17, 0.1, 0.13], footR: [-0.15, 0.1, -0.13] }),
};
type Stance = keyof typeof STANCES;

const at = new THREE.Vector3(), euler = new THREE.Euler(), quaternion = new THREE.Quaternion();
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Puts a body into a pose. */
function put(p: Pose, b: Body) {
  p.root.set(b.lean, b.turn, b.roll);
  p.root.dx = b.aside;
  p.root.dy = b.hop;
  p.root.dz = b.step;
  p.hips.set(...b.hips);
  p.hips.dy = -b.sink;
  p.chest.set(...b.chest);
  p.head.set(b.head[0], b.head[1] - (b.hips[1] + b.chest[1]) * b.watch, b.head[2]);
  quaternion.setFromEuler(euler.set(b.lean, b.turn, b.roll, 'YXZ'));
  const hand = (v: V3, elbow: V3): Reach => {
    at.set(...v).applyQuaternion(quaternion);
    const bend = new THREE.Vector3(...elbow).applyQuaternion(quaternion);
    return { x: at.x + b.aside, y: at.y + b.hop, z: at.z + b.step, bend: [bend.x, bend.y, bend.z] };
  };
  p.handL = hand(b.L, b.elbowL);
  p.handR = hand(b.R, b.elbowR);
  const foot = (v: V3): Reach => {
    at.set(...v).applyQuaternion(quaternion);
    const c = Math.cos(b.turn), s = Math.sin(b.turn), k = b.air;
    return { x: mix(v[0] * c + v[2] * s, at.x + b.aside, k), y: mix(v[1], at.y + b.hop, k), z: mix(v[2] * c - v[0] * s, at.z + b.step, k) };
  };
  p.footL = foot(b.footL);
  p.footR = foot(b.footR);
  p.flatL = b.toesL;
  p.flatR = b.toesR;
  p.looseL = b.looseL;
  p.looseR = b.looseR;
  p.brows.dy = b.brows;
  p.eyes.sy = b.lids;
}

/** Halfway between two bodies, or any other share of the way. */
function between(a: Body, b: Body, k: number): Body {
  const out = { ...a };
  for (const key of Object.keys(a) as (keyof Body)[]) {
    const from = a[key], to = b[key];
    if (typeof from === 'number') (out[key] as number) = mix(from, to as number, k);
    else (out[key] as V3) = [mix(from[0], (to as V3)[0], k), mix(from[1], (to as V3)[1], k), mix(from[2], (to as V3)[2], k)];
  }
  return out;
}

type Moment = readonly [seconds: number, body: Partial<Body>, how?: 'fast' | 'slow' | 'line'];
/** From the stance through every moment and back to it. */
function through(stance: Stance, t: number, seconds: number, moments: readonly Moment[], end: Partial<Body> = {}): Body {
  const rest = STANCES[stance], all: Moment[] = [[0, {}], ...moments, [seconds, end]];
  let i = 1;
  while (i < all.length - 1 && t > all[i][0]) i++;
  const [from, before] = all[i - 1], [to, after, how] = all[i];
  return between({ ...rest, ...before }, { ...rest, ...after }, key(t, [[from, 0], [to, 1, how]]));
}

const blow = (stance: Stance, seconds: number, moments: readonly Moment[], end?: Partial<Body>, mood: ClipInfo['mood'] = 'angry'): ClipInfo => ({
  seconds, mood, empty: true, pose: (p, _, t) => put(p, through(stance, t, seconds, moments, end)),
});
/** Standing ready, over and over. `move` changes the stance a little for every moment of the loop. */
const ready = (stance: Stance, seconds: number, move: (b: Body, u: number) => void, mood: ClipInfo['mood'] = 'angry'): ClipInfo => ({
  seconds, mood, empty: true,
  pose(p, u) {
    const b = structuredClone(STANCES[stance]);
    move(b, u);
    put(p, b);
  },
});
/** Something that happens to somebody, from an ordinary way of standing. */
const taken = (seconds: number, moments: readonly Moment[], mood: ClipInfo['mood'] = 'gasp'): ClipInfo => ({ ...blow('box', seconds, moments, undefined, mood), once: true, empty: false });

export const FIGHTING = {
  // --- Fisticuffs: what everybody can do -----------------------------------
  'guard-box': ready('box', 1.6, (b, u) => {
    // Fists going round and round, one after the other.
    b.L = [0.05 + cos(u, 2) * 0.02, 1.02 + sin(u, 2) * 0.05, 0.36 + cos(u, 2) * 0.05];
    b.R = [-0.08 + cos(u, 2) * 0.02, 0.98 - sin(u, 2) * 0.05, 0.24 - cos(u, 2) * 0.05];
    b.sink += Math.abs(sin(u)) * 0.02;
    b.step = sin(u) * 0.02;
    b.chest = [b.chest[0], b.chest[1] + sin(u) * 0.05, 0];
  }),
  jab: blow('box', 0.9, [
    [0.12, { step: -0.02, chest: [-0.04, 0.05, 0], L: [0.08, 1.04, 0.24] }],
    [0.27, { step: 0.19, sink: 0.06, hips: [0.04, -0.6, 0], chest: [0.1, -0.5, 0], L: [0.0, 1.2, 0.62], elbowL: [1, -0.3, 0], footL: [0.1, 0.1, 0.3] }, 'fast'],
    [0.36, { step: 0.19, sink: 0.06, hips: [0.04, -0.6, 0], chest: [0.1, -0.5, 0], L: [0.0, 1.2, 0.62], elbowL: [1, -0.3, 0], footL: [0.1, 0.1, 0.3] }],
  ]),
  punch: blow('box', 1.5, [
    [0.07, { chest: [-0.04, 0, 0] }],
    [0.18, { step: 0.15, hips: [0.04, -0.6, 0], chest: [0.08, -0.45, 0], L: [0.0, 1.2, 0.62], elbowL: [1, -0.3, 0], footL: [0.1, 0.1, 0.27] }, 'fast'],
    [0.27, { step: 0.15, hips: [0.04, -0.6, 0], chest: [0.08, -0.45, 0], L: [0.0, 1.2, 0.62], elbowL: [1, -0.3, 0], footL: [0.1, 0.1, 0.27] }],
    [0.52, { step: 0.08, hips: [0, -0.62, 0], chest: [-0.02, -0.5, 0], R: [-0.2, 1.02, 0.08], footL: [0.1, 0.1, 0.27] }],
    [0.68, { step: 0.26, sink: 0.08, hips: [0.06, 0.3, 0], chest: [0.16, 0.5, 0], R: [0.0, 1.22, 0.7], elbowR: [-1, -0.2, 0], footL: [0.1, 0.1, 0.3], footR: [-0.12, 0.14, -0.08], toesR: 0.6 }, 'fast'],
    [0.82, { step: 0.26, sink: 0.08, hips: [0.06, 0.3, 0], chest: [0.16, 0.5, 0], R: [0.0, 1.22, 0.7], elbowR: [-1, -0.2, 0], footL: [0.1, 0.1, 0.3], footR: [-0.12, 0.14, -0.08], toesR: 0.6 }],
  ]),
  hook: blow('box', 1.15, [
    [0.32, { hips: [0, -0.7, 0], chest: [0, -0.6, -0.1], R: [-0.42, 1.08, -0.05], elbowR: [-1, 0, -0.5] }],
    [0.46, { step: 0.2, sink: 0.09, hips: [0.05, 0.1, 0], chest: [0.12, 0.1, 0.05], R: [-0.4, 1.2, 0.3], elbowR: [-1, 0.2, 0], footL: [0.12, 0.1, 0.28] }, 'slow'],
    [0.55, { step: 0.24, sink: 0.09, hips: [0.05, 0.5, 0], chest: [0.12, 0.7, 0.1], R: [0.04, 1.22, 0.64], elbowR: [-1, 0.2, 0.2], footL: [0.12, 0.1, 0.28], footR: [-0.12, 0.14, -0.1], toesR: 0.6 }, 'line'],
    [0.7, { step: 0.22, sink: 0.09, hips: [0.05, 0.6, 0], chest: [0.12, 0.8, 0.12], R: [0.3, 1.14, 0.46], elbowR: [-1, 0.2, 0.2], footL: [0.12, 0.1, 0.28], footR: [-0.12, 0.14, -0.1], toesR: 0.6 }],
  ]),
  'gut-punch': blow('box', 1.05, [
    [0.26, { sink: 0.17, hips: [0.15, -0.6, 0], chest: [0.2, -0.5, 0], R: [-0.24, 0.72, -0.02], elbowR: [-0.6, 0, -1] }],
    [0.4, { step: 0.26, sink: 0.17, hips: [0.2, 0.25, 0], chest: [0.3, 0.4, 0], R: [0.0, 0.74, 0.66], elbowR: [-1, -0.2, -0.2], footL: [0.13, 0.1, 0.34], footR: [-0.13, 0.14, -0.1], toesR: 0.6 }, 'fast'],
    [0.56, { step: 0.26, sink: 0.17, hips: [0.2, 0.25, 0], chest: [0.3, 0.4, 0], R: [0.0, 0.74, 0.66], elbowR: [-1, -0.2, -0.2], footL: [0.13, 0.1, 0.34], footR: [-0.13, 0.14, -0.1], toesR: 0.6 }],
  ]),
  uppercut: blow('box', 1.35, [
    // All the way down, and all the way up.
    [0.36, { sink: 0.24, hips: [0.25, -0.7, 0], chest: [0.3, -0.5, -0.15], R: [-0.24, 0.5, -0.02], elbowR: [-0.8, 0, -1], step: 0.05 }],
    [0.52, { step: 0.42, hop: 0.02, sink: 0.03, hips: [-0.05, 0.2, 0], chest: [-0.08, 0.45, 0], R: [-0.02, 1.16, 0.34], elbowR: [-0.4, -1, 0.3], footL: [0.12, 0.1, 0.42], footR: [-0.1, 0.15, 0.18], toesR: 0.7 }, 'slow'],
    [0.7, { step: 0.42, hop: 0.16, sink: 0, hips: [-0.12, 0.4, 0], chest: [-0.22, 0.6, 0], head: [-0.25, 0, 0], R: [-0.02, 1.36, 0.22], elbowR: [-0.4, -1, 0.3], footL: [0.1, 0.26, 0.42], footR: [-0.1, 0.24, 0.26], toesL: 0.7, toesR: 0.8 }, 'fast'],
    [0.95, { step: 0.18, sink: 0.12, hips: [0.08, 0, 0], chest: [0.1, 0.1, 0], R: [-0.06, 1.12, 0.26], footL: [0.12, 0.1, 0.26], footR: [-0.12, 0.1, 0] }],
  ]),
  /** A push with the sole of the foot, for anybody who feels like it. */
  kick: blow('box', 1.4, [
    [0.36, { step: 0.14, hips: [-0.1, -0.1, 0], chest: [0.12, 0, 0], footL: [0.06, 0.1, 0.12], footR: [-0.08, 0.42, 0.26], looseR: 0.7, L: [0.2, 0.98, 0.24], R: [-0.24, 0.9, 0.1] }],
    [0.58, { step: 0.24, hop: 0.02, hips: [-0.42, 0.1, 0], chest: [0.12, 0.05, 0], footL: [0.05, 0.12, 0.2], toesL: 0.2, footR: [-0.02, 0.8, 0.8], looseR: 1, L: [0.3, 0.92, 0.14], R: [-0.34, 0.8, -0.1] }, 'fast'],
    [0.72, { step: 0.24, hop: 0.02, hips: [-0.42, 0.1, 0], chest: [0.12, 0.05, 0], footL: [0.05, 0.12, 0.2], toesL: 0.2, footR: [-0.02, 0.8, 0.8], looseR: 1, L: [0.3, 0.92, 0.14], R: [-0.34, 0.8, -0.1] }],
    [0.95, { step: 0.08, hips: [-0.1, 0, 0], footL: [0.06, 0.1, 0.12], footR: [-0.08, 0.36, 0.2], looseR: 0.6 }],
  ]),

  // --- Martial arts: for whoever spends their days at the dojo -------------
  'guard-dojo': ready('dojo', 2.4, (b, u) => {
    // Hardly moves. Only the open hand draws a slow circle.
    b.L = [0.02 + cos(u) * 0.025, 1.0 + sin(u) * 0.03, 0.36];
    b.sink += 0.008 * sin(u);
    b.chest = [0.012 * sin(u), b.chest[1], 0];
  }, 'calm'),
  'palm-strike': blow('dojo', 1, [
    [0.2, { chest: [0, -0.35, 0], R: [-0.24, 0.8, -0.04], sink: 0.16 }],
    [0.36, { step: 0.24, sink: 0.17, hips: [0.02, 0.1, 0], chest: [0.06, 0.45, 0], R: [0.0, 1.05, 0.7], elbowR: [-1, -0.3, 0], L: [0.22, 0.76, 0.04], elbowL: [0.5, -0.3, -1], footL: [0.12, 0.1, 0.42] }, 'fast'],
    [0.6, { step: 0.24, sink: 0.17, hips: [0.02, 0.1, 0], chest: [0.06, 0.45, 0], R: [0.0, 1.05, 0.7], elbowR: [-1, -0.3, 0], L: [0.22, 0.76, 0.04], elbowL: [0.5, -0.3, -1], footL: [0.12, 0.1, 0.42] }],
  ]),
  'knife-hand': blow('dojo', 1.05, [
    // From behind the ear, down onto the neck.
    [0.3, { sink: 0.1, chest: [-0.05, 0.5, 0], L: [-0.2, 1.36, 0.16], elbowL: [0.6, 0.2, 0.6], R: [-0.02, 0.98, 0.32] }],
    [0.44, { step: 0.24, sink: 0.15, hips: [0, -0.7, 0], chest: [0.05, -0.35, 0], L: [0.04, 1.16, 0.6], elbowL: [1, -0.2, 0], footL: [0.1, 0.1, 0.42] }, 'slow'],
    [0.64, { step: 0.24, sink: 0.15, hips: [0, -0.8, 0], chest: [0.05, -0.5, 0], L: [0.16, 1.08, 0.52], elbowL: [1, -0.2, 0], footL: [0.1, 0.1, 0.42] }],
  ]),
  'side-kick': blow('dojo', 1.35, [
    // The knee comes up, the hips turn over, and the whole leg goes out like a piston.
    [0.34, { step: 0.12, sink: 0.05, hips: [0, 1.0, -0.15], chest: [0, -0.2, -0.05], footL: [0.03, 0.1, 0.16], footR: [-0.02, 0.5, 0.22], looseR: 1, L: [0.22, 1.0, 0.2], R: [-0.1, 0.98, 0.26] }],
    [0.52, { step: 0.26, sink: 0.02, hips: [0, 1.4, -0.5], chest: [0, -0.35, -0.12], head: [0, 0, 0.4], footL: [0.03, 0.1, 0.22], footR: [0, 0.86, 0.84], looseR: 1, L: [0.3, 0.98, 0.0], R: [-0.14, 0.86, 0.2] }, 'fast'],
    [0.72, { step: 0.26, sink: 0.02, hips: [0, 1.4, -0.5], chest: [0, -0.35, -0.12], head: [0, 0, 0.4], footL: [0.03, 0.1, 0.22], footR: [0, 0.86, 0.84], looseR: 1, L: [0.3, 0.98, 0.0], R: [-0.14, 0.86, 0.2] }],
    [0.96, { step: 0.12, sink: 0.05, hips: [0, 0.8, -0.1], chest: [0, -0.2, -0.05], footL: [0.05, 0.1, 0.18], footR: [-0.04, 0.42, 0.18], looseR: 0.9, L: [0.2, 1.0, 0.24], R: [-0.12, 0.9, 0.22] }],
  ]),
  roundhouse: {
    seconds: 1.4, mood: 'angry', empty: true,
    pose(p, _, t) {
      // Once all the way round, with the leg out in the second half.
      const b = through('dojo', t, 1.4, [
        [0.24, { sink: 0.15, chest: [0, 0.4, 0], L: [-0.05, 0.9, 0.26], R: [-0.1, 0.86, 0.22] }],
        [0.52, { step: 0.14, sink: 0.03, watch: 0.2, hips: [-0.15, 0, 0.25], footL: [0.03, 0.12, 0.05], toesL: 0.3, footR: [-0.12, 0.72, -0.34], looseR: 1, L: [0.3, 1.02, 0.08], R: [-0.3, 0.98, 0.05] }],
        // Around the side: straight through, the foot would pass the hip and the knee would flip over.
        [0.585, { step: 0.24, hop: 0.05, sink: 0.01, watch: 0.4, hips: [-0.28, 0, 0.18], chest: [0.05, 0, 0], footL: [0.025, 0.17, 0.12], toesL: 0.35, footR: [-0.5, 0.76, 0.2], looseR: 1, L: [0.32, 1.0, 0.02], R: [-0.32, 0.95, -0.01] }, 'line'],
        [0.66, { step: 0.34, hop: 0.12, sink: 0, watch: 0.6, hips: [-0.42, 0, 0.1], chest: [0.1, 0, 0], footL: [0.02, 0.24, 0.2], toesL: 0.4, footR: [-0.02, 1.14, 0.9], looseR: 1, L: [0.34, 0.98, -0.04], R: [-0.34, 0.92, -0.08] }, 'line'],
        [0.8, { step: 0.26, hop: 0.05, sink: 0.02, watch: 0.6, hips: [-0.2, 0, -0.1], footL: [0.03, 0.17, 0.16], toesL: 0.3, footR: [0.1, 0.8, 0.6], looseR: 1, L: [0.32, 1.0, 0.02], R: [-0.3, 0.94, 0] }, 'line'],
        [1.05, { step: 0.08, sink: 0.12, footR: [-0.12, 0.12, -0.05], toesR: 0.2 }],
      ]);
      b.turn = key(t, [[0.14, 0], [0.62, TAU * 0.96, 'slow'], [0.72, TAU * 1.03, 'line'], [1.1, TAU], [1.4, TAU]]);
      put(p, b);
    },
  },
  /** For masters: three steps' worth of air, and the heel first. */
  'flying-kick': blow('dojo', 1.5, [
    [0.34, { sink: 0.26, chest: [0.25, -0.1, 0], L: [0.2, 0.74, -0.1], R: [-0.24, 0.72, -0.14], elbowL: [0.5, 0, -1] }],
    [0.6, { step: 0.3, hop: 0.42, lean: -0.22, sink: 0, hips: [-0.1, 0.9, -0.2], chest: [0, -0.2, -0.1], air: 1, footL: [0.06, 0.4, 0.04], looseL: 1, footR: [-0.04, 0.78, 0.4], looseR: 1, L: [0.24, 1.02, 0.02], R: [-0.16, 0.92, 0.16] }],
    [0.7, { step: 0.44, hop: 0.46, lean: -0.3, sink: 0, hips: [-0.1, 1.2, -0.45], chest: [0, -0.3, -0.1], head: [0.1, 0, 0.3], air: 1, footL: [0.06, 0.38, 0.02], looseL: 1, footR: [0, 0.76, 0.5], looseR: 1, L: [0.3, 1.0, -0.04], R: [-0.14, 0.9, 0.2] }, 'fast'],
    [0.84, { step: 0.42, hop: 0.36, lean: -0.26, sink: 0, hips: [-0.1, 1.2, -0.4], chest: [0, -0.3, -0.1], head: [0.1, 0, 0.3], air: 1, footL: [0.06, 0.34, 0.02], looseL: 1, footR: [0, 0.74, 0.48], looseR: 1, L: [0.3, 1.0, -0.04], R: [-0.14, 0.9, 0.2] }],
    [1.06, { step: 0.26, sink: 0.24, chest: [0.25, 0, 0], footL: [0.12, 0.1, 0.32], footR: [-0.13, 0.1, 0.02], L: [0.25, 0.8, 0.15], R: [-0.26, 0.78, 0.1] }],
  ]),
  bow: {
    seconds: 2.4, once: true, mood: 'calm', empty: true,
    pose(p, _, t) {
      // Heels together, fist in the palm, and down.
      const k = key(t, [[0.3, 0], [0.9, 1], [1.4, 1], [2, 0]]);
      const b = body({ sink: 0.01, hips: [0.35 * k, 0, 0], chest: [0.45 * k, 0, 0], head: [0.2 * k, 0, 0], brows: 0, lids: 1 - 0.85 * k });
      b.L = [0.035, 1.0 - 0.24 * k, 0.24 + 0.3 * k];
      b.R = [-0.035, 1.0 - 0.24 * k, 0.24 + 0.3 * k];
      b.elbowL = [1, -0.2, 0];
      b.elbowR = [-1, -0.2, 0];
      b.footL = [0.075, 0.1, 0];
      b.footR = [-0.075, 0.1, 0];
      b.step = -0.1 * k;
      put(p, b);
    },
  },

  // --- High kicks: for whoever is always on their feet ----------------------
  'guard-kicks': ready('kicks', 1.2, (b, u) => {
    // Two hops, and on the second one a knee comes up.
    const hop = Math.abs(sin(u)) ** 0.7 * 0.055, knee = soft(Math.sin(Math.max(0, u - 0.5) * TAU));
    b.hop = hop;
    b.sink += 0.03 * (1 - hop / 0.055);
    b.footL = [0.09, 0.12 + hop + knee * 0.2, 0.13 + knee * 0.05];
    b.looseL = knee * 0.6;
    b.footR = [-0.1, 0.12 + hop, -0.13];
    b.L = [0.17, 0.86 - hop * 0.6, 0.26];
    b.R = [-0.12, 0.98 - hop * 0.6, 0.2];
    b.aside = sin(u) * 0.015;
  }),
  'quick-kicks': {
    seconds: 1.8, mood: 'angry', empty: true,
    pose(p, _, t) {
      // One leg stays up and goes off like a sewing machine.
      const b = through('kicks', t, 1.8, [
        [0.3, { step: 0.24, sink: 0.01, hips: [-0.2, 0.3, 0.12], chest: [0.05, -0.1, 0.05], footL: [0.03, 0.12, 0.2], toesL: 0.2, footR: [-0.06, 0.55, 0.42], looseR: 1, L: [0.3, 1.0, 0.02], R: [-0.28, 0.9, 0.0] }],
        [1.42, { step: 0.24, sink: 0.01, hips: [-0.2, 0.3, 0.12], chest: [0.05, -0.1, 0.05], footL: [0.03, 0.12, 0.2], toesL: 0.2, footR: [-0.06, 0.55, 0.42], looseR: 1, L: [0.3, 1.0, 0.02], R: [-0.28, 0.9, 0.0] }],
      ]);
      const on = key(t, [[0.28, 0], [0.36, 1], [1.3, 1], [1.42, 0]]);
      // Out at 0.4 s and every 0.2 s after that.
      const out = on * (0.5 + 0.5 * Math.cos(((t - 0.4) / 0.2) * TAU)), n = Math.round((t - 0.4) / 0.2);
      const high = [0.82, 0.62, 0.94, 0.7, 0.9][Math.max(0, Math.min(4, n))];
      b.footR = [mix(b.footR[0], 0.02 + (n % 2 ? 0.05 : -0.05), out), mix(b.footR[1], high, out), mix(b.footR[2], 0.82, out)];
      b.hips = [b.hips[0] - 0.18 * out, b.hips[1] + 0.15 * out, b.hips[2]];
      b.L = [b.L[0], b.L[1] + 0.03 * out, b.L[2] - 0.04 * out];
      b.chest = [b.chest[0] + 0.08 * out, b.chest[1], b.chest[2]];
      put(p, b);
    },
  },
  'high-kick': blow('kicks', 1.2, [
    // Off the ground, and the toes under the chin.
    [0.2, { sink: 0.18, chest: [0.2, 0, 0], L: [0.24, 0.72, -0.06], R: [-0.24, 0.74, -0.08], footL: [0.09, 0.1, 0.13], footR: [-0.1, 0.1, -0.13], toesL: 0, toesR: 0 }],
    [0.34, { step: 0.16, hop: 0.24, sink: 0, hips: [-0.3, 0.1, 0], chest: [0.15, 0, 0], footL: [0.07, 0.5, 0.2], looseL: 1, footR: [-0.08, 0.36, 0.1], looseR: 1, L: [0.32, 0.98, 0.0], R: [-0.32, 0.94, 0.0] }],
    [0.44, { step: 0.42, hop: 0.38, sink: 0, hips: [-0.7, 0.1, 0], chest: [0.25, 0, 0], footL: [0.07, 0.6, 0.36], looseL: 1, footR: [-0.02, 1.36, 0.78], looseR: 1, L: [0.36, 0.98, -0.1], R: [-0.36, 0.92, -0.12] }, 'fast'],
    [0.56, { step: 0.42, hop: 0.36, sink: 0, hips: [-0.75, 0.1, 0], chest: [0.25, 0, 0], footL: [0.07, 0.5, 0.34], looseL: 1, footR: [-0.02, 1.4, 0.66], looseR: 1, L: [0.36, 0.98, -0.1], R: [-0.36, 0.92, -0.12] }],
    [0.66, { step: 0.32, hop: 0.2, sink: 0.05, hips: [-0.4, 0, 0], chest: [0.22, 0, 0], footL: [0.09, 0.3, 0.28], looseL: 0.6, footR: [-0.06, 0.72, 0.6], looseR: 1, L: [0.3, 0.9, 0], R: [-0.3, 0.88, 0] }],
    [0.8, { step: 0.18, sink: 0.16, chest: [0.2, 0, 0], footL: [0.1, 0.1, 0.22], footR: [-0.1, 0.12, 0.04], toesL: 0, toesR: 0.1, L: [0.26, 0.82, 0.14], R: [-0.24, 0.82, 0.1] }],
  ]),
  'heel-drop': blow('kicks', 1.45, [
    // Straight up past the ear, and down like an axe.
    [0.26, { sink: 0.1, step: 0.02, hips: [0, -0.4, 0], footR: [-0.1, 0.12, -0.2] }],
    [0.39, { step: 0.06, sink: 0.05, hips: [-0.35, 0, 0], chest: [0.15, 0, 0], footL: [0.07, 0.1, 0.02], footR: [-0.09, 0.56, 0.44], looseR: 1 }, 'line'],
    [0.52, { step: 0.12, hop: 0.12, sink: 0, hips: [-0.75, 0.1, 0], chest: [0.35, 0, 0], footL: [0.05, 0.22, 0.1], toesL: 0.8, footR: [-0.05, 1.16, 0.34], looseR: 1, L: [0.34, 1.02, -0.02], R: [-0.34, 0.96, -0.06] }],
    [0.62, { step: 0.2, hop: 0.24, sink: 0, hips: [-0.75, 0.1, 0], chest: [0.3, 0, 0], footL: [0.05, 0.34, 0.14], toesL: 0.9, footR: [-0.04, 1.32, 0.42], looseR: 1, L: [0.36, 1.06, -0.02], R: [-0.36, 1.0, -0.06] }],
    [0.74, { step: 0.3, hop: 0.18, sink: 0, hips: [-0.5, 0.1, 0], chest: [0.35, 0, 0], footL: [0.05, 0.28, 0.16], toesL: 0.8, footR: [-0.02, 1.02, 0.72], looseR: 1, L: [0.34, 0.9, -0.12], R: [-0.34, 0.86, -0.14] }, 'slow'],
    [0.9, { step: 0.26, sink: 0.12, hips: [0.1, 0, 0], chest: [0.35, 0, 0], footL: [0.07, 0.1, 0.12], footR: [-0.08, 0.14, 0.46], toesL: 0.2, toesR: -0.2, L: [0.28, 0.8, 0.05], R: [-0.28, 0.78, 0.02] }],
  ]),
  /** For masters: two turns in the air, a foot out all the way. */
  'whirl-kick': {
    seconds: 1.8, mood: 'joy', empty: true,
    pose(p, _, t) {
      const spinning: Partial<Body> = { step: 0.26, hop: 0.3, sink: 0, watch: 0, roll: 0, hips: [-0.2, 0, 0.12], chest: [0.05, 0, 0], air: 1, footL: [0.06, 0.3, -0.06], looseL: 1, footR: [-0.04, 0.72, 0.52], looseR: 1, L: [0.4, 1.06, 0.02], R: [-0.4, 1.06, 0.02], elbowL: [0, -1, -0.3], elbowR: [0, -1, -0.3], toesL: 0, toesR: 0 };
      const b = through('kicks', t, 1.8, [
        [0.26, { sink: 0.2, chest: [0.2, 0.7, 0], L: [-0.1, 0.8, 0.28], R: [-0.3, 0.78, 0.0], footL: [0.09, 0.1, 0.13], footR: [-0.1, 0.1, -0.13] }],
        [0.48, spinning],
        [1.18, { ...spinning, hop: 0.26, step: 0.3 }],
        [1.42, { step: 0.12, sink: 0.18, chest: [0.2, 0, 0], L: [0.3, 0.86, 0.12], R: [-0.3, 0.86, 0.08], footL: [0.12, 0.1, 0.18], footR: [-0.12, 0.1, -0.02] }],
      ]);
      // Faces ahead again at 0.65 s and at 1.05 s.
      b.turn = key(t, [[0.2, 0], [0.45, TAU * 0.5, 'slow'], [1.25, TAU * 2.5, 'line'], [1.5, TAU * 3, 'fast'], [1.8, TAU * 3]]);
      b.hop += Math.max(0, Math.sin(((t - 0.45) / 0.8) * TAU * 2)) * (t > 0.45 && t < 1.25 ? 0.04 : 0);
      put(p, b);
    },
  },
  /** Loosening up: a leg swings while the arms keep the balance. */
  limber: ready('kicks', 1.6, (b, u) => {
    const s = sin(u);
    b.sink = 0.02;
    b.hips = [-0.12 * Math.max(0, s), -0.1, 0];
    b.footL = [0.05, 0.12, 0.02];
    b.footR = [-0.1, 0.3 + 0.32 * Math.max(0, s) + 0.06 * Math.max(0, -s), 0.12 + 0.46 * s];
    b.looseR = 1;
    b.L = [0.34, 0.86, 0.12 * s];
    b.R = [-0.34, 0.86, -0.18 * s];
    b.toesL = 0.15;
  }, 'happy'),

  // --- Heavy hitting: for whoever swings an axe, a pick or a hammer all day --
  'guard-heavy': ready('heavy', 1.8, (b, u) => {
    // From one foot to the other.
    const s = sin(u);
    b.aside = s * 0.05;
    b.roll = 0;
    b.hips = [b.hips[0], b.hips[1], -s * 0.07];
    b.chest = [b.chest[0] + 0.03 * sin(u, 2), b.chest[1] + s * 0.12, s * 0.06];
    b.footL = [0.2, 0.1 + 0.07 * Math.max(0, -s), 0.06];
    b.footR = [-0.2, 0.1 + 0.07 * Math.max(0, s), -0.05];
    b.L = [0.38, 0.76 + s * 0.05, 0.17 - s * 0.05];
    b.R = [-0.38, 0.76 - s * 0.05, 0.17 + s * 0.05];
  }),
  haymaker: blow('heavy', 1.55, [
    // Wound up from last week.
    [0.3, { step: -0.05, hips: [0, -0.5, 0], chest: [0, -0.5, 0], R: [-0.44, 0.9, -0.2], elbowR: [-1, 0, -0.6] }],
    [0.56, { step: -0.04, sink: 0.12, hips: [-0.05, -0.7, 0], chest: [-0.12, -0.85, -0.15], R: [-0.34, 1.28, -0.22], elbowR: [-1, 0.3, -0.6], L: [0.3, 0.98, 0.3], footR: [-0.2, 0.1, -0.14] }],
    [0.72, { step: 0.26, sink: 0.1, hips: [0.1, 0.1, 0], chest: [0.2, 0.2, 0.08], R: [-0.44, 1.22, 0.42], elbowR: [-1, 0.2, 0], footL: [0.2, 0.1, 0.28] }, 'slow'],
    [0.78, { step: 0.3, sink: 0.1, hips: [0.1, 0.45, 0], chest: [0.25, 0.6, 0.12], R: [0.0, 1.2, 0.74], elbowR: [-1, 0.2, 0.2], footL: [0.2, 0.1, 0.28], footR: [-0.2, 0.14, -0.05], toesR: 0.6 }, 'line'],
    [0.98, { step: 0.3, sink: 0.13, hips: [0.15, 0.8, 0], chest: [0.35, 0.9, 0.2], watch: 0.7, R: [0.42, 0.96, 0.4], elbowR: [-1, 0.2, 0.2], footL: [0.2, 0.1, 0.28], footR: [-0.18, 0.14, 0], toesR: 0.6 }],
  ]),
  'hammer-fists': blow('heavy', 1.5, [
    // Both hands together, up over the head, and down.
    [0.5, { sink: 0.02, hop: 0.02, hips: [-0.1, 0, 0], chest: [-0.3, 0, 0], head: [0.05, 0, 0], L: [0.05, 1.56, -0.06], R: [-0.05, 1.56, -0.06], elbowL: [1, 0.3, 0.4], elbowR: [-1, 0.3, 0.4], step: -0.03 }],
    [0.6, { step: 0.08, hop: 0.1, sink: 0, hips: [-0.1, 0, 0], chest: [-0.32, 0, 0], head: [0.1, 0, 0], L: [0.05, 1.58, -0.04], R: [-0.05, 1.58, -0.04], elbowL: [1, 0.3, 0.4], elbowR: [-1, 0.3, 0.4], footL: [0.18, 0.2, 0.12], footR: [-0.18, 0.18, 0.02], toesL: 0.6, toesR: 0.6 }],
    [0.74, { step: 0.28, sink: 0.08, hips: [0.15, 0, 0], chest: [0.4, 0, 0], L: [0.05, 1.28, 0.62], R: [-0.05, 1.28, 0.62], elbowL: [1, 0, 0], elbowR: [-1, 0, 0], footL: [0.2, 0.1, 0.32], footR: [-0.2, 0.1, 0.05] }, 'slow'],
    [0.92, { step: 0.26, sink: 0.18, hips: [0.3, 0, 0], chest: [0.55, 0, 0], head: [-0.4, 0, 0], L: [0.06, 0.74, 0.44], R: [-0.06, 0.74, 0.44], elbowL: [1, 0, 0], elbowR: [-1, 0, 0], footL: [0.2, 0.1, 0.32], footR: [-0.2, 0.1, 0.05] }, 'fast'],
  ]),
  headbutt: blow('heavy', 1.25, [
    [0.34, { step: 0.02, hips: [-0.15, 0, 0], chest: [-0.35, 0, 0], head: [-0.35, 0, 0], L: [0.36, 0.8, -0.08], R: [-0.36, 0.8, -0.08] }],
    [0.5, { step: 0.34, sink: 0.05, hips: [0.3, 0, 0], chest: [0.4, 0, 0], head: [0.35, 0, 0], L: [0.4, 0.66, -0.22], R: [-0.4, 0.66, -0.22], elbowL: [1, 0, -1], elbowR: [-1, 0, -1], footL: [0.18, 0.1, 0.4], footR: [-0.18, 0.1, 0.0], lids: 0.1 }, 'slow'],
    [0.62, { step: 0.34, sink: 0.05, hips: [0.3, 0, 0], chest: [0.42, 0, 0], head: [0.35, 0, 0], L: [0.4, 0.66, -0.22], R: [-0.4, 0.66, -0.22], elbowL: [1, 0, -1], elbowR: [-1, 0, -1], footL: [0.18, 0.1, 0.4], footR: [-0.18, 0.1, 0.0], lids: 0.1 }],
    // That hurt a little.
    [0.95, { step: 0.12, chest: [0.05, 0, 0.08], head: [-0.1, 0.1, 0.2], footL: [0.2, 0.1, 0.18], footR: [-0.2, 0.1, 0.02], lids: 0.4 }],
  ]),
  /** For masters: straight through. */
  'shoulder-barge': blow('heavy', 1.4, [
    [0.3, { step: -0.1, sink: 0.2, hips: [0.2, -0.7, 0], chest: [0.3, -0.4, 0], footR: [-0.2, 0.1, -0.24], L: [0.16, 0.8, 0.24], R: [-0.36, 0.74, 0.0] }],
    [0.55, { step: 0.5, sink: 0.15, lean: 0.12, hips: [0.3, -1.0, 0], chest: [0.35, -0.4, 0.1], head: [-0.2, 0, 0], L: [0.02, 0.74, 0.18], R: [-0.3, 0.7, 0.0], elbowL: [0.4, 0, 1], footL: [0.12, 0.1, 0.52], footR: [-0.14, 0.14, 0.06], toesR: 0.7, lids: 0.6 }, 'slow'],
    [0.74, { step: 0.56, sink: 0.14, lean: 0.12, hips: [0.25, -1.0, 0], chest: [0.3, -0.4, 0.1], head: [-0.2, 0, 0], L: [0.02, 0.74, 0.18], R: [-0.3, 0.7, 0.0], elbowL: [0.4, 0, 1], footL: [0.12, 0.1, 0.6], footR: [-0.14, 0.14, 0.18], toesR: 0.7 }],
    [1.05, { step: 0.28, footL: [0.2, 0.1, 0.32], footR: [-0.2, 0.1, 0.16] }],
  ]),
  /** A fist into the palm of the other hand, twice. */
  knuckles: ready('heavy', 1.4, (b, u) => {
    const hit = Math.max(0, cos(u, 2)) ** 3;
    b.chest = [0.1 + hit * 0.06, 0, 0];
    b.sink = 0.05;
    b.head = [-0.02, 0, 0.08 * sin(u)];
    b.L = [0.06, 0.94, 0.3];
    b.R = [-0.05 - (1 - hit) * 0.2, 0.95, 0.3 - (1 - hit) * 0.04];
    b.elbowL = [1, -0.3, 0];
    b.elbowR = [-1, 0, -0.2];
  }),

  // --- Dirty tricks: for whoever gets their living on tiptoe ----------------
  'guard-sly': ready('sly', 1.8, (b, u) => {
    // Never in the same place twice, and the fingers never still.
    const s = sin(u);
    b.aside = s * 0.07;
    b.roll = 0;
    b.chest = [b.chest[0], b.chest[1] - s * 0.1, -s * 0.12];
    b.head = [b.head[0], 0, s * 0.16];
    b.sink += Math.abs(s) * -0.03;
    b.L = [0.12 + s * 0.05, 0.84 + sin(u, 4) * 0.03, 0.34];
    b.R = [-0.13 + s * 0.05, 0.8 + cos(u, 4) * 0.03, 0.28];
    b.footL = [0.17, 0.1 + 0.03 * Math.max(0, -s), 0.13];
    b.footR = [-0.15, 0.1 + 0.03 * Math.max(0, s), -0.13];
  }, 'happy'),
  sweep: {
    seconds: 1.35, mood: 'happy', empty: true,
    pose(p, _, t) {
      // Down on one bent leg and once round, with the other one at the ankles.
      const low: Partial<Body> = { step: 0.1, sink: 0.33, watch: 0.3, hips: [0.1, 0, 0], chest: [0.35, 0, 0], footL: [0.1, 0.13, 0.06], toesL: 0.4, footR: [-0.12, 0.13, 0.62], toesR: -0.9, L: [0.24, 0.5, 0.2], R: [-0.3, 0.62, 0.05] };
      const b = through('sly', t, 1.35, [[0.3, { ...low, footR: [-0.2, 0.15, -0.2], toesR: 0.8 }], [0.5, low], [0.72, low], [1.0, { sink: 0.24 }]]);
      b.turn = key(t, [[0.14, 0], [0.56, TAU, 'slow'], [0.74, TAU * 1.1, 'fast'], [1.05, TAU], [1.35, TAU]]);
      put(p, b);
    },
  },
  slaps: {
    seconds: 1.25, mood: 'joy', empty: true,
    pose(p, _, t) {
      // Left, right, left, right.
      const on: Partial<Body> = { step: 0.34, sink: 0.06, hips: [0.1, 0, 0], chest: [0.1, 0, 0], head: [-0.1, 0, 0], L: [0.36, 1.2, 0.38], R: [-0.36, 1.2, 0.38], elbowL: [1, -0.4, 0], elbowR: [-1, -0.4, 0], footL: [0.17, 0.1, 0.38], footR: [-0.15, 0.1, 0.1] };
      const b = through('sly', t, 1.25, [[0.22, on], [0.95, on]]);
      const k = key(t, [[0.2, 0], [0.26, 1], [0.86, 1], [0.95, 0]]);
      // Across the face at 0.3 s and every 0.18 s after that.
      const s = Math.cos(((t - 0.3) / 0.36) * TAU) * k;
      b.R = [mix(b.R[0], s > 0 ? 0.1 : -0.36, Math.abs(s)), b.R[1] + Math.max(0, s) * 0.06, b.R[2] + Math.max(0, s) * 0.14];
      b.L = [mix(b.L[0], s < 0 ? -0.1 : 0.36, Math.abs(s)), b.L[1] + Math.max(0, -s) * 0.06, b.L[2] + Math.max(0, -s) * 0.14];
      b.chest = [b.chest[0], b.chest[1] + s * 0.35, 0];
      put(p, b);
    },
  },
  'toe-stomp': blow('sly', 1.1, [
    [0.3, { step: 0.1, sink: 0.02, hips: [-0.1, 0, 0], chest: [0.1, 0, 0], head: [0.1, 0, 0], footL: [0.12, 0.1, 0.2], footR: [-0.1, 0.5, 0.3], looseR: 0.3, L: [0.34, 0.96, 0.05], R: [-0.34, 0.96, 0.05] }],
    [0.45, { step: 0.26, sink: 0.1, hips: [0.05, 0.1, 0], chest: [0.3, 0, 0], head: [0.25, 0, 0], footL: [0.12, 0.1, 0.2], footR: [-0.08, 0.14, 0.62], toesR: 0.05, L: [0.36, 0.74, -0.08], R: [-0.36, 0.74, -0.08] }, 'slow'],
    [0.68, { step: 0.26, sink: 0.1, hips: [0.05, 0.1, 0], chest: [0.3, 0, 0], head: [0.25, 0, 0], footL: [0.12, 0.1, 0.2], footR: [-0.08, 0.14, 0.62], toesR: 0.05, L: [0.36, 0.74, -0.08], R: [-0.36, 0.74, -0.08] }],
  ], undefined, 'happy'),
  /** For masters: "Look, over there!" */
  'sucker-punch': blow('sly', 1.8, [
    [0.3, { sink: 0.02, hips: [0, -0.1, 0], chest: [0, -0.1, 0], head: [0, 1.0, 0], L: [0.42, 1.2, 0.16], elbowL: [0.2, -1, 0], R: [-0.24, 0.74, -0.06], elbowR: [-0.6, 0, -1], brows: 0.018, lids: 1.1 }],
    [0.84, { sink: 0.02, hips: [0, -0.1, 0], chest: [0, -0.1, 0], head: [0, 1.0, 0], L: [0.42, 1.23, 0.16], elbowL: [0.2, -1, 0], R: [-0.24, 0.72, -0.1], elbowR: [-0.6, 0, -1], brows: 0.018, lids: 1.1 }],
    [1.02, { step: 0.28, sink: 0.08, hips: [0.05, 0.3, 0], chest: [0.15, 0.5, 0], R: [0.0, 1.22, 0.7], elbowR: [-1, -0.2, 0], L: [0.28, 0.9, 0.0], footL: [0.15, 0.1, 0.32], footR: [-0.15, 0.14, -0.06], toesR: 0.6 }, 'fast'],
    [1.22, { step: 0.28, sink: 0.08, hips: [0.05, 0.3, 0], chest: [0.15, 0.5, 0], R: [0.0, 1.22, 0.7], elbowR: [-1, -0.2, 0], L: [0.28, 0.9, 0.0], footL: [0.15, 0.1, 0.32], footR: [-0.15, 0.14, -0.06], toesR: 0.6 }],
  ], undefined, 'happy'),
  /** "Come on, then." */
  beckon: ready('sly', 1.4, (b, u) => {
    const k = Math.max(0, sin(u, 2));
    b.sink = 0.05;
    b.hips = [0, -0.4, 0.05];
    b.chest = [-0.02, -0.2, 0];
    b.head = [-0.08, 0, 0.12];
    b.L = [0.12, 0.98 + k * 0.09, 0.38 - k * 0.12];
    b.elbowL = [0.3, -1, 0];
    b.R = [-0.2, 0.7, 0.02];
    b.elbowR = [-1, 0, -0.6];
  }, 'happy'),
  /** One sleeve, then the other. For everybody without a style of their own. */
  sleeves: ready('box', 1.8, (b, u) => {
    const s = sin(u), k = Math.abs(sin(u, 1));
    b.sink = 0.02;
    b.hips = [0, 0, 0];
    b.chest = [0.08, s * 0.12, 0];
    b.head = [0.1, s * 0.2, 0];
    // The hand that rolls slides up the other arm.
    b.L = s > 0 ? [0.12, 0.9, 0.32] : [-0.1 - 0.06 * k, 0.88, 0.28 - 0.12 * k];
    b.R = s > 0 ? [0.1 + 0.06 * k, 0.88, 0.28 - 0.12 * k] : [-0.12, 0.9, 0.32];
    const near = Math.min(1, k * 3);
    b.L = [mix(0.06, b.L[0], near), mix(0.9, b.L[1], near), mix(0.3, b.L[2], near)];
    b.R = [mix(-0.06, b.R[0], near), mix(0.9, b.R[1], near), mix(0.3, b.R[2], near)];
    b.footL = [0.12, 0.1, 0.03];
    b.footR = [-0.12, 0.1, -0.02];
  }),

  // --- Seeing it coming -----------------------------------------------------
  block: taken(0.6, [
    [0.12, { step: -0.05, sink: 0.12, chest: [0.15, 0.1, 0], head: [0.1, 0, 0], L: [0.1, 1.24, 0.3], R: [-0.1, 1.22, 0.3], elbowL: [0.5, -1, 0.2], elbowR: [-0.5, -1, 0.2], lids: 0.4 }, 'fast'],
    [0.34, { step: -0.1, sink: 0.13, chest: [0.12, 0.1, 0], head: [0.1, 0, 0], L: [0.1, 1.24, 0.27], R: [-0.1, 1.22, 0.27], elbowL: [0.5, -1, 0.2], elbowR: [-0.5, -1, 0.2], lids: 0.4 }],
  ], 'angry'),
  duck: taken(0.7, [
    [0.16, { sink: 0.34, step: -0.04, hips: [0.35, -0.2, 0], chest: [0.4, 0, 0.15], head: [-0.2, 0, 0], L: [0.14, 0.78, 0.3], R: [-0.16, 0.76, 0.26], footL: [0.18, 0.1, 0.14], footR: [-0.17, 0.12, -0.12], toesR: 0.2 }, 'fast'],
    [0.42, { sink: 0.32, step: -0.02, aside: 0.12, hips: [0.35, -0.2, 0], chest: [0.35, 0, -0.2], head: [-0.2, 0, 0], L: [0.18, 0.8, 0.3], R: [-0.1, 0.78, 0.26], footL: [0.18, 0.1, 0.14], footR: [-0.17, 0.12, -0.12], toesR: 0.2 }],
  ], 'happy'),
  sway: taken(0.65, [
    [0.14, { step: -0.12, sink: 0.08, hips: [-0.25, -0.3, 0], chest: [-0.45, -0.1, 0], head: [0.15, 0, 0], L: [0.26, 0.86, 0.1], R: [-0.28, 0.84, 0.02], footR: [-0.13, 0.1, -0.24] }, 'fast'],
    [0.36, { step: -0.14, sink: 0.08, hips: [-0.22, -0.3, 0], chest: [-0.42, -0.1, 0], head: [0.15, 0, 0], L: [0.28, 0.84, 0.08], R: [-0.3, 0.82, 0], footR: [-0.13, 0.1, -0.24] }],
  ], 'calm'),

  // --- Not seeing it coming -------------------------------------------------
  hit: taken(0.55, [
    [0.1, { step: -0.12, sink: 0.08, hips: [-0.1, -0.2, 0], chest: [-0.4, 0.35, 0.1], head: [-0.35, 0.2, 0.15], watch: 0.4, L: [0.36, 0.92, 0.16], R: [-0.36, 0.84, 0.05], footR: [-0.14, 0.1, -0.22], lids: 0.15, brows: 0.01 }, 'fast'],
  ]),
  'hit-other': taken(0.55, [
    [0.1, { step: -0.12, sink: 0.08, hips: [-0.1, -0.2, 0], chest: [-0.35, -0.25, -0.12], head: [-0.3, -0.45, -0.15], watch: 0.4, L: [0.36, 0.92, 0.16], R: [-0.36, 0.84, 0.05], footR: [-0.14, 0.1, -0.22], lids: 0.15, brows: 0.01 }, 'fast'],
  ]),
  'hit-gut': taken(0.7, [
    [0.12, { step: -0.18, hop: 0.03, sink: 0.12, hips: [0.45, 0, 0], chest: [0.5, 0, 0], head: [-0.35, 0, 0], watch: 0.6, L: [0.06, 0.68, 0.3], R: [-0.06, 0.66, 0.28], elbowL: [1, 0, -0.3], elbowR: [-1, 0, -0.3], footL: [0.12, 0.13, 0.04], footR: [-0.12, 0.13, -0.16], lids: 0.15, brows: 0.012 }, 'fast'],
    [0.36, { step: -0.14, sink: 0.14, hips: [0.35, 0, 0], chest: [0.45, 0, 0], head: [-0.2, 0, 0], watch: 0.6, L: [0.06, 0.72, 0.26], R: [-0.06, 0.7, 0.24], elbowL: [1, 0, -0.3], elbowR: [-1, 0, -0.3], footL: [0.13, 0.1, 0.06], footR: [-0.13, 0.1, -0.18], lids: 0.15, brows: 0.012 }],
  ]),
  /** Hopping on one leg with the other in both hands. */
  'hit-leg': taken(0.85, [
    [0.14, { step: -0.06, hop: 0.02, sink: 0.05, hips: [0.1, 0, -0.1], chest: [0.35, 0, 0], head: [-0.1, 0, 0], footL: [0.12, 0.42, 0.18], looseL: 0.8, footR: [-0.05, 0.12, 0], L: [0.2, 0.66, 0.28], R: [0.06, 0.66, 0.3], lids: 0.2, brows: 0.014 }, 'fast'],
    [0.3, { step: -0.08, hop: 0.12, sink: 0.02, hips: [0.1, 0, -0.1], chest: [0.35, 0, 0.05], head: [-0.15, 0, 0.1], footL: [0.12, 0.52, 0.18], looseL: 0.8, footR: [-0.05, 0.22, 0], toesR: 0.4, L: [0.2, 0.72, 0.28], R: [0.06, 0.72, 0.3], lids: 0.2, brows: 0.014 }],
    [0.44, { step: -0.1, sink: 0.07, hips: [0.1, 0, -0.1], chest: [0.35, 0, 0], head: [-0.1, 0, 0], footL: [0.12, 0.4, 0.18], looseL: 0.8, footR: [-0.05, 0.1, 0], L: [0.2, 0.64, 0.28], R: [0.06, 0.64, 0.3], lids: 0.2, brows: 0.014 }],
    [0.58, { step: -0.1, hop: 0.08, sink: 0.02, hips: [0.1, 0, -0.1], chest: [0.3, 0, 0.05], head: [-0.1, 0, 0.1], footL: [0.12, 0.44, 0.18], looseL: 0.8, footR: [-0.05, 0.18, 0], toesR: 0.4, L: [0.2, 0.68, 0.28], R: [0.06, 0.68, 0.3], lids: 0.3, brows: 0.014 }],
  ]),
} satisfies Record<string, ClipInfo>;
// What people do with their feet or their head leaves something in their hands where it is.
for (const id of ['kick', 'side-kick', 'roundhouse', 'flying-kick', 'quick-kicks', 'high-kick', 'heel-drop', 'whirl-kick', 'headbutt', 'shoulder-barge', 'sweep', 'toe-stomp'] as const) FIGHTING[id].empty = false;

export type FightClip = keyof typeof FIGHTING;
