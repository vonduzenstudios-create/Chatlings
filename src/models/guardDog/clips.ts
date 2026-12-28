import type { GuardDogClip } from '../../shared';
import { AnimalPose, Q } from '../animals/rig';
import { BUBBLE, DOG } from './shape';

const TAU = Math.PI * 2;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const soft = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
/** Up from 0 to 1 and down again, between `from` and `to`. */
const pulse = (t: number, from: number, to: number) => (t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI));

/** Seconds from one bark to the next, and when in that time the jaw is widest. */
export const BARK = { every: 0.95, at: 0.3 };
/** Seconds that stirring takes, before it holds its breath to listen. */
export const STIR = 1.5;

/** `t` is in seconds since the clip began, and `look` is which way the head turns, in radians to its left. */
export const DOG_POSES: Record<GuardDogClip, (p: AnimalPose, t: number, look: number) => void> = {
  asleep(p, t) {
    const b = Math.sin((t / 4.2) * TAU);
    lying(p, b);
    // Snoring lifts the jowls, and the bubble grows with every breath in.
    p.t[Q.jaw].x = 0.05 + 0.07 * Math.max(0, -b);
    p.t[BUBBLE].size(0.45 + 0.75 * soft(0.5 + 0.5 * b));
    p.t[Q.eyes].sy = 0.07;
    // Now and then it runs after something in its dream.
    const dream = t % 13, run = clamp(pulse(dream, 8, 9.8) * 2);
    p.feet[2] = { ...p.feet[2]!, z: p.feet[2]!.z + 0.07 * run * Math.sin(t * 21), y: 0.05 * run * Math.max(0, Math.sin(t * 21 + 1)) };
    p.feet[0] = { ...p.feet[0]!, z: p.feet[0]!.z + 0.05 * run * Math.sin(t * 21 + 2) };
    p.t[Q.earR].z = 0.9 - 0.35 * pulse(t % 7, 4, 4.3) - 0.3 * run * Math.max(0, Math.sin(t * 13));
    p.t[Q.tail].y += 0.15 * run * Math.sin(t * 17);
  },
  stirring(p, t) {
    const up = soft((t - 0.35) / 0.75), hold = t > STIR ? Math.sin((t - STIR) * 2.2) : 0;
    lying(p, Math.sin(Math.min(t, 0.7) * 1.5));
    p.t[BUBBLE].size(t < 0.12 ? 1.25 : 0);
    // First the ear, then the head, and then one very slow blink.
    p.t[Q.earR].z = 0.9 * (1 - soft((t - 0.1) / 0.18)) - 0.12 * pulse(t, 0.3, 0.55);
    p.t[Q.earL].z = 0.35 * up;
    p.t[Q.neck].x -= 0.6 * up;
    p.t[Q.head].x += 0.4 * up;
    p.t[Q.neck].y *= 1 - 0.7 * up;
    p.t[Q.head].y = p.t[Q.head].y * (1 - up) + 0.16 * hold;
    p.t[Q.head].z = p.t[Q.head].z * (1 - up) + 0.14 * up;
    p.t[Q.eyes].sy = 0.07 + 0.38 * soft((t - 0.6) / 0.3) * (1 - pulse(t, 1.1, 1.35));
    p.t[Q.tail].y *= 1 - 0.3 * up;
  },
  awake(p, t, look) {
    // Sitting up, chest out. The growl is in the jowls and the shoulders.
    const growl = Math.sin(t * 47) * 0.5 + Math.sin(t * 31) * 0.5, loud = 0.5 + 0.5 * Math.sin(t * 1.3), b = Math.sin(t * 1.9);
    p.t[Q.body].dy = -0.56;
    p.t[Q.body].dz = 0.12;
    p.t[Q.body].x = -0.72;
    p.t[Q.chest].x = 0.04;
    p.t[Q.chest].sx = p.t[Q.chest].sy = 1.02 + 0.02 * b;
    p.t[Q.neck].set(0.42 + 0.008 * growl * loud, look * 0.45);
    p.t[Q.head].set(0.3 + 0.012 * growl * loud, look * 0.55, look * -0.06);
    for (const i of [0, 1]) p.feet[i] = { x: 0.02, y: 0, z: -0.38 };
    for (const i of [2, 3]) p.feet[i] = { x: 0.16, y: 0, z: 0.42 };
    p.t[Q.jaw].x = 0.05 + 0.03 * loud + 0.012 * growl;
    p.t[Q.eyes].sy = 0.72 * (t % 5.3 > 5.16 ? 0.1 : 1);
    p.t[Q.earR].z = -0.1;
    p.t[Q.tail].set(0.75, 0.12 * Math.sin(t * 2.6));
    p.t[BUBBLE].size(0);
  },
  barking(p, t, look) {
    // It throws itself forward, the chain stops it in the air, and it lands and gathers for the next one.
    const u = (t % BARK.every) / BARK.every, wide = BARK.at / BARK.every;
    const leap = u < wide ? soft(u / wide) : 1 - soft((u - wide) / (1 - wide)), jerk = pulse(u, wide, wide + 0.25), side = Math.floor(t / BARK.every) % 2 ? 1 : -1;
    p.t[Q.root].dz = 0.55 + 0.6 * leap;
    p.t[Q.body].dy = -0.12 + 0.05 * leap;
    p.t[Q.body].x = 0.1 - 0.5 * leap;
    p.t[Q.body].z = 0.05 * side * leap;
    p.t[Q.chest].x = 0.06 - 0.1 * leap;
    p.t[Q.neck].set(0.12 - 0.05 * leap - 0.3 * jerk, look * 0.35);
    p.t[Q.head].set(-0.02 + 0.25 * leap - 0.18 * jerk, look * 0.4, 0.1 * side * leap);
    p.feet[0] = { x: 0.1, y: 0.62 * leap, z: 0.66 * leap + 0.12 * side * leap - 0.02, pitch: 0.7 * leap };
    p.feet[1] = { x: 0.1, y: 0.62 * leap, z: 0.66 * leap - 0.12 * side * leap - 0.02, pitch: 0.7 * leap };
    // The hind feet stay where they are and push.
    for (const i of [2, 3]) p.feet[i] = { x: 0.12, y: 0, z: 0.85, pitch: 0.35 * leap };
    p.t[Q.jaw].x = 0.08 + 0.62 * soft(pulse(u, wide - 0.2, wide + 0.32) * 1.4);
    p.t[Q.eyes].sy = 0.95;
    p.t[Q.eyes].sx = 1.05;
    p.t[Q.earL].z = 0.75 * leap;
    p.t[Q.earR].z = -0.3 + 0.5 * leap;
    p.t[Q.tail].set(-0.25, 0.25 * Math.sin(t * 9));
    p.t[BUBBLE].size(0);
  },
};

/** Down on the belly with its chin on its paws. `b` is the breath, from -1 to 1. */
function lying(p: AnimalPose, b: number) {
  p.t[Q.body].dy = -0.6;
  p.t[Q.body].x = 0.03;
  p.t[Q.body].sy = p.t[Q.chest].sy = 1 + 0.035 * b;
  p.t[Q.body].sx = p.t[Q.chest].sx = 1.05 + 0.03 * b;
  p.t[Q.chest].y = 0.12;
  p.t[Q.neck].set(0.86, 0.2);
  p.t[Q.head].set(-0.76, 0.12, 0.1);
  p.feet[0] = { x: 0.08, y: 0, z: 0.9 };
  p.feet[1] = { x: 0.02, y: 0, z: 0.72 };
  p.feet[2] = p.feet[3] = { x: 0.24, y: 0, z: 0.42 };
  p.t[Q.tail].set(-0.75, 0.6);
  p.t[Q.tip].set(-0.35, 0.5);
}

/** Mixes a pose with another one. `k` is how much of the other. */
export function blend(p: AnimalPose, o: AnimalPose, k: number) {
  const m = (a: number, b: number) => a + (b - a) * k;
  p.t.forEach((t, i) => { const q = o.t[i]; for (const f of ['x', 'y', 'z', 'dx', 'dy', 'dz', 'sx', 'sy', 'sz'] as const) t[f] = m(t[f], q[f]); });
  p.feet = p.feet.map((a, i) => { const b = o.feet[i]; return { x: m(a!.x ?? 0, b!.x ?? 0), y: m(a!.y, b!.y), z: m(a!.z, b!.z), pitch: m(a!.pitch ?? 0, b!.pitch ?? 0) }; });
}

export function dogPose(clip: GuardDogClip, t: number, look: number) {
  const p = new AnimalPose(DOG);
  DOG_POSES[clip](p, t, look);
  return p;
}
