import { add, decay, filter, finish, loop, mix, noise, RATE, shape, silence, type Rng, type Sound } from './dsp';

/** The language of the town: nobody has ever understood a word of it. */

export interface Voice { /** Hertz. */ pitch: number; /** 1 is an ordinary head; smaller heads sound brighter. */ size: number }
export type Mood = 'calm' | 'cross' | 'happy';

/** The first three resonances of the mouth for each vowel. */
const VOWELS = [[730, 1090, 2440], [530, 1840, 2480], [390, 1990, 2550], [570, 840, 2410], [440, 1020, 2240], [300, 870, 2240], [640, 1190, 2390]];
/** Every other one is upside down, or they would cancel each other out. */
const LOUD = [1, -0.9, 0.7];

/** Everybody keeps the same voice for life. */
export function voiceOf(id: number): Voice {
  const a = ((id * 0.618034) % 1), b = ((id * 0.754878) % 1);
  return { pitch: 96 * 2 ** (a * 1.35), size: 1.08 - a * 0.28 + (b - 0.5) * 0.12 };
}

interface Syllable { at: number; length: number; from: number[]; to: number[]; pitch: number; start: 'stop' | 'hum' | 'hiss' | 'open'; level: number }

function speak(seconds: number, syllables: Syllable[], v: Voice, r: Rng): Sound {
  const out = silence(seconds);
  const y1 = [0, 0, 0], y2 = [0, 0, 0], a1 = [0, 0, 0], a2 = [0, 0, 0], g = [0, 0, 0];
  let phase = 0, tilt = 0, pitch = v.pitch, k = 0;
  const wobble = 4.6 + r();
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    while (k < syllables.length - 1 && t >= syllables[k + 1].at) k++;
    const s = syllables[k], into = (t - s.at) / s.length;
    if (i % 48 === 0) {
      for (let f = 0; f < 3; f++) {
        const hz = mix(s.from[f], s.to[f], into) / v.size * (s.start === 'hum' && into < 0.25 && f ? 0.7 : 1);
        const w = Math.exp((-Math.PI * (70 + f * 45)) / RATE);
        a1[f] = 2 * w * Math.cos((2 * Math.PI * hz) / RATE);
        a2[f] = -w * w;
        g[f] = (1 - w) * LOUD[f];
      }
    }
    pitch += (s.pitch * (1 + 0.012 * Math.sin(t * wobble * 6.28)) - pitch) * 0.0012;
    phase += pitch / RATE;
    if (phase >= 1) phase -= 1;
    // Breath through the vocal cords: they open slowly and snap shut, and the snap is what rings in the mouth.
    const breath = phase < 0.4 ? Math.sin((phase / 0.4) * Math.PI) * 0.35 : phase < 0.56 ? -Math.sin(((phase - 0.4) / 0.16) * Math.PI) : 0;
    tilt += (breath + (r() - 0.5) * 0.05 - tilt) * 0.75;
    let level = 0, hiss = 0;
    if (into >= 0 && into < 1) {
      const open = s.start === 'stop' ? 0.09 : s.start === 'hiss' ? 0.2 : 0.05;
      level = s.level * Math.min(1, Math.max(0, (into - (s.start === 'stop' ? 0.1 : 0)) / open)) * Math.min(1, (1 - into) / 0.3);
      if (s.start === 'hiss' && into < 0.24) hiss = 0.05 * Math.sin((into / 0.24) * Math.PI);
      if (s.start === 'stop' && into > 0.08 && into < 0.14) hiss = 0.09;
    }
    const x = tilt * level + (r() - 0.5) * hiss * s.level;
    let sum = 0;
    for (let f = 0; f < 3; f++) {
      const y = g[f] * x + a1[f] * y1[f] + a2[f] * y2[f];
      y2[f] = y1[f];
      y1[f] = y;
      sum += y;
    }
    out[i] = sum + (r() - 0.5) * hiss * s.level * 0.3;
  }
  // A mouth can't push the air one way for long.
  return filter(out, 'high', 85);
}

const pickOne = <T>(list: readonly T[], r: Rng) => list[Math.floor(r() * list.length)];

/** A sentence of mumbling. */
export function babble(v: Voice, mood: Mood, r: Rng, words = 4 + Math.floor(r() * 5)): Sound {
  const syllables: Syllable[] = [];
  let at = 0.02;
  const pace = mood === 'cross' ? 0.125 : mood === 'happy' ? 0.15 : 0.165;
  for (let i = 0; i < words; i++) {
    const along = i / Math.max(1, words - 1);
    const length = pace * (0.75 + r() * 0.7) * (i === words - 1 ? 1.5 : 1);
    // Calm people hardly move their pitch. That is what makes it funny.
    const tune = mood === 'calm' ? 1.03 - along * 0.13 + (r() - 0.5) * 0.09 : mood === 'cross' ? 1.3 + (r() - 0.35) * 0.45 : 1.15 + Math.sin(along * 3) * 0.2 + (r() - 0.5) * 0.25;
    syllables.push({ at, length, from: pickOne(VOWELS, r), to: pickOne(VOWELS, r), pitch: v.pitch * tune, start: pickOne(['stop', 'hum', 'hiss', 'open', 'stop'] as const, r), level: 0.8 + r() * 0.4 });
    at += length + (r() < 0.2 ? 0.06 + r() * 0.08 : 0.012);
  }
  return finish(speak(at + 0.05, syllables, v, r), 0.8);
}

/** One syllable: the sound of effort, a blow, or falling over. */
export function grunt(v: Voice, kind: 'effort' | 'ouch' | 'down' | 'hey', r: Rng): Sound {
  const [ah, , , oh, , oo] = VOWELS;
  const one = (length: number, from: number[], to: number[], up: number, start: Syllable['start']): Syllable => ({ at: 0.005, length, from, to, pitch: v.pitch * up, start, level: 1 });
  const s = kind === 'effort' ? one(0.16, ah, ah, 1.5, 'hiss') : kind === 'ouch' ? one(0.22, ah, oo, 1.7, 'open') : kind === 'down' ? one(0.6, oh, oo, 1.25, 'open') : one(0.3, VOWELS[1], ah, 1.6, 'hiss');
  const out = speak(s.length + 0.06, [s, { ...s, at: s.length * 0.55, length: s.length * 0.45, pitch: s.pitch * (kind === 'down' ? 0.55 : 0.75), start: 'open', from: s.to }], v, r);
  return finish(out, 0.8);
}

/** One number, said by somebody with their face against a wall. */
export function number(v: Voice, r: Rng): Sound {
  const pitch = v.pitch * (1.35 + r() * 0.12);
  return finish(speak(0.36, [{ at: 0.01, length: 0.3, from: pickOne(VOWELS, r), to: pickOne(VOWELS, r), pitch, start: pickOne(['stop', 'hum', 'hiss'] as const, r), level: 1 }], v, r), 0.8);
}

/** Two hitches, a pause for hope, and then all of it. The sneeze itself comes at 0.98 seconds, as in the animation. */
export function sneeze(v: Voice, r: Rng): Sound {
  const [ah, , , , , oo] = VOWELS;
  const voice = speak(1.5, [
    { at: 0.06, length: 0.2, from: ah, to: ah, pitch: v.pitch * 1.25, start: 'open', level: 0.4 },
    { at: 0.42, length: 0.3, from: ah, to: ah, pitch: v.pitch * 1.6, start: 'open', level: 0.55 },
    { at: 0.98, length: 0.34, from: ah, to: oo, pitch: v.pitch * 1.9, start: 'hiss', level: 1.1 },
  ], v, r);
  return finish(add(voice, filter(shape(noise(0.3, r), (t) => decay(t, 0.05, 0.004)), 'high', 2300), 0.96, 0.7), 0.85);
}

/** Advice for somebody who is in a fight. */
export function shout(v: Voice, r: Rng): Sound {
  const high = 1.9 + r() * 0.4, first = 0.13 + r() * 0.05, second = 0.24 + r() * 0.12;
  return finish(speak(first + second + 0.08, [
    { at: 0.01, length: first, from: pickOne(VOWELS, r), to: pickOne(VOWELS, r), pitch: v.pitch * high * 0.88, start: 'stop', level: 0.8 },
    { at: 0.02 + first, length: second, from: pickOne([VOWELS[0], VOWELS[3], VOWELS[4]], r), to: VOWELS[0], pitch: v.pitch * high, start: 'stop', level: 1 },
  ], v, r), 0.8);
}

/** The one word that everybody in the woods has to know. */
export function timber(v: Voice, r: Rng): Sound {
  const [ah, eh, , , er, , uh] = VOWELS;
  return finish(speak(1.35, [
    { at: 0.01, length: 0.42, from: ah, to: eh, pitch: v.pitch * 2.1, start: 'stop', level: 1 },
    { at: 0.44, length: 0.88, from: uh, to: er, pitch: v.pitch * 1.65, start: 'hum', level: 0.95 },
  ], v, r), 0.8);
}

/** A howl, and then what is left of the breath in three pieces. */
export function sob(v: Voice, r: Rng): Sound {
  const howl = 0.75 + r() * 0.25;
  return finish(speak(howl + 0.85, [
    { at: 0.01, length: howl * 0.4, from: VOWELS[5], to: VOWELS[0], pitch: v.pitch * 1.9, start: 'open', level: 0.9 },
    { at: howl * 0.32, length: howl * 0.68, from: VOWELS[0], to: VOWELS[5], pitch: v.pitch * 1.45, start: 'open', level: 1 },
    ...[0, 1, 2].map((i): Syllable => ({ at: howl + 0.06 + i * 0.22, length: 0.15, from: VOWELS[6], to: VOWELS[5], pitch: v.pitch * (1.5 - i * 0.12), start: 'hiss', level: 0.6 - i * 0.1 })),
  ], v, r), 0.8);
}

/** Everybody says "ooh" at once, and means it. */
export function gasping(people: number, r: Rng): Sound {
  const out = silence(1.7);
  for (let i = 0; i < people; i++) {
    const v = voiceOf(Math.floor(r() * 900)), length = 0.9 + r() * 0.5;
    const s = speak(length, [
      { at: 0, length: length * 0.4, from: VOWELS[3], to: VOWELS[5], pitch: v.pitch * 1.75, start: 'open', level: 1 },
      { at: length * 0.25, length: length * 0.75, from: VOWELS[5], to: VOWELS[5], pitch: v.pitch * 1.15, start: 'open', level: 0.9 },
    ], v, r);
    add(out, finish(s, 0.4 + r() * 0.5), r() * 0.14);
  }
  return filter(out, 'low', 3800);
}

/** Two syllables from everybody on one end of a rope. The second, half as long again, is where they pull. */
export function heaving(people: number, r: Rng): Sound {
  const [, eh, ee, , er] = VOWELS, out = silence(0.95), high = 1.18 + r() * 0.1;
  for (let i = 0; i < people; i++) {
    const v = voiceOf(Math.floor(r() * 900)), late = r() * 0.05;
    const s = speak(0.85, [
      { at: 0.01, length: 0.17, from: er, to: ee, pitch: v.pitch * high, start: 'hiss', level: 0.6 },
      { at: 0.2, length: 0.5 + r() * 0.12, from: ee, to: eh, pitch: v.pitch * high * 1.3, start: 'open', level: 1 },
    ], v, r);
    add(out, finish(s, 0.4 + r() * 0.5), late);
  }
  return finish(filter(out, 'low', 3600), 0.85);
}

/** People who have just gone over an edge together. It is mostly fun. */
export function screaming(seconds: number, people: number, r: Rng): Sound {
  const out = silence(seconds);
  for (let i = 0; i < people; i++) {
    const v = voiceOf(Math.floor(r() * 900)), at = r() ** 1.4 * seconds * 0.22, length = Math.min(seconds - at - 0.05, seconds * (0.45 + r() * 0.4)), up = 2.5 + r() * 0.9, vowel = pickOne([VOWELS[0], VOWELS[1], VOWELS[2]], r);
    const s = speak(length, [
      { at: 0, length: length * 0.4, from: VOWELS[6], to: vowel, pitch: v.pitch * up * 0.75, start: 'open', level: 0.9 },
      { at: length * 0.22, length: length * 0.78, from: vowel, to: VOWELS[0], pitch: v.pitch * up, start: 'open', level: 1 },
    ], v, r);
    add(out, finish(s, 0.35 + r() * 0.5), at);
  }
  return out;
}

/** A crowd that is pleased: `people` voices going up and coming down again, and clapping. */
export function cheering(seconds: number, people: number, r: Rng): Sound {
  const out = silence(seconds);
  for (let i = 0; i < people; i++) {
    const v = voiceOf(Math.floor(r() * 900)), at = r() ** 1.6 * seconds * 0.35, length = Math.min(seconds - at - 0.05, 0.6 + r() * seconds * 0.55);
    const up = 1.7 + r() * 0.8, vowel = pickOne([VOWELS[0], VOWELS[1], VOWELS[3], VOWELS[5]], r);
    const s = speak(length, [
      { at: 0, length: length * 0.45, from: VOWELS[2], to: vowel, pitch: v.pitch * up * 0.8, start: 'open', level: 1 },
      { at: length * 0.3, length: length * 0.7, from: vowel, to: VOWELS[0], pitch: v.pitch * up, start: 'open', level: 1 },
    ], v, r);
    add(out, finish(s, 0.4 + r() * 0.5), at);
  }
  const claps = silence(seconds);
  for (let i = 0; i < people * seconds * 2.2; i++) {
    const at = r() * (seconds - 0.1), hz = 900 + r() * 1500;
    let ring = 0;
    const from = Math.round(at * RATE);
    for (let k = 0; k < 900; k++) {
      ring += ((r() - 0.5) * Math.exp(-k / 130) - ring) * Math.min(0.9, (hz / RATE) * 6);
      claps[from + k] += ring * Math.min(1, at / 0.4) * Math.min(1, (seconds - at) / (seconds * 0.5));
    }
  }
  const most = out.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  add(out, finish(filter(claps, 'high', 700), most * 0.75));
  return finish(filter(out, 'low', 6500), 0.9, 0.5);
}

/** A ring of people with opinions about a fight. Goes round for ever. */
export function rowdy(seconds: number, people: number, r: Rng): Sound {
  const out = silence(seconds + 1);
  for (let i = 0; i < people; i++) {
    const v = voiceOf(Math.floor(r() * 900)), distance = 0.3 + r() * 0.7;
    for (let at = r(); at < seconds; at += 0.7 + r() * 1.5) add(out, r() < 0.6 ? shout(v, r) : babble(v, 'cross', r, 4), at, distance * 0.3);
  }
  return loop(filter(out, 'low', 2400), 1, 0.7);
}

/** Many conversations at once, none of them close by. Goes round for ever. */
export function murmur(seconds: number, people: number, r: Rng): Sound {
  const out = silence(seconds + 1);
  for (let i = 0; i < people; i++) {
    const v = voiceOf(Math.floor(r() * 900)), distance = 0.25 + r() * 0.75;
    for (let at = r() * 1.5; at < seconds; at += 1.2 + r() * 3.4) add(out, babble(v, r() < 0.15 ? 'happy' : 'calm', r), at, distance * 0.3);
  }
  return loop(filter(out, 'low', 1500), 1, 0.7);
}

