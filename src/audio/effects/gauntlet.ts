import { add, decay, filter, layer, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';

/** Big padded things that hit people, giant bouncy balls, and the bell at the top. */

const TAU = Math.PI * 2;

/** Rubber that wobbles on for a while after it has thrown somebody off. */
function boing(r: Rng): Sound {
  const low = 92 + r() * 26, up = 1.7 + r() * 0.5;
  return layer(0.95,
    [tone(0.9, (t) => low * (1 + (up - 1) * (1 - 2 ** (-t / 0.05))) * (1 + 0.16 * Math.exp(-t * 4) * Math.sin(t * TAU * 11)), (t) => decay(t, 0.2, 0.004), (p) => Math.sin(p * TAU) + 0.35 * Math.sin(p * TAU * 2) + 0.12 * Math.sin(p * TAU * 3)), 0, 0.9],
    [filter(shape(noise(0.12, r), (t) => decay(t, 0.02, 0.001)), 'low', 900, 0.8), 0, 1.1]);
}

/** A mattress on a stick, at speed. */
const wallop = (r: Rng): Sound => layer(0.7,
  [filter(shape(noise(0.2, r), (t) => swell(t, 0, 0.16)), 'band', (t) => mix(420, 1500, t / 0.16), 1.4), 0, 0.5],
  [tone(0.4, (t) => 52 + (120 + r() * 0.1) * 2 ** (-t / 0.028), (t) => decay(t, 0.085, 0.001)), 0.1, 1.3],
  [filter(shape(noise(0.3, r), (t) => decay(t, 0.05, 0.001)), 'low', 620 + r() * 200, 0.9), 0.1, 1.7]);

/** Motors that wind up, one after another, and the hum that is left. */
function machines(r: Rng): Sound {
  const out = silence(4.4);
  for (let i = 0; i < 4; i++) {
    const hz = 46 * [1, 1.5, 2, 2.52][i], from = i * 0.42;
    add(out, tone(4.4 - from, (t) => hz * (0.25 + 0.75 * Math.min(1, t / 1.9)), (t) => swell(t, -0.4, 4.4 - from) * 0.3, (p) => 2 * (p - Math.floor(p)) - 1), from, 0.55);
    add(out, filter(shape(noise(0.1, r), (t) => decay(t, 0.012, 0.0005)), 'band', 1500 + i * 420, 2), from, 1.8);
  }
  return filter(out, 'low', (t) => 260 + Math.min(1, t / 2.4) * 900, 0.8);
}

/** Heavier than the one that starts a fight, and heard all over the bay. */
const summitBell = (r: Rng): Sound => layer(4.2,
  ...[1, 2, 2.4, 3, 4.2, 5.4].map((k, i): [Sound, number, number] => [tone(4.1, () => 392 * k * (1 + (r() - 0.5) * 0.0005), (t) => decay(t, 1.15 / (1 + i * 0.7), 0.001)), 0, 0.5 / (1 + i * 0.55)]),
  [filter(shape(noise(0.06, r), (t) => decay(t, 0.008, 0.0004)), 'band', 2800, 1), 0, 1.1]);

export const GAUNTLET_SOUNDS = {
  boing: { versions: 5, make: boing },
  wallop: { versions: 4, make: wallop },
  machines: { versions: 1, make: machines },
  summitBell: { versions: 1, make: summitBell },
} satisfies Record<string, { versions: number; make: (r: Rng) => Sound }>;
