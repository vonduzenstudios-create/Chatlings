import { add, decay, filter, finish, layer, loop, make, mix, noise, RATE, shape, silence, swell, tone, type Rng, type Sound } from './dsp';
import { ANIMAL_SOUNDS, growl } from './animals';
import { BEAST_SOUNDS, beastBreath } from './beast';
import { KITCHEN_SOUNDS } from './kitchen';
import { GAUNTLET_SOUNDS } from './gauntlet';
import { ICE_SOUNDS } from './ice';
import { FALLEN_SOUNDS } from './fallen';
import { PAINT_SOUNDS } from './paintball';
import { carouselOrgan, coasterRush, FAIR_SOUNDS, liftChain } from './fair';
import { SEA_SOUNDS, underWay } from './sea';
import { SKATE_LOOPS, SKATE_SOUNDS } from './skate';
import { TOMATO_SOUNDS } from './tomato';
import { freewheel, TRIATHLON_SOUNDS } from './triathlon';
import { cheering, gasping, heaving, murmur, rowdy } from './voices';

/** Every sound effect, made from scratch, so nobody else can own any of it. Voices are in voices.ts. */

const TAU = Math.PI * 2;
/** Noise that rings like a hollow or solid thing. */
const knock = (r: Rng, seconds: number, hz: number, half: number, sharp = 6) => filter(shape(noise(seconds, r), (t) => decay(t, half * 0.5)), 'band', hz, sharp);
const thump = (from: number, to: number, half: number, seconds = half * 6) => tone(seconds, (t) => to + (from - to) * 2 ** (-t / 0.018), (t) => decay(t, half, 0.001));

function step(r: Rng, ground: 'grass' | 'sand' | 'wood' | 'stone' | 'snow' | 'dirt'): Sound {
  const heel = 0.9 + r() * 0.25;
  switch (ground) {
    case 'grass': return layer(0.2, [filter(shape(noise(0.18, r), (t) => swell(t, 0, 0.09) + 0.4 * swell(t, 0.05, 0.17)), 'band', 2100 * heel, 0.8), 0, 0.7], [thump(110, 70, 0.02), 0, 0.5]);
    case 'dirt': return layer(0.18, [filter(shape(noise(0.16, r), (t) => swell(t, 0, 0.1) + 0.3 * swell(t, 0.06, 0.15)), 'band', 1100 * heel, 0.7), 0, 0.8], [thump(120, 65, 0.022), 0, 0.7]);
    case 'sand': return layer(0.24, [filter(shape(noise(0.24, r), (t) => swell(t, 0, 0.14) + 0.6 * swell(t, 0.08, 0.23)), 'band', 3400 * heel, 0.6), 0, 0.8]);
    case 'wood': return layer(0.2, [knock(r, 0.16, 330 * heel, 0.03, 5), 0, 3], [thump(190 * heel, 120, 0.025), 0, 0.8], [knock(r, 0.05, 1700, 0.006, 1), 0.004, 0.5]);
    // Snow gives way in many small steps.
    case 'snow': return layer(0.34, ...Array.from({ length: 16 }, (_, i): [Sound, number, number] => [filter(shape(noise(0.03, r), (t) => decay(t, 0.004)), 'band', (1500 + r() * 1700) * heel, 1.2), 0.01 + (i / 16) ** 1.2 * 0.24, 0.5 + r() * 0.8]), [filter(shape(noise(0.3, r), (t) => swell(t, 0, 0.28)), 'band', 900 * heel, 0.8), 0, 0.5]);
    case 'stone': return layer(0.12, [knock(r, 0.1, 1500 * heel, 0.012, 1.5), 0, 1], [thump(150, 90, 0.014), 0, 0.5]);
  }
}

/** Bubbles are what make water sound like water: short tones that rise. */
function bubbles(r: Rng, seconds: number, count: number, low = 380, high = 1500): Sound {
  const out = silence(seconds);
  for (let i = 0; i < count; i++) {
    const hz = low * (high / low) ** r(), half = 0.008 + r() * 0.02, at = r() ** 1.5 * (seconds - half * 6);
    add(out, tone(half * 6, (t) => hz * (1 + t * 7), (t) => decay(t, half)), at, 0.3 + r() * 0.7);
  }
  return out;
}

function splash(r: Rng, size: number): Sound {
  const seconds = 0.5 + size * 0.9;
  return layer(seconds,
    [filter(shape(noise(seconds, r), (t) => decay(t, 0.05 + size * 0.1, 0.012)), 'band', (t) => mix(1500, 4200, t / 0.3), 0.6), 0, 0.9],
    [bubbles(r, seconds, 10 + Math.round(size * 34)), 0.04, 0.5],
    [thump(220 - size * 90, 80, 0.05 + size * 0.05), 0, 0.3 + size * 0.5]);
}

const whoosh = (r: Rng, seconds: number, low: number, high: number, peak = 0.55) =>
  filter(shape(noise(seconds, r), (t) => (t < seconds * peak ? (t / (seconds * peak)) ** 2.4 : Math.max(0, 1 - (t - seconds * peak) / (seconds * (1 - peak))) ** 1.8)), 'band', (t) => (t < seconds * peak ? mix(low, high, t / (seconds * peak)) : mix(high, low * 1.3, (t - seconds * peak) / (seconds * (1 - peak)))), 1.6);

/** Struck metal: tones that don't belong to one another. */
const metal = (hz: number, half: number, ratios = [1, 2.32, 3.86, 5.17, 6.93]) => ratios.reduce((out, k, i) => add(out, tone(half * 6, () => hz * k, (t) => decay(t, half / (1 + i * 0.5), 0.001)), 0, 0.8 / (1 + i * 0.6)), silence(half * 6));

function bird(r: Rng, song: number): Sound {
  const out = silence(1.6);
  const base = 2600 + song * 430;
  if (song === 0) for (let i = 0; i < 2; i++) add(out, tone(0.22, (t) => base * (i ? 0.8 : 1) * (1 + 0.03 * Math.sin(t * 60)), (t) => swell(t, 0, 0.2)), i * 0.26);
  if (song === 1) for (let i = 0; i < 9; i++) add(out, tone(0.06, (t) => base * (1.25 - t * 5), (t) => swell(t, 0, 0.055)), i * 0.075, 0.4 + i * 0.06);
  if (song === 2) for (let i = 0; i < 4; i++) add(out, tone(0.12, (t) => base * (0.85 + ((i * 7) % 4) * 0.09 + t * 1.6), (t) => swell(t, 0, 0.11)), i * 0.16 + r() * 0.02);
  if (song === 3) add(out, tone(0.7, (t) => base * (0.8 + 0.16 * Math.sin(t * TAU * 11) * Math.min(1, t * 4)), (t) => swell(t, 0, 0.68)));
  if (song === 4) for (let i = 0; i < 3; i++) add(out, tone(0.16, (t) => base * 0.7 * (1 + 0.35 * Math.sin(Math.min(1, t / 0.14) * Math.PI)), (t) => swell(t, 0, 0.15)), i * 0.21);
  return finish(out, 0.7);
}

/** One gull saying the only thing gulls say. */
function gull(r: Rng): Sound {
  const cries = 2 + Math.floor(r() * 4), out = silence(0.42 * cries + 0.6);
  for (let i = 0; i < cries; i++) {
    const long = i ? 0.3 : 0.5, hz = (i ? 1180 : 980) * (0.95 + r() * 0.1);
    const cry = tone(long, (t) => hz * (0.82 + 0.42 * Math.sin(Math.min(1, (t / long) * 1.05) * Math.PI) ** 0.7), (t) => swell(t, 0, long) ** 0.6, (p) => Math.sin(p * TAU) + 0.55 * Math.sin(p * TAU * 2) + 0.35 * Math.sin(p * TAU * 3) + 0.15 * Math.sin(p * TAU * 5));
    add(out, cry, i ? 0.55 + (i - 1) * 0.37 : 0);
  }
  return finish(filter(out, 'band', 1900, 0.6), 0.7);
}

/** A crow with an opinion, once or twice. */
function caw(r: Rng): Sound {
  const caws = 1 + Math.floor(r() * 2.4), out = silence(0.44 * caws + 0.3);
  for (let i = 0; i < caws; i++) {
    const long = 0.27 + r() * 0.07, hz = 415 * (0.94 + r() * 0.12);
    const cry = tone(long, (t) => hz * (1.12 - 0.3 * (t / long)), (t) => swell(t, 0, long) ** 0.45 * (0.6 + 0.4 * Math.sin(t * TAU * 71)), (p) => (p < 0.32 ? 1 : -0.5));
    add(out, cry, i * 0.41, 0.8);
    add(out, shape(noise(long, r), (t) => swell(t, 0, long)), i * 0.41, 0.35);
  }
  return finish(filter(out, 'band', 1450, 1.1), 0.7);
}

/** A neck of old wood and rope that turns a little at a time. */
function neck(r: Rng): Sound {
  const seconds = 0.9, out = silence(seconds + 0.3);
  for (let at = 0; at < seconds; at += 0.022 + 0.03 * Math.abs(Math.sin(at * 11)) + r() * 0.012)
    add(out, knock(r, 0.12, 330 + 170 * Math.sin((at / seconds) * Math.PI) + r() * 30, 0.016, 16), at, 4 * (0.4 + 0.6 * Math.abs(Math.sin(at * 11 + 0.6))));
  return add(out, thump(130, 70, 0.04), seconds, 0.6);
}

function crickets(r: Rng): Sound {
  const seconds = 9, out = silence(seconds);
  for (let c = 0; c < 5; c++) {
    const hz = 3900 + r() * 1100, every = seconds / Math.round(seconds / (0.62 + r() * 0.5)), from = r() * every, level = 0.25 + r() ** 2 * 0.75;
    for (let at = from; at < seconds + from - 0.01; at += every)
      for (let k = 0; k < 3; k++) add(out, tone(0.045, () => hz, (t) => swell(t, 0, 0.04)), at + k * 0.052, level, true);
  }
  return finish(out, 0.5, 0);
}

function sea(r: Rng, seconds: number, waves: number): Sound {
  const far = filter(noise(seconds + 2, r), 'low', 420);
  const out = shape(far, () => 1.1);
  for (let i = 0; i < waves; i++) {
    const at = (i + 0.15 + r() * 0.5) * (seconds / waves), long = 4.2 + r() * 1.8, big = 0.6 + r() * 0.5;
    // It gathers, breaks, and hisses back over the sand.
    const wave = filter(shape(noise(long, r), (t) => { const u = t / long; return u < 0.35 ? (u / 0.35) ** 2 : (1 - (u - 0.35) / 0.65) ** 2.2; }), 'band', (t) => mix(500, 1500, t / (long * 0.35)) + mix(0, 2100, (t - long * 0.35) / (long * 0.6)), 0.5);
    add(out, wave, at, big * 0.9);
  }
  return loop(out, 2, 0.8);
}

function wind(r: Rng, low: number, high: number): Sound {
  const seconds = 14;
  const gust = (t: number) => 0.5 + 0.28 * Math.sin((t * TAU * 2) / (seconds - 2)) + 0.22 * Math.sin((t * TAU * 5) / (seconds - 2) + 1);
  return loop(shape(filter(noise(seconds, r), 'band', (t) => mix(low, high, gust(t)), 0.9), (t) => 0.35 + 0.65 * gust(t)), 2, 0.8);
}

/** Rain is a great many drops. The ones close by can be told apart; the rest are a hush. */
function rain(r: Rng, seconds: number, drops: number, hush: number, low: number): Sound {
  const out = shape(filter(filter(noise(seconds, r), 'low', 5200), 'high', low), (t) => hush * (1 + 0.12 * Math.sin((t * TAU * 3) / seconds)));
  for (let i = 0; i < drops * seconds; i++) {
    const hz = 1400 * 3 ** r();
    add(out, tone(0.02, (t) => hz * (1 + t * 9), (t) => decay(t, 0.0025, 0.0006)), r() * (seconds - 0.03), 0.06 + 0.5 * r() ** 4);
  }
  return loop(out, 1.5, 0.75);
}

function wheelTopples(r: Rng): Sound {
  const seconds = 2.52, out = silence(seconds + 0.8);
  for (let at = 0.15; at < seconds; ) {
    const u = at / seconds;
    add(out, thump(150 + 70 * u, 62 + 40 * u, 0.02 + 0.03 * (1 - u)), at, 0.3 + 0.3 * u);
    add(out, knock(r, 0.08, 420 + 500 * u, 0.012, 3), at, 0.8);
    at += mix(0.3, 0.035, u ** 0.7);
  }
  return add(out, layer(0.8, [thump(110, 36, 0.11, 0.7), 0, 1.3], [filter(shape(noise(0.5, r), (t) => decay(t, 0.05, 0.004)), 'low', 1400), 0, 0.9]), seconds);
}

/** A bit of a record that is pulled to and fro under the needle. */
function scratch(r: Rng, seconds: number): Sound {
  const groove = add(tone(1.2, () => 330, () => 0.5, (p) => 1 - 2 * p), add(tone(1.2, () => 494, () => 0.4, (p) => 1 - 2 * p), shape(noise(1.2, r), () => 0.7)));
  const pulls = 1 + Math.round(seconds * 7);
  let at = 0.5 * RATE;
  return finish(filter(layer(seconds + 0.05, [make(seconds, (t) => {
    const speed = 4.2 * Math.cos((t / seconds) * Math.PI * pulls) * (1 - 0.6 * (t / seconds));
    at = Math.min(groove.length - 2, Math.max(1, at + speed));
    const i = Math.floor(at);
    return mix(groove[i], groove[i + 1], at - i) * Math.min(1, Math.abs(speed) / 1.5) * decay(t, seconds);
  })]), 'band', 1500, 0.5), 0.9);
}

/** Wood under strain: it holds, and slips, and holds, more and more often. */
function creak(r: Rng): Sound {
  const seconds = 3.6, out = silence(seconds + 0.2);
  for (let at = 0.05; at < seconds; ) {
    const u = at / seconds;
    add(out, knock(r, 0.12, 240 + 190 * u + r() * 60, 0.012 + 0.01 * r(), 14), at, 5 * (0.35 + u) * (0.5 + r() * 0.5));
    at += mix(0.075, 0.014, u) * (0.7 + r() * 0.6);
  }
  // The last of it gives way all at once.
  for (let i = 0; i < 5; i++) add(out, knock(r, 0.08, 900 + r() * 1300, 0.007, 1.5), seconds - 0.3 + r() * 0.3, 0.7 + r() * 0.9);
  return out;
}

/** Seconds from when a tree begins to topple until it hits the ground. */
export const TOPPLE = 1.7;
function treeFall(r: Rng, size: number): Sound {
  const seconds = TOPPLE + 1 + size * 1.4;
  const branches = silence(1 + size);
  for (let i = 0; i < 14 + size * 30; i++) add(branches, knock(r, 0.09, 500 + r() * 1900, 0.008 + r() * 0.01, 2), r() ** 1.6 * (0.6 + size * 0.7), 0.3 + r());
  return layer(seconds,
    [filter(shape(noise(TOPPLE + 0.5, r), (t) => (t < TOPPLE ? (t / TOPPLE) ** 2.2 : decay(t - TOPPLE, 0.09)) * (0.75 + 0.25 * Math.sin(t * 41 + 3 * Math.sin(t * 13)))), 'band', (t) => mix(1700, 3100, t / TOPPLE), 0.6), 0, 1.7],
    [thump(105 - size * 40, 30, 0.1 + size * 0.14), TOPPLE, 1.1 + size * 0.5],
    [filter(shape(noise(0.6 + size, r), (t) => decay(t, 0.07 + size * 0.12, 0.004)), 'low', 1300 - size * 500), TOPPLE, 1],
    [branches, TOPPLE - 0.03, 0.6]);
}

function crackling(r: Rng): Sound {
  const seconds = 9, out = shape(filter(noise(seconds, r), 'low', 380), (t) => 0.35 + 0.1 * Math.sin((t * TAU * 6) / seconds));
  for (let i = 0; i < 90; i++) add(out, filter(shape(noise(0.04, r), (t) => decay(t, 0.002 + r() * 0.003)), 'band', 1200 + r() * 2600, 1), r() * (seconds - 0.05), 0.2 + r() ** 3 * 1.4);
  return loop(out, 1, 0.8);
}

/** Wind that has found a gap to blow through. */
function howl(r: Rng): Sound {
  const seconds = 16, turn = TAU / (seconds - 2);
  const pitch = (t: number) => 470 + 150 * Math.sin(t * turn * 2) + 70 * Math.sin(t * turn * 5 + 1);
  return loop(shape(filter(noise(seconds, r), 'band', pitch, 9), (t) => (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * turn * 2 - 0.4))) * 3), 2, 0.7);
}

function storm(r: Rng): Sound {
  const seconds = 11;
  const out = shape(filter(filter(noise(seconds, r), 'low', 130), 'low', 190), () => 9);
  const hum = tone(seconds, () => 55, (t) => 0.22 + 0.08 * Math.sin(t * TAU * 0.4), (p) => (p < 0.5 ? 1 : -1));
  add(out, filter(hum, 'low', 260), 0, 0.5);
  for (let i = 0; i < 46; i++) add(out, filter(shape(noise(0.05, r), (t) => decay(t, 0.004 + r() * 0.008)), 'high', 1800), r() * (seconds - 0.1), 0.15 + r() * 0.6);
  return loop(out, 1.5, 0.85);
}

function train(r: Rng): Sound {
  // Four beats to a turn of the wheels.
  const beat = 0.21, seconds = beat * 32;
  const out = shape(filter(noise(seconds, r), 'low', 170), () => 1.4);
  for (let i = 0; i < 32; i++) {
    const strong = i % 4 === 0;
    add(out, filter(shape(noise(0.19, r), (t) => decay(t, 0.035, 0.012)), 'band', strong ? 620 : 850, 0.7), i * beat, strong ? 1 : 0.55, true);
    if (i % 8 === 2 || i % 8 === 3) add(out, layer(0.2, [thump(170, 95, 0.02)], [metal(890, 0.012)]), i * beat + (i % 8 === 3 ? -0.07 : 0), 0.45, true);
  }
  return finish(out, 0.8, 0);
}

const trainWhistle = () => {
  const level = (t: number) => Math.min(1, t / 0.06) * (t < 0.42 ? 1 : t < 0.52 ? 0.15 : t < 1.5 ? 1 : Math.max(0, 1 - (t - 1.5) / 0.35));
  const out = silence(1.9);
  for (const hz of [466, 554, 698, 831]) add(out, tone(1.9, (t) => hz * (1 - 0.05 * decay(t, 0.03)) * (t > 1.5 ? 1 - (t - 1.5) * 0.2 : 1), level, (p) => Math.sin(p * TAU) + 0.35 * Math.sin(p * TAU * 2) + 0.12 * Math.sin(p * TAU * 3)), 0, 0.3);
  return out;
};

const shipHorn = () => tone(2.8, () => 116.5, (t) => Math.min(1, t / 0.25) * Math.min(1, Math.max(0, 2.8 - t) / 0.6), (p) => Math.tanh(2.4 * (Math.sin(p * TAU) + 0.6 * Math.sin(p * TAU * 2) + 0.3 * Math.sin(p * TAU * 3))));

function motor(r: Rng, hz: number): Sound {
  const seconds = 4 + 1, bumps = filter(noise(seconds, r), 'low', 300);
  const hum = tone(seconds, (t) => hz * (1 + 0.015 * Math.sin(t * TAU)), () => 1, (p) => (p < 0.3 ? 1 - p * 3 : -0.2));
  return loop(filter(add(hum, bumps, 0, 0.9), 'low', 420), 1, 0.8);
}

function rocket(r: Rng): Sound {
  return layer(0.95, [tone(0.9, (t) => 700 + 1500 * (t / 0.9) ** 0.7, (t) => swell(t, 0, 1.2) * 0.35)], [filter(shape(noise(0.9, r), (t) => 0.7 * (1 - t / 0.9)), 'band', 2600, 0.8), 0, 0.6]);
}
function burst(r: Rng): Sound {
  const crackle = silence(1.7);
  for (let i = 0; i < 60; i++) add(crackle, filter(shape(noise(0.02, r), (t) => decay(t, 0.002)), 'high', 2500), 0.25 + r() * 1.2, (0.3 + r() * 0.7) * (1 - i / 90));
  return layer(1.9, [thump(130, 42, 0.13, 0.9), 0, 1], [filter(shape(noise(1.2, r), (t) => decay(t, 0.09)), 'low', (t) => mix(3500, 500, t / 0.4)), 0, 0.9], [crackle, 0, 0.35]);
}

const coins = (r: Rng) => layer(0.7, ...Array.from({ length: 3 + Math.floor(r() * 3) }, (_, i): [Sound, number, number] => [metal(2900 + r() * 1500, 0.045, [1, 1.51, 2.4]), i * 0.05 + r() * 0.03, 0.8 - i * 0.12]));

/** A rubber chicken makes the same remark whatever it hits. */
const squeak = () => filter(tone(0.42, (t) => (t < 0.09 ? 700 + t * 9000 : 1500 - (t - 0.09) * 2100) * (1 + 0.05 * Math.sin(t * 240)), (t) => Math.min(1, t / 0.02) * Math.max(0, 1 - t / 0.42) ** 0.6, (p) => (p < 0.35 ? 1 : -0.6)), 'band', 1900, 1.1);

const beamHum = () => {
  const seconds = 8;
  const out = silence(seconds);
  // Whole numbers of turns in the loop, so that it closes without a seam.
  for (const [hz, level] of [[110, 1], [165, 0.7], [220.5, 0.6], [331, 0.4], [441, 0.3], [661.5, 0.14]] as const) {
    const turns = Math.round(hz * seconds) / seconds;
    add(out, make(seconds, (t) => Math.sin(t * TAU * turns) * (0.7 + 0.3 * Math.sin((t * TAU * Math.round(hz / 40)) / seconds))), 0, level);
  }
  return finish(out, 0.6, 0);
};
const beamUp = (r: Rng) => layer(2.6,
  [tone(2.5, (t) => 160 * 2 ** (t * 1.5), (t) => swell(t, -0.4, 2.5) * 0.4, (p) => Math.sin(p * TAU) + 0.3 * Math.sin(p * TAU * 2))],
  [tone(2.5, (t) => 241 * 2 ** (t * 1.5), (t) => swell(t, 0, 2.5) * 0.25)], [whoosh(r, 2.4, 400, 3800, 0.75), 0, 0.5]);

/** Everything that plays once. Each has a few versions, so that it never sounds like a machine. */
export const ONE_SHOTS = {
  grass: { versions: 4, make: (r) => step(r, 'grass') },
  sand: { versions: 4, make: (r) => step(r, 'sand') },
  wood: { versions: 4, make: (r) => step(r, 'wood') },
  stone: { versions: 4, make: (r) => step(r, 'stone') },
  snow: { versions: 4, make: (r) => step(r, 'snow') },
  dirt: { versions: 4, make: (r) => step(r, 'dirt') },
  /** A foot in a puddle. */
  puddle: { versions: 3, make: (r) => splash(r, 0.02) },
  cast: { versions: 2, make: (r) => layer(1.25, [whoosh(r, 0.4, 500, 2400), 0, 0.7], [splash(r, 0.05), 0.72, 0.5]) },
  nibble: { versions: 3, make: (r) => layer(0.5, [bubbles(r, 0.12, 3, 420, 800), 0, 0.8], [bubbles(r, 0.12, 3, 420, 900), 0.32, 1]) },
  splash: { versions: 3, make: (r) => splash(r, 0.7) },
  reel: { versions: 2, make: (r) => layer(1, ...Array.from({ length: 18 }, (_, i): [Sound, number, number] => [knock(r, 0.03, 3100 + r() * 300, 0.004, 3), (i / 18) ** 0.85 * 0.9, 0.6 + r() * 0.4])) },
  punch: { versions: 4, make: (r) => layer(0.3, [thump(210 + r() * 40, 62, 0.035), 0, 1], [filter(shape(noise(0.1, r), (t) => decay(t, 0.012)), 'low', 2100), 0, 0.8]) },
  kick: { versions: 3, make: (r) => layer(0.4, [thump(170 + r() * 30, 48, 0.055), 0, 1.1], [filter(shape(noise(0.12, r), (t) => decay(t, 0.016)), 'low', 1500), 0, 0.8]) },
  /** The blow that ends a fight. */
  haymaker: { versions: 2, make: (r) => layer(1.4, [thump(190, 34, 0.16, 1.2), 0, 1.2], [filter(shape(noise(0.3, r), (t) => decay(t, 0.022)), 'low', 3200), 0, 1.1], [knock(r, 0.2, 900, 0.02, 2), 0.004, 0.9], [filter(shape(noise(1.2, r), (t) => decay(t, 0.16, 0.02)), 'low', 420), 0.02, 0.9]) },
  /** One stroke of the bell at the side of the ring. */
  ringBell: { versions: 1, make: (r) => layer(2.4, [metal(1046, 0.38, [1, 2.01, 2.74, 4.07, 5.4])], [knock(r, 0.05, 3400, 0.005, 1), 0, 0.7]) },
  gasp: { versions: 2, make: (r) => gasping(12, r) },
  /** In through the nose, out through whatever is left. */
  snore: { versions: 2, make: (r) => layer(2.9, [filter(shape(noise(1.3, r), (t) => swell(t, 0, 1.3) * (0.35 + 0.65 * Math.abs(Math.sin(t * TAU * 17)))), 'band', 520 + r() * 120, 1.3), 0, 1], [filter(shape(noise(1.2, r), (t) => swell(t, 0, 1.2)), 'band', 1300, 0.8), 1.6, 0.25]) },
  /** A phone starts filming. */
  phone: { versions: 1, make: () => layer(0.3, [tone(0.08, () => 1320, (t) => swell(t, 0, 0.08)), 0, 0.7], [tone(0.14, () => 1760, (t) => swell(t, 0, 0.14)), 0.1, 0.7]) },
  /** A practice post being hit. */
  post: { versions: 4, make: (r) => layer(0.3, [knock(r, 0.25, 420 + r() * 90, 0.045, 9), 0, 4], [thump(200, 110, 0.03), 0, 0.7]) },
  clang: { versions: 3, make: (r) => layer(0.8, [metal(640 + r() * 260, 0.1)], [knock(r, 0.05, 3000, 0.006, 1), 0, 0.8], [thump(170, 70, 0.03), 0, 0.6]) },
  bowstring: { versions: 3, make: (r) => layer(0.45, [tone(0.35, (t) => (150 + r() * 3) * (1 + 0.5 * decay(t, 0.02)), (t) => decay(t, 0.07), (p) => Math.sin(p * 6.283) + 0.5 * Math.sin(p * 18.85)), 0, 0.8], [knock(r, 0.1, 1100, 0.012, 3), 0, 0.8], [whoosh(r, 0.3, 1200, 3200), 0.02, 0.5]) },
  sling: { versions: 2, make: (r) => layer(0.35, [tone(0.2, (t) => (300 + r() * 4) * (1 + decay(t, 0.03)), (t) => decay(t, 0.03)), 0, 0.7], [whoosh(r, 0.25, 900, 2600), 0.02, 0.6]) },
  spell: { versions: 2, make: (r) => layer(0.8, [tone(0.7, (t) => 420 + 900 * t, (t) => Math.min(1, t / 0.05) * decay(t, 0.2)), 0, 0.5], [tone(0.6, (t) => 630 + 1300 * t, (t) => Math.min(1, t / 0.08) * decay(t, 0.16)), 0.03, 0.35], [whoosh(r, 0.5, 700, 3600), 0, 0.5]) },
  /** A mob comes out: a pop, and a handful of glass bells going up. */
  orb: { versions: 3, make: (r) => layer(1.1, [tone(0.09, (t) => 240 + 5200 * t, (t) => decay(t, 0.03)), 0, 0.7], [whoosh(r, 0.3, 1200, 5200), 0, 0.25], ...[1047, 1319, 1568, 2093].map((hz, i): [Sound, number, number] => [tone(0.7, () => hz * (1 + (r() - 0.5) * 0.004), (t) => decay(t, 0.2, 0.004)), 0.03 + i * 0.055, 0.16])) },
  arrowHit: { versions: 3, make: (r) => layer(0.3, [thump(190, 80, 0.04), 0, 1], [knock(r, 0.12, 900, 0.018, 3), 0, 0.9]) },
  bonk: { versions: 3, make: (r) => layer(0.35, [tone(0.3, (t) => (460 + r() * 4) * (1 - t * 0.5), (t) => decay(t, 0.05)), 0, 0.9], [knock(r, 0.2, 700, 0.03, 5), 0, 2]) },
  /** A large fish, used as a weapon. */
  slap: { versions: 2, make: (r) => layer(0.4, [filter(shape(noise(0.2, r), (t) => decay(t, 0.02)), 'band', 1300, 0.6), 0, 1.2], [thump(240, 90, 0.03), 0, 0.7], [bubbles(r, 0.35, 5), 0.02, 0.3]) },
  squeak: { versions: 1, make: () => squeak() },
  swish: { versions: 4, make: (r) => whoosh(r, 0.3 + r() * 0.06, 500, 1900 + r() * 700) },
  land: { versions: 2, make: (r) => layer(0.7, [thump(120, 38, 0.1), 0, 1], [filter(shape(noise(0.5, r), (t) => decay(t, 0.06, 0.006)), 'low', 900), 0, 0.8]) },
  crate: { versions: 2, make: (r) => layer(0.9, [thump(140, 45, 0.09), 0, 1], [knock(r, 0.4, 260, 0.06, 4), 0, 4], [knock(r, 0.3, 480, 0.04, 5), 0.09, 2.4], [metal(1300, 0.05), 0.11, 0.12]) },
  /** A pickaxe on rock: the point rings, the rock doesn't, and some of it falls off. */
  pick: { versions: 6, make: (r) => layer(0.75, [metal(1650 + r() * 700, 0.05, [1, 1.71, 2.63, 3.9]), 0, 0.55], [knock(r, 0.08, 2300 + r() * 500, 0.007, 1.2), 0, 1.5], [thump(210 + r() * 40, 95, 0.022), 0, 0.6], ...Array.from({ length: 4 }, (): [Sound, number, number] => [knock(r, 0.05, 1200 + r() * 1800, 0.006, 3), 0.14 + r() * 0.45, 0.15 + r() * 0.5])) },
  /** An axe in a tree trunk. */
  axe: { versions: 4, make: (r) => layer(0.5, [knock(r, 0.3, 300 + r() * 70, 0.035, 5), 0, 3.4], [knock(r, 0.08, 1500, 0.008, 1.2), 0, 1], [thump(180, 85, 0.03), 0, 0.8], [knock(r, 0.05, 2200, 0.005, 3), 0.12 + r() * 0.15, 0.4]) },
  /** A tree about to come down, and a tree coming down: an ordinary one, and a giant. */
  creak: { versions: 2, make: creak },
  treeFall: { versions: 3, make: (r) => treeFall(r, 0.2) },
  giantFall: { versions: 1, make: (r) => treeFall(r, 1) },
  /** A knife on a board, by somebody in a hurry. */
  knife: { versions: 3, make: (r) => layer(1.1, ...Array.from({ length: 5 + Math.floor(r() * 3) }, (_, i): [Sound, number, number] => [layer(0.12, [knock(r, 0.1, 620 + r() * 60, 0.014, 4), 0, 2.4], [knock(r, 0.03, 3200, 0.004, 1), 0, 0.7]), i * 0.125 + r() * 0.012, 0.7 + r() * 0.3])) },
  cutlery: { versions: 4, make: (r) => layer(0.5, [metal(2300 + r() * 900, 0.03, [1, 1.83, 2.9]), 0, 0.5], [metal(3100 + r() * 800, 0.035, [1, 1.6, 2.7]), 0.09 + r() * 0.12, 0.35]) },
  /** Soup, as eaten by somebody who lives alone. */
  slurp: { versions: 3, make: (r) => layer(0.75, [filter(shape(noise(0.6, r), (t) => swell(t, 0, 0.6) * (0.5 + 0.5 * Math.sin(t * TAU * (31 + r() * 0.01)))), 'band', (t) => mix(900, 2600, t / 0.6), 2.2), 0, 1], [bubbles(r, 0.5, 6, 500, 1300), 0.08, 0.3]) },
  /** A ladle against the side of a pot. */
  ladle: { versions: 3, make: (r) => layer(0.8, [metal(1150 + r() * 260, 0.07, [1, 2.7, 4.3]), 0.1, 0.5], [bubbles(r, 0.7, 7, 260, 700), 0, 0.35]) },
  /** Water finding its way down inside a mountain. */
  drip: { versions: 4, make: (r) => { const hz = 700 + r() * 700; return layer(0.9, ...[1, 0.3, 0.12].map((level, i): [Sound, number, number] => [tone(0.12, (t) => hz * (1 + t * 5), (t) => decay(t, 0.014)), i * 0.23, level])); } },
  /** A mine cart that nobody has oiled. */
  cart: { versions: 2, make: (r) => layer(3.2, [filter(shape(noise(3, r), (t) => swell(t, 0, 3)), 'low', 260), 0, 1.6], ...Array.from({ length: 5 }, (_, i): [Sound, number, number] => [filter(tone(0.34, (t) => 640 + 190 * Math.sin((t / 0.34) * Math.PI) + r() * 12, (t) => swell(t, 0, 0.34), (p) => (p < 0.5 ? 1 : -1)), 'band', 1500, 3), 0.25 + i * 0.52, 0.22]), ...Array.from({ length: 9 }, (_, i): [Sound, number, number] => [metal(420 + r() * 60, 0.03), 0.2 + i * 0.31, 0.25])) },
  /** Something empty, trodden on by somebody who was being quiet. */
  tin: { versions: 3, make: (r) => layer(1.5, ...[0, 0.13, 0.31, 0.44, 0.7, 0.81, 0.9].map((at, i): [Sound, number, number] => [layer(0.3, [metal(780 + r() * 420, 0.028, [1, 1.47, 2.09, 2.56, 3.9]), 0, 0.8], [knock(r, 0.05, 2600, 0.006, 1), 0, 0.8]), at + r() * 0.03, 1 / (1 + i * 0.35)])) },
  chain: { versions: 3, make: (r) => layer(0.8, ...Array.from({ length: 16 }, (): [Sound, number, number] => [metal(2100 + r() * 1900, 0.016, [1, 1.9, 2.7]), r() ** 1.5 * 0.55, 0.25 + r() * 0.6])) },
  /** Going through scrap, one regrettable piece at a time. */
  scrap: { versions: 4, make: (r) => layer(1.4, ...Array.from({ length: 5 }, (): [Sound, number, number] => [metal(700 + r() * 1700, 0.03 + r() * 0.03, [1, 1.6, 2.35, 3.4]), r() * 0.9, 0.3 + r() * 0.6]), [filter(shape(noise(0.9, r), (t) => swell(t, 0, 0.9)), 'band', 2200, 1), 0.1, 0.12]) },
  /** Cardboard on dirt, with somebody in it. */
  box: { versions: 3, make: (r) => layer(0.25, [filter(shape(noise(0.2, r), (t) => swell(t, 0, 0.2)), 'band', 800 + r() * 200, 1.1), 0, 0.9], [knock(r, 0.1, 210, 0.016, 2), 0.02, 1.2]) },
  /** The cheese comes down after a leap. */
  wheelThud: { versions: 3, make: (r) => layer(0.9, [thump(120, 34, 0.12, 0.8), 0, 1.2], [filter(shape(noise(0.3, r), (t) => decay(t, 0.03)), 'low', 900), 0, 1], [filter(shape(noise(0.5, r), (t) => decay(t, 0.06, 0.01)), 'band', 2200, 0.6), 0.01, 0.35]) },
  /** The cheese meets somebody. */
  wheelHit: { versions: 4, make: (r) => layer(0.6, [tone(0.35, (t) => (330 + r() * 5) * (1 - t * 0.7), (t) => decay(t, 0.05)), 0, 1], [knock(r, 0.2, 560, 0.03, 5), 0, 2.2], [filter(shape(noise(0.25, r), (t) => swell(t, 0, 0.2)), 'band', (t) => mix(500, 1900, t / 0.2), 3), 0.03, 0.8], [thump(150, 60, 0.05), 0, 0.8]) },
  /** Like a coin on a table, if the coin were two metres across. */
  /** The giant mousetrap: a spring lets go, a bar as long as a bus whips over, and wood takes it. */
  trapSnap: { versions: 1, make: (r) => layer(2.2, [whoosh(r, 0.2, 700, 3200), 0, 0.8], [thump(150, 34, 0.2, 1.4), 0.17, 1.4], [knock(r, 0.4, 300, 0.05, 4), 0.17, 4], [metal(410, 0.42, [1, 1.52, 2.41, 3.3]), 0.17, 0.5], [knock(r, 0.2, 420, 0.03, 4), 0.4, 1.6], [knock(r, 0.2, 460, 0.03, 4), 0.58, 0.7]) },
  wheelTopples: { versions: 1, make: wheelTopples },
  /** The scarecrow turns its head, or the stuff that its neck is made of runs out. */
  neck: { versions: 3, make: neck },
  caw: { versions: 4, make: caw },
  /** One end of a rope, all together. */
  heave: { versions: 4, make: (r) => heaving(11, r) },
  /** Somebody goes into the mud, and the mud lets go again. */
  squelch: { versions: 5, make: (r) => layer(0.7, [filter(shape(noise(0.3, r), (t) => decay(t, 0.05, 0.006)), 'band', (t) => mix(900, 260, t / 0.2), 1.6), 0, 1.4], [thump(170 + r() * 60, 60, 0.05), 0, 0.9], [bubbles(r, 0.5, 9, 130, 420), 0.05, 0.8], [filter(shape(noise(0.18, r), (t) => swell(t, 0, 0.17)), 'band', (t) => mix(380, 1300 + r() * 20, t / 0.17), 5), 0.26 + r() * 0.12, 1]) },
  /** A whole row of people goes through a puddle the size of a house. */
  mudSplash: { versions: 2, make: (r) => layer(2.4, [splash(r, 1), 0, 0.7], [filter(shape(noise(2.2, r), (t) => swell(t, 0, 2.2) * (0.7 + 0.3 * Math.sin(t * 23))), 'band', (t) => mix(700, 300, t / 2), 0.8), 0, 1.2], [bubbles(r, 2, 40, 120, 480), 0.1, 0.8], [thump(120, 38, 0.12), 0, 1]) },
  /** A needle across a record. */
  scratch: { versions: 2, make: (r) => scratch(r, 0.42) },
  /** It only sticks for a moment. */
  skip: { versions: 3, make: (r) => scratch(r, 0.16) },
  needle: { versions: 1, make: (r) => layer(0.5, [thump(150, 80, 0.03), 0, 0.6], [knock(r, 0.05, 1800, 0.006, 1.5), 0, 0.8], [filter(shape(noise(0.45, r), (t) => swell(t, 0, 0.45)), 'band', 3000, 0.7), 0, 0.16]) },
  /** A chair comes up through the floor. */
  chair: { versions: 4, make: (r) => layer(0.4, [tone(0.12, (t) => 240 + 2600 * t, (t) => decay(t, 0.035)), 0, 0.9], [knock(r, 0.2, 520 + r() * 120, 0.025, 5), 0.07, 2.4]) },
  sit: { versions: 4, make: (r) => layer(0.35, [thump(130, 65, 0.045), 0, 1], [knock(r, 0.2, 300 + r() * 80, 0.03, 4), 0.01, 1.6]) },
  /** Two boards give way, and somebody goes. */
  trapdoor: { versions: 2, make: (r) => layer(1.9, [knock(r, 0.2, 480, 0.02, 3), 0, 2.6], [knock(r, 0.25, 260, 0.04, 4), 0.09, 3.4], [thump(150, 60, 0.05), 0.09, 0.8], [tone(1.5, (t) => (1750 + 26 * Math.sin(t * 38)) * 2 ** (-t * 1.15), (t) => swell(t, -0.1, 1.5) * 0.8), 0.22, 0.42]) },
  umbrella: { versions: 2, make: (r) => layer(0.5, [whoosh(r, 0.25, 500, 1900), 0, 0.7], [thump(230, 120, 0.03), 0.14, 0.9], [filter(shape(noise(0.2, r), (t) => decay(t, 0.03)), 'band', 1500, 0.8), 0.14, 0.9]) },
  coins: { versions: 4, make: coins },
  /** Hammer on hot iron on an anvil: the ring of it, and a little bounce. */
  anvil: { versions: 4, make: (r) => { const hz = 1180 + r() * 220; return layer(1.1, [metal(hz, 0.13, [1, 1.51, 2.74, 4.1]), 0, 0.55], [knock(r, 0.06, 2600, 0.007, 1), 0, 0.9], [thump(150, 70, 0.03), 0, 0.7], [metal(hz, 0.06, [1, 1.51, 2.74]), 0.15 + r() * 0.03, 0.14]); } },
  /** Red-hot iron in water: a sharp hiss that settles into bubbles. */
  quench: { versions: 2, make: (r) => layer(2, [shape(filter(noise(1.9, r), 'high', 2100), (t) => Math.min(1, t / 0.03) * (0.75 * decay(t, 0.16) + 0.4 * decay(t, 0.55))), 0, 0.9], [bubbles(r, 1.7, 26), 0.08, 0.5]) },
  hammer: { versions: 2, make: (r) => layer(0.3, [knock(r, 0.12, 1100, 0.012, 3), 0, 2], [metal(1900, 0.03), 0, 0.3], [thump(200, 100, 0.02), 0, 0.5]) },
  flutter: { versions: 1, make: (r) => shape(filter(noise(1.4, r), 'band', 900, 0.7), (t) => (0.4 + 0.6 * Math.abs(Math.sin(t * 34))) * swell(t, 0, 1.4)) },
  dive: { versions: 1, make: (r) => layer(8.2, [whoosh(r, 8, 220, 1500, 0.72), 0, 1], [tone(8, (t) => 70 + 30 * Math.sin((t / 8) * Math.PI), (t) => swell(t, 1, 8) * 0.1), 0, 1]) },
  rush: { versions: 2, make: (r) => whoosh(r, 1.7, 260, 1700, 0.45) },
  beamUp: { versions: 2, make: beamUp },
  arrive: { versions: 1, make: (r) => layer(4.8, [tone(4.6, (t) => 990 * 2 ** (-t * 0.42), (t) => swell(t, -0.6, 4.7) * 0.22), 0, 1], [tone(4.6, (t) => 1487 * 2 ** (-t * 0.42), (t) => swell(t, 0, 4.7) * 0.12), 0, 1], [whoosh(r, 4.5, 2600, 700, 0.5), 0, 0.35]) },
  rocket: { versions: 2, make: rocket },
  burst: { versions: 4, make: burst },
  cheer: { versions: 2, make: (r) => cheering(3.6, 26, r) },
  smallCheer: { versions: 3, make: (r) => cheering(1.7, 6, r) },
  bird: { versions: 5, make: (r, i) => bird(r, i) },
  gull: { versions: 3, make: gull },
  owl: { versions: 1, make: () => layer(1.7, ...[0, 0.34, 0.5, 0.95].map((at, i): [Sound, number, number] => [tone(0.42, (t) => 372 * (1 - t * 0.12), (t) => swell(t, 0, i === 3 ? 0.4 : i ? 0.16 : 0.28)), at, 0.9])) },
  frog: { versions: 2, make: (r) => layer(0.7, ...[0, 0.24].map((at): [Sound, number, number] => [filter(tone(0.2, (t) => 105 + t * 120 + r() * 2, (t) => swell(t, 0, 0.2) * (0.5 + 0.5 * Math.sin(t * TAU * 48)), (p) => (p < 0.4 ? 1 : -0.6)), 'band', 720, 1.6), at, 1])) },
  trainWhistle: { versions: 1, make: trainWhistle },
  shipHorn: { versions: 1, make: shipHorn },
  hiss: { versions: 1, make: (r) => shape(filter(noise(1.8, r), 'high', 2400), (t) => decay(t, 0.35, 0.05)) },
  thunder: { versions: 2, make: (r) => shape(filter(filter(noise(3.4, r), 'low', (t) => mix(420, 90, t / 1.4)), 'low', 500), (t) => decay(t, 0.7, 0.02) * (0.7 + 0.3 * Math.sin(t * 17 + 2 * Math.sin(t * 7)))) },
  ...ANIMAL_SOUNDS,
  ...GAUNTLET_SOUNDS,
  ...ICE_SOUNDS,
  ...BEAST_SOUNDS,
  ...KITCHEN_SOUNDS,
  ...SEA_SOUNDS,
  ...TOMATO_SOUNDS,
  ...PAINT_SOUNDS,
  ...FALLEN_SOUNDS,
  ...FAIR_SOUNDS,
  ...TRIATHLON_SOUNDS,
  ...SKATE_SOUNDS,
} satisfies Record<string, { versions: number; make: (r: Rng, version: number) => Sound }>;
export type OneShot = keyof typeof ONE_SHOTS;

/** Everything that goes on for as long as it is needed. */
export const LOOPS = {
  sea: (r) => sea(r, 23, 4),
  /** The same sea from right at the water. Another length, so the two never line up. */
  shore: (r) => sea(r, 17, 4),
  breeze: (r) => wind(r, 260, 620),
  highWind: (r) => wind(r, 380, 1150),
  crickets,
  murmur: (r) => murmur(11, 13, r),
  /** Light rain, and what joins in when it pours. */
  rain: (r) => rain(r, 11, 70, 0.1, 1500),
  downpour: (r) => rain(r, 13, 160, 0.4, 350),
  howl,
  /** A wheel of cheese as heavy as a cow, on grass. */
  wheel: (r) => {
    const seconds = 6;
    const bumps = shape(filter(noise(seconds, r), 'low', 150, 0.9), (t) => 0.55 + 0.45 * Math.sin(t * TAU * 5 + Math.sin((t * TAU * 2) / 5.5)));
    for (let i = 0; i < 34; i++) add(bumps, thump(120 + r() * 60, 48, 0.03), (i + r() * 0.7) * 0.17, 0.12 + r() * 0.2);
    return loop(add(bumps, shape(filter(noise(seconds, r), 'band', 1500, 0.5), (t) => 0.7 + 0.3 * Math.sin(t * TAU * 5)), 0, 0.12), 0.5, 0.8);
  },
  /** Dust in the groove. */
  vinyl: (r) => {
    const out = shape(filter(noise(5.5, r), 'band', 2400, 0.4), () => 0.05);
    for (let i = 0; i < 46; i++) add(out, knock(r, 0.03, 1800 + r() * 3200, 0.002, 1), r() * 5.4, 0.25 + r() ** 4 * 1.6);
    return loop(out, 0.5, 0.8);
  },
  /** Wind in a great many leaves. */
  leaves: (r) => wind(r, 1500, 3400),
  beastBreath: (r) => finish(beastBreath(r), 0.8, 0),
  growl: (r) => finish(growl(r), 0.8, 0),
  /** A pot on the boil and something in a pan. */
  stove: (r) => { const s = 8, pan = shape(filter(noise(s, r), 'high', 3000), (t) => 0.16 + 0.05 * Math.sin((t * TAU * 4) / s)); return loop(add(pan, bubbles(r, s, 150, 170, 620), 0, 0.5), 1, 0.7); },
  underWay,
  liftChain,
  coasterRush,
  carouselOrgan,
  freewheel,
  campfire: (r) => crackling(r),
  /** Bellows breathing into coals. */
  hearth: (r) => { const s = 9; return loop(add(shape(filter(noise(s, r), 'band', 330, 0.5), (t) => 0.3 + 0.5 * Math.max(0, Math.sin((t * TAU * 3) / s)) ** 2), crackling(r), 0, 0.5), 1, 0.8); },
  ringside: (r) => rowdy(9, 12, r),
  storm,
  train,
  bus: (r) => motor(r, 43),
  airship: (r) => motor(r, 31),
  car: (r) => motor(r, 61),
  beam: () => beamHum(),
  ...SKATE_LOOPS,
} satisfies Record<string, (r: Rng) => Sound>;
export type LoopName = keyof typeof LOOPS;

export function makeOneShot(name: OneShot, r: Rng, version: number): Sound { return finish((ONE_SHOTS[name].make as (r: Rng, version: number) => Sound)(r, version)); }
export function makeLoop(name: LoopName, r: Rng): Sound { return LOOPS[name](r); }
export { RATE };
