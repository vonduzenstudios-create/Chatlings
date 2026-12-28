/** Notes and chords from text. Time is counted in units: one unit is an eighth note, and a bar has 8, or 6 in three-time. */

export interface ScoreNote { at: number; length: number; pitch: number }
export interface Chord { name: string; at: number; length: number; root: number; /** Semitones above the root. */ tones: number[] }

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHAPES: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 5: [0, 7],
};

const semitone = (letter: string, sign: string) => LETTERS[letter] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0);

const bars = (text: string) => text.split('|').map((bar) => bar.trim().split(/\s+/));

/** "C5 E5:3 r:2 | …": a note's name and how many units it lasts, 1 if it doesn't say. `r` is a rest. */
export function parseNotes(text: string, bar: number | null): ScoreNote[] {
  const notes: ScoreNote[] = [];
  let at = 0;
  bars(text).forEach((words, i) => {
    const from = at;
    for (const word of words) {
      const m = /^(?:([A-G])([#b]?)(\d)|r)(?::([\d.]+))?$/.exec(word);
      if (!m) throw new Error(`"${word}" is not a note`);
      const length = m[4] ? Number(m[4]) : 1;
      if (m[1]) notes.push({ at, length, pitch: 12 * (Number(m[3]) + 1) + semitone(m[1], m[2]) });
      at += length;
    }
    if (bar !== null && at - from !== bar) throw new Error(`Bar ${i + 1} lasts ${at - from} units instead of ${bar}: ${words.join(' ')}`);
  });
  return notes;
}

/** "Am | Dm7 G7": the chords in a bar share it equally. */
export function parseChords(text: string, bar: number): Chord[] {
  return bars(text).flatMap((words, i) =>
    words.map((name, k) => {
      const m = /^([A-G])([#b]?)(.*)$/.exec(name);
      const tones = m && SHAPES[m[3]];
      if (!m || !tones) throw new Error(`"${name}" is not a chord`);
      const length = bar / words.length;
      return { name, at: i * bar + k * length, length, root: (semitone(m[1], m[2]) + 12) % 12, tones };
    }));
}

export function chordAt(chords: Chord[], at: number): Chord {
  let now = chords[0];
  for (const c of chords) if (c.at <= at + 1e-6) now = c;
  return now;
}

/** The pitch of this note name that is closest to `near`. */
export const closest = (pitchClass: number, near: number) => near + ((((pitchClass - near) % 12) + 18) % 12) - 6;

/** Three or so notes of a chord, moving as little as possible from the last ones. */
export function voicing(chord: Chord, before: number[] | null, centre: number): number[] {
  // The bass has the root, so a chord of four can do without it.
  const tones = chord.tones.length > 3 ? chord.tones.slice(1) : chord.tones;
  let best: number[] = [], bestCost = Infinity;
  for (let turn = 0; turn < tones.length; turn++) {
    const lowest = closest((chord.root + tones[turn]) % 12, centre - 4);
    const notes = [lowest];
    for (let k = 1; k < tones.length; k++) {
      const next = (chord.root + tones[(turn + k) % tones.length]) % 12;
      notes.push(notes[k - 1] + ((((next - notes[k - 1]) % 12) + 12) % 12));
    }
    const middle = notes.reduce((a, b) => a + b) / notes.length;
    const cost = Math.abs(middle - centre) * 0.6 + (before ? notes.reduce((sum, n) => sum + Math.min(...before.map((b) => Math.abs(b - n))), 0) : 0);
    if (cost < bestCost) [best, bestCost] = [notes, cost];
  }
  return best;
}
