import { decay, filter, layer, noise, shape, swell, tone, type Rng, type Sound } from './dsp';

/** Somebody who died in an event comes apart into little lights, and is put together again later. */

/** Glassy notes with a digital edge, one after another. */
const lights = (r: Rng, notes: readonly number[], apart: number, half: number): [Sound, number, number][] =>
  notes.map((hz, i) => [tone(half * 7, () => hz * (1 + (r() - 0.5) * 0.004), (t) => decay(t, half, 0.004) * (Math.floor(t * 46) % 3 ? 1 : 0.35)), i * apart + r() * 0.03, 0.42 - i * 0.03]);
const air = (r: Rng, seconds: number, from: number, to: number) => filter(shape(noise(seconds, r), (t) => swell(t, 0, seconds)), 'band', (t) => from + ((to - from) * t) / seconds, 2.4);

export const FALLEN_SOUNDS = {
  /** Up and away. */
  comeApart: { versions: 4, make: (r, v) => layer(2.2, ...lights(r, [587, 740, 880, 1109, 1319, 1760].map((hz) => hz * [1, 0.944, 1.122, 0.891][v % 4]), 0.17, 0.12), [air(r, 1.7, 900, 4200), 0.05, 0.5]) },
  /** Back again, and a small thump as they are solid. */
  comeTogether: { versions: 4, make: (r, v) => layer(2, ...lights(r, [1760, 1319, 1109, 880].map((hz) => hz * [1, 0.944, 1.122, 0.891][v % 4]), 0.2, 0.09), [air(r, 1.3, 3800, 700), 0, 0.45], [tone(0.9, () => 587 * [1, 0.944, 1.122, 0.891][v % 4], (t) => decay(t, 0.16, 0.01)), 1.05, 0.6]) },
} satisfies Record<string, { versions: number; make: (r: Rng, version: number) => Sound }>;
