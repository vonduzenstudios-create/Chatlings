/** Small tools for making sounds out of numbers. Everything is one channel of samples from -1 to 1. */

export const RATE = 44100;
export type Rng = () => number;
export type Sound = Float32Array<ArrayBuffer>;

export const silence = (seconds: number): Sound => new Float32Array(Math.ceil(seconds * RATE));

/** Fills a sound by asking for its value at every moment. */
export function make(seconds: number, f: (t: number, i: number) => number): Sound {
  const out = silence(seconds);
  for (let i = 0; i < out.length; i++) out[i] = f(i / RATE, i);
  return out;
}

export const noise = (seconds: number, r: Rng) => make(seconds, () => r() * 2 - 1);

/** Quick start, then dies away. `half` is how long it takes to get twice as quiet. */
export const decay = (t: number, half: number, attack = 0.002) => (t < 0 ? 0 : Math.min(1, t / attack) * 2 ** (-t / half));
/** Up and down again smoothly between two moments. */
export const swell = (t: number, from: number, to: number) => (t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI) ** 2);
export const mix = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, Math.max(0, k));

/** A tone whose pitch may change as it goes. */
export function tone(seconds: number, pitch: (t: number) => number, level: (t: number) => number, shape: (phase: number) => number = (p) => Math.sin(p * 2 * Math.PI)): Sound {
  let phase = 0;
  return make(seconds, (t) => {
    phase = (phase + pitch(t) / RATE) % 1;
    return shape(phase) * level(t);
  });
}

type Kind = 'low' | 'high' | 'band';
/** A filter whose cutoff may change as it goes. Works in place. */
export function filter(sound: Sound, kind: Kind, cutoff: number | ((t: number) => number), sharpness = 0.7): Sound {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  const set = (hz: number) => {
    const w = (2 * Math.PI * Math.min(hz, RATE * 0.45)) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * sharpness), a0 = 1 + al;
    [b0, b1, b2] = kind === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === 'high' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [al, 0, -al];
    b0 /= a0; b1 /= a0; b2 /= a0; a1 = (-2 * c) / a0; a2 = (1 - al) / a0;
  };
  if (typeof cutoff === 'number') set(cutoff);
  for (let i = 0; i < sound.length; i++) {
    if (typeof cutoff !== 'number' && i % 32 === 0) set(cutoff(i / RATE));
    const x = sound[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    sound[i] = y;
  }
  return sound;
}

/** Multiplies a sound by a level that changes over time. Works in place. */
export function shape(sound: Sound, level: (t: number) => number): Sound {
  for (let i = 0; i < sound.length; i++) sound[i] *= level(i / RATE);
  return sound;
}

/** Adds one sound to another, starting some seconds in. With `wrap`, what runs off the end carries on at the start. */
export function add(into: Sound, what: Sound, at = 0, level = 1, wrap = false): Sound {
  const from = Math.round(at * RATE);
  for (let i = 0; i < what.length; i++) {
    const j = from + i;
    if (j < into.length) into[j] += what[i] * level;
    else if (wrap) into[j % into.length] += what[i] * level;
    else break;
  }
  return into;
}

export const layer = (seconds: number, ...parts: [sound: Sound, at?: number, level?: number][]) => parts.reduce((out, [s, at, level]) => add(out, s, at, level), silence(seconds));

/** Makes the loudest moment exactly this loud, and the very end silent unless `fade` is 0. Works in place. */
export function finish(sound: Sound, peak = 0.9, fade = 0.02): Sound {
  let most = 1e-9;
  for (const v of sound) most = Math.max(most, Math.abs(v));
  const tail = Math.min(sound.length, Math.round(fade * RATE));
  for (let i = 0; i < sound.length; i++) sound[i] *= (peak / most) * (tail ? Math.min(1, (sound.length - 1 - i) / tail) : 1);
  return sound;
}

/** Folds the end over the beginning, so it can go round for ever. The result is `overlap` seconds shorter. */
export function loop(sound: Sound, overlap: number, peak = 0.9): Sound {
  const n = Math.round(overlap * RATE), length = sound.length - n;
  const out = sound.slice(0, length);
  for (let i = 0; i < n; i++) {
    const k = (i / n) * (Math.PI / 2);
    out[i] = sound[i] * Math.sin(k) + sound[length + i] * Math.cos(k);
  }
  return finish(out, peak, 0);
}
