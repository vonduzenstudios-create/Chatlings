import type { BeastClip } from '../catalogue';
import { BeastPose, J } from './rig';

const TAU = Math.PI * 2;
const sin = (u: number, n = 1, at = 0) => Math.sin((u * n + at) * TAU);
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Goes up from a to b, stays, and comes back from c to d. */
const hold = (u: number, a: number, b: number, c: number, d: number) => ease(a, b, u) * (1 - ease(c, d, u));

function breathe(p: BeastPose, t: number, k = 1) {
  const b = Math.sin(t * 1.5) * k;
  p.shift.y += b * 0.12 - 0.12;
  p.turn[J.chest].x += b * 0.022;
  p.turn[J.head].x += -b * 0.03;
  p.turn[J.jaw].x += 0.06 + b * 0.03;
}
function wag(p: BeastPose, t: number, k = 1, speed = 0.9) {
  p.turn[J.tail1].y += Math.sin(t * speed) * 0.2 * k;
  p.turn[J.tail2].y += Math.sin(t * speed - 0.7) * 0.28 * k;
  p.turn[J.tail3].y += Math.sin(t * speed - 1.4) * 0.35 * k;
}
/** One limb of the walk: on the ground sliding back, then lifted and swung forward. */
function step(p: BeastPose, b: number, u: number, stride: number, lift: number) {
  const ground = 0.62, w = ((u % 1) + 1) % 1;
  if (w < ground) p.move(b, 0, 0, stride * (0.5 - w / ground), 0);
  else { const k = (w - ground) / (1 - ground); p.move(b, 0, Math.sin(k * Math.PI) * lift, stride * (ease(0, 1, k) - 0.5), Math.sin(k * Math.PI) * 0.5); }
}

/** Every clip fills in a pose. u goes from 0 to 1 over the clip, t is seconds since it began. */
export const BEAST_POSES: Record<BeastClip, (p: BeastPose, u: number, t: number) => void> = {
  idle(p, _u, t) {
    breathe(p, t);
    wag(p, t);
    p.turn[J.neck].y = Math.sin(t * 0.5) * 0.16;
    p.turn[J.head].y = Math.sin(t * 0.5 - 0.5) * 0.14;
    p.turn[J.head].z = Math.sin(t * 0.37) * 0.05;
  },
  walk(p, u, t) {
    // Opposite corners move together. Speed 1 matches 3.2 m/s.
    step(p, J.handL, u, 5.2, 2.1); step(p, J.footR, u + 0.06, 5.2, 1.2);
    step(p, J.handR, u + 0.5, 5.2, 2.1); step(p, J.footL, u + 0.56, 5.2, 1.2);
    p.shift.y = -0.3 + Math.abs(sin(u, 1, 0.08)) * 0.35;
    p.turn[J.hips].set(0, sin(u, 1, 0.2) * 0.07, sin(u, 1, 0.05) * 0.05);
    p.turn[J.chest].set(0.02, -sin(u, 1, 0.2) * 0.13, -sin(u, 1, 0.05) * 0.09);
    p.turn[J.neck].set(sin(u, 2, 0.1) * 0.05, sin(u, 1, 0.2) * 0.08, 0);
    p.turn[J.head].set(sin(u, 2, 0.02) * 0.05, 0, sin(u, 1) * 0.05);
    p.turn[J.jaw].x = 0.1 + sin(u, 2) * 0.04;
    wag(p, t, 0.9, 2.4);
  },
  roar(p, u, t) {
    const back = hold(u, 0, 0.2, 0.2, 0.34), out = hold(u, 0.22, 0.36, 0.8, 1), shake = out * Math.sin(t * 38) * 0.018;
    breathe(p, t, 0.4);
    p.shift.set(0, -back * 0.5 + out * 0.5, -back * 0.9 + out * 0.6);
    p.turn[J.chest].x = back * 0.1 - out * 0.2;
    p.turn[J.neck].set(back * 0.35 - out * 0.32 + shake, Math.sin(t * 2.4) * 0.14 * out, 0);
    p.turn[J.head].set(back * 0.25 - out * 0.38 + shake, Math.sin(t * 2.4 + 0.6) * 0.12 * out, shake * 2);
    p.turn[J.jaw].x = 0.05 + out * 0.82 + shake;
    p.move(J.handL, out * 0.8, 0, out * 0.7); p.move(J.handR, out * 0.8, 0, out * 0.7);
    wag(p, t, 1 + out, 1.5 + out);
  },
  stomp(p, u, t) {
    // Rears up on its back legs and brings both fists down. They land at u = 0.56.
    const up = hold(u, 0.05, 0.4, 0.46, 0.56), slam = hold(u, 0.5, 0.56, 0.7, 1), after = u > 0.56 ? Math.exp(-(u - 0.56) * 14) * Math.sin((u - 0.56) * 90) : 0;
    p.shift.set(0, up * 0.7 - slam * 1.0 + after * 0.18, up * -1.4 + slam * 0.7);
    p.turn[J.hips].x = -up * 0.55 + slam * 0.1;
    p.turn[J.chest].x = -up * 0.42 + slam * 0.16;
    p.turn[J.neck].x = up * 0.35 + slam * 0.12;
    p.turn[J.head].x = up * 0.3 - slam * 0.18;
    p.turn[J.jaw].x = 0.08 + up * 0.35 + slam * 0.6;
    for (const b of [J.handL, J.handR]) p.move(b, -up * 1.0 - slam * 1.4, up * 15.5, up * 0.8 + slam * 1.9, up * -0.7);
    p.turn[J.tail1].x = up * 0.45; p.turn[J.tail2].x = up * 0.2;
    wag(p, t, 0.6);
  },
  swipe(p, u, t) {
    // The right fist goes wide, then sweeps across the front. It is in front at u = 0.5.
    const wind = hold(u, 0.02, 0.3, 0.36, 0.5), cut = ease(0.36, 0.62, u) * (1 - ease(0.74, 1, u));
    breathe(p, t, 0.3);
    p.shift.set(wind * 0.8 - cut * 0.7, -wind * 0.3 - cut * 0.5, cut * 0.8);
    p.turn[J.hips].y = -wind * 0.12 + cut * 0.12;
    p.turn[J.chest].set(0.05 * cut, -wind * 0.42 + cut * 0.5, wind * 0.16 - cut * 0.12);
    p.turn[J.neck].y = wind * 0.3 - cut * 0.2;
    p.turn[J.jaw].x = 0.1 + cut * 0.45;
    const air = Math.max(wind, Math.sin(ease(0.36, 0.62, u) * Math.PI) * 0.5, u > 0.62 ? Math.sin(ease(0.7, 1, u) * Math.PI) * 0.4 : 0);
    p.move(J.handR, wind * 6 - cut * 7.5, air * 5.4 + cut * 0.4, wind * 0.5 + Math.sin(ease(0.36, 0.62, u) * Math.PI) * 5 + cut * 2.6, -air * 0.4);
    p.turn[J.handR].y = wind * 0.9 - cut * 1.1;
    wag(p, t, 0.8 + wind, 1.6);
  },
  hurt(p, u, t) {
    const k = Math.exp(-u * 3.6) * Math.min(1, u * 14);
    breathe(p, t, 0.5);
    p.shift.set(k * 0.5, -k * 0.6, -k * 1.5);
    p.turn[J.chest].set(-k * 0.1, k * 0.18, k * 0.14);
    p.turn[J.neck].set(-k * 0.35, k * 0.5, 0);
    p.turn[J.head].set(-k * 0.2, k * 0.3, k * 0.35);
    p.turn[J.jaw].x = 0.06 + k * 0.6;
    p.move(J.handL, 0, Math.sin(Math.min(1, u * 3) * Math.PI) * 1.4, -k * 1.6, 0);
    wag(p, t, 1, 2);
  },
  collapse(p, u, t) {
    // Sways, its arms give way, and it settles on its chin with the island on top.
    const sway = hold(u, 0, 0.12, 0.2, 0.45), fall = ease(0.3, 0.62, u) ** 1.4, bounce = u > 0.6 ? Math.exp(-(u - 0.6) * 16) * Math.sin((u - 0.6) * 46) : 0;
    p.shift.set(Math.sin(t * 2) * sway * 0.8, -fall * 4.5 + bounce * 0.45, fall * 0.6);
    p.turn[J.hips].set(fall * 0.02, 0, Math.sin(t * 2) * sway * 0.08);
    p.turn[J.chest].set(fall * 0.06, 0, Math.sin(t * 2 + 0.5) * sway * 0.12 + fall * 0.05);
    p.turn[J.neck].set(fall * 0.22 - sway * 0.25, sway * Math.sin(t * 2.4) * 0.3, 0);
    p.turn[J.head].set(-fall * 0.28 - sway * 0.15, fall * 0.12, fall * 0.1);
    p.turn[J.jaw].x = 0.05 + sway * 0.4 + (1 - ease(0.6, 0.8, u)) * fall * 0.35;
    p.move(J.handL, fall * 2.6, 0, fall * 3, 0); p.move(J.handR, fall * 2.8, 0, fall * 2.4, 0);
    p.move(J.footL, fall * 1.2, 0, -fall * 0.9, 0); p.move(J.footR, fall * 1.3, 0, -fall * 0.6, 0);
    p.turn[J.tail1].x = -fall * 0.35; p.turn[J.tail2].x = -fall * 0.12;
    wag(p, t, 0.7 * (1 - fall));
  },
  rise(p, u, t) {
    // Comes up out of the sea or the ground, arms first. Ends in the idle pose.
    const up = ease(0.05, 0.75, u), reach = hold(u, 0, 0.2, 0.45, 0.8);
    breathe(p, t, up);
    p.shift.y -= (1 - up) * 17;
    p.shift.x = Math.sin(t * 9) * 0.06 * (1 - up);
    p.turn[J.chest].x -= reach * 0.25; p.turn[J.neck].x = -reach * 0.3; p.turn[J.head].x = -reach * 0.25;
    p.turn[J.jaw].x += hold(u, 0.62, 0.72, 0.85, 1) * 0.5;
    for (const b of [J.handL, J.handR]) p.move(b, reach * 1.4, -(1 - ease(0.0, 0.35, u)) * 17 + Math.sin(ease(0.1, 0.5, u) * Math.PI) * 3.5, reach * 2.6, 0);
    for (const b of [J.footL, J.footR]) p.move(b, 0, -(1 - up) * 17, 0, 0);
    wag(p, t, up);
  },
};
export const poseOf = (clip: BeastClip, out: BeastPose, u: number, t: number) => { BEAST_POSES[clip](out.reset(), u, t); return out; };
