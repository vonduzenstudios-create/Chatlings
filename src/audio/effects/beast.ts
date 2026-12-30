import { add, decay, filter, layer, make, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';

/** Something eighteen metres tall with an island on its back. It is mostly low notes. */

const TAU = Math.PI * 2;
const boom = (from: number, to: number, half: number, seconds: number) => tone(seconds, (t) => to + (from - to) * 2 ** (-t / 0.035), (t) => decay(t, half, 0.002));
export const crumble = (r: Rng, seconds: number, count: number): Sound => {
  const out = silence(seconds);
  for (let i = 0; i < count; i++) {
    const hz = 300 + r() ** 2 * 1900, half = 0.006 + r() * 0.014;
    add(out, filter(shape(noise(half * 9, r), (t) => decay(t, half, 0.001)), 'band', hz, 2.5), r() ** 1.7 * (seconds - 0.2), 0.4 + r() * 0.8);
  }
  return out;
};

/** A throat as wide as a street. `pitch` goes along the whole of it, `open` is how far the jaw drops. */
export function throat(r: Rng, seconds: number, pitch: (t: number) => number, level: (t: number) => number, open: (t: number) => number): Sound {
  // The two halves of it never quite agree, which is where the rattle comes from.
  const rattle = (t: number) => 0.62 + 0.38 * Math.sin(t * TAU * 27 + 2.4 * Math.sin(t * 17));
  const cords = (k: number) => tone(seconds, (t) => pitch(t) * k * (1 + 0.012 * Math.sin(t * 41)), (t) => level(t) * rattle(t), (p) => 1 - 2 * p);
  const raw = () => add(add(cords(1), cords(1.507), 0, 0.6), shape(noise(seconds, r), (t) => level(t) * rattle(t) * 0.55));
  return add(add(filter(raw(), 'band', (t) => mix(210, 620, open(t)), 1.6), filter(raw(), 'band', (t) => mix(600, 1500, open(t)), 2), 0, 0.75), filter(raw(), 'low', 170), 0, 0.8);
}

/** Low breathing that goes round for as long as it is there. */
export function beastBreath(r: Rng): Sound {
  const seconds = 8.4;
  const breath = (t: number) => Math.max(0, Math.sin((t / seconds) * TAU * 2)) ** 1.4 + 0.45 * Math.max(0, -Math.sin((t / seconds) * TAU * 2)) ** 1.4;
  return add(throat(r, seconds, () => 41, (t) => breath(t) * 0.7, () => 0.1), shape(filter(noise(seconds, r), 'band', 420, 0.8), breath), 0, 0.8);
}

export const BEAST_SOUNDS = {
  beastStep: { versions: 3, make: (r) => layer(1.4, [boom(95, 27, 0.16, 1.1), 0, 1.3], [filter(shape(noise(0.8, r), (t) => decay(t, 0.09, 0.006)), 'low', 520), 0, 1.1], [crumble(r, 1.2, 18), 0.03, 0.8]) },
  /** Both fists at once. */
  beastStomp: { versions: 2, make: (r) => layer(2.6, [boom(150, 25, 0.3, 2.2), 0, 1.5], [filter(shape(noise(1.6, r), (t) => decay(t, 0.17, 0.003)), 'low', 900), 0, 1.4], [filter(shape(noise(0.3, r), (t) => decay(t, 0.025)), 'band', 1600, 0.6), 0, 1], [crumble(r, 2.4, 70), 0.02, 1]) },
  beastSwipe: { versions: 2, make: (r) => layer(1.1, [filter(shape(noise(1, r), (t) => swell(t, 0, 0.95) ** 1.3), 'band', (t) => 260 + 900 * swell(t, 0.1, 0.95), 1.1), 0, 1.6], [filter(shape(noise(1, r), (t) => swell(t, 0.1, 0.9)), 'low', 260), 0, 1.3]) },
  /** Its jaw opens after 0.2 seconds of this, and closes at the end. */
  beastRoar: { versions: 2, make: (r) => throat(r, 2.4, (t) => 62 + 46 * swell(t, -0.3, 2.3) + 6 * Math.sin(t * 15), (t) => Math.min(1, t / 0.18) * Math.min(1, Math.max(0, (2.35 - t) / 0.7)), (t) => swell(t, -0.1, 2.5)) },
  beastHurt: { versions: 3, make: (r) => { const up = 0.9 + r() * 0.3; return throat(r, 0.95, (t) => up * mix(150, 74, t / 0.8), (t) => decay(t, 0.22, 0.03) * Math.min(1, (0.95 - t) * 8), (t) => 1 - t); } },
  /** It sways and groans, and three seconds later it is lying in the street. */
  beastFalls: { versions: 1, make: (r) => layer(6.4, [throat(r, 3, (t) => mix(92, 38, t / 3), (t) => swell(t, -0.3, 3) * 0.9, (t) => 0.5 - t * 0.12), 0, 0.6], [boom(130, 22, 0.42, 3), 3.1, 1.6], [filter(shape(noise(2.4, r), (t) => decay(t, 0.3, 0.004)), 'low', 760), 3.1, 1.5], [crumble(r, 3, 120), 3.1, 1]) },
  /** Out of the sea, which takes a while to run off. */
  beastRises: { versions: 1, make: (r) => layer(6.2, [filter(shape(noise(6, r), (t) => swell(t, -0.8, 6) * (0.8 + 0.2 * Math.sin(t * 13))), 'band', (t) => mix(420, 1500, t / 5), 0.45), 0, 1.3], [boom(70, 30, 0.9, 5), 0, 0.8], [make(6, (t) => (r() < 0.004 ? 1 : 0) * swell(t, 0, 6)), 0, 0.3]) },
} satisfies Record<string, { versions: number; make: (r: Rng) => Sound }>;
