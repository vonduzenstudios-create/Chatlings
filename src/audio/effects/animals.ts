import { add, decay, filter, layer, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';

/** Dogs, cats, birds and what lives in the meadow. Like everybody else in town, they are made from scratch. */

const TAU = Math.PI * 2;
/** What a throat puts out before the mouth shapes it: every overtone, the high ones weaker. */
const buzz = (p: number) => 1 - 2 * p;
const mouth = (s: Sound, low: number, high: number) => add(filter(s, 'band', low, 2.2), filter(s, 'band', high, 2.6), 0, 0.7);

function bark(r: Rng, hz: number, size: number): Sound {
  const seconds = 0.16 + size * 0.14;
  const voice = add(tone(seconds, (t) => hz * (0.8 + 0.55 * Math.sin(Math.min(1, t / (seconds * 0.55)) * Math.PI * 0.62) - 0.45 * (t / seconds) ** 2), (t) => swell(t, -0.02, seconds) ** 0.6, buzz), shape(noise(seconds, r), (t) => swell(t, 0, seconds) * 0.5));
  // A big dog barks with its chest.
  const chest = tone(0.22, (t) => 105 - t * 170, (t) => decay(t, 0.05, 0.008));
  return layer(seconds + 0.35, [mouth(voice, 900 - size * 420, 1900 - size * 800), 0, 1.4], [chest, 0.01, size * 0.75]);
}

/** In with a rattle, out through the lips. One breath of the scrapyard dog, 4.2 seconds. */
function dogSnore(r: Rng): Sound {
  const rattle = (hz: number, depth: number) => (t: number) => 1 - depth + depth * Math.max(0, Math.sin(t * TAU * hz + 0.6 * Math.sin(t * 9)));
  const inward = rattle(23, 0.9), lips = rattle(13, 0.8);
  const air = shape(noise(1.9, r), (t) => swell(t, 0, 1.9) * inward(t));
  const throat = tone(1.9, (t) => 58 + 9 * (t / 1.9), (t) => swell(t, 0.1, 1.9) * inward(t), buzz);
  return layer(4.1, [mouth(add(air, throat, 0, 0.8), 210, 620), 0, 1.5], [filter(shape(noise(1.7, r), (t) => swell(t, 0, 1.7) * lips(t)), 'band', 480, 0.9), 2.1, 0.32], [tone(1.1, (t) => 1150 - 260 * t, (t) => swell(t, 0, 1.1)), 2.4, 0.02]);
}

/** Growling goes round for as long as it needs to. */
export function growl(r: Rng, seconds = 6): Sound {
  // Whole numbers of turns, so that the end meets the beginning.
  const shake = (t: number) => 0.55 + 0.45 * Math.sin(t * TAU * 27) * (0.7 + 0.3 * Math.sin((t * TAU * 5) / seconds)), slow = (t: number) => 0.7 + 0.3 * Math.sin((t * TAU * 2) / seconds);
  return add(silence(seconds), mouth(add(tone(seconds, () => 72, (t) => shake(t) * slow(t), buzz), shape(noise(seconds, r), (t) => shake(t) * slow(t) * 0.22)), 240, 560));
}

const meow = (r: Rng) => {
  const long = 0.5 + r() * 0.35, hz = 480 + r() * 160;
  const voice = tone(long, (t) => hz * (0.85 + 0.5 * Math.sin((t / long) ** 0.7 * Math.PI)), (t) => swell(t, -0.03, long) ** 0.7, buzz);
  return add(filter(voice, 'band', (t) => (t < long / 2 ? mix(700, 2100, t / (long * 0.5)) : mix(2100, 800, t / (long * 0.5) - 1)), 2), filter(voice, 'low', 900), 0, 0.35);
};

function cluck(r: Rng): Sound {
  const count = 2 + Math.floor(r() * 4), out = silence(count * 0.24 + 0.5);
  for (let i = 0; i < count; i++) {
    // The last one is always the important one.
    const last = i === count - 1, long = last ? 0.26 : 0.075, hz = (last ? 620 : 430) * (0.94 + r() * 0.12);
    add(out, mouth(tone(long, (t) => hz * (1 + (last ? 0.6 : 0.3) * Math.sin((t / long) * Math.PI)), (t) => swell(t, -0.01, long), buzz), 900, 2200), i * 0.2 + r() * 0.04, last ? 1 : 0.6);
  }
  return out;
}

function quack(r: Rng): Sound {
  const count = 1 + Math.floor(r() * 3), out = silence(count * 0.27 + 0.2);
  for (let i = 0; i < count; i++) add(out, mouth(tone(0.2, (t) => (330 - i * 22) * (1.08 - t * 0.9), (t) => swell(t, -0.02, 0.2) ** 0.6, (p) => (p < 0.25 ? 1 : -0.33)), 1150, 2300), i * 0.25, 1 - i * 0.22);
  return out;
}

const peep = (r: Rng) => layer(0.6, ...Array.from({ length: 2 + Math.floor(r() * 3) }, (_, i): [Sound, number, number] => [tone(0.09, (t) => 3300 + r() * 4 + 900 * Math.sin((t / 0.09) * Math.PI), (t) => swell(t, 0, 0.09)), i * 0.13, 0.8]));

const coo = () => layer(1.5, ...([[0, 0.24, 330], [0.3, 0.62, 372], [1, 0.32, 318]] as const).map(([at, long, hz]): [Sound, number, number] => [
  tone(long, (t) => hz * (1 + 0.05 * Math.sin((t / long) * Math.PI)), (t) => swell(t, 0, long) * (0.72 + 0.28 * Math.sin(t * TAU * 24)), (p) => Math.sin(p * TAU) + 0.2 * Math.sin(p * TAU * 2)), at, 0.9]));

/** Sheep and goats shake their voices, about eleven times a second. */
function bleat(r: Rng, hz: number, long: number, shake: number): Sound {
  const at = hz * (0.95 + r() * 0.1), beat = 10 + r() * 3;
  const voice = tone(long, (t) => at * (1 + 0.06 * Math.sin((t / long) * Math.PI) + shake * 0.07 * Math.sin(t * TAU * beat)), (t) => swell(t, -0.03, long) ** 0.6 * (1 - shake * (0.5 + 0.5 * Math.sin(t * TAU * beat))), buzz);
  return layer(long + 0.2, [mouth(add(voice, shape(noise(long, r), (t) => swell(t, 0, long) * 0.1)), hz * 2.4, hz * 5), 0, 1.2]);
}

function oink(r: Rng): Sound {
  const count = 2 + Math.floor(r() * 2), out = silence(count * 0.24 + 0.3);
  for (let i = 0; i < count; i++) {
    // Mostly nose: noise that flaps about thirty times a second.
    const long = 0.13 + r() * 0.07, hz = 150 + r() * 40, flap = (t: number) => 0.4 + 0.6 * Math.max(0, Math.sin(t * TAU * 34));
    add(out, mouth(add(tone(long, (t) => hz * (1 + 0.9 * (t / long)), (t) => swell(t, -0.01, long) * flap(t), buzz), shape(noise(long, r), (t) => swell(t, 0, long) * flap(t) * 0.7)), 480, 1250), i * 0.23 + r() * 0.03, 1.3 - i * 0.2);
  }
  return out;
}

function yip(r: Rng): Sound {
  const one = (hz: number) => mouth(tone(0.12, (t) => hz * (0.8 + 0.5 * Math.sin((t / 0.12) * Math.PI)), (t) => swell(t, -0.01, 0.12), buzz), 1300, 2700);
  return layer(0.8, [one(720 + r() * 80), 0, 0.9], [one(800 + r() * 80), 0.17, 1], [one(760), 0.34, 0.6]);
}

/** A bear cub, complaining. */
const cub = (r: Rng) => {
  const long = 0.7 + r() * 0.3, hz = 170 + r() * 40, rough = (t: number) => 0.6 + 0.4 * Math.sin(t * TAU * 31);
  return layer(long + 0.2, [mouth(add(tone(long, (t) => hz * (0.85 + 0.4 * Math.sin((t / long) * Math.PI)), (t) => swell(t, -0.05, long) * rough(t), buzz), shape(noise(long, r), (t) => swell(t, 0, long) * rough(t) * 0.25)), 420, 1000), 0, 1.4]);
};

/** Down from the top of its voice with a flutter, and a few bells behind it. */
const whinny = (r: Rng) => {
  const long = 1.25, top = 1150 + r() * 120;
  const voice = tone(long, (t) => top * (1 - 0.52 * (t / long)) * (1 + 0.09 * Math.sin(t * TAU * 11)), (t) => swell(t, -0.05, long) * (0.65 + 0.35 * Math.sin(t * TAU * 11)), buzz);
  return layer(2.2, [mouth(voice, 1100, 2500), 0, 0.9], ...[1568, 2093, 2637, 3136].map((hz, i): [Sound, number, number] => [tone(0.9, () => hz, (t) => decay(t, 0.28, 0.004)), 0.25 + i * 0.13, 0.09]));
};

/** From the bottom of a very large chest, up a little and down again. */
const moo = (r: Rng) => {
  const long = 1.2 + r() * 0.7, hz = 92 + r() * 22, rough = (t: number) => 0.8 + 0.2 * Math.sin(t * TAU * 23);
  return layer(long + 0.3, [mouth(add(tone(long, (t) => hz * (0.88 + 0.32 * Math.sin((t / long) ** 0.7 * Math.PI)), (t) => swell(t, -0.06, long) * rough(t), buzz), shape(noise(long, r), (t) => swell(t, 0, long) * 0.12)), 300, 760), 0, 1.5]);
};

const rabbit = (r: Rng) => layer(0.4, ...[0, 0.11].map((at): [Sound, number, number] => [tone(0.07, (t) => 1500 + r() * 6 + 700 * (t / 0.07), (t) => swell(t, 0, 0.07)), at, 0.45]));

export const ANIMAL_SOUNDS = {
  /** The scrapyard's guard dog. */
  dogSnore: { versions: 3, make: dogSnore },
  dogGrunt: { versions: 2, make: (r) => mouth(add(tone(0.55, (t) => 88 + 70 * (t / 0.55) ** 2, (t) => swell(t, -0.03, 0.55), buzz), shape(noise(0.5, r), (t) => swell(t, 0, 0.5) * 0.25)), 330, 800) },
  dogBark: { versions: 4, make: (r) => bark(r, 150 + r() * 25, 1) },
  /** Everybody else's dog. */
  bark: { versions: 4, make: (r) => layer(0.95, [bark(r, 390 + r() * 60, 0.2)], [bark(r, 420 + r() * 60, 0.2), 0.34, 0.8]) },
  meow: { versions: 4, make: meow },
  cluck: { versions: 4, make: cluck },
  quack: { versions: 3, make: quack },
  peep: { versions: 3, make: peep },
  coo: { versions: 1, make: coo },
  baa: { versions: 4, make: (r) => bleat(r, 235, 0.75 + r() * 0.3, 0.75) },
  bleat: { versions: 4, make: (r) => bleat(r, 390, 0.5 + r() * 0.3, 0.95) },
  oink: { versions: 4, make: oink },
  yip: { versions: 3, make: yip },
  cub: { versions: 3, make: cub },
  whinny: { versions: 2, make: whinny },
  moo: { versions: 4, make: moo },
  /** Down the nose, before it runs. */
  snort: { versions: 3, make: (r) => layer(0.7, [mouth(shape(noise(0.45, r), (t) => swell(t, -0.02, 0.45) * (0.7 + 0.3 * Math.sin(t * TAU * 28))), 500, 1500), 0, 1.3]) },
  rabbit: { versions: 3, make: rabbit },
} satisfies Record<string, { versions: number; make: (r: Rng) => Sound }>;
