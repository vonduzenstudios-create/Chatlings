import { DRUMS, drumPitch, RANGE, type Drum, type Instrument } from './instruments';
import { chordAt, closest, parseChords, parseNotes, voicing, type Chord, type ScoreNote } from './theory';
import { STINGERS, type BackingStyle, type BassStyle, type Beat, type StingerId, type Tune } from './tunes';

/** Turns a tune into every note the band will play. No sound is made here, so it can be tested and measured. */

/** Parts that the player can turn up and down while a tune is running. */
export type Layer = 'tune' | 'colour' | 'backing' | 'bass' | 'beat';
export interface Played { /** Seconds from the start. */ at: number; length: number; by: Instrument; pitch: number; /** 0 to 1. */ level: number; layer: Layer; /** -1 is left. */ pan: number }
export interface Performance { id: string; title: string; seconds: number; notes: Played[] }

export interface ArrangeOptions {
  random: () => number;
  /** Times through the whole form. */
  choruses: number;
  /** Semitones to move the tune by. */
  shift?: number;
  /** Bars of backing before the melody comes in. */
  intro?: number;
  /** Play a proper ending. Leave it out when more follows. */
  ending?: boolean;
  /** How many choruses came before this, so that somebody else gets the melody each time. */
  round?: number;
  /** Everybody plays from the start, as at an event. */
  full?: boolean;
}

type Player = Exclude<Instrument, 'drums'>;

/** Moves a line by octaves so that as much of it as possible lies where the instrument sounds good. */
export function fit(pitches: number[], by: Player): number {
  const [low, high] = RANGE[by];
  let best = 0, bestCost = Infinity;
  for (let shift = -36; shift <= 36; shift += 12) {
    const outside = pitches.reduce((sum, p) => sum + Math.max(0, low - p - shift) + Math.max(0, p + shift - high), 0);
    const cost = outside * 10 + Math.abs(shift) * 0.1;
    if (cost < bestCost) [best, bestCost] = [shift, cost];
  }
  return best;
}
/** The rare note that is still out of reach is played an octave away. */
const reach = (p: number, by: Player) => { const [low, high] = RANGE[by]; return p < low ? p + 12 * Math.ceil((low - p) / 12) : p > high ? p - 12 * Math.ceil((p - high) / 12) : p; };

const BACKING_CENTRE: Partial<Record<Player, number>> = { ukulele: 64, harp: 64, banjo: 62, accordion: 64, epiano: 62, strings: 60, choir: 62, pizzicato: 62, koto: 64 };
/** Units that each style plays its chords on: [when, how long, how hard]. */
const STRUMS: Record<Exclude<BackingStyle, 'ripple' | 'pad' | 'chug'>, [number, number, number][]> = {
  offbeat: [[2, 0.7, 1], [6, 0.7, 0.85]],
  waltz: [[2, 1.2, 0.9], [4, 1.2, 0.75]],
  bossa: [[0, 1, 0.9], [3, 1, 1], [6, 1.4, 0.8]],
  jig: [[2, 0.7, 0.8], [3, 0.7, 0.6], [5, 0.7, 0.9]],
  tango: [[0, 0.7, 1], [2, 0.7, 0.7], [4, 0.7, 0.9], [6, 0.7, 0.7]],
  strum: [[0, 1.6, 1], [2, 1, 0.7], [3, 1.4, 0.8], [5, 1, 0.7], [6, 1.6, 0.9]],
  stabs: [[0, 1, 0.8], [3, 1.6, 1]],
};

export function arrange(tune: Tune, o: ArrangeOptions): Performance {
  const { random, choruses, shift = 0, intro = 2 } = o;
  const { bar } = tune;
  const unit = 60 / tune.bpm / tune.beat;
  const night = tune.when === 'night', event = tune.when !== 'day' && !night;
  const notes: Played[] = [];

  /** Units to seconds, with the shuffle in it. */
  const clock = (u: number) => {
    const pair = Math.floor(u / 2) * 2, into = u - pair;
    const late = (tune.beat === 2 ? tune.swing ?? 0 : 0) / 3;
    return (pair + (into <= 1 ? into * (1 + late) : 1 + late + (into - 1) * (1 - late))) * unit;
  };
  const play = (layer: Layer, by: Instrument, at: number, length: number, pitch: number, level: number, pan: number) => {
    // People are never exactly on time, or exactly as loud twice.
    const start = Math.max(0, clock(at) + (random() - 0.5) * 0.014);
    notes.push({ layer, by, at: start, length: Math.max(0.05, clock(at + length) - clock(at)), pitch: pitch + (by === 'drums' ? 0 : shift), level: level * (0.9 + random() * 0.2), pan });
  };

  const sections = Object.fromEntries(Object.entries(tune.sections).map(([name, s]) => [name, { chords: parseChords(s.chords, bar), melody: parseNotes(s.melody, bar), bars: s.chords.split('|').length }]));
  const leads = event ? [...tune.leads] : shuffled(tune.leads, random);
  const others = shuffled(tune.backing.slice(1), random);
  const counters = shuffled(tune.counter, random), answers = shuffled(tune.answers ?? [], random);
  let voiced: Record<string, number[] | null> = {};
  let lastCounter = 0;

  const bass = (chords: Chord[], from: number, bars: number) => {
    const { by, style } = tune.bass;
    const lowest = RANGE[by][0];
    for (let b = 0; b < bars; b++) {
      const beats = bassLine(style, bar).map(([u, length, what, level]) => {
        const c = chordAt(chords, b * bar + u);
        const root = closest(c.root, lowest + 7) < lowest ? closest(c.root, lowest + 7) + 12 : closest(c.root, lowest + 7);
        const next = chordAt(chords, (b * bar + u + 2) % (chords.at(-1)!.at + chords.at(-1)!.length));
        let pitch = root;
        // In the second half of a bar the bass goes to the fifth, unless a new chord has just come in.
        if (what === 'fifth' && c.at < b * bar + u - 0.01) pitch = root + 7 <= RANGE[by][1] - 4 ? (b % 2 ? root + 7 : root - 5 >= lowest ? root - 5 : root + 7) : root - 5;
        if (what === 'third') pitch = root + c.tones[1 % c.tones.length];
        // One step below or above wherever the bass is going next.
        if (what === 'lead-in') pitch = closest(next.root, root + 5) + (random() < 0.5 ? -1 : 1);
        return { u, length, pitch, level };
      });
      for (const n of beats) play('bass', by, from + b * bar + n.u, n.length, n.pitch, 0.55 * n.level, 0);
    }
  };

  const back = (which: Tune['backing'][number], chords: Chord[], from: number, bars: number, loud: number, pan: number) => {
    const { by, style } = which;
    const centre = BACKING_CENTRE[by] ?? 60;
    const shape = (c: Chord) => (voiced[by] = voicing(c, voiced[by] ?? null, centre)).map((p) => reach(p, by));
    if (style === 'pad') {
      for (const c of chords.filter((x) => x.at < bars * bar)) for (const p of shape(c)) play('backing', by, from + c.at, c.length * 1.02, p, 0.14 * loud, pan);
      return;
    }
    for (let b = 0; b < bars; b++) {
      const at = b * bar;
      if (style === 'chug') {
        for (let u = 0; u < bar; u++) {
          const c = chordAt(chords, at + u);
          const low = closest(c.root, 45);
          const accent = u === 0 || u === 3 || u === 6;
          play('backing', by, from + at + u, 0.75, u === 2 || u === 7 ? low + c.tones[1] : u === 5 ? low + 7 : low, (accent ? 0.46 : 0.26) * loud, pan);
          if (accent) play('backing', by, from + at + u, 0.75, low + 12, 0.2 * loud, -pan);
        }
      } else if (style === 'ripple') {
        for (let u = 0; u < bar; u++) {
          const c = chordAt(chords, at + u);
          const s = u === 0 || c.at === at + u ? shape(c) : voiced[by]!.map((p) => reach(p, by));
          const climb = [...s, s[0] + 12];
          const k = [0, 1, 2, 3, 2, 1, 2, 1][(u - Math.max(0, c.at - at)) % 8] % climb.length;
          play('backing', by, from + at + u, 2.5, reach(climb[k], by), (u % (tune.beat === 3 ? 3 : 2) ? 0.2 : 0.28) * loud, pan);
        }
      } else {
        for (const [u, length, level] of STRUMS[style]) {
          if (u >= bar) continue;
          const s = shape(chordAt(chords, at + u));
          const down = u % 2 === 0;
          // Strings are brushed one after another.
          s.forEach((p, k) => play('backing', by, from + at + u + (style === 'strum' || style === 'bossa' ? (down ? k : s.length - k) * 0.05 : 0), length, p, 0.24 * level * loud, pan));
        }
      }
    }
  };

  const drum = (beat: Beat, from: number, bars: number, loud: number) => {
    for (const [name, pattern] of Object.entries(beat) as [Drum, string][])
      for (let b = 0; b < bars; b++)
        for (let u = 0; u < bar; u++) {
          const hit = pattern[u];
          if (hit !== '.') play('beat', 'drums', from + b * bar + u, 1, drumPitch(name), (Number(hit) / 9) * 0.5 * loud, DRUM_PAN[name] ?? 0);
        }
  };

  const melody = (line: ScoreNote[], by: Player, from: number, level: number, pan: number) => {
    const move = fit(line.map((n) => n.pitch + shift), by);
    for (const n of line) play('tune', by, from + n.at, n.length * (n.length > 1 ? 0.94 : 0.86), reach(n.pitch + move, by), level * (n.at % bar === 0 ? 1.06 : n.at % 2 ? 0.92 : 1), pan);
    return move;
  };

  const firstSection = sections[tune.form[0]];
  let at = 0;
  if (intro) {
    bass(firstSection.chords, 0, intro);
    back(tune.backing[0], firstSection.chords, 0, intro, 1, -0.3);
    if (event) drum(tune.beat2 ?? tune.beat1, 0, intro, 1);
    at = intro * bar;
  }

  const order = Array.from({ length: choruses }, () => [...tune.form]).flat();
  order.forEach((name, i) => {
    const s = sections[name];
    const chorus = (o.round ?? 0) + Math.floor(i / tune.form.length), inChorus = i % tune.form.length;
    const last = i === order.length - 1;
    // Every chorus starts small and grows, except at events.
    const quiet = !o.full && inChorus === 0;
    const lead = leads[(chorus * 2 + (name === 'A' ? 0 : 1) + (inChorus > 2 ? 2 : 0)) % leads.length];
    voiced = {};

    if (!(quiet && chorus > 0)) bass(s.chords, at, s.bars);
    back(tune.backing[0], s.chords, at, s.bars, 1, -0.32);
    if (others.length && (!quiet || chorus > 0) && (name !== 'A' || inChorus > 1 || chorus % 2 === 1 || o.full)) back(others[(chorus + (name === 'A' ? 0 : 1)) % others.length], s.chords, at, s.bars, 0.9, 0.34);
    drum(quiet || !tune.beat2 ? tune.beat1 : tune.beat2, at, s.bars, quiet ? 0.8 : 1);
    melody(s.melody, lead, at, 0.86, 0.04);

    const helper = counters[(chorus + inChorus) % counters.length];
    if (!quiet && helper !== lead) {
      if (last || (o.full && inChorus % 2)) {
        // The last time round somebody sings along, a third or so below.
        const below = s.melody.map((n) => ({ ...n, pitch: under(n.pitch, chordAt(s.chords, n.at)) }));
        const move = fit(below.map((n) => n.pitch + shift), helper);
        for (const n of below) play('colour', helper, at + n.at, n.length * 0.9, reach(n.pitch + move, helper), 0.36, 0.28);
      } else {
        const [low, high] = RANGE[helper];
        if (!lastCounter) lastCounter = Math.round((low + high) / 2) - 4;
        for (const c of s.chords) {
          const pitches = c.tones.slice(1).map((t) => reach(closest((c.root + t) % 12, lastCounter), helper));
          lastCounter = pitches.reduce((a, b) => (Math.abs(b - lastCounter) < Math.abs(a - lastCounter) ? b : a));
          play('colour', helper, at + c.at, c.length * 0.96, lastCounter, 0.27, 0.28);
        }
      }
    }
    if (answers.length && !quiet) {
      const by = answers[(chorus + inChorus) % answers.length];
      if (by !== lead && by !== helper) for (const gap of breaths(s.melody, s.bars * bar)) {
        const c = chordAt(s.chords, gap.at + 1);
        const centre = (RANGE[by][0] + RANGE[by][1]) / 2;
        const up = random() < 0.5 ? [1, 2, 0] : [0, 2, 1];
        up.slice(0, Math.min(3, Math.floor(gap.length) - 1)).forEach((t, k) => play('colour', by, at + gap.at + 1 + k, k === 2 ? 1 : 0.8, reach(closest((c.root + c.tones[t % c.tones.length]) % 12, centre + k * 3), by), 0.42, 0.36));
      }
    }
    at += s.bars * bar;
  });

  if (o.ending) {
    const home = sections[order.at(-1)!].chords.at(-1)!;
    const { by } = tune.bass;
    const root = reach(closest(home.root, RANGE[by][0] + 5), by);
    const chord = voicing(home, null, BACKING_CENTRE[tune.backing[0].by] ?? 60);
    if (night) {
      play('bass', by, at, bar, root, 0.5, 0);
      chord.concat(chord[0] + 12).forEach((p, k) => play('backing', tune.backing[0].by, at + k * 0.5, bar, reach(p, tune.backing[0].by), 0.3, -0.3));
      at += bar * 2;
    } else {
      // A pause just long enough to wonder, then one short full stop.
      play('bass', by, at + 2, 0.8, root, 0.75, 0);
      for (const p of chord) play('backing', tune.backing[0].by, at + 2, 0.6, reach(p, tune.backing[0].by), 0.3, -0.3);
      at += bar;
    }
  }
  notes.sort((a, b) => a.at - b.at);
  return { id: tune.id, title: tune.title, seconds: clock(at), notes };
}

const DRUM_PAN: Partial<Record<Drum, number>> = { triangle: 0.4, cabasa: 0.3, maracas: 0.3, ride: 0.25, hat: -0.2, blockHigh: -0.3, blockLow: -0.3, claves: 0.35, bongoHigh: -0.25, bongoLow: -0.15, tambourine: 0.3, congaHigh: -0.25, congaLow: -0.2, cowbell: 0.35, taikoHigh: 0.3, taiko: -0.2 };

type Step = [at: number, length: number, what: 'root' | 'fifth' | 'third' | 'lead-in', level: number];
function bassLine(style: BassStyle, bar: number): Step[] {
  switch (style) {
    case 'two': return [[0, 1.6, 'root', 1], [4, 1.6, 'fifth', 0.9]];
    case 'walk': return [[0, 1.9, 'root', 1], [2, 1.9, 'third', 0.85], [4, 1.9, 'fifth', 0.95], [6, 1.9, 'lead-in', 0.85]];
    case 'waltz': return [[0, 2.4, 'root', 1]];
    case 'bossa': return [[0, 2.6, 'root', 1], [3, 0.8, 'fifth', 0.7], [4, 2.6, 'fifth', 0.95], [7, 0.8, 'root', 0.7]];
    case 'jig': return [[0, 1.6, 'root', 1], [3, 1.4, 'fifth', 0.85]];
    case 'tango': return [[0, 2.4, 'root', 1], [3, 0.8, 'fifth', 0.8], [4, 1.6, 'root', 0.95], [6, 1.6, 'fifth', 0.8]];
    case 'slow': return bar === 6 ? [[0, 5.5, 'root', 0.85]] : [[0, 3.8, 'root', 0.85], [4, 3.6, 'fifth', 0.65]];
    case 'pulse': return [[0, 1.4, 'root', 1], [3, 0.8, 'root', 0.75], [4, 1.4, 'root', 0.9], [6, 1.4, 'fifth', 0.75]];
  }
}

/** The nearest chord note at least a third below. */
function under(pitch: number, c: Chord): number {
  for (let p = pitch - 3; ; p--) if (c.tones.some((t) => (c.root + t) % 12 === p % 12)) return p;
}

/** Rests that are long enough for somebody else to say something. */
function breaths(line: ScoreNote[], end: number): { at: number; length: number }[] {
  return line.map((n, i) => ({ at: n.at + n.length, length: (line[i + 1]?.at ?? end) - n.at - n.length })).filter((g) => g.length >= 3);
}

export function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function arrangeStinger(id: StingerId): Performance {
  const { bpm, parts, drums } = STINGERS[id] as (typeof STINGERS)['winner'];
  const unit = 60 / bpm / 2;
  const notes: Played[] = parts.flatMap(({ by, level = 1, notes: text }, i) =>
    parseNotes(text, null).map((n) => ({ layer: 'tune' as const, by, at: n.at * unit, length: n.length * unit * 0.96, pitch: n.pitch, level: level * 0.75, pan: parts.length < 3 ? 0 : [0, -0.3, 0.3, -0.15, 0.15, 0.4, 0][i % 7] })));
  for (const d of drums ?? []) notes.push({ layer: 'beat', by: 'drums', at: d.at * unit, length: 1, pitch: DRUMS.indexOf(d.hit), level: d.level * 0.75, pan: 0 });
  notes.sort((a, b) => a.at - b.at);
  return { id, title: id, seconds: Math.max(...notes.map((n) => n.at + n.length)), notes };
}
