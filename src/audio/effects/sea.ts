import { add, decay, filter, layer, loop, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';

/** Ships, guns, and something with too many arms. */

const TAU = Math.PI * 2;
const boom = (from: number, to: number, half: number, seconds: number) => tone(seconds, (t) => to + (from - to) * 2 ** (-t / 0.03), (t) => decay(t, half, 0.002));
const crack = (r: Rng, hz: number, half: number, sharp = 3) => filter(shape(noise(half * 10, r), (t) => decay(t, half, 0.001)), 'band', hz, sharp);

/** Planks that rub against one another as a hull works its way over a wave. */
function groan(r: Rng, seconds: number, low: number): Sound {
  const out = silence(seconds + 0.2);
  for (let at = 0.02; at < seconds; ) {
    const u = at / seconds, bend = swell(u, 0, 1);
    add(out, crack(r, low * (1 + 0.5 * bend) + r() * 25, 0.012, 16), at, 1.2 + 3 * bend);
    at += mix(0.06, 0.018, bend) * (0.75 + r() * 0.5);
  }
  return out;
}

/** Deep under water, and coming closer: a moan that bends, with bubbles for breath. */
function moan(r: Rng, seconds: number, from: number, to: number): Sound {
  const wobble = (t: number) => 1 + 0.05 * Math.sin(t * TAU * 5.3) + 0.03 * Math.sin(t * TAU * 8.1);
  const pitch = (k: number) => (t: number) => mix(from, to, swell(t, -0.2 * seconds, 1.15 * seconds)) * wobble(t) * k;
  const level = (t: number) => Math.min(1, t / 0.12) * Math.min(1, Math.max(0, (seconds - t) / 0.5)) * (0.7 + 0.3 * Math.sin(t * TAU * 19));
  const voice = () => add(add(tone(seconds, pitch(1), level, (p) => 1 - 2 * p), tone(seconds, pitch(1.26), level, (p) => 1 - 2 * p), 0, 0.7), shape(noise(seconds, r), (t) => level(t) * 0.4));
  const out = add(filter(voice(), 'band', (t) => mix(260, 780, swell(t, 0, seconds)), 1.8), filter(voice(), 'low', 210), 0, 0.9);
  for (let i = 0; i < seconds * 16; i++) {
    const hz = 160 + r() * 420, half = 0.012 + r() * 0.03;
    add(out, tone(half * 6, (t) => hz * (1 + t * 6), (t) => decay(t, half)), r() * (seconds - half * 6), 0.12 + r() * 0.2);
  }
  return out;
}

export const SEA_SOUNDS = {
  /** A gun across the water: the bang, and then all of it coming back. */
  cannon: { versions: 3, make: (r) => layer(2.6, [boom(170, 34, 0.16, 1.4), 0, 1.6], [filter(shape(noise(1.2, r), (t) => decay(t, 0.08, 0.002)), 'low', (t) => mix(3200, 300, t / 0.25)), 0, 1.5], [filter(shape(noise(2.5, r), (t) => decay(t, 0.45, 0.12)), 'low', 340), 0.05, 0.7]) },
  /** A cannonball goes through something. */
  smash: { versions: 3, make: (r) => layer(1.5, [boom(140, 60, 0.06, 0.5), 0, 1.1], ...Array.from({ length: 11 }, (_, i): [Sound, number, number] => [crack(r, 350 + r() * 1500, 0.012 + r() * 0.02, 3), i ? r() ** 2 * 0.9 : 0, 2.4 - i * 0.14])) },
  /** Two strokes, as they do it. */
  shipBell: { versions: 1, make: () => layer(2.6, ...[0, 0.32].map((at): [Sound, number, number] => [[1, 2.01, 2.76, 4.1, 5.43].reduce((out, k, i) => add(out, tone(2.2, () => 1175 * k, (t) => decay(t, 0.4 / (1 + i * 0.7), 0.001)), 0, 0.8 / (1 + i)), silence(2.2)), at, 0.8])) },
  timbers: { versions: 4, make: (r) => groan(r, 0.9 + r() * 0.9, 190 + r() * 130) },
  /** Canvas fills with wind. */
  sail: { versions: 3, make: (r) => layer(1.1, [filter(shape(noise(0.9, r), (t) => (0.35 + 0.65 * Math.abs(Math.sin(t * 31))) * swell(t, -0.1, 0.8)), 'band', 620, 0.8), 0, 1], [boom(120, 70, 0.05, 0.4), 0.34, 0.9], [crack(r, 1300, 0.02, 0.8), 0.34, 1]) },
  /** A new ship runs down the slip. It hits the water some five seconds later. */
  slipway: { versions: 1, make: (r) => layer(6, [filter(shape(noise(5, r), (t) => mix(0.1, 1, t / 4) * Math.min(1, (5 - t) * 2)), 'low', (t) => mix(130, 420, t / 4.5)), 0, 1.6], [groan(r, 4.4, 150), 0, 0.8], [crack(r, 420, 0.05, 2), 0, 2.4]) },
  /** Large and wet, on wood. */
  armSlam: { versions: 3, make: (r) => layer(1.6, [boom(130, 38, 0.13, 1), 0, 1.4], [filter(shape(noise(0.5, r), (t) => decay(t, 0.05, 0.002)), 'band', 700, 0.6), 0, 1.4], [filter(shape(noise(1.3, r), (t) => decay(t, 0.16, 0.03)), 'band', 2400, 0.5), 0.02, 0.4], [crack(r, 380, 0.03, 4), 0.01, 2.6]) },
  krakenCall: { versions: 2, make: (r) => moan(r, 3.4, 58, 104) },
  krakenHurt: { versions: 3, make: (r) => moan(r, 0.8 + r() * 0.3, 190 + r() * 40, 120) },
  /** It has had enough. */
  krakenSinks: { versions: 1, make: (r) => layer(5.4, [moan(r, 4, 130, 46), 0, 1], [filter(shape(noise(5, r), (t) => swell(t, 0.5, 5)), 'band', (t) => mix(1500, 380, t / 5), 0.5), 0, 0.9]) },
} satisfies Record<string, { versions: number; make: (r: Rng) => Sound }>;

/** On board: water along the planks, and the odd creak. */
export function underWay(r: Rng): Sound {
  const seconds = 13;
  const wash = shape(filter(noise(seconds, r), 'band', (t) => 700 + 330 * Math.sin((t * TAU * 3) / (seconds - 1.5)), 0.5), (t) => 0.5 + 0.3 * Math.sin((t * TAU * 3) / (seconds - 1.5) + 1));
  add(wash, filter(noise(seconds, r), 'low', 210), 0, 0.8);
  for (const at of [1.2, 4.4, 7.1, 10.3]) add(wash, groan(r, 0.7 + r() * 0.8, 170 + r() * 90), at, 0.16);
  return loop(wash, 1.5, 0.8);
}
