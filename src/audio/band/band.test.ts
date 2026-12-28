import { describe, expect, it, vi } from 'vitest';
import { Playing, type Orchestra } from './player';
import { makeRng } from '../../engine/sim/rng';
import { arrange, arrangeStinger } from './arrange';
import { DRUMS, RANGE, RECORDINGS } from './instruments';
import { chordAt, parseChords, parseNotes } from './theory';
import { STINGERS, TUNES, type StingerId } from './tunes';

describe('the recordings', () => {
  it('hold every drum under the name the tunes use', () => expect(RECORDINGS.drums.names).toEqual([...DRUMS]));
  it('reach as far as the instruments are asked to play', () => {
    for (const [name, [low, high]] of Object.entries(RANGE)) {
      const { notes } = RECORDINGS[name as keyof typeof RANGE];
      expect(low, name).toBeGreaterThanOrEqual(notes[0] - 3);
      expect(high, name).toBeLessThanOrEqual(notes.at(-1)! + 3);
    }
  });
});

describe.each(TUNES)('$title', (tune) => {
  it('has as many bars of melody as of chords, and all of them add up', () => {
    for (const s of Object.values(tune.sections)) {
      expect(s.melody.split('|').length).toBe(s.chords.split('|').length);
      parseNotes(s.melody, tune.bar);
    }
    for (const beat of [tune.beat1, tune.beat2 ?? {}]) for (const pattern of Object.values(beat)) expect(pattern).toHaveLength(tune.bar);
  });

  it('puts notes that belong to the chord where the ear expects them', () => {
    for (const s of Object.values(tune.sections)) {
      const chords = parseChords(s.chords, tune.bar);
      for (const n of parseNotes(s.melody, tune.bar)) {
        // Passing notes may be anything. Long notes on a strong beat have to fit.
        if (n.length < 2 || n.at % (tune.bar === 6 ? 6 : 4)) continue;
        const c = chordAt(chords, n.at);
        const above = (n.pitch - c.root + 120) % 12;
        const major = c.tones.includes(4), minor = c.tones.includes(3);
        // Close enough: the ninth, the sixth, the chord's own seventh, and on minor chords the fourth.
        const fits = c.tones.includes(above) || above === 2 || above === 9 || above === (minor ? 10 : 11) || (minor && above === 5) || (!major && !minor);
        expect(fits, `${n.pitch} at ${n.at} over ${c.name}`).toBe(true);
      }
    }
  });

  it('stays inside every instrument, in any key and mood', () => {
    for (let seed = 1; seed < 12; seed++) {
      const shift = (seed % 5) - 2;
      const p = arrange(tune, { random: makeRng(seed), choruses: 2, shift, ending: true });
      expect(p.seconds).toBeGreaterThan(40);
      for (const n of p.notes) {
        expect(n.at).toBeGreaterThanOrEqual(0);
        if (n.by === 'drums') continue;
        const [low, high] = RANGE[n.by];
        expect(n.pitch, n.by).toBeGreaterThanOrEqual(low - 4);
        expect(n.pitch, n.by).toBeLessThanOrEqual(high + 4);
      }
    }
  });
});

it('can play every short piece', () => {
  for (const id of Object.keys(STINGERS) as StingerId[]) expect(arrangeStinger(id).notes.length, id).toBeGreaterThan(1);
});

it('hurries without dropping or repeating a note', () => {
  const ctx = { currentTime: 0 } as { currentTime: number };
  const node = () => ({ gain: { setValueAtTime: () => {} }, connect: (to: unknown) => to, disconnect: () => {} });
  vi.stubGlobal('GainNode', class { constructor() { return node(); } });
  vi.stubGlobal('StereoPannerNode', class { constructor() { return node(); } });
  const struck: number[] = [];
  const orchestra = { room: { ctx, out: node(), echo: node() }, strike: (_: unknown, when: number) => struck.push(when) };
  const notes = Array.from({ length: 40 }, (_, i) => ({ at: i * 0.25, length: 0.2, by: 'piano' as const, pitch: 60, level: 1, layer: 'tune' as const, pan: 0 }));
  const playing = new Playing(orchestra as unknown as Orchestra, { id: '', title: '', seconds: 10, notes }, 0);
  for (; ctx.currentTime < 12; ctx.currentTime += 0.1) {
    if (Math.abs(ctx.currentTime - 5) < 0.01) playing.setPace(1.25);
    playing.update();
  }
  vi.unstubAllGlobals();
  expect(struck).toHaveLength(40);
  const gaps = struck.slice(1).map((t, i) => t - struck[i]);
  expect(Math.min(...gaps)).toBeCloseTo(0.2, 1);
  expect(gaps[2]).toBeCloseTo(0.25);
  expect(gaps.at(-1)).toBeCloseTo(0.2);
  expect(playing.endsAt).toBeLessThan(9.5);
});
