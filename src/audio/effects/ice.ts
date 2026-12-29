import { add, decay, filter, layer, make, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';

/** A frozen lake, and what it says when people walk on it. */

const TAU = Math.PI * 2;
const snap = (r: Rng, hz: number, half = 0.004) => filter(shape(noise(half * 14, r), (t) => decay(t, half, 0.0004)), 'band', hz, 2);
/** High notes travel faster through ice than low ones, so from far off a crack sounds like a ray gun. */
const chirp = (from: number, to: number, seconds: number) => tone(seconds, (t) => to + (from - to) * 2 ** (-t / (seconds * 0.12)), (t) => decay(t, seconds * 0.22, 0.001) * (1 - t / seconds));

/** Small cracks that come faster and faster. */
function creaking(r: Rng, seconds: number): Sound {
  const out = silence(seconds + 0.25);
  for (let at = 0; at < seconds; ) {
    const u = at / seconds;
    add(out, snap(r, 1500 + r() * 2600, 0.003 + r() * 0.004), at, 1.2 * (0.4 + 0.6 * u) * (0.5 + r()));
    if (r() < 0.22) add(out, chirp(2600 + r() * 1600, 420, 0.2), at, 0.24);
    at += mix(0.17, 0.028, u) * (0.6 + r() * 0.8);
  }
  return out;
}

/** Everything breaks at once and goes into the sea. `size` is 0 for one floe and 1 for the whole shelf. */
function breaking(r: Rng, size: number): Sound {
  const seconds = 1.3 + size * 2.4, out = silence(seconds), lasts = 0.16 + size * 1.7;
  for (let i = 0; i < 16 + size * 70; i++) add(out, snap(r, 700 + r() ** 2 * 3600, 0.005 + r() * 0.012), r() ** (1.6 - size * 0.7) * lasts, 0.4 + r() * 1.1);
  add(out, tone(0.4, (t) => 44 + 90 * 2 ** (-t / 0.03), (t) => decay(t, 0.07, 0.002)), 0, 0.9);
  for (let i = 0; i < 1 + size * 7; i++) add(out, water(r, 0.8 + size * 0.4), 0.1 + (i / 7) * lasts, i ? 0.45 : 0.7);
  return out;
}

/** Somebody or something goes in. */
function water(r: Rng, seconds: number): Sound {
  const out = filter(shape(noise(seconds, r), (t) => swell(t, -0.03, 0.18) + 0.55 * decay(t - 0.08, seconds * 0.16, 0.03)), 'band', (t) => mix(700, 2400, t / 0.3), 0.6);
  for (let i = 0; i < 14; i++) {
    const hz = 300 + r() * 900;
    add(out, tone(0.09, (t) => hz * (1 + t * 8), (t) => decay(t, 0.016)), 0.05 + r() * (seconds - 0.2), 0.2 + r() * 0.35);
  }
  return out;
}

/** A crack that crosses the whole bay, and the bay's opinion of it. */
function bolt(r: Rng): Sound {
  const out = silence(3.4);
  add(out, snap(r, 1900, 0.02), 0, 2.4);
  for (let at = 0; at < 1.5; at += 0.012 + r() * 0.03) add(out, snap(r, 2600 - at * 1100 + r() * 900, 0.005 + r() * 0.006), at, (1.5 - at) * (0.4 + r() * 0.7));
  for (const [at, from] of [[0.02, 5200], [0.21, 4300], [0.5, 3500], [0.95, 2700]]) add(out, chirp(from, 130, 1.1), at, 0.55 - at * 0.3);
  add(out, filter(shape(noise(3.3, r), (t) => decay(t, 0.42, 0.03) * (0.7 + 0.3 * Math.sin(t * 47 + 4 * Math.sin(t * 11)))), 'low', 210, 0.9), 0, 3.4);
  return out;
}

/** Ice growing over water: thousands of needles, and glass being rubbed somewhere. */
function frost(r: Rng): Sound {
  const seconds = 4.2, out = silence(seconds + 0.3);
  for (let i = 0; i < 420; i++) {
    const at = r() * seconds, hz = 3000 * 2 ** (r() * 1.7);
    add(out, tone(0.035, () => hz, (t) => decay(t, 0.004, 0.0003)), at, 0.5 * swell(at, -0.4, seconds + 0.4) * r() ** 2);
  }
  for (const [at, hz] of [[0.1, 1244.5], [0.9, 1568], [1.7, 1864.7], [2.5, 2489]]) add(out, tone(1.8, (t) => hz * (1 + 0.004 * Math.sin(t * 31)), (t) => swell(t, 0, 1.8) * 0.13, (p) => Math.sin(p * TAU) + 0.3 * Math.sin(p * TAU * 2.76)), at);
  return add(out, filter(shape(noise(seconds, r), (t) => swell(t, 0, seconds)), 'high', 5200), 0, 0.09);
}

export const ICE_SOUNDS = {
  iceStep: { versions: 5, make: (r) => layer(0.22, [snap(r, 2300 + r() * 900, 0.005), 0, 0.9], [filter(shape(noise(0.16, r), (t) => swell(t, 0, 0.12)), 'band', 4200, 0.8), 0.01, 0.35], ...(r() < 0.4 ? [[chirp(1900, 600, 0.15), 0.02, 0.12] as [Sound, number, number]] : [])) },
  /** The last second before a floe gives way. */
  iceCreak: { versions: 4, make: (r) => creaking(r, 1.05) },
  iceBreak: { versions: 5, make: (r) => breaking(r, 0) },
  iceShelf: { versions: 1, make: (r) => breaking(r, 1) },
  bolt: { versions: 1, make: bolt },
  frost: { versions: 1, make: frost },
  plunge: { versions: 4, make: (r) => layer(1.3, [water(r, 1.2), 0, 1], [tone(0.3, (t) => 60 + 170 * 2 ** (-t / 0.03), (t) => decay(t, 0.05)), 0, 0.6]) },
  dip: { versions: 3, make: (r) => water(r, 0.5) },
  /** Teeth. */
  chatter: { versions: 3, make: (r) => layer(0.75, ...Array.from({ length: 9 }, (_, i): [Sound, number, number] => [make(0.03, (t) => Math.sin(t * TAU * (1750 + (i % 2) * 260)) * decay(t, 0.0035, 0.0004)), i * 0.072 + r() * 0.008, 0.6 + r() * 0.4])) },
} satisfies Record<string, { versions: number; make: (r: Rng) => Sound }>;
