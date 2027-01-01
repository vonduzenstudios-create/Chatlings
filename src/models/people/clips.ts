import type { Clip } from '../../shared';
import { SNEAK, STATUES } from '../catalogue';
import { clamp, type ClipInfo, cos, type Key, key, sin, soft, TAU } from './clipKit';
import { FIGHTING } from './fighting';
import { BOWL, ROD_TILT } from './held';
import { B, BONES, DECK_Y, HIP_Y, Pose, Solver } from './rig';

/** On a skateboard, sideways, with the left foot in front and the eyes on the way ahead. `down` is how deep the knees are, `sway` how far they lean over the edge. */
function onBoard(p: Pose, down: number, sway = 0) {
  p.hips.y = -1.25;
  p.hips.dy = DECK_Y - down;
  p.hips.dx = sway;
  p.hips.z = 0;
  p.chest.set(0.12 + down * 0.9, 0.25);
  p.head.set(-0.08 - down * 0.7, 0.85);
  p.footL = { x: 0.02, y: 0.1 + DECK_Y, z: 0.25, bend: [-1, 0, 0.35] };
  p.footR = { x: 0.02, y: 0.1 + DECK_Y, z: -0.24, bend: [-1, 0, -0.35] };
  p.flatL = p.flatR = 0;
  p.ride = { rz: -sway * 0.7 };
}
/** Heights of a seat, of water somebody swims in, and of ice they hang on. */
const SEAT = 0.45, WATER = 1.15, EDGE = 1.25;
/** In the air, sideways, with the board held to the feet by nothing but hope. */
function tucked(p: Pose, forward: number, bend: number, out: number) {
  p.hips.y = -1.3;
  p.head.set(-0.2, 0.8);
  p.leg('L', forward, out, bend, forward - bend);
  p.leg('R', forward, out, bend, forward - bend);
  const down = 0.245 * Math.cos(forward) + 0.235 * Math.cos(forward - bend), front = 0.245 * Math.sin(forward) + 0.235 * Math.sin(forward - bend);
  p.ride = { x: -front - 0.03, y: 0.58 - down * Math.cos(out) - 0.1 - DECK_Y };
}

/** Eyes close for a moment at each of these times. */
function blink(p: Pose, t: number, at: number[]) {
  for (const b of at) {
    const d = Math.abs(t - b);
    if (d < 0.09) p.eyes.sy = Math.min(p.eyes.sy, 0.08 + 0.92 * (d / 0.09));
  }
}

/** Relaxed standing, used under many clips. */
function stand(p: Pose, u: number, breath = 1) {
  const b = sin(u, 1);
  p.hips.dy = -0.012 + b * 0.004 * breath;
  p.chest.set(0.02 - b * 0.018 * breath);
  p.head.set(-0.02 + b * 0.012 * breath);
  p.stand(0.115, { z: 0.01 }, { z: -0.01 });
  p.arm('L', 0.05 + b * 0.02, 0.13, 0.22);
  p.arm('R', 0.05 + b * 0.02, 0.13, 0.22);
}

/** Feet for walking and running. `reach` is half a step, `lift` how high the foot comes up. */
function stride(p: Pose, u: number, reach: number, lift: number, ground: number, narrow = 0.075) {
  const foot = (ph: number) => {
    const q = ((ph % 1) + 1) % 1;
    if (q < ground) {
      const k = q / ground;
      // On the ground, sliding back: heel lands first, toes leave last.
      return { z: reach * (1 - 2 * k), y: 0.1 + 0.035 * soft((k - 0.72) / 0.28), pitch: k < 0.18 ? -0.3 * (1 - k / 0.18) : 0.6 * soft((k - 0.68) / 0.32) };
    }
    const k = (q - ground) / (1 - ground);
    return { z: reach * (-1 + 2 * soft(k)), y: 0.1 + 0.035 * (1 - k) + lift * Math.sin(Math.PI * k) ** 1.2, pitch: 0.6 * (1 - soft(k * 1.6)) - 0.3 * soft((k - 0.5) * 2) };
  };
  const l = foot(u), r = foot(u + 0.5);
  p.footL = { x: narrow, y: l.y, z: l.z };
  p.footR = { x: -narrow, y: r.y, z: r.z };
  p.flatL = l.pitch;
  p.flatR = r.pitch;
}

function walk(p: Pose, u: number, k = 1) {
  stride(p, u, 0.27 * k, 0.085, 0.55);
  p.root.dy = -0.04 + 0.017 * cos(u, 2, -0.02);
  p.hips.set(0.02, sin(u, 1, 0.25) * 0.13, sin(u) * 0.045);
  p.hips.dx = -sin(u, 1, 0.05) * 0.014;
  p.chest.set(0.045, -sin(u, 1, 0.25) * 0.24, -sin(u) * 0.05);
  p.head.set(-0.05, sin(u, 1, 0.25) * 0.1, sin(u) * 0.02);
  const sw = sin(u, 1, 0.25);
  p.arm('L', 0.04 - sw * 0.52, 0.12, 0.28 + 0.16 * Math.max(0, -sw));
  p.arm('R', 0.04 + sw * 0.52, 0.12, 0.28 + 0.16 * Math.max(0, sw));
  p.back.set(-0.08 + 0.05 * cos(u, 2));
}

/** On a bicycle: its saddle is 0.68 up, and its pedals go round a point 0.27 up. */
function cycle(p: Pose, u: number) {
  const b = sin(u, 1), foot = (at: number) => ({ y: 0.36 + 0.115 * cos(at), z: -0.02 + 0.115 * sin(at) });
  hipsAt(p, 0.79, -0.17, 0.42);
  p.hips.z = 0.07 * b;
  p.chest.set(0.3, 0.05 * b, -0.05 * b);
  p.head.set(-0.6, -0.04 * b, 0);
  p.footL = { x: 0.13, ...foot(u) };
  p.footR = { x: -0.13, ...foot(u + 0.5) };
  p.flatL = 0.12 + 0.16 * sin(u, 1, 0.1);
  p.flatR = 0.12 - 0.16 * sin(u, 1, 0.1);
  p.handL = { x: 0.2, y: 0.92, z: 0.26 };
  p.handR = { x: -0.2, y: 0.92, z: 0.26 };
  p.back.set(-0.35 + 0.05 * sin(u, 2));
}

/** Feet apart, knees bent, ready for anything. */
function stance(p: Pose, wide = 0.17, deep = 0.07, front = 0.13) {
  p.hips.dy = -deep;
  p.stand(wide, { z: front }, { z: -front });
}

/** With a paint gun at the shoulder and one eye on whoever is in front of it. `kick` throws it back. */
function shouldered(p: Pose, kick: number, breath: number) {
  stance(p, 0.13, 0.075, 0.15);
  p.hips.y = 0.25;
  p.chest.set(0.1 - kick * 0.12, 0.12, 0);
  p.head.set(0.02 - kick * 0.05, -0.32, -0.1);
  p.handR = { x: -0.1, y: 1.0 + breath * 0.006 + kick * 0.025, z: 0.27 - kick * 0.06, bend: [-0.9, -0.5, -0.2] };
  aimHeld(p, 0.02 + kick * 0.16 + breath * 0.012, 0.03);
  p.grip = 0.2;
  p.brows.dy = -0.012;
}

/** Flat on the back with the eyes shut, as `knocked-down` ends. */
const flat = (p: Pose) => CLIPS['knocked-down'].pose(p, 1, CLIPS['knocked-down'].seconds);

/** Puts the hips at a height and distance from the feet, with the body leaning by `lean` (0 upright, below 0 backwards). */
function hipsAt(p: Pose, y: number, z: number, lean: number) {
  p.root.x = lean;
  p.root.dy = y - HIP_Y * Math.cos(lean);
  p.root.dz = z - HIP_Y * Math.sin(lean);
}

/** On the ground, with both legs out in front. */
function onTheSeat(p: Pose) {
  p.hips.dy = 0.17 - HIP_Y;
  p.hips.x = -0.06;
  p.footL = { x: 0.2, y: 0.09, z: 0.47 };
  p.footR = { x: -0.17, y: 0.09, z: 0.49 };
  p.flatL = -1.05;
  p.flatR = -1.2;
}

/** The clips the game asks for, plus a few used only for portraits. */
const tester = new Solver(), nowhere = new Float32Array(BONES * 12);
/** Moves the whole body up or down until its lowest part just touches the ground, however it is turned. */
function rest(p: Pose) {
  tester.solve(p, nowhere, 0);
  const crown = tester.pos[B.head].clone().set(0, 0.29, 0).applyQuaternion(tester.rot[B.head]).add(tester.pos[B.head]);
  let low = crown.y - 0.28;
  for (const [b, r] of [[B.hips, 0.16], [B.chest, 0.17], [B.shinL, 0.08], [B.shinR, 0.08], [B.footL, 0.1], [B.footR, 0.1], [B.foreL, 0.06], [B.foreR, 0.06]]) low = Math.min(low, tester.pos[b].y - r);
  p.root.dy -= low;
}
/** Where the hands are at a moment of a clip, for another clip to end or begin there. */
function handsIn(clip: AnyClip, u: number) {
  const p = new Pose();
  CLIPS[clip].pose(p.reset(), u, u * CLIPS[clip].seconds);
  tester.solve(p, nowhere, 0);
  // Which way the elbow is from the shoulder, so that the arm bends alike.
  const arm = (shoulder: number, elbow: number, hand: number) => ({ hand: tester.pos[hand].clone(), bend: tester.pos[elbow].clone().sub(tester.pos[shoulder]).normalize().toArray() });
  return { L: arm(B.armL, B.foreL, B.handL), R: arm(B.armR, B.foreR, B.handR) };
}

export type AnyClip = Clip | 'doze';

export const CLIPS: Record<AnyClip, ClipInfo> = {
  ...FIGHTING,
  doze: {
    seconds: 4, mood: 'calm',
    pose(p, u) {
      // Asleep on their feet.
      const b = sin(u);
      stand(p, u, 1.6);
      p.chest.x += 0.1;
      p.head.set(0.24 + b * 0.05, 0.1, 0.16 + b * 0.02);
      p.eyes.sy = 0.09;
    },
  },
  idle: {
    seconds: 6, mood: 'happy',
    pose(p, u, t) {
      stand(p, (u * 2) % 1);
      // Shift weight, look one way, then the other.
      const look = key(u, [[0, 0], [0.12, 0], [0.2, 0.5], [0.4, 0.45], [0.48, -0.05], [0.62, -0.05], [0.7, -0.42], [0.86, -0.38], [0.94, 0], [1, 0]]);
      const lean = sin(u) * 0.02;
      p.hips.dx = lean;
      p.hips.z = -lean * 1.3;
      p.chest.z = lean * 1.6;
      p.chest.y = look * 0.22;
      p.head.y = look * 0.8;
      p.head.z = look * 0.06;
      p.brows.dy = 0.006 * Math.abs(look);
      blink(p, t, [0.7, 2.55, 2.8, 4.9]);
    },
  },
  walk: {
    // The feet cover 0.54 m in 55% of the clip, which keeps them planted at 1.5 m/s.
    seconds: 0.655, strides: true, mood: 'calm',
    pose: (p, u) => walk(p, u),
  },
  run: {
    // Matches about 3.3 m/s.
    seconds: 0.6, strides: true, mood: 'talk',
    pose(p, u) {
      stride(p, u, 0.36, 0.2, 0.36, 0.06);
      p.root.dy = -0.03 + 0.05 * cos(u, 2, 0.12);
      p.root.x = 0.14;
      p.hips.set(0.04, sin(u, 1, 0.25) * 0.2, 0);
      p.chest.set(0.12, -sin(u, 1, 0.25) * 0.42, 0);
      p.head.set(-0.2, sin(u, 1, 0.25) * 0.2, 0);
      const sw = sin(u, 1, 0.25);
      p.arm('L', 0.1 - sw * 0.95, 0.16, 1.45);
      p.arm('R', 0.1 + sw * 0.95, 0.16, 1.45);
      p.back.set(-0.5 + 0.1 * cos(u, 2));
    },
  },
  sit: {
    seconds: 5, keeps: SEAT, mood: 'happy',
    pose(p, u, t) {
      // Seat height is 0.45 m, and the person's origin is on the ground under the seat.
      const b = sin(u, 2);
      p.hips.dy = -0.09 + b * 0.002;
      p.hips.dz = -0.02;
      p.chest.set(0.06 - b * 0.015);
      p.head.set(-0.03 + b * 0.01, sin(u) * 0.4);
      // Short legs: the feet hang off the front and swing.
      const kick = sin(u, 3) * 0.06;
      p.footL = { x: 0.12, y: 0.265, z: 0.27 + kick };
      p.footR = { x: -0.12, y: 0.265, z: 0.27 - kick };
      p.flatL = 0.25 - kick * 2;
      p.flatR = 0.25 + kick * 2;
      p.handL = { x: 0.13, y: 0.65, z: 0.19 };
      p.handR = { x: -0.13, y: 0.65, z: 0.19 };
      blink(p, t, [1.1, 3.4, 3.7]);
    },
  },
  whee: {
    seconds: 1.4, keeps: SEAT, mood: 'joy', empty: true,
    pose(p, u, t) {
      // Hands up on a rollercoaster. Down below as in \`sit\`.
      CLIPS.sit.pose(p, 0, t);
      const b = sin(u, 2);
      p.footL = { x: 0.12, y: 0.27, z: 0.3 };
      p.footR = { x: -0.12, y: 0.27, z: 0.3 };
      p.chest.set(-0.1 + b * 0.03, sin(u) * 0.1, sin(u, 1, 0.2) * 0.05);
      p.head.set(-0.22 + b * 0.05, sin(u) * 0.15, sin(u, 1, 0.3) * 0.08);
      p.handL = { x: 0.27 + sin(u) * 0.05, y: 1.5 + b * 0.03, z: 0.02 + sin(u, 2, 0.2) * 0.05 };
      p.handR = { x: -0.27 + sin(u, 1, 0.3) * 0.05, y: 1.5 - b * 0.03, z: 0.02 + sin(u, 2, 0.5) * 0.05 };
      p.eyes.sy = 1.1;
    },
  },
  grip: {
    seconds: 1.8, keeps: SEAT, mood: 'gasp', empty: true,
    pose(p, u, t) {
      // Both hands on the bar and shoulders by the ears.
      CLIPS.sit.pose(p, 0, t);
      const shake = sin(u, 9) * 0.012;
      p.footL = { x: 0.1, y: 0.27, z: 0.28 };
      p.footR = { x: -0.1, y: 0.27, z: 0.28 };
      p.chest.set(0.12 + shake, shake, 0);
      p.head.set(0.02 + sin(u) * 0.05, sin(u) * 0.12, shake * 2);
      p.handL = { x: 0.17, y: 0.81, z: 0.37 };
      p.handR = { x: -0.17, y: 0.81, z: 0.37 };
    },
  },
  dive: {
    seconds: 0.9, once: true, mood: 'happy', empty: true,
    pose(p, u) {
      // Up, over, and in with the hands first. It turns round the middle of the body, not the feet.
      const a = key(u, [[0, 0.35], [0.25, 0.75], [1, 2.75]]), middle = 0.75, tuck = key(u, [[0, 0.35], [0.3, 0.5], [0.6, 0]]);
      p.root.x = a;
      p.root.dy = middle * (1 - Math.cos(a));
      p.root.dz = -middle * Math.sin(a);
      p.hips.x = tuck * 0.5;
      p.chest.set(tuck * 0.5 - 0.05);
      p.head.set(-0.25 - tuck * 0.4);
      const up = key(u, [[0, 1.4], [0.25, 2.8], [1, 3.05]]);
      p.arm('L', up, 0.14, 0.05);
      p.arm('R', up, 0.14, 0.05);
      p.leg('L', tuck * 0.8, 0.03, tuck * 1.5, -0.6);
      p.leg('R', tuck * 0.8, 0.03, tuck * 1.5, -0.6);
      p.back.set(-0.4);
    },
  },
  crawl: {
    seconds: 1.05, keeps: WATER, mood: 'gasp', empty: true,
    pose(p, u) {
      // Flat on the water, which is 1.15 m above where they would stand. One arm pulls while the other comes over.
      const roll = sin(u, 1, 0.08);
      p.root.x = Math.PI / 2 - 0.1;
      p.root.dy = 1.0 + 0.03 * sin(u, 2);
      p.root.dz = -0.8;
      p.hips.y = 0.22 * roll;
      p.chest.set(-0.16, 0.3 * roll, 0);
      // The face comes up to one side for air, once in every stroke.
      p.head.set(-0.75, 0.25 + 0.55 * Math.max(0, sin(u, 1, 0.3)), 0);
      const stroke = (side: 'L' | 'R', at: number) => p.arm(side, -at * TAU, 0.22 + 0.14 * Math.max(0, sin(at, 1, 0)), 0.25 + 0.75 * Math.max(0, sin(at)));
      stroke('L', u);
      stroke('R', u + 0.5);
      p.leg('L', 0.08 + 0.3 * sin(u, 3), 0.06, 0.25 - 0.2 * sin(u, 3, 0.15), -0.7);
      p.leg('R', 0.08 - 0.3 * sin(u, 3), 0.06, 0.25 + 0.2 * sin(u, 3, 0.15), -0.7);
      p.back.set(-0.2);
      p.mouth.sy = 0.85 + 0.3 * Math.max(0, sin(u, 1, 0.3));
    },
  },
  pedal: {
    seconds: 0.62, keeps: 0.7, mood: 'talk', empty: true,
    pose: (p, u) => cycle(p, u),
  },
  'no-hands': {
    seconds: 0.62, keeps: 0.7, mood: 'wail', empty: true,
    pose(p, u) {
      cycle(p, 0.2);
      const b = sin(u);
      p.hips.x = 0.05;
      p.chest.set(-0.12, 0, b * 0.05);
      p.head.set(-0.15, 0, b * 0.05);
      p.handL = p.handR = null;
      p.arm('L', 2.75, 0.45 + b * 0.14, 0.2);
      p.arm('R', 2.75, 0.45 - b * 0.14, 0.2);
      p.footL = { x: 0.3, y: 0.42, z: 0.24 + b * 0.03 };
      p.footR = { x: -0.3, y: 0.42, z: 0.24 - b * 0.03 };
    },
  },
  'push-bike': {
    seconds: 0.6, strides: true, mood: 'talk', empty: true,
    pose(p, u, t) {
      CLIPS.run.pose(p, u, t);
      p.chest.y *= 0.4;
      p.handL = { x: 0.36, y: 0.88, z: 0.3 };
    },
  },
  astride: {
    seconds: 2.4, keeps: 0.5, mood: 'happy', empty: true,
    pose(p, u, t) {
      // On a wooden horse: legs down on both sides, one hand on the pole and one out for balance.
      CLIPS.sit.pose(p, 0, t);
      const b = sin(u);
      p.footL = { x: 0.27, y: 0.13, z: 0.1 };
      p.footR = { x: -0.27, y: 0.13, z: 0.1 };
      p.chest.set(-0.02 + b * 0.05, 0.08, b * 0.03);
      p.head.set(-0.05 + b * 0.04, sin(u, 1, 0.2) * 0.3);
      p.handL = { x: 0.03, y: 0.86, z: 0.3 };
      p.handR = { x: -0.4, y: 0.95 + b * 0.06, z: 0.05 };
      blink(p, t, [0.8, 1.9]);
    },
  },
  sleep: {
    seconds: 4, keeps: 'ground', mood: 'calm', empty: true,
    pose(p, u) {
      // Flat on the back, head towards -z.
      const b = sin(u);
      p.root.x = -Math.PI / 2;
      p.root.dy = 0.15;
      p.root.dz = 0.8;
      p.chest.set(0.05 + b * 0.03);
      p.chest.sz = 1.03 + b * 0.03;
      p.head.set(0.15, 0.35, 0.05);
      p.arm('L', 0.35 + b * 0.03, 0.12, 1.75, 0.75);
      p.arm('R', 0.02, 0.4, 0.3);
      p.leg('L', 0.12, 0.12, 0.22, -0.3);
      p.leg('R', 0.02, 0.1, 0.05, -0.3);
      p.eyes.sy = 0.09;
    },
  },
  fish: {
    seconds: 8, mood: 'calm',
    pose(p, u, t) {
      stand(p, (u * 2) % 1);
      p.stand(0.13, { z: 0.08 }, { z: -0.06 });
      p.chest.set(0.05 + sin(u, 2) * 0.012, -0.1);
      // A nibble makes the rod twitch, then they lean in and wait again.
      const nibble = key(u, [[0.6, 0], [0.62, 1, 'fast'], [0.66, 0.1], [0.68, 0.9, 'fast'], [0.76, 0], [1, 0]]);
      p.chest.x += nibble * 0.05;
      p.head.set(0.1 - nibble * 0.04, -0.04 + key(u, [[0.1, 0], [0.18, 0.45], [0.34, 0.45], [0.42, 0], [1, 0]]), 0);
      p.brows.dy = nibble * 0.014;
      const y = 0.8 + sin(u, 2) * 0.004;
      p.handR = { x: -0.09, y, z: 0.29, bend: [-0.8, -0.6, -0.2] };
      p.grip = -0.17;
      // Hold the rod at a fixed slope whatever the arm does.
      aimHeld(p, ROD_TILT - nibble * 0.07 + sin(u, 2) * 0.008, 0);
      blink(p, t, [1.6, 3.8, 6.9]);
    },
  },
  hammer: {
    seconds: 1.1, mood: 'calm', tool: 'hammer',
    pose(p, u, t) {
      const up = key(u, [[0, 0], [0.42, 1], [0.5, 1], [0.62, -0.05, 'slow'], [0.7, 0.05, 'fast'], [1, 0]]);
      stance(p, 0.13, 0.04, 0.08);
      p.chest.set(0.24 - up * 0.2, -0.15 * up, 0);
      p.head.set(0.2 + up * 0.02, 0.1 * up);
      p.arm('R', 0.62 + up * 0.75, 0.12, 0.85 + up * 0.75);
      p.handL = { x: 0.13, y: 0.76, z: 0.34 };
      blink(p, t, [0.68]);
    },
  },
  chop: {
    seconds: 1.5, mood: 'angry', tool: 'wood-axe',
    pose(p, u) { bigSwing(p, key(u, [[0, 0.15], [0.42, 1], [0.52, 1], [0.64, -0.3, 'slow'], [0.76, -0.24], [1, 0.15]]), 0.5); },
  },
  mine: {
    seconds: 1.4, mood: 'angry', tool: 'pickaxe',
    pose(p, u) { bigSwing(p, key(u, [[0, 0.1], [0.42, 1], [0.5, 1], [0.62, -0.45, 'slow'], [0.74, -0.38], [1, 0.1]]), 0.1); },
  },
  forge: {
    // Onto an anvil 0.54 m ahead with its top at 0.88 m. The hammer bounces once, and the left hand holds the piece still.
    seconds: 1.1, keeps: 'bench', mood: 'calm', tool: 'hammer',
    pose(p, u, t) {
      const up = key(u, [[0, 0.12], [0.4, 1], [0.48, 1], [0.62, 0, 'slow'], [0.72, 0.16, 'fast'], [0.82, 0.02], [1, 0.12]]);
      stance(p, 0.15, 0.03, 0.09);
      p.chest.set(0.2 - up * 0.16, -0.16 * up, 0);
      p.head.set(0.16, 0.08 * up);
      p.handR = { x: -0.2 - up * 0.1, y: 0.8 + up * 0.54, z: 0.27 - up * 0.17, bend: [-0.9, -0.5, -0.3] };
      aimHeld(p, up * 1.9, 0.4 - up * 0.3);
      p.handL = { x: 0.2, y: 0.86, z: 0.42, bend: [1, -0.4, -0.2] };
      blink(p, t, [0.68]);
    },
  },
  quench: {
    // Down into the tub at their right hand, hold it there while it hisses, and up again for a look.
    seconds: 3.2, keeps: 'bench', mood: 'calm', tool: 'tongs',
    pose(p, u, t) {
      stand(p, u);
      const down = key(u, [[0, 0], [0.12, 0], [0.26, 1, 'slow'], [0.68, 1], [0.84, 0], [1, 0]]), lean = down * (0.9 + 0.1 * sin(u, 6));
      // Over the rim of the tub on the way in and out.
      const over = 0.3 * key(u, [[0.12, 0], [0.2, 1], [0.26, 0], [0.68, 0], [0.77, 1], [0.88, 0]]);
      p.chest.set(0.08 + lean * 0.24, -down * 0.22, 0);
      p.head.set(0.12 + down * 0.16, -down * 0.3, 0);
      p.handR = { x: -0.24 - down * 0.2, y: 0.98 - down * 0.12 + over, z: 0.36 + down * 0.04, bend: [-1, -0.2, -0.3] };
      aimHeld(p, 0.5 - down * 1.75, -down * 0.35);
      p.arm('L', 0.2, 0.3 + down * 0.35, 0.5 + down * 0.3);
      p.eyes.sy = 1 - 0.45 * down;
      blink(p, t, [0.2, 2.9]);
    },
  },
  cook: {
    seconds: 2.4, keeps: 'bench', mood: 'happy', tool: 'ladle',
    pose(p, u, t) {
      stand(p, u);
      p.chest.set(0.12, sin(u, 2) * 0.05);
      p.head.set(0.22 + (u > 0.6 && u < 0.85 ? -0.1 : 0), sin(u) * 0.1);
      // Stir in circles.
      p.handR = { x: -0.09 + sin(u, 2) * 0.06, y: 0.93, z: 0.33 + cos(u, 2) * 0.05, bend: [-1, -0.2, -0.3] };
      aimHeld(p, -1.15, 0);
      p.arm('L', 0.1, 0.42, 1.5, 1.1);
      blink(p, t, [0.9]);
    },
  },
  talk: {
    seconds: 4, mood: 'talk',
    pose(p, u, t) {
      stand(p, (u * 2) % 1);
      const nod = sin(u, 6) * 0.05 * (u < 0.7 ? 1 : 0.2);
      p.head.set(nod, sin(u) * 0.14, sin(u, 2) * 0.06);
      p.chest.y = sin(u) * 0.09;
      const g = key(u, [[0, 0], [0.1, 1], [0.32, 0.8], [0.42, 0], [1, 0]]), h = key(u, [[0.36, 0], [0.48, 1], [0.78, 0.8], [0.9, 0], [1, 0]]);
      p.arm('R', 0.05 + g * 0.42, 0.13 + g * 0.2, 0.22 + g * (1.25 + sin(u, 5) * 0.25), -g * 0.3);
      p.arm('L', 0.05 + h * 0.42, 0.13 + h * 0.22, 0.22 + h * (1.3 + sin(u, 4) * 0.25), -h * 0.35);
      p.mouth.sy = 0.55 + 0.45 * Math.abs(sin(u, 7)) + 0.2 * sin(u, 3);
      p.brows.dy = 0.01 * Math.max(0, sin(u, 2));
      blink(p, t, [0.8, 2.6]);
    },
  },
  argue: {
    seconds: 2.6, mood: 'angry', empty: true,
    pose(p, u) {
      stance(p, 0.13, 0.03, 0.07);
      const jab = Math.max(0, sin(u, 3)) * (u < 0.66 ? 1 : 0), both = u >= 0.66 ? Math.sin(((u - 0.66) / 0.34) * Math.PI) : 0;
      p.chest.set(0.14 + jab * 0.06 - both * 0.14, 0.1 - jab * 0.12, 0);
      p.head.set(0.04 + jab * 0.08, 0, sin(u, 6) * 0.03);
      p.arm('R', 0.85 + jab * 0.25 + both * 0.3, 0.12 + both * 0.55, 1.15 - jab * 0.75 + both * 0.1);
      p.arm('L', -0.35 + both * 1.45, 0.5 + both * 0.2, 1.7 - both * 0.4, 0.75 * (1 - both));
      p.mouth.sy = 0.9 + 0.7 * Math.abs(sin(u, 5));
      p.brows.dy = -0.014;
      p.brows.sy = 1.2;
    },
  },
  wave: {
    seconds: 1.8, mood: 'joy', empty: true,
    pose(p, u, t) {
      stand(p, u);
      p.chest.set(0, 0.08, 0.06);
      p.head.set(-0.05, 0, -0.09);
      p.arm('R', 0.25, 2.45 + sin(u, 3) * 0.12, 0.35 + sin(u, 3) * 0.3);
      p.t[B.foreR].set(-0.15, 0, -(0.25 + sin(u, 3) * 0.4));
      p.hips.dy += Math.abs(sin(u, 1.5)) * 0.01;
      blink(p, t, [1.2]);
    },
  },
  cheer: {
    seconds: 1.1, mood: 'joy',
    pose(p, u) {
      const air = Math.max(0, Math.sin((u - 0.18) / 0.5 * Math.PI)) * (u > 0.18 && u < 0.68 ? 1 : 0);
      const dip = key(u, [[0, 0.5], [0.12, 1], [0.24, 0], [0.62, 0], [0.76, 1], [1, 0.5]]);
      const y = air * 0.26;
      p.root.dy = y;
      p.hips.dy = -0.075 * dip;
      const feetUp = 0.1 + y + air * 0.05;
      p.footL = { x: 0.13, y: feetUp, z: -air * 0.06 };
      p.footR = { x: -0.13, y: feetUp, z: -air * 0.06 };
      p.flatL = p.flatR = air * 0.6;
      p.chest.set(-0.1 * air + dip * 0.12);
      p.head.set(-0.22 * air, 0, sin(u) * 0.05);
      const lift = 2.75 - dip * 0.75;
      p.arm('L', 0.1, lift, 0.35 + dip * 0.7);
      p.arm('R', 0.1, lift, 0.35 + dip * 0.7);
      p.brows.dy = 0.012;
      p.back.set(-0.15 - air * 0.3);
    },
  },
  'show-off': {
    seconds: 3.2, mood: 'joy', empty: true,
    pose(p, u, t) {
      // Chest out, chin up, both hands spread under whatever is floating overhead.
      const b = sin(u), sway = sin(u, 2);
      p.hips.dy = -0.012 + b * 0.01;
      p.stand(0.15, { z: 0.03 }, { z: -0.03 });
      p.chest.set(-0.12 - b * 0.02, 0, sway * 0.02);
      p.head.set(-0.26 - b * 0.03, 0, sway * 0.04);
      p.arm('L', 0.25, 2.5 + b * 0.07, 0.3 - b * 0.08);
      p.arm('R', 0.25, 2.5 + b * 0.07, 0.3 - b * 0.08);
      p.brows.dy = 0.014;
      p.back.set(-0.12 - b * 0.03);
      blink(p, t, [1.4]);
    },
  },
  swing: {
    seconds: 1.15, mood: 'angry',
    pose(p, u) {
      // One big cut from the shoulder, across the body, and back.
      const k = key(u, [[0, 0], [0.3, 1], [0.38, 1], [0.54, -1, 'slow'], [0.66, -1.05], [1, 0]]);
      stance(p, 0.15, 0.08, 0.15);
      p.hips.y = 0.15 - k * 0.35;
      p.chest.set(0.14, -k * 0.55, 0);
      p.head.set(0, k * 0.8 - 0.15, 0);
      const up = Math.max(0, k), across = Math.max(0, -k);
      p.handR = { x: -0.3 + across * 0.42, y: 0.92 + up * 0.36 - across * 0.12, z: 0.26 - up * 0.32 + across * 0.06 + (1 - Math.abs(k)) * 0.22, bend: [-0.9, -0.4, -0.4] };
      aimHeld(p, 0.45 + up * 1.0 - across * 0.35, -0.2 - up * 0.3 + across * 1.7);
      p.arm('L', 0.6 - k * 0.3, 0.35 + across * 0.3, 1.4);
      p.brows.dy = -0.012;
    },
  },
  shoot: {
    seconds: 1.7, once: true, mood: 'angry',
    pose(p, u) {
      // Side-on with the bow out in front. Draw to the cheek, hold, and let go at 1.05 s.
      const up = key(u, [[0, 0], [0.17, 1], [0.76, 1], [1, 0]]);
      const draw = key(u, [[0.17, 0], [0.45, 1], [0.612, 1], [0.64, 1.25, 'fast'], [0.8, 0.9], [1, 0]]);
      const kick = key(u, [[0.612, 0], [0.65, 1, 'fast'], [0.85, 0]]);
      stance(p, 0.13, 0.05 + up * 0.02, 0.16);
      p.hips.y = 0.3 + up * 0.35;
      p.chest.set(0.05 - draw * 0.05, up * 0.55, 0);
      p.head.set(0, -0.3 - up * 0.55, up * 0.06);
      p.handR = { x: -0.2 + up * 0.14, y: 0.95 + up * 0.22 + kick * 0.03, z: 0.26 + up * 0.24, bend: [-0.9, -0.5, -0.3] };
      aimHeld(p, 0.7 - up * 0.64 + kick * 0.12, 0.2 - up * 0.2);
      p.handL = { x: 0.15 - up * 0.11 + draw * 0.09, y: 1.0 + up * 0.17 + draw * 0.05, z: 0.27 + up * 0.08 - draw * 0.3, bend: [0.9, 0.1, -0.5] };
      p.brows.dy = -0.012;
      p.eyes.sy = 1 - 0.35 * up;
    },
  },
  aim: {
    seconds: 2.4, mood: 'calm',
    pose(p, u) {
      const b = sin(u);
      shouldered(p, 0, b);
      p.chest.y += sin(u, 1, 0.2) * 0.05;
    },
  },
  fire: {
    seconds: 0.34, once: true, mood: 'calm',
    pose(p, u) { shouldered(p, key(u, [[0, 0], [0.18, 1, 'fast'], [1, 0]]), 0); },
  },
  'hands-up': {
    seconds: 0.72, strides: true, mood: 'sad', empty: true,
    pose(p, u) {
      walk(p, u, 1.25);
      // Don't shoot, I'm out.
      p.arm('L', 0.1, 2.55 + sin(u) * 0.08, 0.35);
      p.arm('R', 0.1, 2.55 - sin(u) * 0.08, 0.35);
      p.head.x += 0.12;
    },
  },
  cast: {
    seconds: 1.5, once: true, mood: 'angry',
    pose(p, u) {
      // The staff goes up, gathers itself, and points. The bolt leaves at 0.72 s.
      const up = key(u, [[0, 0], [0.3, 1], [0.42, 1.08], [0.49, 0, 'slow'], [1, 0]]);
      const out = key(u, [[0.42, 0], [0.5, 1, 'slow'], [0.72, 0.9], [1, 0]]);
      stance(p, 0.16, 0.06 + out * 0.07, 0.12 + out * 0.05);
      p.root.dy = up * 0.02;
      p.hips.y = 0.2 + out * 0.3;
      p.chest.set(0.05 - up * 0.2 + out * 0.2, -up * 0.25 + out * 0.45, 0);
      p.head.set(-up * 0.12, up * 0.2 - out * 0.65 - 0.1, 0);
      p.handR = { x: -0.24 + out * 0.12, y: 0.92 + up * 0.36 + out * 0.12, z: 0.24 + up * 0.02 + out * 0.27, bend: [-0.9, -0.5, -0.3] };
      aimHeld(p, 1.35 + up * 0.15 - out * 1.05, 0.1);
      p.arm('L', 0.4 + up * 1.2 + out * 0.4, 0.4 + up * 0.5 + out * 0.5, 0.8 - up * 0.5);
      p.brows.dy = -0.012;
    },
  },
  throw: {
    seconds: 1.2, once: true, mood: 'angry',
    pose(p, u) {
      // Over the shoulder, with a step into it. It leaves the hand at 0.55 s.
      const back = key(u, [[0, 0], [0.3, 1], [0.36, 1], [0.46, 0, 'slow'], [1, 0]]);
      const out = key(u, [[0.36, 0], [0.47, 1, 'slow'], [0.62, 1.1], [1, 0]]);
      stance(p, 0.14, 0.05 + out * 0.08, 0.08 + out * 0.12);
      p.hips.y = -back * 0.35 + out * 0.3;
      p.chest.set(0.05 - back * 0.22 + out * 0.4, -back * 0.55 + out * 0.6, 0);
      p.head.set(-out * 0.2, back * 0.75 - out * 0.75, 0);
      p.handR = { x: -0.24 - back * 0.1 + out * 0.16, y: 0.92 + back * 0.42 + out * 0.08, z: 0.24 - back * 0.42 + out * 0.26, bend: [-0.9, -0.2 - out * 0.3, -0.3] };
      aimHeld(p, 0.7 - back * 0.55 - out * 0.9, 0);
      p.arm('L', 0.5 + back * 1.1 - out * 0.7, 0.3 + out * 0.3, 0.7 - back * 0.4);
      p.brows.dy = -0.012;
    },
  },
  dodge: {
    seconds: 0.8, once: true, mood: 'gasp',
    pose(p, u) {
      // A roll over the shoulder. The body turns about its own middle, which stays low.
      const tuck = key(u, [[0, 0], [0.18, 1], [0.72, 1], [1, 0]]);
      const turn = key(u, [[0.06, 0], [0.8, 1]]) * TAU;
      const middle = 0.66 - tuck * 0.2;
      // Highest while the head is underneath, lowest just before the feet come down again.
      const height = 0.66 - tuck * (0.27 - 0.4 * ((1 - Math.cos(turn)) / 2) ** 1.5 + 0.1 * Math.max(0, -Math.sin(turn)));
      p.root.x = turn;
      p.root.dy = height - middle * Math.cos(turn) - tuck * 0.05;
      p.root.dz = -middle * Math.sin(turn);
      p.chest.set(tuck * 0.75);
      p.head.set(tuck * 0.55);
      p.leg('L', tuck * 1.75, 0.08, tuck * 2.0);
      p.leg('R', tuck * 1.6, 0.08, tuck * 1.85);
      p.arm('L', 0.1 + tuck * 1.1, 0.15 + tuck * 0.15, 0.3 + tuck * 1.2);
      p.arm('R', 0.1 + tuck * 0.95, 0.15 + tuck * 0.15, 0.3 + tuck * 1.2);
      p.eyes.sy = 1 - tuck * 0.8;
    },
  },
  panic: {
    // Matches about 4.4 m/s.
    seconds: 0.5, strides: true, mood: 'gasp',
    pose(p, u) {
      stride(p, u, 0.38, 0.24, 0.34, 0.08);
      const sw = sin(u, 1, 0.25), flap = sin(u, 2);
      p.root.dy = -0.02 + 0.055 * cos(u, 2, 0.12);
      p.root.x = 0.1;
      p.hips.set(0.02, sw * 0.24, 0);
      p.chest.set(0.02, -sw * 0.3, sw * 0.06);
      p.head.set(-0.16, sw * 0.12, sin(u, 1) * 0.1);
      // Hands in the air, and not in any useful way.
      p.arm('L', 2.45 + flap * 0.22, 0.35 + sw * 0.16, 0.55 - flap * 0.25);
      p.arm('R', 2.45 - flap * 0.22, 0.35 - sw * 0.16, 0.55 + flap * 0.25);
      p.back.set(-0.45 + 0.1 * cos(u, 2));
      p.brows.dy = 0.014;
    },
  },
  guard: {
    seconds: 1.2, mood: 'angry',
    pose(p, u) {
      // Light on the feet, weapon or fists up, waiting for an opening.
      stance(p, 0.16, 0.075, 0.14);
      p.hips.dy += Math.abs(sin(u, 1)) * 0.022;
      p.hips.dx = sin(u) * 0.015;
      p.hips.y = 0.3;
      p.chest.set(0.12, -0.05 + sin(u) * 0.05, 0);
      p.head.set(0, -0.24 - sin(u) * 0.04, 0);
      p.handR = { x: -0.2, y: 0.95 + sin(u, 2) * 0.012, z: 0.24, bend: [-0.9, -0.5, -0.3] };
      p.handL = { x: 0.15, y: 1.05 + sin(u, 2, 0.2) * 0.012, z: 0.27, bend: [0.8, -0.8, -0.2] };
      aimHeld(p, 0.95 + sin(u) * 0.06, 0.25);
      p.brows.dy = -0.012;
    },
  },
  crouch: {
    seconds: 3.2, mood: 'gasp',
    pose(p, u, t) {
      // As small as they can make themselves, peeking left and right.
      const b = sin(u, 2);
      p.hips.dy = -0.27 + b * 0.004;
      p.hips.x = 0.3;
      p.stand(0.13, { z: 0.09 }, { z: -0.09 });
      p.chest.set(0.42 - b * 0.02, 0, 0);
      p.head.set(-0.55, key(u, [[0, 0], [0.12, 0.6], [0.36, 0.6], [0.5, 0], [0.62, -0.6], [0.86, -0.6], [1, 0]]), 0);
      p.arm('L', 0.95, 0.12, 1.3);
      p.arm('R', 0.75, 0.16, 1.1);
      p.brows.dy = 0.012;
      blink(p, t, [0.6, 1.7, 1.9]);
    },
  },
  count: {
    // One number a second.
    seconds: 1, mood: 'talk', empty: true,
    pose(p, u) {
      const nod = key(u, [[0, 0], [0.16, 1, 'fast'], [0.6, 0], [1, 0]]);
      stand(p, u);
      p.hips.dy = -0.03 - nod * 0.012;
      p.stand(0.12, { z: 0.02 }, { z: -0.02 });
      p.chest.set(0.3 + nod * 0.05);
      p.head.set(0.22 + nod * 0.15);
      p.t[B.armL].dy = p.t[B.armR].dy = 0.07;
      p.t[B.armL].dz = p.t[B.armR].dz = 0.06;
      // Flat over the eyes, with the elbows out. The hands go along with the nod.
      p.handL = { x: 0.1, y: 1.145 - nod * 0.035, z: 0.46 + nod * 0.012, bend: [1, -0.45, 0.1] };
      p.handR = { x: -0.1, y: 1.145 - nod * 0.035, z: 0.46 + nod * 0.012, bend: [-1, -0.45, 0.1] };
      p.eyes.sy = 0.1;
      p.mouth.sy = 0.45 + 0.75 * key(u, [[0, 0], [0.12, 1], [0.45, 0], [1, 0]]);
    },
  },
  sneeze: {
    seconds: 1.6, once: true, mood: 'gasp', empty: true,
    pose(p, _u, t) {
      // It comes in two hitches, seems to pass, and doesn't.
      const ah = key(t, [[0.05, 0], [0.28, 0.45, 'fast'], [0.4, 0.38], [0.62, 0.85, 'fast'], [0.76, 1], [0.86, 1], [1.0, 0], [1.6, 0]]);
      const choo = key(t, [[0.86, 0], [1.0, 1], [1.08, 1], [1.5, 0]]), shake = key(t, [[1.0, 0], [1.02, 1], [1.45, 0]]) * Math.sin(t * 62), hop = Math.max(0, Math.sin(clamp((t - 0.97) / 0.2) * Math.PI));
      // The whole body goes, so that a cardboard box goes with it.
      p.root.dy = hop * 0.07;
      p.root.x = choo * 0.1 - ah * 0.05;
      p.root.z = shake * 0.025;
      p.hips.dy = -0.27 + ah * 0.03 - choo * 0.03;
      p.hips.x = 0.3;
      p.stand(0.13, { z: 0.09, y: 0.1 + hop * 0.07 }, { z: -0.09, y: 0.1 + hop * 0.07 });
      p.chest.set(0.42 - ah * 0.4 + choo * 0.22, 0, shake * 0.06);
      p.head.set(-0.55 - ah * 0.45 + choo * 0.5, 0, shake * 0.12);
      p.arm('L', 0.95 - ah * 0.2 - choo * 0.85, 0.12 + ah * 0.35 + choo * 0.5, 1.3 - choo * 0.9);
      p.arm('R', 0.75 - ah * 0.1 - choo * 0.7, 0.16 + ah * 0.35 + choo * 0.45, 1.1 - choo * 0.7);
      p.eyes.sy = 1 - 0.55 * ah - 0.92 * clamp(choo * 1.5) * (1 - 0.55 * ah);
      p.brows.dy = 0.012 + 0.02 * ah - 0.03 * choo;
      p.mouth.sy = 1 + 0.25 * ah + 0.6 * choo;
      p.mouth.sx = 1 + 0.35 * choo;
      p.back.set(-0.3 * choo + 0.1 * shake);
    },
  },
  found: {
    seconds: 1.2, once: true, mood: 'gasp', empty: true,
    pose(p, _u, t) {
      const up = key(t, [[0.03, 0], [0.29, 1], [0.46, 1], [0.62, 0], [1.2, 0]]), jump = Math.max(0, Math.sin(clamp((t - 0.1) / 0.36) * Math.PI)) * 0.24;
      const land = key(t, [[0.44, 0], [0.52, 1], [0.7, 0]]), slump = key(t, [[0.6, 0], [0.98, 1], [1.2, 1]]), dip = key(t, [[0, 0], [0.09, 1], [0.16, 0]]);
      p.root.dy = jump;
      p.hips.dy = -0.012 - dip * 0.07 - land * 0.09 - slump * 0.035;
      const wide = 0.115 + up * 0.09, tuck = jump * 0.35;
      p.stand(wide, { z: 0.02, y: 0.1 + jump + tuck }, { z: -0.02, y: 0.1 + jump + tuck });
      p.flatL = p.flatR = jump * 2;
      p.chest.set(-0.2 * up + 0.12 * land + 0.3 * slump);
      // A sigh goes through the shoulders on the way down.
      p.t[B.armL].dy = p.t[B.armR].dy = up * 0.03 - slump * 0.045;
      p.t[B.armL].dz = p.t[B.armR].dz = slump * 0.04;
      p.head.set(-0.18 * up + 0.34 * slump, 0.12 * slump);
      const fling = Math.sin(t * 40) * 0.12 * up;
      p.arm('L', 0.05 + up * 0.3 - slump * 0.03, 0.13 + up * 2.3 + fling - slump * 0.08, 0.22 + up * 0.15 - slump * 0.12);
      p.arm('R', 0.05 + up * 0.3 - slump * 0.03, 0.13 + up * 2.3 - fling - slump * 0.08, 0.22 + up * 0.15 - slump * 0.12);
      p.eyes.sy = 1 + 0.18 * up - 0.5 * slump;
      p.eyes.sx = 1 + 0.1 * up;
      p.brows.dy = 0.02 * up + 0.006 * slump;
      p.mouth.sy = 1 + 0.3 * up - 0.55 * slump;
      p.mouth.sx = 1 - 0.25 * slump;
    },
  },
  net: {
    seconds: 1, once: true, mood: 'joy',
    pose(p, u) {
      // Way back over the head, up on the toes, and down flat in front. Then a look at what is in it.
      const up = key(u, [[0, 0], [0.32, 1], [0.42, 1.06], [0.52, 0, 'slow'], [1, 0]]), down = key(u, [[0.42, 0], [0.55, 1, 'slow'], [0.8, 1], [1, 0]]);
      const thud = key(u, [[0.55, 0], [0.57, 1], [0.72, 0]]) * Math.sin(u * 95);
      const settle = Math.max(up, down);
      p.stand(0.115 + settle * 0.05, { z: 0.01 + settle * 0.12 + down * 0.08, y: 0.1 + up * 0.03 }, { z: -0.01 - settle * 0.12, y: 0.1 + up * 0.03 });
      p.flatL = up * 0.35;
      p.flatR = up * 0.35 + down * 0.3;
      p.hips.dy = -0.012 + up * 0.02 - down * 0.15;
      p.hips.x = down * 0.35;
      p.hips.dz = down * 0.05;
      p.chest.set(0.02 - up * 0.42 + down * 0.45, -up * 0.2);
      p.head.set(-0.02 + up * 0.12 - down * 0.42, up * 0.15, 0.05 * thud);
      p.handR = { x: -0.25 + up * 0.13 + down * 0.09, y: 0.63 + up * 0.68 - down * 0.05, z: 0.02 + up * 0.02 + down * 0.47, bend: [-1, -0.2 + up * 0.3, -0.3] };
      aimHeld(p, 1.5 + up * 0.95 - down * (2.03 + 0.03 * thud), 0);
      p.handL = { x: 0.25 - up * 0.17 - down * 0.31, y: 0.61 + up * 0.62 + down * 0.06, z: 0.02 + up * 0.08 + down * 0.35, bend: [1, -0.2 + up * 0.3, -0.3] };
      p.brows.dy = 0.014 * up - 0.006 * down;
      p.back.set(-0.25 * up + 0.1 * down);
    },
  },
  statue: {
    seconds: STATUES, mood: 'gasp', empty: true,
    pose(p, _u, t) {
      p.hips.dy = -0.03;
      p.stand(0.12);
      p.brows.dy = 0.016;
      p.eyes.sy = 1.08;
      /** One foot off the ground: how far forward the thigh goes, and how much the knee bends. */
      const lift = (side: 'L' | 'R', forward: number, bend: number) => {
        p[side === 'L' ? 'footL' : 'footR'] = null;
        p[side === 'L' ? 'flatL' : 'flatR'] = null;
        p.leg(side, forward, 0.08, bend, 0.3);
      };
      switch (Math.floor(t) % STATUES) {
        case 0: // A flamingo.
          lift('L', 1.35, 2);
          p.hips.dx = -0.09;
          p.arm('L', 0, 1.45, 0.15);
          p.arm('R', 0, 1.6, 0.15);
          p.head.set(0, 0.2, 0.1);
          break;
        case 1: // Saturday night.
          p.stand(0.2, { z: 0.06 }, { z: -0.04 });
          p.hips.set(0, 0, 0.16);
          p.chest.set(0, 0.2, -0.24);
          p.arm('R', 2.5, 0.75, 0.05);
          p.arm('L', -0.5, 0.75, 1.7);
          p.head.set(-0.3, -0.45, 0.1);
          break;
        case 2: // A teapot.
          p.chest.set(0, 0, 0.22);
          p.hips.set(0, 0, 0.06);
          p.arm('L', -0.45, 0.8, 1.75);
          p.arm('R', 0.5, 1.4, 1.1, 0.6);
          p.head.set(0, 0, 0.15);
          break;
        case 3: // Both hands to the cheeks.
          p.hips.dy = -0.12;
          p.stand(0.15);
          p.handL = { x: 0.17, y: 1.2, z: 0.2, bend: [1, -0.6, 0.1] };
          p.handR = { x: -0.17, y: 1.2, z: 0.2, bend: [-1, -0.6, 0.1] };
          p.mouth.sy = 1.7;
          break;
        case 4: // In the middle of a very large step.
          p.root.x = 0.2;
          lift('L', 1.25, 0.9);
          p.footR = { x: -0.08, y: 0.13, z: -0.22 };
          p.flatR = 0.5;
          p.arm('L', -1.1, 0.25, 1.2);
          p.arm('R', 1.35, 0.25, 1.2);
          break;
        case 5: // Halfway through a yawn.
          p.chest.set(-0.24, 0, 0.08);
          p.head.set(-0.32, 0, 0.1);
          p.arm('L', 2.55, 0.45, 0.35);
          p.arm('R', 2.3, 0.5, 1.5);
          p.eyes.sy = 0.3;
          p.mouth.sy = 1.9;
          break;
        case 6: // Tying a shoe, and looking up from it.
          p.hips.dy = -0.2;
          p.hips.x = 0.95;
          p.stand(0.13, { z: 0.16 }, { z: -0.1 });
          p.chest.set(0.35);
          p.head.set(-1.15);
          p.handL = { x: 0.18, y: 0.22, z: 0.3, bend: [1, 0, -0.2] };
          p.handR = { x: 0.04, y: 0.22, z: 0.32, bend: [-1, 0, -0.2] };
          break;
        case 7: // Just another scarecrow.
          p.arm('L', 0, 1.55, 0);
          p.arm('R', 0, 1.55, 0);
          p.t[B.foreL].z = -1.1;
          p.t[B.foreR].z = 1.1;
          p.head.set(0.05, 0, 0.34);
          break;
        case 8: // On tiptoe, with both arms out in front.
          p.root.x = 0.12;
          p.footL = { x: 0.09, y: 0.14, z: 0.12 };
          p.footR = { x: -0.09, y: 0.14, z: -0.14 };
          p.flatL = p.flatR = 0.55;
          p.arm('L', 1.5, 0.12, 0.2);
          p.arm('R', 1.35, 0.12, 0.35);
          break;
        default: // Scratching the back of the head, on one leg.
          lift('R', 0.3, 1.5);
          p.hips.dx = 0.08;
          p.handR = { x: -0.14, y: 1.42, z: -0.2, bend: [-1, 0.3, 0] };
          p.arm('L', 0.3, 1, 0.5);
          p.head.set(0.1, 0.25, -0.2);
      }
    },
  },
  skate: {
    seconds: 2.4, keeps: DECK_Y, mood: 'happy',
    pose(p, u) {
      const b = sin(u), c = sin(u, 1, 0.25);
      onBoard(p, 0.12 + 0.025 * b, 0.05 * c);
      p.chest.x += 0.05 * b;
      p.arm('L', 0.25 + 0.15 * c, 0.75 + 0.1 * b, 0.35);
      p.arm('R', 0.1 - 0.15 * c, 0.6 - 0.1 * b, 0.45);
      blink(p, u * 2.4, [0.8]);
    },
  },
  'skate-low': {
    seconds: 1.4, keeps: DECK_Y, mood: 'joy',
    pose(p, u) {
      const b = sin(u);
      onBoard(p, 0.25 + 0.02 * b, 0.04 * sin(u, 1, 0.25));
      p.chest.x += 0.3;
      p.arm('L', 0.5 + 0.1 * b, 1.15, 0.2);
      p.arm('R', 0.2 - 0.1 * b, 1.25, 0.3);
    },
  },
  'skate-cool': {
    seconds: 3, keeps: DECK_Y, mood: 'calm',
    pose(p, u) {
      const b = sin(u);
      onBoard(p, 0.05 + 0.012 * b, 0.035 * b);
      // Arms folded. Nothing can happen to them.
      p.arm('L', 0.62, -0.12, 1.75, 1.05);
      p.arm('R', 0.5, -0.1, 1.85, 1.05);
      p.head.x += -0.12 + 0.05 * b;
      p.brows.dy = 0.01;
    },
  },
  'skate-wobble': {
    seconds: 0.9, keeps: DECK_Y, mood: 'gasp', empty: true,
    pose(p, u) {
      const side = sin(u), late = sin(u, 1, -0.12);
      onBoard(p, 0.14 + 0.05 * sin(u, 2), 0.24 * side);
      p.ride!.rz = 0.3 * late;
      p.ride!.ry = 0.35 * sin(u, 1, 0.2);
      p.chest.z = -0.35 * side;
      p.chest.x += 0.25 * late;
      p.head.z = 0.25 * side;
      p.arm('L', -u * TAU, 0.95 + 0.2 * side, 0.2);
      p.arm('R', -(u + 0.4) * TAU, 0.95 - 0.2 * side, 0.2);
      p.brows.dy = 0.016;
      p.eyes.sy = 1.1;
    },
  },
  'skate-grab': {
    seconds: 1.2, keeps: DECK_Y, mood: 'joy', empty: true,
    pose(p, u) {
      const b = sin(u);
      tucked(p, 1.25, 2.25, 0.28);
      p.root.z = 0.12 * b;
      p.chest.set(0.75, 0.2);
      // One hand on the edge of the board, and the other one up for balance.
      p.arm('R', 1.05, 0.12, 0.05);
      p.arm('L', 0.4, 2.1 + 0.12 * b, 0.15);
    },
  },
  'skate-spread': {
    seconds: 1.2, keeps: DECK_Y, mood: 'joy', empty: true,
    pose(p, u) {
      const b = sin(u);
      p.hips.y = -1.35;
      p.leg('L', 0.15, 0.95 + 0.06 * b, 0.12);
      p.leg('R', 0.15, 0.95 + 0.06 * b, 0.12);
      p.arm('L', 0.1, 2.0 + 0.1 * b, 0.05);
      p.arm('R', 0.1, 2.0 - 0.1 * b, 0.05);
      p.chest.set(-0.15);
      p.head.set(-0.1, 0.9);
      // The board has a moment to itself.
      p.ride = { y: 0.02 + 0.05 * b, ry: 0.25 * b, rx: 0.1 * b };
    },
  },
  'skate-kick': {
    seconds: 0.55, keeps: DECK_Y, mood: 'gasp', empty: true,
    pose(p, u) {
      tucked(p, 1.3, 2.3, 0.3);
      p.chest.set(0.35);
      p.arm('L', 0.4, 1.35, 0.25);
      p.arm('R', 0.4, 1.35, 0.25);
      p.head.set(0.45, 0.4);
      p.ride = { y: 0.02, rz: u * TAU };
    },
  },
  'skate-flip': {
    seconds: 2.6, keeps: DECK_Y, once: true, mood: 'wail', empty: true,
    pose(p, u) {
      const a = key(u, [[0, 0], [0.12, 0.35, 'slow'], [0.9, 5.85 * 2 + 0.6, 'line'], [1, TAU * 2, 'fast']]), tuck = key(u, [[0, 0.5], [0.15, 1], [0.85, 1], [1, 0.4]]), middle = 0.55;
      tucked(p, 1.35 * tuck, 2.35 * tuck, 0.28);
      p.root.x = -a;
      p.root.dy = middle - middle * Math.cos(a);
      p.root.dz = middle * Math.sin(a);
      p.chest.set(0.8 * tuck);
      p.head.set(0.3, 0.3);
      p.arm('R', 1.1, 0.1, 0.1);
      p.arm('L', 1.1, 0.35, 0.1);
    },
  },
  'skate-sofa': {
    seconds: 2, keeps: DECK_Y, mood: 'calm', empty: true,
    pose(p, u) {
      const b = sin(u);
      // Down on one side, one hand under the head, one leg up, as if there was all the time in the world.
      p.root.z = -1.42;
      p.root.dx = -0.55;
      p.root.dy = 0.42 + 0.02 * b;
      p.arm('R', 0.1, 2.75, 2.15);
      p.arm('L', 0.35, 0.05, 0.7);
      p.head.set(0, 0, 0.35);
      p.leg('R', 0.05, 0.02, 0.1);
      p.leg('L', 0.75 + 0.08 * b, 0.2, 1.3);
      p.ride = { x: -0.34, y: 0.62, rz: 1.42, ry: 0, rx: Math.PI / 2 };
    },
  },
  tumble: {
    seconds: 0.7, mood: 'wail', empty: true,
    pose(p, u) {
      // Nobody is steering. The arms and legs lag behind the turn, each in its own time.
      const a = u * TAU, middle = 0.72;
      p.root.x = a;
      p.root.dz = -middle * Math.sin(a);
      p.root.z = 0.12 * sin(u);
      p.hips.x = 0.35 + 0.15 * sin(u, 1, 0.1);
      p.chest.set(0.4 + 0.2 * sin(u, 1, 0.3), 0.25 * sin(u, 1, 0.6), 0.1 * sin(u, 2));
      p.head.set(0.1 + 0.3 * sin(u, 1, 0.75), 0.2 * sin(u), 0.15 * sin(u, 1, 0.4));
      p.arm('L', 1.5 + 0.9 * sin(u, 1, 0.1), 0.75 + 0.4 * sin(u, 1, 0.5), 0.5 + 0.4 * sin(u, 1, 0.7));
      p.arm('R', 1.5 + 0.9 * sin(u, 1, 0.55), 0.75 + 0.4 * sin(u, 1, 0.9), 0.5 + 0.4 * sin(u, 1, 0.2));
      p.leg('L', 1.0 + 0.55 * sin(u, 1, 0.3), 0.25 + 0.15 * sin(u, 1, 0.1), 1.1 + 0.6 * sin(u, 1, 0.8));
      p.leg('R', 0.8 + 0.55 * sin(u, 1, 0.75), 0.25 + 0.15 * sin(u, 1, 0.6), 1.1 + 0.6 * sin(u, 1, 0.35));
      rest(p);
      p.back.set(-0.5 + 0.3 * sin(u));
      p.brows.dy = 0.016;
      p.mouth.sy = 1.15;
    },
  },
  slide: {
    seconds: 0.6, keeps: 'ground', mood: 'wail', empty: true,
    pose(p, u) {
      const bump = Math.max(0, sin(u, 2)), kick = sin(u, 2);
      p.root.x = Math.PI / 2 - 0.06 + 0.03 * sin(u, 2, 0.2);
      p.root.dz = -0.8;
      p.root.z = 0.03 * sin(u);
      p.hips.z = 0.08 * sin(u);
      p.chest.set(-0.2 - 0.04 * kick, 0, -0.08 * sin(u));
      // Chin up, or it would be a different clip.
      p.head.set(-0.95 + 0.08 * bump, 0, 0.08 * sin(u, 1, 0.3));
      p.arm('L', 2.75 + 0.1 * kick, 0.25, 0.12 + 0.1 * bump);
      p.arm('R', 2.75 - 0.1 * kick, 0.25, 0.12 + 0.1 * bump);
      p.leg('L', -0.12, 0.2, 0.35 + 0.25 * kick, -0.7);
      p.leg('R', -0.12, 0.2, 0.35 - 0.25 * kick, -0.7);
      rest(p);
      p.root.dy += 0.025 * bump;
      p.back.set(-0.3 + 0.1 * kick);
      p.brows.dy = 0.016;
      p.eyes.sy = 1.1;
    },
  },
  swim: {
    seconds: 1, keeps: WATER, mood: 'gasp', empty: true,
    pose(p, u) {
      // The water is 1.15 m above the feet. Chin over it, and the hands come down flat on it by turns.
      const b = sin(u, 2);
      hipsAt(p, 0.82 + 0.02 * b, -0.12, 0.42);
      p.root.z = 0.07 * sin(u);
      p.chest.set(-0.05, 0.16 * sin(u), 0);
      p.head.set(-0.42 - 0.04 * b, -0.1 * sin(u), -0.04 * sin(u));
      const paddle = (side: 1 | -1, k: number) => ({ x: side * (0.19 + 0.03 * cos(k)), y: 1.15 + 0.13 * sin(k) + 0.03 * b, z: 0.42 + 0.1 * cos(k), bend: [side * 0.8, -0.3, -0.3] as [number, number, number] });
      p.handL = paddle(1, u);
      p.handR = paddle(-1, u + 0.5);
      p.t[B.handL].x = p.t[B.handR].x = 0.5;
      p.leg('L', 0.35 + 0.5 * sin(u, 2), 0.12, 0.7 - 0.4 * sin(u, 2, 0.15));
      p.leg('R', 0.35 - 0.5 * sin(u, 2), 0.12, 0.7 + 0.4 * sin(u, 2, 0.15));
      p.brows.dy = 0.016;
      p.eyes.sy = 1.1;
      p.mouth.sy = 0.85 + 0.2 * sin(u, 2, 0.3);
    },
  },
  wobble: {
    seconds: 1.6, mood: 'gasp', empty: true,
    pose(p, u) {
      // Too far back, too far forward, and the arms go round to make up for it.
      const lean = 0.8 * sin(u) + 0.3 * sin(u, 2, 0.15), side = sin(u, 1, 0.3);
      hipsAt(p, 0.53 - 0.03 * Math.abs(lean), 0.11 * lean, 0.24 * lean);
      p.hips.dx = 0.05 * side;
      p.hips.z = -0.06 * side;
      p.stand(0.2, { z: 0.05, y: 0.1 + 0.03 * Math.max(0, lean) }, { z: -0.05, y: 0.1 + 0.03 * Math.max(0, lean) });
      // Heels up when it goes forward, toes up when it goes back.
      p.flatL = p.flatR = 0.3 * lean;
      p.chest.set(0.05 + 0.25 * lean, 0.1 * side, 0.16 * side);
      p.head.set(-0.05 - 0.22 * lean, 0, -0.14 * side);
      p.arm('L', -u * TAU * 2, 0.75 + 0.15 * side, 0.25);
      p.arm('R', -(u + 0.27) * TAU * 2, 0.75 - 0.15 * side, 0.25);
      p.back.set(-0.2 * lean);
      p.brows.dy = 0.016;
      p.eyes.sy = 1.08;
    },
  },
  shiver: {
    seconds: 1.2, mood: 'angry', empty: true,
    pose(p, u, t) {
      const shake = sin(u, 9), knock = 0.5 + 0.5 * sin(u, 6), b = sin(u);
      p.hips.dy = -0.05 - 0.006 * b;
      p.hips.dx = 0.004 * shake;
      p.stand(0.1);
      // Knees together, and apart, and together.
      p.footL = { x: 0.1, y: 0.1, z: 0, bend: [-0.75 * knock, 0, 1] };
      p.footR = { x: -0.1, y: 0.1, z: 0, bend: [0.75 * knock, 0, 1] };
      p.chest.set(0.2 - 0.02 * b, 0.015 * shake);
      p.head.set(0.02, 0.05 * shake, 0.03 * b);
      p.t[B.armL].dy = p.t[B.armR].dy = 0.045 + 0.005 * shake;
      // Arms crossed, rubbing up and down.
      const rub = 0.025 * sin(u, 3);
      p.handL = { x: -0.12, y: 0.95 + rub, z: 0.3, bend: [0.8, -0.7, 0.35] };
      p.handR = { x: 0.12, y: 0.87 - rub, z: 0.33, bend: [-0.8, -0.7, 0.35] };
      p.brows.dy = 0.012;
      p.mouth.sy = 1 + 0.5 * sin(u, 10);
      p.eyes.sy = 0.8;
      blink(p, t, [0.55]);
    },
  },
  leap: {
    seconds: 0.8, once: true, mood: 'gasp', empty: true,
    pose(p, u) {
      const push = key(u, [[0, 1], [0.12, 1], [0.25, 0]]) * 0.5, air = key(u, [[0.08, 0], [0.3, 1], [0.6, 1], [0.9, 0]]), land = key(u, [[0.72, 0], [0.92, 1], [1, 1]]), low = push + land;
      p.hips.dy = -0.012 - 0.26 * low + 0.05 * air;
      p.hips.x = 0.3 * low + 0.12 * air;
      const reach = key(u, [[0.15, 0], [0.4, 1], [0.65, 0.8], [0.9, 0]]);
      p.footL = { x: 0.115, y: 0.1 + 0.24 * air, z: 0.05 + 0.04 * land + 0.4 * reach };
      p.footR = { x: -0.115, y: 0.1 + 0.2 * air, z: -0.05 - 0.04 * land - 0.36 * reach };
      p.flatL = -0.45 * air;
      p.flatR = 0.9 * air;
      p.chest.set(0.05 + 0.37 * low + 0.05 * air);
      p.head.set(-0.1 - 0.45 * low - 0.12 * air);
      p.arm('L', 0.95 * land - 0.9 * push + 2.5 * air, 0.12 + 0.45 * air, 0.3 + land);
      p.arm('R', 0.75 * land - 0.9 * push + 2.5 * air, 0.16 + 0.45 * air, 0.3 + 0.8 * land);
      p.back.set(-0.45 * air + 0.2 * land);
      p.brows.dy = 0.014;
    },
  },
  cling: {
    seconds: 1.5, keeps: EDGE, mood: 'gasp', empty: true,
    pose(p, u) { onTheEdge(p, u); },
  },
  'haul-out': {
    seconds: 1.4, keeps: EDGE, once: true, mood: 'angry', empty: true,
    pose(p, u) {
      onTheEdge(p, 0);
      // Chest over the edge, one knee up, then the other, and there they sit.
      const line = (from: number, ...ks: Key[]) => key(u, [[0, from], ...ks]);
      const start = { y: p.root.dy + HIP_Y * Math.cos(p.root.x), z: p.root.dz + HIP_Y * Math.sin(p.root.x) }, up = 1.25, on = 0.7;
      const end = (from: number, to: number) => from + (to - from) * key(u, [[0.62, 0], [1, 1]]);
      p.root.x = p.root.dy = p.root.dz = 0;
      p.hips.x = line(0.16, [0.12, 0.05], [0.45, 1.15], [0.68, 0.95], [1, 0.3]);
      p.hips.dy = line(start.y, [0.12, start.y - 0.06], [0.45, 1.44], [0.68, 1.74], [1, up + HIP_Y - 0.27]) - HIP_Y;
      p.hips.dz = line(start.z, [0.12, start.z - 0.02], [0.45, 0.26], [0.68, 0.45], [1, on]);
      p.chest.set(line(0.02, [0.45, 0.25], [1, 0.42]));
      p.head.set(line(-0.3, [0.45, -1.0], [0.68, -0.85], [1, -0.55]));
      const foot = (x: number, a: [number, number], back: [number, number], step: number, z: number) => ({
        x, y: key(u, [[0, a[0]], [0.42, back[0]], [step, up + 0.15], [step + 0.16, up + 0.1], [1, up + 0.1]]), z: key(u, [[0, a[1]], [0.42, back[1]], [step, 0.3], [step + 0.16, on + z], [1, on + z]]),
      });
      p.footL = foot(0.13, [p.footL!.y, p.footL!.z], [0.95, -0.12], 0.6, 0.09);
      p.footR = foot(-0.13, [p.footR!.y, p.footR!.z], [0.9, -0.2], 0.74, -0.09);
      p.flatL = key(u, [[0, 0.8], [0.42, 1.3], [0.72, 0]]);
      p.flatR = key(u, [[0, 0.8], [0.45, 1.3], [0.88, 0]]);
      const to = (crouchHands ??= handsIn('crouch', 0));
      const hand = (h: NonNullable<Pose['handL']>, { hand: goal, bend }: ReturnType<typeof handsIn>['L'], late: number) => {
        // They walk forward on the ice first.
        const z = key(u, [[0, h.z], [0.14 + late, h.z], [0.32 + late, 0.92], [0.62, 0.98]]);
        return { x: end(h.x * 1.6, goal.x), y: end(1.31, goal.y + up), z: end(z, goal.z + on), bend: [0, 1, 2].map((i) => end(h.bend![i], bend[i])) as [number, number, number] };
      };
      p.handL = hand(p.handL!, to.L, 0);
      p.handR = hand(p.handR!, to.R, 0.06);
      p.brows.dy = 0.002;
      p.eyes.sy = 1 - 0.6 * key(u, [[0.1, 0], [0.3, 1], [0.6, 1], [0.75, 0]]);
    },
  },
  slump: {
    seconds: 4, keeps: 'ground', mood: 'sad', empty: true,
    pose(p, u, t) {
      const b = sin(u, 2);
      onTheSeat(p);
      p.chest.set(0.16 - b * 0.025);
      // They look down at the mess, and slowly shake their head at it.
      p.head.set(0.2 - b * 0.02, sin(u, 2, 0.1) * 0.22 * key(u, [[0, 0], [0.15, 1], [0.55, 1], [0.7, 0], [1, 0]]), 0.04);
      p.handL = { x: 0.3, y: 0.09, z: 0.1, bend: [0.9, 0.1, -0.6] };
      p.handR = { x: -0.3, y: 0.09, z: 0.1, bend: [-0.9, 0.1, -0.6] };
      blink(p, t, [0.9, 2.7]);
    },
  },
  lob: {
    seconds: 0.95, keeps: 'ground', once: true, mood: 'angry', empty: true,
    pose(p, _u, t) {
      // Over the head, and it leaves the hand at 0.42 s.
      const back = key(t, [[0, 0], [0.24, 1], [0.3, 1], [0.4, 0, 'slow'], [0.95, 0]]), out = key(t, [[0.28, 0], [0.42, 1, 'slow'], [0.55, 1.1], [0.95, 0]]);
      onTheSeat(p);
      p.chest.set(0.16 - back * 0.36 + out * 0.4, -back * 0.45 + out * 0.4);
      p.head.set(0.05 - out * 0.3, back * 0.4 - out * 0.35);
      p.handL = { x: 0.3, y: 0.09, z: 0.1 - out * 0.1, bend: [0.9, 0.1, -0.6] };
      p.handR = { x: -0.3 + out * 0.16, y: 0.09 + back * 0.95 + out * 0.6, z: 0.1 - back * 0.26 + out * 0.34, bend: [-0.9, -0.2 - out * 0.3, -0.3] };
      p.brows.dy = -0.012 * (back + out);
    },
  },
  scoop: {
    seconds: 1.1, mood: 'gasp', empty: true,
    pose(p, u) {
      // One hand goes down while the other tucks something under the chin.
      const l = (1 + cos(u)) / 2, r = 1 - l;
      p.hips.dy = -0.2 - 0.03 * Math.abs(sin(u));
      p.hips.x = 0.55;
      p.hips.y = (l - r) * 0.12;
      p.stand(0.17, { z: 0.1 }, { z: -0.08 });
      p.chest.set(0.5, (r - l) * 0.35, 0);
      p.head.set(-0.35, (l - r) * 0.2, 0);
      p.handL = { x: 0.2 - r * 0.12, y: 0.16 + r * 0.42, z: 0.52 - r * 0.2 };
      p.handR = { x: -0.2 + l * 0.12, y: 0.16 + l * 0.42, z: 0.52 - l * 0.2 };
      p.brows.dy = 0.01;
    },
  },
  unpack: {
    seconds: 1.3, mood: 'angry', empty: true,
    pose(p, u) {
      // Both hands under the edge of the lid: down into the knees, and a heave.
      const heave = soft(0.5 + 0.8 * sin(u)), rock = sin(u, 2);
      p.hips.dy = -0.17 + heave * 0.1;
      p.hips.x = 0.28 - heave * 0.16;
      p.hips.y = rock * 0.08;
      p.stand(0.18, { z: 0.14 }, { z: -0.16 });
      p.chest.set(0.38 - heave * 0.26, rock * 0.08, 0);
      p.head.set(0.02 - heave * 0.16, -rock * 0.1, 0);
      p.handL = { x: 0.26, y: 0.84 + heave * 0.14, z: 0.5, bend: [0.9, -0.4, -0.3] };
      p.handR = { x: -0.26, y: 0.84 + heave * 0.14, z: 0.5, bend: [-0.9, -0.4, -0.3] };
      p.brows.dy = -0.01 * heave;
      p.eyes.sy = 1 - 0.55 * heave;
    },
  },
  scrub: {
    seconds: 1.2, mood: 'joy', empty: true,
    pose(p, u) {
      // One hand on the head, the other under the arm, and then the other way round.
      const s = soft(0.5 + 0.9 * sin(u)), rub = sin(u, 4);
      p.hips.dy = -0.12 + 0.02 * sin(u, 2);
      p.stand(0.15, { z: 0.04 }, { z: -0.04 });
      p.hips.y = sin(u) * 0.2;
      p.chest.set(0.1, sin(u) * 0.25, (s - 0.5) * 0.2);
      p.head.set(0.05, rub * 0.1, (0.5 - s) * 0.35);
      p.handL = { x: 0.05 + s * 0.12, y: 0.72 + s * 0.8 + rub * 0.03, z: 0.24 - s * 0.12 + rub * 0.02, bend: [0.9, s - 0.6, 0.2] };
      p.handR = { x: -0.05 - (1 - s) * 0.12, y: 0.72 + (1 - s) * 0.8 - rub * 0.03, z: 0.24 - (1 - s) * 0.12 - rub * 0.02, bend: [-0.9, 0.4 - s, 0.2] };
      p.eyes.sy = 0.1;
    },
  },
  strut: {
    // Each foot is down for 55% of the clip and covers 0.51 m, which is 1.3 m/s.
    seconds: 0.72, strides: true, mood: 'joy', empty: true,
    pose(p, u) {
      stride(p, u, 0.257, 0.2, 0.55, 0.085);
      const sw = sin(u, 1, 0.25), bounce = cos(u, 2, 0.1);
      p.root.dy = -0.03 + 0.045 * bounce;
      p.hips.set(0, sw * 0.16, sin(u) * 0.13);
      p.hips.dx = -0.03 * sin(u, 1, 0.05);
      p.chest.set(-0.1 + 0.05 * bounce, -sw * 0.38, -sin(u) * 0.16);
      p.head.set(0.02 - 0.09 * bounce, sw * 0.16, 0.1 * sin(u));
      p.arm('L', 0.15 - sw * 0.75, 0.55, 1.75);
      p.arm('R', 0.15 + sw * 0.75, 0.55, 1.75);
      p.back.set(-0.1 + 0.08 * bounce);
      p.brows.dy = 0.01;
    },
  },
  plop: {
    seconds: 0.6, keeps: SEAT, reaches: 0.35, once: true, mood: 'gasp', empty: true,
    pose(p, _u, t) {
      const go = key(t, [[0.05, 0], [0.3, 1]]), hop = Math.sin(clamp((t - 0.05) / 0.25) * Math.PI), dip = key(t, [[0, 0], [0.05, 1], [0.12, 0]]);
      const squash = key(t, [[0.28, 0], [0.34, 1], [0.44, -0.45], [0.54, 0.1], [0.6, 0]]), mix = (a: number, b: number) => a + (b - a) * go;
      p.hips.dy = mix(-0.012, -0.09) + hop * 0.24 - dip * 0.06 - squash * 0.035;
      p.hips.dz = mix(0.3, -0.02);
      p.chest.set(mix(0.02, 0.06) + hop * 0.25 + squash * 0.2);
      p.head.set(-0.03 - hop * 0.1 + squash * 0.22);
      const kick = key(t, [[0.12, 0], [0.32, 1], [0.6, 0]]);
      p.footL = { x: 0.12, y: mix(0.1, 0.265) + hop * 0.1 + kick * 0.13, z: mix(0.31, 0.27) + kick * 0.09 };
      p.footR = { x: -0.12, y: mix(0.1, 0.265) + hop * 0.1 + kick * 0.09, z: mix(0.29, 0.27) + kick * 0.09 };
      p.flatL = p.flatR = 0.25 * go - kick * 0.7;
      const fly = key(t, [[0.04, 0], [0.2, 1], [0.34, 0.8], [0.5, 0]]), lap = key(t, [[0.3, 0], [0.55, 1]]);
      const hand = (side: 1 | -1) => ({ x: side * (0.25 + fly * 0.2 - lap * 0.12), y: 0.61 + fly * 0.45 + lap * 0.04, z: mix(0.32, 0) + fly * 0.08 + lap * 0.19 });
      p.handL = hand(1);
      p.handR = hand(-1);
      p.eyes.sy = 1 - 0.75 * Math.max(0, squash);
      p.brows.dy = 0.014 * (1 - lap);
    },
  },
  bumped: {
    seconds: 1.2, once: true, mood: 'gasp', empty: true,
    pose(p, u, t) {
      // Knocked on the right hip: the hips leave first, and the rest catches up over three short steps.
      const knock = key(t, [[0, 0], [0.09, 1, 'fast'], [0.3, 0.5], [0.7, 0]]), tip = key(t, [[0, 0], [0.1, -0.6], [0.32, 1], [0.6, -0.45], [0.82, 0]]), busy = key(t, [[0, 0], [0.12, 1], [0.6, 1], [0.85, 0]]);
      stand(p, u);
      p.hips.dx = 0.1 * knock + 0.05 * tip;
      p.hips.dy = -0.03 - 0.05 * busy;
      p.hips.z = 0.2 * knock - 0.05 * tip;
      p.chest.set(0.06 * busy, 0, -0.32 * tip - 0.1 * knock);
      const look = key(t, [[0.72, 0], [0.86, -0.75], [1.02, -0.7], [1.12, 0.15], [1.2, 0]]);
      p.head.set(-0.04, look, 0.28 * tip);
      // Out with the left foot, over with the right, out with the left.
      const step = (from: number) => Math.sin(clamp((t - from) / 0.2) * Math.PI);
      const l = Math.max(0, step(0.08), step(0.48)), r = Math.max(0, step(0.28), step(0.66) * 0.6);
      p.stand(0.115, { z: 0.01, x: 0.115 + 0.14 * busy, y: 0.1 + 0.15 * l }, { z: -0.01, x: -0.115 + 0.13 * r - 0.03 * busy, y: 0.1 + 0.15 * r });
      p.arm('L', 0.1 * busy, 0.13 + busy * (1.35 + 0.65 * Math.sin(t * 17)), 0.22 + 0.15 * busy);
      p.arm('R', 0.1 * busy, 0.13 + busy * (1.35 + 0.65 * Math.sin(t * 17 + 2.2)), 0.22 + 0.15 * busy);
      p.back.set(0, 0, -0.15 * tip);
      p.brows.dy = 0.014 * busy;
      blink(p, t, [0.95]);
    },
  },
  heave: { seconds: 1.6, keeps: 'hands', mood: 'angry', empty: true, pose: (p, u) => onTheRope(p, u, -1) },
  'heave-left': { seconds: 1.6, keeps: 'hands', mood: 'angry', empty: true, pose: (p, u) => onTheRope(p, u, 1) },
  skid: { seconds: 0.8, keeps: 'hands', mood: 'wail', empty: true, pose: (p, u) => skidding(p, u, -1) },
  'skid-left': { seconds: 0.8, keeps: 'hands', mood: 'wail', empty: true, pose: (p, u) => skidding(p, u, 1) },
  'knocked-down': {
    seconds: 1.1, keeps: 'ground', reaches: 0.55, once: true, mood: 'gasp', empty: true,
    pose(p, u) {
      const fall = key(u, [[0, 0], [0.5, 1, 'slow'], [1, 1]]);
      const bump = u > 0.5 ? Math.abs(Math.sin((u - 0.5) * 2 * Math.PI)) * (1 - u) * 0.16 : 0;
      p.root.x = -fall * (Math.PI / 2 - 0.02) + bump * 0.6;
      p.root.dy = fall * 0.14 + Math.sin(fall * Math.PI) * 0.12 + bump * 0.5;
      p.root.dz = -fall * 0.15;
      p.chest.set(0.15 * Math.sin(fall * Math.PI));
      p.head.set(0.25 * (1 - bump) * fall, 0.25 * fall);
      p.arm('L', 0.5 * (1 - fall), 0.3 + fall * 1.15, 0.45);
      p.arm('R', 0.7 * (1 - fall), 0.3 + fall * 1.5, 0.75);
      p.leg('L', 0.3 * Math.sin(fall * Math.PI) + 0.35 * fall, 0.16 * fall, 0.75 * fall, -0.2);
      p.leg('R', 0.9 * Math.sin(fall * Math.PI) + 0.05 * fall, 0.22 * fall, 0.1 * fall, -0.25);
      p.eyes.sy = 1 - fall * 0.9;
    },
  },
  'out-cold': {
    seconds: 4, keeps: 'ground', mood: 'gasp', empty: true,
    pose(p, u) {
      flat(p);
      const b = (1 - cos(u)) / 2;
      p.chest.sz = 1 + b * 0.055;
      p.chest.sx = 1 + b * 0.02;
      p.head.x -= b * 0.03;
      // Snoring a little.
      p.mouth.sy = 0.8 + b * 0.5;
    },
  },
  'get-up': {
    seconds: 2.4, keeps: 'ground', leaves: [0.9, 1.6], once: true, mood: 'gasp', empty: true,
    pose(p, u) {
      // Sit up, gather the feet, push off the knees, sway, and feel for the bump.
      flat(p);
      const k = (...ks: Key[]) => key(u, ks);
      const from = { head: [p.head.x, p.head.y], arm: [0, 1.45, 0.45, 0, 1.8, 0.75] };
      hipsAt(p, k([0.04, 0.152], [0.26, 0.16], [0.36, 0.2], [0.5, 0.33], [0.68, 0.588]), k([0.04, -0.75], [0.26, -0.5], [0.36, -0.42], [0.5, -0.13], [0.68, 0]), k([0.04, p.root.x], [0.28, -0.12], [0.4, 0.35], [0.5, 0.6], [0.7, 0]));
      const woozy = k([0.5, 0], [0.66, 1], [0.86, 0.35], [1, 0.15]);
      p.root.z = woozy * 0.05 * sin(u, 2.6);
      p.chest.set(k([0, 0], [0.12, 0.3], [0.28, 0.32], [0.5, 0.35], [0.7, 0.04]), 0, -woozy * 0.08 * sin(u, 2.6));
      p.head.set(k([0, from.head[0]], [0.1, 0.45], [0.28, 0.15], [0.5, -0.5], [0.7, 0.1], [1, 0.12]), k([0.05, from.head[1]], [0.25, 0]), woozy * 0.2 * sin(u, 2.6, 0.1) + k([0.72, 0], [0.8, 0.16]));
      // Feet slide in under the body and then stay put.
      const inL = k([0.12, 0], [0.34, 1]), inR = k([0.2, 0], [0.42, 1]);
      const at = (a: number, b: number, q: number) => a + (b - a) * q;
      p.footL = { x: at(0.171, 0.12, inL), y: at(0.133, 0.1, inL), z: at(-0.289, 0, inL), bend: [0.15, 0.7, 0.7] };
      p.footR = { x: at(-0.209, -0.12, inR), y: at(0.142, 0.1, inR), z: at(-0.263, 0, inR), bend: [-0.15, 0.7, 0.7] };
      p.flatL = at(-0.95, 0, inL);
      p.flatR = at(-1.25, 0, inR);
      // Hands: flung out, then on the ground behind, on the knees, and one to the head.
      const [lf, lo, lb, rf, ro, rb] = from.arm;
      p.arm('L', k([0.02, lf], [0.2, -0.75], [0.32, -0.6], [0.48, 0.75], [0.7, 0.05]), k([0.02, lo], [0.2, 0.35], [0.7, 0.16]), k([0.02, lb], [0.2, 0.15], [0.48, 0.7], [0.7, 0.25]));
      p.arm('R', k([0.02, rf], [0.2, -0.75], [0.32, -0.6], [0.48, 0.75], [0.62, 0.3]), k([0.02, ro], [0.2, 0.35], [0.6, 0.2]), k([0.02, rb], [0.2, 0.15], [0.48, 0.7], [0.62, 0.6]));
      if (u > 0.6) {
        const up = k([0.6, 0], [0.8, 1]), rub = k([0.78, 0], [0.84, 1]);
        p.t[B.armR].dy = 0.03 * up;
        p.handR = { x: -0.31 - 0.07 * Math.sin(up * Math.PI) - up * 0.02, y: 0.53 + up * 0.83 + rub * 0.03 * sin(u, 11), z: 0.18 - up * 0.17 + rub * 0.045 * cos(u, 11), bend: [-1, -0.1 - (1 - up) * 0.8, 0.25 - (1 - up) * 0.7] };
      }
      p.eyes.sy = k([0.02, 0.1], [0.08, 0.7], [0.12, 0.15], [0.2, 1], [0.76, 1], [0.8, 0.35]);
      p.brows.dy = 0.01;
    },
  },
  film: {
    seconds: 7, mood: 'gasp',
    pose(p, u, t) {
      // Phone in front of the face, following what happens. Then up on the toes to film over the heads in front.
      const up = key(u, [[0.52, 0], [0.6, 1], [0.84, 1], [0.93, 0]]);
      const pan = key(u, [[0, 0], [0.1, 0.24], [0.2, 0.2], [0.3, -0.26], [0.42, -0.2], [0.52, 0.05], [0.66, 0.18], [0.78, -0.18], [0.9, 0], [1, 0]]);
      const b = sin(u, 3);
      p.root.dy = up * 0.07;
      p.hips.dy = -0.012 + b * 0.004;
      p.stand(0.125, { y: 0.1 + up * 0.07, z: 0.03 }, { y: 0.1 + up * 0.07, z: -0.03 });
      p.flatL = p.flatR = up * 0.5;
      p.chest.set(-0.03 - up * 0.05, pan * 0.7, up * 0.1);
      p.head.set(0.02 - up * 0.3, pan * 0.35 - up * 0.12, -0.05 - up * 0.02);
      const swing = Math.sin(pan * 0.9), lift = (a: number, z: number) => a + (z - a) * up;
      p.t[B.armR].dy = up * 0.1;
      p.handR = { x: lift(-0.1, -0.27) + swing * 0.3, y: lift(1.125, 1.62) + b * 0.004, z: lift(0.34, 0.16), bend: [-0.9, -0.6, 0.1] };
      p.aim = { tilt: lift(1.5, 1.85), turn: pan * 1.05 };
      // The other hand steadies it, or hangs by the side.
      p.handL = { x: lift(0.0, 0.3) + swing * 0.3, y: lift(1.08, 0.62), z: lift(0.33, 0.06), bend: [0.8, -0.8, -0.1] };
      p.brows.dy = 0.012 + 0.006 * Math.max(0, sin(u, 2));
      blink(p, t, [1.3, 3.1, 5.2]);
    },
  },
  sob: {
    seconds: 3.6, mood: 'wail', empty: true,
    pose(p, u) {
      // Face in the hands, then a howl at the sky with a wipe of the eyes.
      const howl = key(u, [[0.5, 0], [0.62, 1], [0.86, 1], [0.98, 0]]);
      const shake = sin(u, 13), gulp = Math.max(0, sin(u, 4));
      stand(p, u);
      p.hips.dy = -0.05 + 0.02 * howl;
      p.stand(0.1, { z: 0.02 }, { z: -0.02 });
      p.chest.set(0.34 - howl * 0.32 - gulp * 0.05, howl * 0.3, 0.02 * shake);
      p.head.set(0.3 - howl * 0.55 + 0.03 * shake, howl * (0.1 * sin(u, 4) - 0.3), 0.03 * shake);
      const shrug = 0.03 + 0.014 * shake + 0.02 * gulp;
      p.t[B.armL].dy = p.t[B.armR].dy = shrug;
      p.t[B.armL].dz = 0.05;
      p.t[B.armR].dz = 0.05 + howl * 0.03;
      const wipe = howl * 0.05 * sin(u, 7), mix = (a: number, z: number) => a + (z - a) * howl;
      p.handL = { x: mix(0.12, 0.3), y: mix(1.1, 0.72), z: mix(0.47, 0.16), bend: [0.7, -0.8, -0.1] };
      p.handR = { x: mix(-0.12, -0.1) + wipe, y: mix(1.1, 1.24), z: mix(0.47, 0.36), bend: [-0.9, -0.5, 0.1] };
      p.eyes.sy = 0.14;
      p.brows.dy = 0.016;
      p.mouth.sy = 0.8 + howl * 0.45 + 0.12 * shake;
      p.mouth.sx = 1 + howl * 0.15;
      p.back.set(-0.05 + 0.03 * shake);
    },
  },
  'egg-on': {
    seconds: 1.5, mood: 'joy',
    pose(p, u) {
      // Two pumps of the fist, shouting through the other hand.
      const pump = Math.abs(sin(u, 1)) ** 0.8, beat = 1 - pump;
      stance(p, 0.15, 0.03 + beat * 0.04, 0.07);
      p.hips.y = 0.12;
      p.hips.dx = sin(u) * 0.02;
      p.chest.set(0.1 - pump * 0.08, -0.22 + pump * 0.12, -pump * 0.06);
      p.head.set(-0.08 + beat * 0.1, 0.08, sin(u) * 0.05);
      p.arm('R', 0.15, 2.62 - beat * 0.7, 0.25 + beat * 1.0);
      p.t[B.armR].dy = pump * 0.12;
      p.handL = { x: 0.24, y: 1.14 - beat * 0.02, z: 0.3, bend: [0.9, -0.6, -0.1] };
      p.mouth.sy = 0.85 + 0.45 * pump;
      p.brows.dy = -0.006 + pump * 0.012;
      p.back.set(-0.1 - pump * 0.1);
    },
  },
  /** Both hands on something overhead, about 2 m above the feet, with the legs swinging. */
  hang: {
    seconds: 2.4, keeps: 'hands', mood: 'gasp',
    pose(p, u, t) {
      p.root.set(sin(u) * 0.07, sin(u, 1, 0.3) * 0.12, cos(u) * 0.05);
      p.chest.set(-0.08);
      p.head.set(-0.18 + sin(u, 1, 0.2) * 0.08, sin(u, 1, 0.1) * 0.25);
      p.arm('L', 0.12, 2.92, 0.12);
      p.arm('R', 0.12, 2.92, 0.12);
      p.leg('L', 0.15 + sin(u) * 0.4, 0.06, 0.45 + sin(u, 1, 0.2) * 0.25, -0.4);
      p.leg('R', 0.15 - sin(u) * 0.4, 0.06, 0.45 - sin(u, 1, 0.2) * 0.25, -0.4);
      p.brows.dy = 0.014;
      p.back.set(0.12 + sin(u) * 0.08);
      blink(p, t, [1.1]);
    },
  },
  float: {
    seconds: 3, mood: 'gasp',
    pose(p, u, t) {
      // Lifted by the beam: chest first, limbs trailing.
      p.root.dy = sin(u) * 0.05;
      p.root.set(-0.35 + sin(u) * 0.08, sin(u) * 0.25, cos(u) * 0.08);
      p.chest.set(-0.28 + sin(u, 1, 0.2) * 0.06);
      p.head.set(-0.3 + sin(u, 1, 0.3) * 0.08, sin(u, 1, 0.1) * 0.2);
      p.arm('L', -0.2 + sin(u, 1, 0.1) * 0.3, 0.95 + cos(u) * 0.2, 0.45);
      p.arm('R', -0.2 + sin(u, 1, 0.6) * 0.3, 0.95 + cos(u, 1, 0.5) * 0.2, 0.45);
      p.leg('L', -0.05 + sin(u, 1, 0.35) * 0.35, 0.12, 0.5 + sin(u, 1, 0.1) * 0.25, -0.5);
      p.leg('R', -0.05 + sin(u, 1, 0.85) * 0.35, 0.12, 0.5 + sin(u, 1, 0.6) * 0.25, -0.5);
      p.brows.dy = 0.016;
      p.back.set(0.3 + sin(u, 2) * 0.1);
      blink(p, t, [1.5]);
    },
  },
  dance: {
    seconds: 2, mood: 'joy',
    pose(p, u) {
      // Step side to side with the arms pumping on every beat.
      const side = sin(u), beat = Math.abs(sin(u, 2));
      p.hips.dx = side * 0.09;
      p.hips.dy = -0.03 - (1 - beat) * 0.045;
      p.hips.set(0, side * 0.2, -side * 0.12);
      p.chest.set(0.05, -side * 0.3, side * 0.16);
      p.head.set(-0.03 + (1 - beat) * 0.12, side * 0.15, side * 0.12);
      p.stand(0.13, { y: 0.1 + Math.max(0, -side) * 0.07 }, { y: 0.1 + Math.max(0, side) * 0.07 });
      p.flatL = Math.max(0, -side) * 0.35;
      p.flatR = Math.max(0, side) * 0.35;
      p.arm('L', 0.5 + side * 0.35, 0.6 + Math.max(0, side) * 1.5, 1.5 - Math.max(0, side) * 0.8);
      p.arm('R', 0.5 - side * 0.35, 0.6 + Math.max(0, -side) * 1.5, 1.5 - Math.max(0, -side) * 0.8);
      p.back.set(-0.1, 0, side * 0.12);
      if (u > 0.7 && u < 0.95) p.eyes.sy = 0.12;
    },
  },
  haul: {
    seconds: 0.8, strides: true, mood: 'calm', empty: true,
    pose(p, u) {
      walk(p, u, 0.95);
      // The load swings a little behind every step.
      p.chest.set(0.3 + 0.025 * cos(u, 2), -sin(u, 1, 0.25) * 0.07, -sin(u) * 0.06);
      p.head.set(-0.24, sin(u, 1, 0.25) * 0.04, sin(u) * 0.03);
      p.back.set(0.03 * cos(u, 2, 0.12), 0, sin(u, 1, 0.1) * 0.035);
      const y = 0.86 + p.root.dy;
      p.handL = { x: 0.14, y, z: 0.33, bend: [0.9, -0.6, -0.3] };
      p.handR = { x: -0.14, y, z: 0.33, bend: [-0.9, -0.6, -0.3] };
    },
  },
  carry: {
    seconds: 1, mood: 'calm', empty: true,
    pose(p, u) {
      walk(p, u, 0.85);
      p.chest.set(-0.08, -sin(u, 1, 0.25) * 0.05, -sin(u) * 0.03);
      p.head.set(0.02, 0, 0);
      const y = 0.84 + p.root.dy;
      p.handL = { x: 0.25, y, z: 0.32, bend: [0.8, -0.7, -0.4] };
      p.handR = { x: -0.25, y, z: 0.32, bend: [-0.8, -0.7, -0.4] };
    },
  },
  dice: {
    // Four quick cuts and a shove to the side.
    seconds: 1.2, keeps: 'bench', mood: 'calm', tool: 'cleaver',
    pose(p, u, t) {
      const cut = u < 0.72 ? Math.abs(sin(u / 0.72, 2)) : 0, push = key(u, [[0, 0], [0.72, 0], [0.84, 1], [1, 0]]);
      stance(p, 0.13, 0.03, 0.06);
      p.chest.set(0.24, 0.12 * push - 0.05, 0);
      p.head.set(0.26 + 0.02 * cut, 0.05 - 0.1 * push);
      p.handR = { x: -0.13 + 0.12 * push + 0.05 * (u < 0.72 ? u : 0.72 - (u - 0.72) * 2.57), y: 0.88 + cut * 0.12, z: 0.38, bend: [-1, -0.3, -0.3] };
      aimHeld(p, -0.05 + cut * 0.4, 0);
      p.handL = { x: 0.13 + 0.03 * push, y: 0.87, z: 0.39, bend: [1, -0.4, -0.3] };
      p.brows.dy = -0.008;
      blink(p, t, [1]);
    },
  },
  serve: {
    // Matches about 3.3 m/s, as `run`. The dish rides high on the right hand, so that everybody sees it.
    seconds: 0.6, strides: true, mood: 'happy',  tool: 'dish',
    pose(p, u, t) {
      CLIPS.run.pose(p, u, t);
      p.chest.set(0.04, p.chest.y * 0.35, 0.04);
      p.head.set(-0.1, 0.12, 0);
      const y = 1.42 + p.root.dy * 0.6, x = -0.37, z = 0.12;
      p.handR = { x, y, z, bend: [-0.7, -0.7, -0.2] };
      p.ride = { x, y: y + 0.075, z: z + 0.02, rx: -0.1, rz: 0.05 * sin(u) };
    },
  },
  present: {
    seconds: 3, mood: 'joy', tool: 'dish',
    pose(p, u, t) {
      const lift = 0.5 + 0.5 * sin(u, 1, -0.25), y = 0.93 + lift * 0.1, z = 0.43 + lift * 0.05;
      p.hips.dy = -0.03 + lift * 0.02;
      p.stand(0.13, { z: 0.05 }, { z: -0.05 });
      p.chest.set(0.12 - lift * 0.06, 0, 0);
      p.head.set(-0.16 - lift * 0.05, 0.06 * sin(u, 2), 0.05 * sin(u));
      p.handL = { x: 0.17, y, z: z - 0.02, bend: [0.8, -0.7, -0.4] };
      p.handR = { x: -0.17, y, z: z - 0.02, bend: [-0.8, -0.7, -0.4] };
      p.ride = { y: y + 0.03, z: z + 0.06, rx: -0.05 };
      p.brows.dy = 0.012;
      blink(p, t, [0.8, 2.1]);
    },
  },
  eat: {
    seconds: 3, mood: 'happy', tool: 'bowl',
    pose(p, u, t) {
      stand(p, u);
      // Dip, lift, in it goes, and a moment to enjoy it.
      const up = key(u, [[0, 0], [0.12, 0], [0.32, 1], [0.44, 1], [0.6, 0], [1, 0]]), stir = up < 0.02 ? 1 : 0;
      p.chest.set(0.05);
      p.head.set(0.2 - up * 0.1 + (u > 0.46 && u < 0.86 ? 0.025 * sin(u, 9) : 0), up * -0.06);
      p.handL = { x: BOWL[0] + 0.05, y: BOWL[1] - 0.045 + p.hips.dy, z: BOWL[2] - 0.02, bend: [1, -0.6, -0.3] };
      p.handR = { x: -0.1 - up * 0.07 + stir * 0.012 * sin(u, 4), y: 0.985 + up * 0.135, z: 0.38 + up * 0.05, bend: [-1, -0.35, -0.2] };
      // The spoon points back at its owner.
      p.aim = { tilt: -0.5 + up * 0.85, turn: 2.05 + up * 0.15 };
      blink(p, t, [1.15, 1.3, 2.6]);
    },
  },
  sneak: {
    // Each foot is down for 60% of the clip and covers 0.53 m, which keeps it planted at 0.8 m/s.
    seconds: SNEAK.seconds, strides: true, mood: 'gasp', empty: true,
    pose(p, u, t) {
      const foot = (at: number) => {
        const q = ((at % 1) + 1) % 1;
        if (q < 0.6) return { y: 0.15, z: 0.264 * (1 - (2 * q) / 0.6), pitch: 0.55 };
        const k = (q - 0.6) / 0.4;
        return { y: 0.15 + 0.27 * Math.sin(Math.PI * k), z: 0.264 * (-1 + 2 * soft(k)), pitch: 0.55 + 0.45 * Math.sin(Math.PI * k) };
      };
      const l = foot(u), r = foot(u + 0.5);
      p.footL = { x: 0.07, y: l.y, z: l.z };
      p.footR = { x: -0.07, y: r.y, z: r.z };
      p.flatL = l.pitch;
      p.flatR = r.pitch;
      p.root.dy = -0.05 + 0.035 * cos(u, 2, 0.05);
      p.hips.dy = -0.06;
      p.hips.set(0.16, sin(u, 1, 0.25) * 0.16, sin(u) * 0.05);
      p.chest.set(0.4 + 0.04 * cos(u, 2), -sin(u, 1, 0.25) * 0.2);
      // Looks where it is going, then over one shoulder and the other.
      p.head.set(-0.42, sin(u) * 0.38, sin(u) * 0.08);
      // Paws up, one after the other.
      const paw = (side: 1 | -1, k: number) => ({ x: side * 0.27, y: 0.93 + 0.09 * k, z: 0.52 - 0.05 * k, bend: [side * 0.9, -0.5, -0.2] as [number, number, number] });
      p.handL = paw(1, sin(u, 1, 0.1));
      p.handR = paw(-1, -sin(u, 1, 0.1));
      p.t[B.handL].x = p.t[B.handR].x = 1.1;
      p.brows.dy = 0.014;
      blink(p, t, [0.5]);
    },
  },
  offer: {
    seconds: 3.4, mood: 'joy',
    pose(p, u, t) {
      // Low down, so as not to look too big, with the glowberry held out as far as it goes.
      const b = sin(u, 2), nod = key(u, [[0, 0], [0.3, 1], [0.55, 0.2], [0.8, 1], [1, 0]]);
      p.hips.dy = -0.25 + b * 0.004;
      p.hips.x = 0.18;
      p.stand(0.12, { z: 0.17 }, { z: -0.2 });
      p.chest.set(0.34 + 0.05 * nod, -0.22, 0);
      p.head.set(-0.42, 0.18 + 0.08 * sin(u), 0.12 * sin(u));
      p.handR = { x: -0.1 + 0.015 * sin(u, 3), y: 0.5 + 0.03 * nod, z: 0.72 + 0.03 * nod, bend: [-0.8, -0.5, -0.2] };
      p.arm('L', 0.35, 0.3, 1.1);
      p.brows.dy = 0.012;
      blink(p, t, [0.9, 2.3]);
    },
  },
  shuffle: {
    // Quick little steps of 0.18 m on bent knees.
    seconds: 0.4, strides: true, mood: 'calm', empty: true,
    pose(p, u) {
      stride(p, u, 0.055, 0.045, 0.55, 0.11);
      p.root.z = 0.055 * sin(u);
      p.root.y = 0.05 * sin(u, 1, 0.25);
      p.root.dy = 0.012 * cos(u, 2);
      p.hips.dy = -0.2;
      p.hips.x = 0.2;
      p.chest.set(0.25);
      p.head.set(-0.4);
      p.arm('L', 1.2, 0.3, 1.1);
      p.arm('R', 1.2, 0.3, 1.1);
    },
  },
  tend: {
    seconds: 2.8, mood: 'calm', empty: true,
    pose(p, u, t) {
      // On one knee, winding a bandage round something in front of them, with a look at how it is going.
      const b = sin(u, 2);
      hipsAt(p, 0.33 + b * 0.004, -0.06, 0.12);
      p.footL = { x: 0.13, y: 0.1, z: 0.2, bend: [0.25, 0.5, 0.9] };
      p.footR = { x: -0.13, y: 0.11, z: -0.36, bend: [-0.25, -0.35, 0.9] };
      p.flatL = 0;
      p.flatR = 1.15;
      p.chest.set(0.34 + 0.03 * sin(u), 0.05 * sin(u), 0);
      const look = key(u, [[0.55, 0], [0.64, 1], [0.8, 1], [0.9, 0]]);
      p.head.set(0.1 - look * 0.32, look * 0.32, 0.04 * sin(u));
      const round = (shift: number) => ({ y: 0.36 + 0.055 * cos(u, 3, shift), z: 0.44 + 0.05 * sin(u, 3, shift) });
      p.handL = { x: 0.1, ...round(0), bend: [0.8, -0.3, -0.5] };
      p.handR = { x: -0.1, ...round(0.5), bend: [-0.8, -0.3, -0.5] };
      p.brows.dy = 0.008 * look;
      blink(p, t, [1.0, 2.3]);
    },
  },
  pray: {
    seconds: 7, keeps: 'ground', mood: 'calm', empty: true,
    pose(p, u, t) {
      // On both knees with the hands together, and then all the way down until the forehead is nearly on the ground.
      const bow = key(u, [[0, 0], [0.34, 0], [0.5, 1], [0.68, 1], [0.84, 0], [1, 0]]), calm = 1 - bow;
      hipsAt(p, 0.27 - 0.02 * bow + 0.003 * sin(u, 2), -0.06 - 0.12 * bow, 0.04 + 0.78 * bow);
      p.footL = { x: 0.11, y: 0.09, z: -0.36 - 0.06 * bow, bend: [0.16, -0.5, 0.9] };
      p.footR = { x: -0.11, y: 0.09, z: -0.36 - 0.06 * bow, bend: [-0.16, -0.5, 0.9] };
      p.flatL = p.flatR = 1.25;
      p.chest.set(0.05 + 0.55 * bow + 0.012 * sin(u, 2), 0, 0.02 * sin(u) * calm);
      p.head.set(0.2 * calm + 0.25 * bow, 0, 0.03 * sin(u) * calm);
      const hand = (side: 1 | -1) => ({ x: side * (0.035 + 0.17 * bow), y: 0.68 - 0.6 * bow, z: 0.3 + 0.3 * bow, bend: [side * 0.9, -0.5, -0.3] as [number, number, number] });
      p.handL = hand(1);
      p.handR = hand(-1);
      blink(p, t, [0.9, 2, 6.2]);
    },
  },
  bear: {
    seconds: 0.655, keeps: 'legs', strides: true, mood: 'calm', empty: true,
    pose(p, u) {
      walk(p, u, 0.95);
      p.chest.set(-0.02, -sin(u, 1, 0.25) * 0.06, -sin(u) * 0.03);
      p.head.set(-0.02, 0, 0);
      holdPoles(p, 0.004 * cos(u, 2));
    },
  },
  'bear-run': {
    seconds: 0.6, keeps: 'legs', strides: true, mood: 'talk', empty: true,
    pose(p, u) {
      stride(p, u, 0.36, 0.2, 0.36, 0.06);
      p.root.dy = -0.04 + 0.045 * cos(u, 2, 0.12);
      p.root.x = 0.1;
      p.hips.set(0.04, sin(u, 1, 0.25) * 0.14, 0);
      p.chest.set(0.1, -sin(u, 1, 0.25) * 0.16, 0);
      p.head.set(-0.18, 0, 0);
      p.back.set(-0.5 + 0.1 * cos(u, 2));
      holdPoles(p, 0.02 * cos(u, 2, 0.12));
    },
  },
  limp: {
    seconds: 4, mood: 'gasp', empty: true,
    pose(p, u) {
      // As `out-cold`, but tidied away, apart from one arm that hangs over the side.
      CLIPS['out-cold'].pose(p, u, u * 4);
      const b = sin(u);
      p.arm('L', 0.32 + b * 0.02, 0.1, 1.5, 0.75);
      p.arm('R', -0.1 + b * 0.05, 0.62, 0.35);
      p.leg('L', 0.06, 0.05, 0.12, -0.25);
      p.leg('R', 0.02, 0.05, 0.06, -0.3);
    },
  },
  load: {
    seconds: 5, mood: 'calm', empty: true,
    pose(p, u) {
      // Both feet stay put: bend the knees, lower the crate, heave it back up and turn to show it where to go.
      const down = key(u, [[0, 0], [0.1, 0], [0.32, 1], [0.44, 1], [0.6, 0], [1, 0]]);
      const turn = key(u, [[0, 0], [0.6, 0], [0.72, 0.3], [0.86, 0.3], [0.98, 0], [1, 0]]);
      const lean = 0.02 + down * 0.5;
      p.hips.dy = -0.015 - down * 0.24;
      p.stand(0.15, { z: 0.02 }, { z: -0.02 });
      p.chest.set(lean, turn);
      p.head.set(down * 0.1 - 0.02, turn * 0.5);
      // The crate moves with the chest, and the hands with the crate.
      const hand = (side: 1 | -1) => {
        const y = 0.12 * Math.cos(lean) - 0.32 * Math.sin(lean), z = 0.12 * Math.sin(lean) + 0.32 * Math.cos(lean), x = side * 0.25;
        return { x: x * Math.cos(turn) + z * Math.sin(turn), y: 0.72 + p.hips.dy + y, z: z * Math.cos(turn) - x * Math.sin(turn), bend: [side * 0.8, -0.7, -0.4] as [number, number, number] };
      };
      p.handL = hand(1);
      p.handR = hand(-1);
    },
  },
};

/** Both hands on a rope beside them, one in front of the other. `side` is 1 when it runs on their left. */
function holdRope(p: Pose, side: 1 | -1, z: number, dy = 0) {
  const near = { x: side * 0.27, y: 0.9 + dy, z, bend: [side * 0.9, -0.5, -0.4] as [number, number, number] };
  // The arm from the far side reaches across, so it holds on closer by.
  const far = { x: side * 0.24, y: 0.9 + dy, z: z - 0.17, bend: [-side * 0.7, -0.7, 0.1] as [number, number, number] };
  [p.handL, p.handR] = side === 1 ? [near, far] : [far, near];
  p.chest.y += side * 0.32;
  p.head.y -= side * 0.22;
}

/** Leans back into the rope, and gets a new footing in between. */
function onTheRope(p: Pose, u: number, side: 1 | -1) {
  const k = key(u, [[0, 0], [0.16, 0.05], [0.5, 1, 'fast'], [0.72, 0.9], [1, 0]]), strain = k * 0.012 * sin(u, 12);
  hipsAt(p, 0.55 - 0.1 * k, -0.2 - 0.2 * k, -0.3 - 0.34 * k);
  p.chest.set(0.16 - 0.12 * k + strain, 0, 0);
  p.head.set(0.12 + 0.12 * k, 0, strain * 2);
  // One foot after the other comes back while the rope is slack.
  const step = (from: number) => Math.max(0, Math.sin(Math.PI * clamp((u - from) / 0.14)));
  const l = step(0.0), r = step(0.84);
  p.footL = { x: 0.14, y: 0.1 + 0.07 * l, z: 0.24 };
  p.footR = { x: -0.14, y: 0.1 + 0.07 * r, z: 0.02 };
  p.flatL = -0.22 * k;
  p.flatR = -0.1 * k;
  holdRope(p, side, 0.3 - 0.06 * k);
  p.brows.dy = -0.012;
  p.eyes.sy = 1 - 0.55 * k;
  p.mouth.sy = 1 + 0.35 * k;
}

/** Heels in the ground, and it doesn't help. */
function skidding(p: Pose, u: number, side: 1 | -1) {
  const shake = sin(u, 4), b = sin(u);
  hipsAt(p, 0.43 + 0.012 * shake, -0.36, -0.62 - 0.03 * b);
  p.chest.set(0.2 + 0.03 * b, 0, 0.03 * shake);
  p.head.set(0.22, 0, 0.05 * shake);
  p.footL = { x: 0.15, y: 0.12 + 0.012 * shake, z: 0.34 };
  p.footR = { x: -0.15, y: 0.12 - 0.012 * shake, z: 0.2 };
  p.flatL = p.flatR = -0.45;
  holdRope(p, side, 0.3, 0.01 * shake);
  p.brows.dy = 0.016;
  p.eyes.sy = 1.1;
  p.mouth.sy = 1.1 + 0.15 * shake;
}

/** Hands down at the sides, round the poles of a stretcher. */
function holdPoles(p: Pose, dy: number) {
  p.handL = { x: 0.27, y: 0.6 + dy, z: 0.03, bend: [0.5, -0.4, -0.8] };
  p.handR = { x: -0.27, y: 0.6 + dy, z: 0.03, bend: [-0.5, -0.4, -0.8] };
}

/** Two-handed swing from over the shoulder. k is 1 at the top and below 0 when it lands. */
function bigSwing(p: Pose, k: number, sideways: number) {
  const up = Math.max(0, k), down = Math.max(0, -k);
  stance(p, 0.17, 0.05 + down * 0.16, 0.08);
  p.hips.x = 0.1 + down * 0.35;
  p.chest.set(0.22 - up * 0.38 + down * 0.55, up * -0.3 * sideways, 0);
  p.head.set(-0.05 + up * 0.05 - down * 0.4, up * 0.2 * sideways);
  p.handR = { x: -0.07 - up * 0.1, y: 0.84 + up * 0.52 - down * 0.35, z: 0.36 - up * 0.32 + down * 0.1, bend: [-1, -0.1, -0.1] };
  aimHeld(p, 0.35 + up * 1.65 - down * 1.1, -up * 0.35 * sideways);
  p.grip = -0.2;
  p.brows.dy = -0.01;
}

/** Points the held item: `tilt` up from level, `turn` towards the left. Works however the arm is bent. */
function aimHeld(p: Pose, tilt: number, turn: number) {
  p.aim = { tilt, turn };
}

let crouchHands: ReturnType<typeof handsIn> | undefined;

/** Hanging on an edge 1.25 m up and 0.35 m in front, with the legs kicking under it. */
function onTheEdge(p: Pose, u: number) {
  // Slips a little, and pulls up again.
  const slip = key(u, [[0, 0], [0.55, 1], [0.75, 0], [1, 0]]);
  hipsAt(p, 0.86 - 0.045 * slip, 0.05, 0.16);
  p.root.z = 0.03 * sin(u);
  p.chest.set(0.02, 0, 0.05 * sin(u));
  p.head.set(-0.3 + 0.12 * slip, 0.1 * sin(u), 0.05 * sin(u, 1, 0.2));
  p.handL = { x: 0.1, y: 1.31, z: 0.5 - 0.02 * slip, bend: [1, 0.12, -0.2] };
  p.handR = { x: -0.1, y: 1.31, z: 0.5 - 0.03 * slip, bend: [-1, 0.12, -0.2] };
  p.footL = { x: 0.12, y: 0.38 + 0.07 * sin(u, 2), z: 0.02 + 0.17 * cos(u, 2) };
  p.footR = { x: -0.12, y: 0.38 - 0.07 * sin(u, 2), z: 0.02 - 0.17 * cos(u, 2) };
  p.flatL = 0.8 - 0.3 * sin(u, 2);
  p.flatR = 0.8 + 0.3 * sin(u, 2);
  p.brows.dy = 0.016;
  p.eyes.sy = 1.05;
}
