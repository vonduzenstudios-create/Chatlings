import { add, decay, filter, layer, loop, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';
import { screaming } from './voices';

/** Whirligig Pier: chains, wheels on rails, screams, and an organ that knows one waltz. */

const TAU = Math.PI * 2;
const clack = (r: Rng, hz: number) => layer(0.12, [filter(shape(noise(0.1, r), (t) => decay(t, 0.008, 0.001)), 'band', hz, 4), 0, 2.4], [tone(0.1, () => hz * 0.42, (t) => decay(t, 0.014, 0.001)), 0, 0.7]);

export const FAIR_SOUNDS = {
  /** A whole train finds out how high the hill was. */
  screams: { versions: 4, make: (r) => screaming(2.6, 14, r) },
  /** One or two of them. */
  scream: { versions: 4, make: (r) => screaming(1.7, 2, r) },
  /** Bars go down, or up again. */
  bars: { versions: 2, make: (r) => layer(0.7, ...[0, 0.05, 0.11, 0.2, 0.24].map((at): [Sound, number, number] => [clack(r, 900 + r() * 700), at, 0.7 + r() * 0.5])) },
  /** Air out of the brakes as the train comes in. */
  airBrakes: { versions: 2, make: (r) => layer(1.6, [filter(shape(noise(1.5, r), (t) => decay(t, 0.22, 0.03)), 'high', 1700), 0, 0.8], [filter(shape(noise(1, r), (t) => swell(t, 0, 0.7)), 'band', (t) => mix(900, 300, t), 1.2), 0, 0.8]) },
} satisfies Record<string, { versions: number; make: (r: Rng) => Sound }>;

/** The chain up the first hill, one link after another. */
export function liftChain(r: Rng): Sound {
  const links = 24, every = 0.17, out = silence(links * every);
  for (let i = 0; i < links; i++) add(out, clack(r, i % 2 ? 1050 : 1240), i * every, 0.8 + r() * 0.3, true);
  add(out, shape(filter(noise(links * every, r), 'low', 260), () => 0.25));
  return loop(out, 0.17, 0.8);
}

/** Wheels on rails with a lot of wind around them. It is played faster as the train goes faster. */
export function coasterRush(r: Rng): Sound {
  const s = 7;
  const roar = shape(filter(noise(s, r), 'low', 420, 0.8), (t) => 0.7 + 0.3 * Math.sin(t * TAU * 9));
  add(roar, shape(filter(noise(s, r), 'band', 1500, 0.6), (t) => 0.5 + 0.2 * Math.sin((t * TAU * 3) / (s - 0.8))), 0, 0.5);
  for (let at = 0.05; at < s - 0.15; at += 0.13) add(roar, clack(r, 520 + r() * 160), at, 0.16);
  return loop(roar, 0.8, 0.8);
}

/** Sixteen bars of a waltz for the carousel. A letter is a note, a number how many beats it lasts. */
const WALTZ = 'E5 1 G5 1 C6 1 B5 2 A5 1 G5 1 E5 1 G5 1 C5 3 D5 1 F5 1 A5 1 G5 2 F5 1 E5 1 D5 1 E5 1 D5 3 E5 1 G5 1 C6 1 B5 2 A5 1 C6 1 A5 1 F5 1 A5 3 G5 1 F5 1 E5 1 D5 2 G5 1 C5 3 C5 3';
const CHORDS = ['C', 'G', 'C', 'C', 'F', 'C', 'G', 'G', 'C', 'G', 'F', 'F', 'C', 'G', 'C', 'C'];
const BASS: Record<string, [string, string[]]> = { C: ['C3', ['G4', 'E4']], F: ['F3', ['A4', 'C5']], G: ['G3', ['B4', 'D4']] };
const hertz = (note: string) => 440 * 2 ** (({ C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[note[0]]! + (Number(note[1]) - 4) * 12) / 12);
export function carouselOrgan(r: Rng): Sound {
  const beat = 0.36, out = silence(CHORDS.length * 3 * beat);
  // Pipes that are never quite in tune with each other.
  const pipe = (note: string, seconds: number, level: number, bright: number) => {
    const hz = hertz(note), off = 1.004 + r() * 0.003, blows = (t: number) => Math.min(1, t / 0.018) * Math.min(1, Math.max(0, (seconds - t) / 0.05)) * (0.86 + 0.14 * Math.sin(t * TAU * 6.2));
    const voice = tone(seconds, () => hz, blows, (p) => Math.sin(p * TAU) + bright * Math.sin(p * TAU * 2) + bright * 0.6 * Math.sin(p * TAU * 3) + bright * 0.35 * Math.sin(p * TAU * 4));
    add(voice, tone(seconds, () => hz * off, blows, (p) => Math.sin(p * TAU) + bright * Math.sin(p * TAU * 2)), 0, 0.7);
    // A puff of air at the start of every note.
    add(voice, shape(filter(noise(0.05, r), 'high', 2500), (t) => decay(t, 0.01)), 0, 0.12);
    return shape(voice, () => level);
  };
  const parts = WALTZ.split(' ');
  for (let i = 0, at = 0; i < parts.length; i += 2) {
    const beats = Number(parts[i + 1]);
    add(out, pipe(parts[i], beats * beat * 0.93, 0.5, 0.45), at * beat, 1, true);
    at += beats;
  }
  CHORDS.forEach((name, bar) => {
    const [low, chord] = BASS[name];
    add(out, pipe(low, beat * 0.9, 0.5, 0.3), bar * 3 * beat, 1, true);
    for (const k of [1, 2]) for (const n of chord) add(out, pipe(n, beat * 0.5, 0.17, 0.35), (bar * 3 + k) * beat, 1, true);
  });
  return loop(out, 0.004, 0.75);
}
