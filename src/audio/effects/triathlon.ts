import { add, decay, filter, layer, loop, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';

/** A whale made of iron, and bicycles. */

const TAU = Math.PI * 2;
const ring = (hz: number, half: number): Sound => [1, 2.32, 3.86, 5.1].reduce((out, k, i) => add(out, tone(0.9, () => hz * k, (t) => decay(t, half / (1 + i * 0.6), 0.001)), 0, 0.7 / (1 + i)), silence(0.9));

/** Tons of iron, flat on the water, and then all of that water coming down again. */
const tailSlap = (r: Rng): Sound => layer(3,
  [filter(shape(noise(0.5, r), (t) => decay(t, 0.06, 0.001)), 'low', 1500, 0.7), 0, 1.6],
  [tone(1, (t) => 38 + 110 * 2 ** (-t / 0.05), (t) => decay(t, 0.16, 0.001)), 0, 1.3],
  [ring(174, 0.5), 0.02, 0.35],
  [filter(shape(noise(2.8, r), (t) => swell(t, -0.5, 2.7) * (0.7 + 0.3 * Math.sin(t * 23 + Math.sin(t * 9) * 3))), 'band', (t) => mix(900, 2600, t / 1.4), 0.5), 0.08, 0.9]);

/** Thumb on the lever, there and back. */
const bikeBell = (r: Rng): Sound => { const hz = 2050 + r() * 700; return layer(1.2, [ring(hz, 0.16), 0, 0.8], [ring(hz, 0.2), 0.13 + r() * 0.05, 0.9]); };

/** A bicycle that lands on something: frame, chain, bell and a wheel that keeps on ticking. */
function clatter(r: Rng): Sound {
  const out = silence(1.3);
  for (let i = 0; i < 6; i++) {
    const at = i * i * 0.022 + r() * 0.03;
    add(out, filter(shape(noise(0.12, r), (t) => decay(t, 0.012, 0.0005)), 'band', 700 + r() * 1900, 3), at, 2.2 / (1 + i * 0.5));
    add(out, tone(0.3, () => 380 + i * 34, (t) => decay(t, 0.03, 0.001)), at, 0.3 / (1 + i));
  }
  add(out, ring(2300 + r() * 500, 0.1), 0.03, 0.25);
  for (let i = 0; i < 9; i++) add(out, filter(shape(noise(0.02, r), (t) => decay(t, 0.002, 0.0003)), 'band', 3300, 2), 0.4 + i * 0.06 * (1 + i * 0.06), 0.6 * (1 - i / 10));
  return out;
}

/** Tyres on a sandy road, a chain, and the ticking of the hub. */
export function freewheel(r: Rng): Sound {
  const seconds = 4, out = shape(filter(noise(seconds, r), 'band', 900, 0.5), (t) => 0.3 + 0.08 * Math.sin((t * TAU * 6) / seconds));
  for (let i = 0; i < seconds * 20 - 2; i++) add(out, filter(shape(noise(0.018, r), (t) => decay(t, 0.0018, 0.0003)), 'band', 3000 + (i % 3) * 260, 2), i / 20 + r() * 0.004, 0.7);
  return loop(out, 0.3, 0.7);
}

export const TRIATHLON_SOUNDS = {
  tailSlap: { versions: 2, make: tailSlap },
  bikeBell: { versions: 4, make: bikeBell },
  clatter: { versions: 4, make: clatter },
} satisfies Record<string, { versions: number; make: (r: Rng) => Sound }>;
