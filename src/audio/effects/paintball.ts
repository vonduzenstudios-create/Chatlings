import { decay, filter, layer, noise, shape, swell, tone, type Rng, type Sound } from './dsp';

/** Paintball: compressed air at one end, and a wet surprise at the other. */

const TAU = Math.PI * 2;
/** Something soft and full of liquid bursts. */
const wet = (r: Rng, seconds: number, hz: number, half: number) => filter(shape(noise(seconds, r), (t) => decay(t, half, 0.001) * (0.7 + 0.3 * Math.sin(t * 190))), 'band', (t) => hz * (1 - 0.5 * Math.min(1, t / seconds)), 0.8);

export const PAINT_SOUNDS = {
  /** Pock. */
  paintGun: { versions: 5, make: (r) => { const hz = 250 + r() * 70; return layer(0.24, [tone(0.16, (t) => hz + 420 * 2 ** (-t / 0.008), (t) => decay(t, 0.017, 0.0008)), 0, 1], [filter(shape(noise(0.2, r), (t) => decay(t, 0.02, 0.001)), 'band', 1500 + r() * 400, 0.8), 0, 0.9], [filter(shape(noise(0.03, r), (t) => decay(t, 0.003)), 'high', 3000), 0, 0.5]); } },
  /** On somebody. */
  paintHit: { versions: 4, make: (r) => layer(0.5, [tone(0.2, (t) => 90 + 170 * 2 ** (-t / 0.02), (t) => decay(t, 0.035)), 0, 1], [wet(r, 0.35, 1500 + r() * 500, 0.035), 0, 1.5], [wet(r, 0.25, 2800, 0.02), 0.05 + r() * 0.04, 0.6]) },
  /** On anything else. */
  paintMiss: { versions: 4, make: (r) => layer(0.3, [wet(r, 0.22, 1900 + r() * 700, 0.02), 0, 1.2], [tone(0.1, () => 170 + r() * 2, (t) => decay(t, 0.016)), 0, 0.7]) },
  /** A shirt changes its colour. */
  paintPop: { versions: 5, make: (r, v) => layer(0.5, [tone(0.14, (t) => (330 + v * 60) * (1 + 5 * t), (t) => decay(t, 0.04)), 0, 0.9], [wet(r, 0.35, 2200, 0.05), 0.02, 0.9]) },
  airHorn: { versions: 1, make: () => layer(1.2, ...[311, 392, 466].map((hz): [Sound, number, number] => [filter(tone(1.1, (t) => hz * (1 - 0.06 * 2 ** (-t / 0.03)), (t) => Math.min(1, t / 0.02) * swell(t, -0.8, 1.1), (p) => Math.tanh(3 * Math.sin(p * TAU))), 'band', 900, 0.5), 0, 0.5])) },
} satisfies Record<string, { versions: number; make: (r: Rng, version: number) => Sound }>;
