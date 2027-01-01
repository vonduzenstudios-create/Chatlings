import { add, decay, filter, layer, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';

/** Ripe tomatoes, one at a time and by the lorry load. In summer they are water balloons, and in winter snowballs. */

const thud = (from: number, to: number, half: number) => tone(half * 6, (t) => to + (from - to) * 2 ** (-t / 0.018), (t) => decay(t, half, 0.001));

/** A wet slap, what comes out of it, and a few drops. `size` is 0 for one tomato and 1 for the giant one. */
function splat(r: Rng, size: number): Sound {
  const seconds = 0.45 + size * 1.7, out = silence(seconds), wet = 0.035 + size * 0.12;
  add(out, filter(shape(noise(0.3 + size * 0.7, r), (t) => decay(t, 0.012 + size * 0.05, 0.001)), 'band', (950 + r() * 500) * (1 - size * 0.5), 0.8), 0, 1.6);
  add(out, filter(shape(noise(0.4 + size, r), (t) => decay(t - 0.012, wet, 0.01)), 'band', (t) => mix(2300, 520, t / (wet * 3)), 1.5), 0, 0.8);
  add(out, thud(210 - size * 100, 75 - size * 40, 0.028 + size * 0.09), 0, 0.7 + size * 0.5);
  for (let i = 0; i < 4 + size * 46; i++) {
    const hz = 420 + r() * 900;
    add(out, tone(0.07, (t) => hz * (1 + t * 9), (t) => decay(t, 0.009)), 0.05 + r() ** 1.4 * (seconds - 0.14), 0.12 + r() * 0.22);
  }
  if (size) for (let i = 0; i < 16; i++) add(out, splat(r, 0), 0.25 + r() ** 1.3 * 0.95, 0.12 + r() * 0.3);
  return out;
}

/** A whole load slides off the boards and piles up. */
function pour(r: Rng): Sound {
  const seconds = 2.7, out = filter(shape(noise(seconds, r), (t) => swell(t, -0.3, seconds)), 'low', 360, 0.7);
  for (let i = 0; i < 170; i++) {
    const at = r() ** 0.8 * 2.3;
    add(out, thud(120 + r() * 160, 62, 0.012 + r() * 0.014), at, (0.12 + r() * 0.3) * swell(at, -0.6, 2.9));
  }
  for (let i = 0; i < 12; i++) add(out, splat(r, 0), 0.3 + r() * 1.9, 0.06 + r() * 0.12);
  return out;
}

/** The rubber snaps, and then the water slaps down and runs off. `size` as above. */
function pop(r: Rng, size: number): Sound {
  const seconds = 0.5 + size * 2, out = silence(seconds), runs = 0.06 + size * 0.28;
  add(out, filter(shape(noise(0.06 + size * 0.1, r), (t) => decay(t, 0.006 + size * 0.014, 0.0005)), 'high', 1700 - size * 900, 0.8), 0, 1);
  add(out, thud(330 - size * 190, 120 - size * 75, 0.018 + size * 0.1), 0, 0.6 + size * 0.5);
  add(out, filter(shape(noise(seconds, r), (t) => decay(t - 0.008, runs, 0.012)), 'band', (t) => mix(3400, 900, t / (runs * 4)), 0.7), 0, 0.9);
  for (let i = 0; i < 7 + size * 70; i++) {
    const hz = 620 + r() * 1500;
    add(out, tone(0.05, (t) => hz * (1 + t * 11), (t) => decay(t, 0.007)), 0.05 + r() ** 1.5 * (seconds - 0.12), 0.1 + r() * 0.2);
  }
  return out;
}

/** Wet rubber wobbles, squeaks and rumbles down, and here and there one bursts. */
function balloons(r: Rng): Sound {
  const seconds = 2.7, out = filter(shape(noise(seconds, r), (t) => swell(t, -0.3, seconds)), 'low', 300, 0.7);
  for (let i = 0; i < 120; i++) {
    const at = r() ** 0.8 * 2.3, hz = 95 + r() * 130;
    add(out, tone(0.16, (t) => hz * (1 + 0.25 * Math.sin(t * 95)), (t) => decay(t, 0.03, 0.004)), at, (0.12 + r() * 0.26) * swell(at, -0.6, 2.9));
  }
  for (let i = 0; i < 14; i++) {
    const hz = 700 + r() * 900, long = 0.05 + r() * 0.07;
    add(out, filter(tone(long, (t) => hz * (1 + t * 3), (t) => swell(t, 0, long), (p) => (p < 0.3 ? 1 : -0.4)), 'band', hz * 1.6, 2), 0.1 + r() * 2.1, 0.05 + r() * 0.06);
  }
  for (let i = 0; i < 5; i++) add(out, pop(r, 0), 0.4 + r() * 1.7, 0.1 + r() * 0.14);
  return out;
}

/** A dull thump, and then it crunches and crumbles. `size` as above. */
function powder(r: Rng, size: number): Sound {
  const seconds = 0.34 + size * 2.2, out = silence(seconds), falls = 0.032 + size * 0.34;
  add(out, thud(170 - size * 85, 70 - size * 34, 0.024 + size * 0.13), 0, 0.8 + size * 0.4);
  add(out, filter(shape(noise(seconds, r), (t) => decay(t, falls, 0.003 + size * 0.02)), 'low', (t) => mix(2100, 480, t / (falls * 4)), 0.6), 0, 0.9);
  // Grains of it against each other.
  for (let i = 0; i < 16 + size * 220; i++) add(out, filter(shape(noise(0.012, r), (t) => decay(t, 0.0025, 0.0005)), 'band', 1500 + r() * 2300, 1.4), r() ** 1.7 * (seconds - 0.05), (0.2 + r() * 0.4) * (1 - size * 0.45));
  return out;
}

/** It slides off the boards like snow off a roof. */
function slide(r: Rng): Sound {
  const seconds = 2.7, out = filter(shape(noise(seconds, r), (t) => swell(t, -0.4, seconds)), 'low', (t) => mix(380, 760, t / 1.5), 0.6);
  for (let i = 0; i < 70; i++) { const at = r() ** 0.8 * 2.2; add(out, powder(r, 0), at, (0.08 + r() * 0.2) * swell(at, -0.6, 2.9)); }
  return out;
}

export const TOMATO_SOUNDS = {
  balloonPop: { versions: 8, make: (r) => pop(r, 0) },
  balloonPour: { versions: 2, make: balloons },
  giantPop: { versions: 1, make: (r) => pop(r, 1) },
  snowHit: { versions: 8, make: (r) => powder(r, 0) },
  snowPour: { versions: 2, make: slide },
  giantSnow: { versions: 1, make: (r) => powder(r, 1) },
  splat: { versions: 8, make: (r) => splat(r, 0) },
  pour: { versions: 2, make: pour },
  giantSplat: { versions: 1, make: (r) => splat(r, 1) },
  /** A lorry goes round the corner sideways. */
  skid: { versions: 2, make: (r) => { const hz = 780 + r() * 120; return layer(1.2, [tone(1.1, (t) => hz * (1 + 0.05 * Math.sin(t * 90) - t * 0.16), (t) => swell(t, -0.2, 1.1) * (0.7 + 0.3 * Math.sin(t * 137)), (p) => (p < 0.35 ? 1 : -0.5)), 0, 0.3], [filter(shape(noise(1.1, r), (t) => swell(t, -0.15, 1.1)), 'band', 1300, 1.6), 0, 0.8]); } },
  /** And then backwards. */
  backsUp: { versions: 1, make: () => layer(1.6, ...[0, 0.5, 1].map((at): [Sound, number, number] => [tone(0.27, () => 1050, (t) => Math.min(1, t / 0.01, (0.27 - t) / 0.02), (p) => Math.sin(p * Math.PI * 2) + 0.3 * Math.sin(p * Math.PI * 6)), at, 0.6])) },
  /** The fountain goes up, and comes down again all over the square. */
  geyser: { versions: 1, make: (r) => {
    const seconds = 6, out = filter(shape(noise(seconds, r), (t) => swell(t, -1.2, 5.4)), 'band', (t) => mix(500, 1500, t / 1.4), 0.5);
    add(out, filter(shape(noise(seconds, r), (t) => swell(t, 0.7, seconds)), 'high', 2600), 0, 0.4);
    for (let i = 0; i < 90; i++) { const hz = 300 + r() * 900; add(out, tone(0.09, (t) => hz * (1 + t * 7), (t) => decay(t, 0.014)), 0.9 + r() * 4.6, 0.08 + r() * 0.14); }
    return out;
  } },
} satisfies Record<string, { versions: number; make: (r: Rng) => Sound }>;
