import { crumble, throat } from './beast';
import { add, decay, filter, layer, make, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';

/** The Gorgon's Kitchen: a chef with snakes on his head, and what comes of looking at him. */

const TAU = Math.PI * 2;
/** Anything made of metal that rings: the same few overtones that no string has. */
const ring = (seconds: number, hz: number, half: number) => layer(seconds, ...[1, 2.76, 5.4, 8.93].map((k, i): [Sound, number, number] => [tone(seconds, () => hz * k, (t) => decay(t, half / (1 + i * 0.8), 0.001)), 0, 0.9 / (1 + i * 1.1)]));

/** Fifteen snakes at once, each a little later and higher than the one before. */
function hissing(r: Rng): Sound {
  const seconds = 1.9, out = silence(seconds);
  for (let i = 0; i < 7; i++) {
    const at = i * 0.07 + r() * 0.05, hz = 3200 + r() * 3600, long = 1.2 + r() * 0.4;
    add(out, filter(shape(noise(long, r), (t) => swell(t, -0.12, long) * (0.8 + 0.2 * Math.sin(t * TAU * (9 + i)))), 'band', (t) => hz * (0.86 + 0.24 * (t / long)), 1.7), at, 0.9);
  }
  // Under it, something rattles.
  for (let at = 0.15; at < 1.5; at += 0.034) add(out, filter(shape(noise(0.03, r), (t) => decay(t, 0.004, 0.0004)), 'band', 5200, 1.4), at, 0.5 * swell(at, 0, 1.7));
  return out;
}

/** His eyes, while they burn. */
const glaring = (r: Rng) => layer(2.7,
  [tone(2.6, (t) => 96 + 34 * swell(t, 0, 2.6) + 3 * Math.sin(t * 52), (t) => swell(t, -0.25, 2.6), (p) => 1 - 2 * p), 0, 0.16],
  [tone(2.6, (t) => 610 + 240 * swell(t, 0, 2.6) + 24 * Math.sin(t * TAU * 11), (t) => swell(t, -0.2, 2.6)), 0, 0.22],
  [tone(2.6, (t) => 917 + 350 * swell(t, 0, 2.6) + 30 * Math.sin(t * TAU * 11.7), (t) => swell(t, -0.2, 2.6)), 0, 0.12],
  [filter(shape(noise(2.6, r), (t) => swell(t, -0.2, 2.6)), 'band', (t) => 1200 + 900 * t, 0.9), 0, 0.2]);

/** Stone creeps up over somebody, and closes over their hat. */
function petrified(r: Rng): Sound {
  const out = silence(1.1);
  for (let at = 0; at < 0.42; ) {
    const k = at / 0.42;
    add(out, filter(shape(noise(0.05, r), (t) => decay(t, 0.006 + r() * 0.006, 0.0005)), 'band', mix(500, 2600, k) * (0.8 + r() * 0.4), 2.2), at, 0.5 + r() * 0.8);
    at += mix(0.05, 0.014, k);
  }
  add(out, tone(0.4, (t) => 72 + 130 * 2 ** (-t / 0.02), (t) => decay(t, 0.055, 0.001)), 0.44, 1.5);
  return add(out, filter(shape(noise(0.4, r), (t) => decay(t, 0.03, 0.001)), 'low', 900), 0.44, 1.3);
}

/** A lid as large as a house comes off, with everything that was steaming under it. */
const lid = (r: Rng) => layer(4,
  [ring(3.9, 97, 0.75), 0, 0.9], [ring(2.4, 233, 0.4), 0.02, 0.3],
  [tone(1.7, (t) => 190 + 150 * t + 5 * Math.sin(t * 90), (t) => swell(t, 0, 1.7) * (0.6 + 0.4 * Math.sin(t * TAU * 23)), (p) => 1 - 2 * p), 0.1, 0.13],
  [filter(shape(noise(2.8, r), (t) => swell(t, -0.4, 2.8)), 'high', 2600), 0.3, 0.4]);

/** He has a lot to say, and none of it can be made out. */
function shouting(r: Rng): Sound {
  const out = silence(1.9), words = 4 + Math.floor(r() * 3), base = 118 + r() * 22;
  let at = 0.02;
  for (let i = 0; i < words && at < 1.5; i++) {
    const long = i === words - 1 ? 0.36 : 0.12 + r() * 0.11, up = base * (1 + r() * 0.5) * (i === words - 1 ? 1.25 : 1), wide = 0.4 + r() * 0.6;
    add(out, throat(r, long, (t) => up * (1 - (0.22 * t) / long), (t) => swell(t, -0.03, long), () => wide), at, 0.7 + r() * 0.4);
    at += long + 0.015 + r() * 0.07;
  }
  return out;
}

export const KITCHEN_SOUNDS = {
  snakes: { versions: 3, make: hissing },
  glare: { versions: 1, make: glaring },
  petrified: { versions: 5, make: petrified },
  /** He comes to himself again, and what was stone falls off him. */
  crumbles: { versions: 2, make: (r) => layer(1.5, [crumble(r, 1.4, 60), 0, 1], [filter(shape(noise(0.8, r), (t) => decay(t, 0.12, 0.004)), 'low', 620), 0, 0.8]) },
  lid: { versions: 1, make: lid },
  shouts: { versions: 6, make: shouting },
  /** "Service!" */
  serviceBell: { versions: 2, make: (r) => layer(1.3, [ring(1.2, 2093 * (1 + r() * 0.03), 0.17), 0, 1], [make(0.012, (t) => Math.sin(t * 9000) * decay(t, 0.002, 0.0002)), 0, 0.5]) },
} satisfies Record<string, { versions: number; make: (r: Rng) => Sound }>;
