import type { Drum, Instrument } from './instruments';

/**
 * The town's music, written for this game. A tune is chords and a melody; arrange.ts decides afresh
 * for every performance who plays what, so a tune that comes round again doesn't sound the same.
 */

type Player = Exclude<Instrument, 'drums'>;
export type BassStyle = 'two' | 'walk' | 'waltz' | 'bossa' | 'jig' | 'tango' | 'slow' | 'pulse';
export type BackingStyle = 'offbeat' | 'waltz' | 'bossa' | 'jig' | 'tango' | 'strum' | 'stabs' | 'ripple' | 'pad' | 'chug';
/** One character per unit: a dot is silence, 1 to 9 is how hard to hit. */
export type Beat = Partial<Record<Drum, string>>;

export interface Section { chords: string; melody: string }
export interface Tune {
  id: string;
  title: string;
  when: 'day' | 'night' | 'derby' | 'dojo' | 'market' | 'arena' | 'brawl' | 'gold-rush' | 'timber' | 'hide' | 'beast' | 'cheese' | 'ice' | 'chairs' | 'sea' | 'statues' | 'pull' | 'skate' | 'cookoff';
  /** Beats per minute, and how many units make a beat. */
  bpm: number;
  beat: 2 | 3;
  /** Units in a bar. */
  bar: 6 | 8;
  /** How late the second of each pair of units comes, from 0 for even to 1 for a full shuffle. */
  swing?: number;
  sections: Record<string, Section>;
  form: string;
  leads: Player[];
  bass: { by: Player; style: BassStyle };
  /** The first one always plays. The others take turns. */
  backing: { by: Player; style: BackingStyle }[];
  /** Plays long notes under the melody. */
  counter: Player[];
  /** Answers when the melody takes a breath. */
  answers?: Player[];
  beat1: Beat;
  /** A fuller beat for later on. */
  beat2?: Beat;
}

export const TUNES: Tune[] = [
  {
    id: 'errand', title: 'Small Errand', when: 'day', bpm: 104, beat: 2, bar: 8, swing: 0.5, form: 'AABA',
    sections: {
      A: {
        chords: 'C | C | Dm7 | G7 | C | A7 | Dm7 G7 | C',
        melody: 'r E5 G5 E5 r C5:3 | r D5 E5 D5 r A4:3 | r F5 A5 F5 r D5 E5 F5 | G5:2 F5 D5 B4:2 r:2 | r E5 G5 E5 r C5:3 | r C#5 E5 G5 r E5:3 | F5:2 D5 F5 B4:2 D5:2 | C5:3 r:5',
      },
      B: {
        chords: 'F | Fm | C | A7 | D7 | D7 | G7 | G7',
        melody: 'A5:3 G5 F5:2 C5:2 | Ab5:3 G5 F5:2 C5:2 | G5:3 E5 C5:2 E5:2 | C#5:4 r:4 | D5 F#5 A5 F#5 r C5:3 | D5 F#5 A5 C6 r A5:3 | B5:2 A5 G5 F5:2 D5:2 | G4:2 r:6',
      },
    },
    leads: ['clarinet', 'marimba', 'flute', 'pizzicato'], bass: { by: 'bass', style: 'two' },
    backing: [{ by: 'ukulele', style: 'offbeat' }, { by: 'pizzicato', style: 'offbeat' }], counter: ['bassoon', 'strings'], answers: ['bassoon', 'pizzicato'],
    beat1: { blockLow: '....4...', triangle: '3.......' }, beat2: { kick: '5...4...', brush: '..5...5.', blockHigh: '...3...4' },
  },
  {
    id: 'weather', title: 'Mild Weather', when: 'day', bpm: 118, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: {
        chords: 'Gmaj7 | Em7 | Am7 | D7 | Bm7 | Em7 | Am7 D7 | Gmaj7',
        melody: 'D5:3 B4:3 A4:2 | G4:6 r:2 | C5:3 B4:3 A4:2 | F#4:6 r:2 | D5:3 F#5:3 E5:2 | D5:3 B4:5 | C5:2 E5:2 D5:2 C5:2 | B4:4 r:4',
      },
      B: {
        chords: 'Cmaj7 | Cm6 | Bm7 | E7 | Am7 | A7 | D7 | D7',
        melody: 'E5:3 G5:3 B5:2 | A5:3 G5:3 Eb5:2 | D5:3 F#5:3 A5:2 | G#5:6 r:2 | G5:3 E5:3 C5:2 | C#5:3 E5:3 G5:2 | F#5:3 E5:3 D5:2 | C5:4 A4:4',
      },
    },
    leads: ['flute', 'vibraphone', 'clarinet', 'epiano'], bass: { by: 'bass', style: 'bossa' },
    backing: [{ by: 'guitar', style: 'bossa' }, { by: 'strings', style: 'pad' }], counter: ['strings', 'clarinet'], answers: ['vibraphone', 'guitar'],
    beat1: { cabasa: '43434343' }, beat2: { cabasa: '53435343', sidestick: '4..4..4.', kick: '4..34..3' },
  },
  {
    id: 'bus', title: 'The Bus Is Late Again', when: 'day', bpm: 92, beat: 2, bar: 8, swing: 0.3, form: 'AABA',
    sections: {
      A: {
        chords: 'F | F | C7 | F | F | Bb | C7 | F',
        melody: 'F3 A3 C4 A3 F3:2 r:2 | F3 A3 C4 D4 C4:2 r:2 | Bb3 G3 E3 G3 C4:2 Bb3:2 | A3:2 F3:2 r:4 | F3 A3 C4 A3 F3:2 r:2 | Bb3 D4 F4 D4 Bb3:2 r:2 | C4 Bb3 A3 G3 E3:2 G3:2 | F3:2 r:6',
      },
      B: {
        chords: 'Dm | A7 | Dm | A7 | Bb | F | G7 | C7',
        melody: 'D4:3 E4 F4:2 D4:2 | C#4:3 D4 E4:2 r:2 | D4:3 E4 F4:2 A4:2 | G4:2 E4:2 C#4:2 r:2 | D4:2 F4:2 Bb3:4 | C4:2 A3:2 F3:4 | B3:2 D4:2 G3:2 F3:2 | E3:2 G3:2 C4:4',
      },
    },
    leads: ['bassoon', 'clarinet', 'mutedTrumpet', 'pizzicato'], bass: { by: 'tuba', style: 'two' },
    backing: [{ by: 'pizzicato', style: 'offbeat' }, { by: 'accordion', style: 'offbeat' }], counter: ['clarinet', 'strings'], answers: ['pizzicato', 'glockenspiel', 'clarinet'],
    beat1: { triangle: '..3...3.' }, beat2: { kick: '5...5...', brush: '..5...5.', triangle: '......3.' },
  },
  {
    id: 'bench', title: 'Bench With a View', when: 'day', bpm: 108, beat: 2, bar: 6, form: 'AABA',
    sections: {
      A: { chords: 'D | D | G | A7 | D | Bm | Em7 A7 | D', melody: 'F#5:4 E5:2 | D5:4 A4:2 | B4:2 D5:2 G5:2 | E5:6 | F#5:4 G5:2 | A5:4 F#5:2 | E5:2 G5:2 C#5:2 | D5:4 r:2' },
      B: { chords: 'G | D | Em7 | A7 | G | Gm | D | A7', melody: 'B5:4 A5:2 | A5:2 F#5:4 | G5:4 F#5:2 | E5:6 | D5:2 G5:2 B5:2 | Bb5:4 G5:2 | F#5:4 D5:2 | C#5:4 r:2' },
    },
    leads: ['accordion', 'flute', 'fiddle', 'clarinet'], bass: { by: 'bass', style: 'waltz' },
    backing: [{ by: 'guitar', style: 'waltz' }, { by: 'harp', style: 'ripple' }, { by: 'strings', style: 'pad' }], counter: ['strings', 'clarinet'],
    beat1: {}, beat2: { brush: '..4.4.', pedal: '..3.3.' },
  },
  {
    id: 'turnips', title: 'Paid in Turnips', when: 'day', bpm: 100, beat: 2, bar: 8, swing: 0.2, form: 'AABA',
    sections: {
      A: {
        chords: 'Am | Am | E7 | Am | Dm | Am | B7 E7 | Am',
        melody: 'A4 r C5 r E5 r C5:2 | D#5 E5 r:2 C5:2 A4:2 | G#4 r B4 r E5:2 D5:2 | C5:2 A4:2 r:4 | F5 r D5 r A4:2 D5:2 | E5 r C5 r A4:2 C5:2 | B4:2 D#5:2 E5:2 G#4:2 | A4:2 r:6',
      },
      B: {
        chords: 'F | C | G | Am | F | C | E7 | E7',
        melody: 'A5:3 G5 F5:2 C5:2 | G5:3 F5 E5:2 C5:2 | D5:3 E5 D5:2 B4:2 | C5:4 A4:4 | A5:3 G5 F5:2 A5:2 | G5:3 E5 C5:2 E5:2 | B4:2 E5:2 G#5:2 E5:2 | D5:2 B4:2 r:4',
      },
    },
    leads: ['marimba', 'clarinet', 'pizzicato', 'bassoon'], bass: { by: 'bass', style: 'two' },
    backing: [{ by: 'pizzicato', style: 'offbeat' }, { by: 'banjo', style: 'ripple' }], counter: ['bassoon', 'clarinet'], answers: ['clarinet', 'xylophone'],
    beat1: { claves: '..3...3.' }, beat2: { maracas: '43434343', bongoHigh: '...4..4.', bongoLow: '4.......' },
  },
  {
    id: 'afternoon', title: 'A Reasonable Afternoon', when: 'day', bpm: 112, beat: 2, bar: 8, swing: 0.9, form: 'AABA',
    sections: {
      A: {
        chords: 'Bbmaj7 G7 | Cm7 F7 | Bbmaj7 | Bb7 | Eb6 | Ebm6 | Cm7 F7 | Bb6',
        melody: 'r D5 F5:2 r B4:3 | r C5 Eb5:2 A4:4 | r F4 Bb4 D5 C5 Bb4:3 | Ab4:4 r D5 F5 Ab5 | G5:3 Eb5 C5:2 Bb4:2 | Gb5:3 Eb5 C5:2 Bb4:2 | G4:2 C5:2 Eb5 C5 A4:2 | Bb4:4 r:4',
      },
      B: {
        chords: 'D7 | D7 | G7 | G7 | C7 | C7 | F7 | F7',
        melody: 'F#5:3 A5 r:4 | C5 D5 F#5 D5 A4:4 | F5:3 G5 r:4 | B4 D5 F5 D5 B4:4 | E5:3 G5 r:4 | Bb4 C5 E5 C5 G4:4 | A4:2 C5:2 Eb5:2 F5:2 | A5:4 r:4',
      },
    },
    leads: ['vibraphone', 'mutedTrumpet', 'piano', 'clarinet'], bass: { by: 'bass', style: 'walk' },
    backing: [{ by: 'guitar', style: 'stabs' }, { by: 'piano', style: 'stabs' }], counter: ['trombone', 'clarinet'], answers: ['piano', 'mutedTrumpet'],
    beat1: { pedal: '..4...4.', brush: '3.4.3.4.' }, beat2: { ride: '5.435.43', pedal: '..4...4.', kick: '3...3...' },
  },
  {
    id: 'tide', title: 'Low Tide', when: 'day', bpm: 88, beat: 2, bar: 8, swing: 0.35, form: 'AABA',
    sections: {
      A: {
        chords: 'Eb | Ab | Eb | Bb7 | Eb | Ab | Bb7 | Eb',
        melody: 'G4 Bb4 Eb5:2 r:2 D5 C5 | C5:3 Bb4 Ab4:4 | G4 Bb4 Eb5:2 r:2 F5 G5 | F5:4 r:4 | G5:2 F5 Eb5 r Bb4:3 | Ab4 C5 Eb5:2 C5:4 | D5:2 F5 D5 Bb4:2 Ab4:2 | G4:4 r:4',
      },
      B: {
        chords: 'Cm | Gm | Ab | Eb | Cm | Gm | F7 | Bb7',
        melody: 'Eb5:3 D5 C5:4 | Bb4:3 C5 D5:4 | C5:2 Ab4:2 C5:2 Eb5:2 | G5:4 r:4 | Eb5:3 F5 G5:2 Eb5:2 | D5:3 C5 Bb4:4 | A4:2 C5:2 Eb5:2 F5:2 | D5:4 r:4',
      },
    },
    leads: ['recorder', 'marimba', 'flute', 'vibraphone'], bass: { by: 'bass', style: 'two' },
    backing: [{ by: 'ukulele', style: 'strum' }, { by: 'strings', style: 'pad' }], counter: ['strings', 'clarinet'], answers: ['marimba', 'ukulele'],
    beat1: { cabasa: '3.4.3.4.' }, beat2: { cabasa: '34433443', congaLow: '4.....4.', congaHigh: '...4...4' },
  },
  {
    id: 'complaint', title: 'Filing a Complaint', when: 'day', bpm: 110, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: {
        chords: 'Em | Em | B7 | B7 | B7 | B7 | Em | Em',
        melody: 'B4:3 C5 B4:2 G4:2 | E4:4 r:2 F#4 G4 | A4:3 B4 A4:2 F#4:2 | D#4:4 r:4 | F#4:3 G4 F#4:2 D#4:2 | B4:3 C5 B4:2 A4:2 | G4:2 B4:2 E5:2 r:2 | E5 r D#5 r E5 r:3',
      },
      B: {
        chords: 'Am | D7 | G | C | Am | F#7 | B7 | B7',
        melody: 'C5:3 D5 C5:2 E5:2 | D5:3 C5 A4:2 F#4:2 | B4:3 C5 B4:2 D5:2 | C5:4 G4:4 | A4:2 C5:2 E5:2 A5:2 | F#5:3 E5 C#5:2 A#4:2 | B4:2 D#5:2 F#5:2 A5:2 | B5:2 r:6',
      },
    },
    leads: ['fiddle', 'accordion', 'clarinet', 'pizzicato'], bass: { by: 'bass', style: 'tango' },
    backing: [{ by: 'pizzicato', style: 'tango' }, { by: 'piano', style: 'tango' }], counter: ['bassoon', 'strings'], answers: ['pizzicato', 'bassoon'],
    beat1: {}, beat2: { sidestick: '4..44.4.', brush: '3...3...' },
  },
  {
    id: 'round', title: 'The Long Way Round', when: 'day', bpm: 84, beat: 3, bar: 6, form: 'AABB',
    sections: {
      A: { chords: 'G | C | G | D | Em | C | D7 | G', melody: 'G4:2 B4 D5:3 | E5:2 D5 C5:3 | B4:2 D5 G5:2 F#5 | D5:6 | E5:2 F#5 G5:3 | E5:2 D5 C5:2 E5 | D5:2 A4 C5:2 B4 | G4:4 r:2' },
      B: { chords: 'C | G | Am | D | C | Bm | Am D7 | G', melody: 'E5:3 G5:3 | D5:3 B4:3 | C5:2 B4 A4:2 C5 | D5:4 r:2 | G5:2 E5 C5:2 E5 | F#5:2 D5 B4:3 | C5:2 E5 D5:2 C5 | B4:4 r:2' },
    },
    leads: ['recorder', 'fiddle', 'accordion', 'guitar'], bass: { by: 'bass', style: 'jig' },
    backing: [{ by: 'guitar', style: 'ripple' }, { by: 'strings', style: 'pad' }], counter: ['clarinet', 'strings'],
    beat1: { tambourine: '...3..' }, beat2: { kick: '4.....', brush: '...4..', tambourine: '..23.2' },
  },
  {
    id: 'pride', title: 'Municipal Pride', when: 'day', bpm: 104, beat: 2, bar: 8, form: 'ABAB',
    sections: {
      A: {
        chords: 'Bb | F7 | Bb | Bb | Eb | Bb | C7 | F7',
        melody: 'Bb4:2 D5:2 F5:3 D5 | Eb5:2 C5:2 A4:4 | Bb4:2 D5:2 F5:3 G5 | F5:4 r:4 | G5:3 F5 Eb5:2 G5:2 | F5:3 D5 Bb4:2 D5:2 | E5:3 D5 C5:2 E5:2 | F5:4 r:4',
      },
      B: {
        chords: 'Eb | Bb | F7 | Bb | Eb | Bb G7 | Cm7 F7 | Bb',
        melody: 'G4:2 Bb4:2 Eb5:3 D5 | D5:2 Bb4:2 F4:4 | A4:2 C5:2 Eb5:3 D5 | D5:4 r:4 | G4:2 Bb4:2 Eb5:3 F5 | D5:2 Bb4:2 B4:2 D5:2 | C5:2 Eb5:2 A4:2 C5:2 | Bb4:4 r:4',
      },
    },
    leads: ['mutedTrumpet', 'trombone', 'flute', 'clarinet'], bass: { by: 'tuba', style: 'two' },
    backing: [{ by: 'pizzicato', style: 'offbeat' }, { by: 'banjo', style: 'offbeat' }], counter: ['trombone', 'bassoon'], answers: ['tuba', 'glockenspiel'],
    beat1: { bassDrum: '3...3...', triangle: '..3...3.' }, beat2: { bassDrum: '4...4...', snare: '..2.22.2' },
  },

  {
    id: 'home', title: 'Everyone Went Home', when: 'night', bpm: 66, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: {
        chords: 'Fmaj7 | Em7 | Dm7 G7 | Cmaj7 | Fmaj7 | Em7 A7 | Dm7 G7 | Cmaj7',
        melody: 'A4:2 C5:2 E5:4 | D5:2 B4:2 G4:4 | F4:2 A4:2 D5:2 B4:2 | E5:6 r:2 | A5:2 G5:2 E5:2 C5:2 | D5:2 B4:2 C#5:2 E5:2 | F5:2 D5:2 B4:2 D5:2 | C5:6 r:2',
      },
      B: { chords: 'Am7 | D7 | G | Em7 | Am7 | Fm6 | C | G7', melody: 'C5:4 E5:4 | F#5:3 E5 D5:4 | B4:4 D5:4 | E5:6 r:2 | C5:2 E5:2 A5:4 | Ab5:4 F5:2 D5:2 | E5:4 C5:4 | D5:4 B4:4' },
    },
    leads: ['vibraphone', 'clarinet', 'celesta', 'flute'], bass: { by: 'bass', style: 'slow' },
    backing: [{ by: 'epiano', style: 'ripple' }, { by: 'strings', style: 'pad' }], counter: ['strings'],
    beat1: {}, beat2: { swirl: '3...3...' },
  },
  {
    id: 'haunted', title: 'Slightly Haunted', when: 'night', bpm: 84, beat: 2, bar: 6, form: 'AABA',
    sections: {
      A: { chords: 'Dm | Dm | Gm | A7 | Dm | Bb | Gm A7 | Dm', melody: 'A4:2 D5:2 F5:2 | E5:2 D5:4 | Bb4:2 D5:2 G5:2 | E5:2 C#5:4 | F5:2 E5:2 D5:2 | D5:2 Bb4:4 | G4:3 C#5:3 | D5:4 r:2' },
      B: { chords: 'F | C | Gm | Dm | Bb | F | E7 | A7', melody: 'C5:2 F5:2 A5:2 | G5:2 E5:4 | D5:2 G5:2 Bb5:2 | A5:6 | F5:2 D5:2 Bb4:2 | C5:2 A4:4 | B4:2 D5:2 G#4:2 | A4:4 r:2' },
    },
    leads: ['celesta', 'clarinet', 'bassoon', 'glockenspiel'], bass: { by: 'pizzicato', style: 'waltz' },
    backing: [{ by: 'harp', style: 'waltz' }, { by: 'strings', style: 'pad' }], counter: ['clarinet', 'strings'],
    beat1: {}, beat2: { triangle: '2.....' },
  },
  {
    id: 'harbour', title: 'Harbour Lights Off', when: 'night', bpm: 50, beat: 3, bar: 6, form: 'AABA',
    sections: {
      A: { chords: 'G | C | G | D7 | Em | C | D7 | G', melody: 'B4:3 D5:2 G5 | E5:3 C5:3 | D5:2 B4 G4:3 | A4:6 | B4:2 E5 G5:3 | E5:2 C5 E5:3 | D5:2 C5 A4:2 F#4 | G4:4 r:2' },
      B: { chords: 'Em | Bm | C | G | Am | Cm | G | D7', melody: 'G5:3 E5:3 | F#5:3 D5:3 | E5:2 G5 C5:3 | D5:6 | C5:2 E5 A5:3 | G5:2 Eb5 C5:3 | B4:2 D5 G5:3 | F#5:4 r:2' },
    },
    leads: ['flute', 'fiddle', 'celesta', 'harp'], bass: { by: 'bass', style: 'slow' },
    backing: [{ by: 'harp', style: 'ripple' }, { by: 'strings', style: 'pad' }], counter: ['strings', 'clarinet'],
    beat1: {},
  },
  {
    id: 'lamp', title: 'One Lamp Left', when: 'night', bpm: 72, beat: 2, bar: 8, swing: 0.8, form: 'AABA',
    sections: {
      A: {
        chords: 'Fmaj7 D7 | Gm7 C7 | Am7 D7 | Gm7 C7 | F7 | Bbmaj7 Bbm6 | Gm7 C7 | F6',
        melody: 'C5:3 A4 F#4:4 | G4:2 Bb4:2 E5:4 | E5:3 C5 A4:2 C5:2 | D5:4 r:4 | Eb5:3 C5 A4:4 | D5:3 F5 Db5:4 | Bb4:2 D5:2 C5:2 E4:2 | F4:4 r:4',
      },
      B: {
        chords: 'Bbmaj7 | Bbm6 | Am7 | D7 | Gm7 | G7 | C7 | C7',
        melody: 'D5:3 F5 A5:4 | G5:3 F5 Db5:4 | C5:3 E5 G5:4 | F#5:6 r:2 | F5:3 D5 Bb4:4 | B4:3 D5 F5:4 | E5:2 D5:2 C5:2 Bb4:2 | G4:4 r:4',
      },
    },
    leads: ['clarinet', 'piano', 'mutedTrumpet', 'vibraphone'], bass: { by: 'bass', style: 'slow' },
    backing: [{ by: 'piano', style: 'stabs' }, { by: 'strings', style: 'pad' }], counter: ['strings'], answers: ['piano', 'vibraphone'],
    beat1: { swirl: '3...3...' }, beat2: { swirl: '3...3...', pedal: '..3...3.' },
  },

  {
    id: 'derby', title: 'Nobody Asked the Fish', when: 'derby', bpm: 108, beat: 3, bar: 6, form: 'AABB',
    sections: {
      A: {
        chords: 'D | D | G | A | D | D | G A | D',
        melody: 'D5 F#5 A5 F#5:2 D5 | A4 D5 F#5 E5:2 D5 | B4 D5 G5 B5:2 G5 | A5 G5 E5 C#5:3 | D5 F#5 A5 F#5:2 A5 | B5 A5 F#5 D5:3 | G5 B5 G5 E5 C#5 E5 | D5:3 r:3',
      },
      B: {
        chords: 'Bm | F#m | G | D | Bm | F#m | Em | A7',
        melody: 'B5:2 F#5 D5 F#5 B5 | A5:2 F#5 C#5 F#5 A5 | G5:2 D5 B4 D5 G5 | F#5:3 A5:3 | B5:2 C#6 D6 B5 F#5 | A5:2 F#5 A5 F#5 C#5 | E5 G5 B5 G5:2 E5 | C#5 E5 A5 G5 E5 C#5',
      },
    },
    leads: ['accordion', 'fiddle', 'recorder'], bass: { by: 'tuba', style: 'jig' },
    backing: [{ by: 'guitar', style: 'jig' }, { by: 'banjo', style: 'ripple' }], counter: ['clarinet', 'strings'], answers: ['glockenspiel', 'pizzicato'],
    beat1: { taiko: '4..3.2', tambourine: '..3..3' }, beat2: { taiko: '5..4.3', tambourine: '..4..4', clap: '...4..' },
  },
  {
    id: 'dojo', title: 'Extremely Disciplined', when: 'dojo', bpm: 104, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: {
        chords: 'A5 | A5 | F | G | A5 | A5 | G | A5',
        melody: 'A4:2 C5 D5 E5:2 r:2 | G5 E5 D5 C5 A4:2 r:2 | C5:2 A4:2 F5:2 E5:2 | D5:4 r:4 | A5:2 G5 E5 D5:2 r:2 | C5 D5 E5 G5 E5:2 r:2 | D5:2 B4:2 G4:2 B4:2 | A4:4 r:4',
      },
      B: {
        chords: 'Dm | Am | Dm | E5 | F | G | Am | Am',
        melody: 'D5 r D5 F5 A5:4 | E5 r E5 G5 C5:4 | D5 r F5 A5 D6:4 | B5:4 r:4 | A5:2 G5 F5 C5:4 | B4:2 D5 G5 D5:4 | A5 G5 E5 D5 C5 D5 E5 G5 | A5:2 r:6',
      },
    },
    leads: ['shamisen', 'koto', 'flute'], bass: { by: 'bass', style: 'pulse' },
    backing: [{ by: 'koto', style: 'ripple' }, { by: 'strings', style: 'pad' }], counter: ['strings', 'flute'], answers: ['pizzicato', 'marimba'],
    beat1: { taikoLow: '5...4...', blockHigh: '......4.' }, beat2: { taikoLow: '6..45...', taiko: '..4..34.', taikoHigh: '...3...4', claves: '4.......' },
  },
  {
    id: 'market', title: 'Everything Must Go', when: 'market', bpm: 148, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: {
        chords: 'G | G | C | G | E7 | A7 | D7 | G',
        melody: 'D5 B4 D5 G5 r G5 F#5 E5 | D5 B4 G4 B4 r D5:3 | E5 C5 E5 G5 r G5 A5 G5 | D5:2 B4:2 r:4 | E5 G#5 B5 G#5 r E5 D5 B4 | C#5 E5 G5 E5 r C#5:3 | D5 F#5 A5 C6 B5 A5 F#5 D5 | G5:2 D5:2 G4:2 r:2',
      },
      B: {
        chords: 'Em | B7 | Em | B7 | C | G | A7 | D7',
        melody: 'G5:2 E5:2 B4:2 E5:2 | F#5:2 D#5:2 B4:4 | G5 F#5 E5 G5 B5:2 E5:2 | D#5:2 F#5:2 B5:4 | C6 B5 G5 E5 C5:4 | B5 A5 G5 D5 B4:4 | A4 C#5 E5 G5 r E5:3 | F#5 A5 C6 A5 F#5 D5 C5 A4',
      },
    },
    leads: ['xylophone', 'piano', 'clarinet', 'banjo'], bass: { by: 'tuba', style: 'two' },
    backing: [{ by: 'banjo', style: 'offbeat' }, { by: 'piano', style: 'offbeat' }], counter: ['trombone', 'clarinet'], answers: ['mutedTrumpet', 'trombone'],
    beat1: { kick: '4...4...', brush: '..5...5.' }, beat2: { kick: '5...5...', snare: '..3.2.3.', blockHigh: '4..4..4.', cowbell: '......3.' },
  },
  {
    id: 'arena', title: 'One of You Is Going Home', when: 'arena', bpm: 132, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: {
        chords: 'Dm | Dm | Bb | C | Dm | Dm | Gm | A7',
        melody: 'D4:3 F4:3 A4:2 | D5:4 C5:2 A4:2 | Bb4:3 D5:3 F5:2 | E5:6 r:2 | F5:3 E5:3 D5:2 | A4:4 D5:4 | G4:3 Bb4:3 D5:2 | C#5:6 r:2',
      },
      B: {
        chords: 'Bb | F | Gm | Dm | Eb | Bb | E7 | A7',
        melody: 'F5:4 D5:2 Bb4:2 | C5:4 A4:2 F4:2 | Bb4:4 D5:2 G5:2 | F5:4 D5:4 | G5:4 Eb5:2 Bb4:2 | F5:4 D5:2 F5:2 | E5:4 G#4:2 B4:2 | C#5:4 E5:4',
      },
    },
    leads: ['horns', 'trumpet', 'strings'], bass: { by: 'tuba', style: 'pulse' },
    backing: [{ by: 'strings', style: 'chug' }, { by: 'choir', style: 'pad' }], counter: ['trombone', 'choir'],
    beat1: { taikoLow: '6...4...', taiko: '..4..4..' }, beat2: { taikoLow: '7..5.6..', taiko: '..5..45.', snare: '2.222.22', bassDrum: '5.......' },
  },
  {
    id: 'timber', title: 'The Tree Was Here First', when: 'timber', bpm: 112, beat: 3, bar: 6, form: 'AABA',
    sections: {
      A: { chords: 'D | D | C | G | D | D | A7 | D', melody: 'D4:2 F#4 A4:2 A4 | A4:2 B4 F#4:3 | G4:2 E4 C5:2 G4 | B4:3 D5:3 | D5:2 A4 F#4:2 A4 | A4:2 B4 D5:3 | G4:2 E4 C#4:2 E4 | D4:4 r:2' },
      B: { chords: 'Bm | G | D | A | Bm | G | Em7 A7 | D', melody: 'F#5:3 D5:2 B4 | D5:2 B4 G4:3 | A4:2 D5 F#5:2 D5 | E5:6 | F#5:2 F#5 D5:2 B4 | G5:2 F#5 D5:3 | E5:2 D5 C#5:2 B4 | A4:4 r:2' },
    },
    leads: ['accordion', 'fiddle', 'bassoon'], bass: { by: 'bass', style: 'jig' },
    backing: [{ by: 'guitar', style: 'jig' }, { by: 'banjo', style: 'ripple' }], counter: ['clarinet', 'strings'], answers: ['pizzicato', 'mutedTrumpet'],
    // Two axes, taking turns.
    beat1: { kick: '5..4..', claves: '...5..' }, beat2: { kick: '5..5..', clap: '...4..', claves: '4..4..', tambourine: '3.23.2' },
  },
  {
    id: 'hide', title: 'You Can See My Feet', when: 'hide', bpm: 112, beat: 2, bar: 8, swing: 0.4, form: 'AABA',
    sections: {
      A: {
        chords: 'Dm | A7 | Dm | A7 | Gm | Dm | E7 A7 | Dm',
        melody: 'D4:2 r:2 F4:2 r:2 | E4:2 r:2 C#4:2 r:2 | D4 F4 A4 D5 F5:2 r:2 | E5 C#5 A4 G4 E4:2 r:2 | Bb4:2 G4 Bb4 D5:2 r:2 | A4:2 F4 A4 D5:2 r:2 | G#4 B4 E4:2 A4 G4 E4 C#4 | D4:2 r:6',
      },
      B: {
        chords: 'Bb | F | C7 | F | Bb | F | E7 | A7',
        melody: 'D5:3 C5 Bb4:2 F4:2 | C5:3 Bb4 A4:2 F4:2 | E4 G4 Bb4 C5 E5:2 C5:2 | F5:2 r:2 A4:2 r:2 | D5:3 F5 Bb5:2 F5:2 | C5:3 F5 A5:2 F5:2 | G#5:2 E5:2 D5:2 B4:2 | C#5:2 r:2 E5 r:3',
      },
    },
    leads: ['bassoon', 'clarinet', 'mutedTrumpet', 'marimba'], bass: { by: 'bass', style: 'walk' },
    backing: [{ by: 'pizzicato', style: 'offbeat' }, { by: 'vibraphone', style: 'stabs' }], counter: ['clarinet', 'vibraphone'], answers: ['xylophone', 'pizzicato'],
    beat1: { hat: '..3...3.', blockHigh: '......3.' }, beat2: { hat: '..3..23.', sidestick: '..3...3.', blockHigh: '....2.3.', blockLow: '.......3' },
  },
  {
    id: 'beast', title: 'It Followed Somebody Home', when: 'beast', bpm: 138, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: {
        chords: 'Dm | Dm | Bb | A7 | Dm | Gm | Bb A7 | Dm',
        melody: 'D4:3 D4 D4:2 F4:2 | A4:3 G4 F4:2 D4:2 | D4:3 F4 Bb4:2 F4:2 | A4:4 C#4:2 E4:2 | D4:3 D4 D4:2 F4:2 | Bb4:3 A4 G4:2 D4:2 | F4:2 D4:2 E4:2 C#4:2 | D4:6 r:2',
      },
      B: {
        chords: 'F | C | Gm | Dm | Bb | F | E7 | A7',
        melody: 'A4:3 C5 F5:4 | G4:3 C5 E5:4 | D5:3 Bb4 G4:2 D5:2 | A4:8 | D5:3 F5 Bb5:4 | A5:3 F5 C5:4 | B4:3 D5 G#5:4 | A5:4 E5:2 C#5:2',
      },
    },
    leads: ['trombone', 'horns', 'trumpet'], bass: { by: 'tuba', style: 'two' },
    backing: [{ by: 'strings', style: 'chug' }, { by: 'choir', style: 'stabs' }], counter: ['choir', 'horns'], answers: ['xylophone'],
    // Something heavy is walking about.
    beat1: { taikoLow: '7...5...', bassDrum: '5.......' }, beat2: { taikoLow: '7...6...', taiko: '..4..45.', snare: '..4...42', bassDrum: '5...5...' },
  },
  {
    id: 'cheese', title: 'Gravity Is Undefeated', when: 'cheese', bpm: 134, beat: 3, bar: 6, form: 'AABB',
    sections: {
      A: { chords: 'G | G | C | D7 | G | Em | Am D7 | G', melody: 'G4 B4 D5 G5 D5 B4 | D5 B4 D5 G5:2 D5 | E5 C5 E5 G5:2 E5 | D5 C5 A4 F#4:2 A4 | G4 B4 D5 G5 D5 B4 | E5 G5 B5 G5:2 E5 | C5 E5 C5 A4 D5 F#4 | G4:4 r:2' },
      B: { chords: 'C | G | D7 | G | C | G | A7 | D7', melody: 'C6:2 G5 E5:2 G5 | B5:2 G5 D5:2 G5 | A5:2 F#5 D5:2 F#5 | G5 A5 G5 D5:3 | C6:2 G5 E5:2 G5 | B5:2 G5 D5:2 B4 | C#5 E5 A5 G5 E5 C#5 | D5:3 r:3' },
    },
    leads: ['recorder', 'accordion', 'fiddle'], bass: { by: 'tuba', style: 'jig' },
    backing: [{ by: 'accordion', style: 'jig' }, { by: 'guitar', style: 'ripple' }], counter: ['clarinet', 'horns'],
    beat1: { bassDrum: '4..3..', tambourine: '..2..3' }, beat2: { bassDrum: '5..4..', snare: '..3..3', tambourine: '3.23.2', cowbell: '...2..' },
  },
  {
    id: 'ice', title: 'Mostly Load-Bearing', when: 'ice', bpm: 126, beat: 2, bar: 6, form: 'AABA',
    sections: {
      A: { chords: 'Em | B7 | Em | Am | Em | C | Am B7 | Em', melody: 'B5:2 G5:2 E5:2 | D#5:4 F#5:2 | G5:2 E5:2 B4:2 | C5:4 E5:2 | B5:2 G5:2 E5:2 | C6:4 G5:2 | A5:3 F#5:3 | E5:4 r:2' },
      B: { chords: 'G | D | Am | Em | C | G | F#7 | B7', melody: 'D5:2 G5:2 B5:2 | A5:4 F#5:2 | C5:2 E5:2 A5:2 | G5:6 | E5:2 G5:2 C6:2 | B5:4 G5:2 | A#5:4 C#5:2 | B4:4 r:2' },
    },
    leads: ['celesta', 'clarinet', 'glockenspiel'], bass: { by: 'pizzicato', style: 'waltz' },
    backing: [{ by: 'harp', style: 'waltz' }, { by: 'strings', style: 'pad' }], counter: ['strings', 'flute'],
    beat1: { triangle: '3.....' }, beat2: { triangle: '3...2.', brush: '..3.3.', bassDrum: '3.....' },
  },
  {
    id: 'sea', title: 'All Hands and One Bucket', when: 'sea', bpm: 128, beat: 3, bar: 6, form: 'AABA',
    sections: {
      A: { chords: 'Dm | Dm | C | Dm | Dm | F | Gm A7 | Dm', melody: 'D4:2 D4 F4:2 A4 | A4:2 G4 F4:3 | E4:2 E4 G4:2 C5 | A4:3 D4:3 | D4:2 F4 A4:2 D5 | C5:2 A4 F4:3 | G4:2 Bb4 A4:2 C#4 | D4:4 r:2' },
      B: { chords: 'Bb | F | C | Dm | Bb | F | E7 | A7', melody: 'D5:3 F5:2 D5 | C5:2 A4 F4:3 | E4:2 G4 C5:2 E5 | D5:3 A4:3 | Bb4:2 D5 F5:2 D5 | C5:2 F5 A5:3 | G#5:2 E5 D5:2 B4 | C#5:3 E5:3' },
    },
    leads: ['accordion', 'fiddle', 'horns'], bass: { by: 'tuba', style: 'jig' },
    backing: [{ by: 'accordion', style: 'jig' }, { by: 'strings', style: 'pad' }], counter: ['choir', 'trombone'], answers: ['fiddle'],
    // Everybody pulls on the first beat.
    beat1: { taikoLow: '6.....', bassDrum: '4..3..' }, beat2: { taikoLow: '7..4..', taiko: '....34', bassDrum: '5..4..', tambourine: '3.23.2' },
  },
  {
    // One bar takes as long as one heave.
    id: 'pull', title: 'Everybody Blames the Shoelace', when: 'pull', bpm: 150, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: { chords: 'Am | Am | G | Am | Am | C | Dm E7 | Am', melody: 'A4:3 A4 C5:2 E5:2 | D5:2 C5:2 A4:4 | G4:3 G4 B4:2 D5:2 | C5:2 B4:2 A4:4 | A4:3 A4 C5:2 E5:2 | G5:2 E5:2 C5:4 | F5:2 D5:2 E5:2 G#4:2 | A4:4 r:4' },
      B: { chords: 'F | C | G | Am | F | C | B7 | E7', melody: 'C5:2 F5:2 A5:3 F5 | E5:2 G5:2 C5:4 | D5:2 G5:2 B5:3 G5 | A5:4 E5:4 | A5:2 F5:2 C5:3 F5 | G5:2 E5:2 C5:4 | D#5:2 F#5:2 B4:3 D#5 | E5:4 G#5:4' },
    },
    leads: ['clarinet', 'mutedTrumpet', 'fiddle'], bass: { by: 'tuba', style: 'two' },
    backing: [{ by: 'accordion', style: 'offbeat' }, { by: 'trombone', style: 'stabs' }], counter: ['horns', 'trombone'],
    beat1: { taikoLow: '7.......', bassDrum: '4...3...' }, beat2: { taikoLow: '7...4...', taiko: '......45', bassDrum: '5...5...', snare: '..3...3.', tambourine: '3.2.3.2.' },
  },
  {
    // Surf music, for people who have let the sea out.
    id: 'skate', title: 'Somebody Has the Plug', when: 'skate', bpm: 168, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: { chords: 'Am | Am | G | Am | Am | F | E7 | Am', melody: 'A4 A4 C5 E5:2 D5 C5:2 | A4 A4 C5 E5:2 G5 E5:2 | D5 D5 B4 G4:2 B4 D5:2 | C5 B4 A4:4 r:2 | A4 A4 C5 E5:2 D5 C5:2 | F5 F5 A5 C6:2 A5 F5:2 | E5 F5 E5 D5 B4 G#4 B4:2 | A4:4 r:4' },
      B: { chords: 'Dm | Am | Dm | Am | F | C | B7 | E7', melody: 'F5:3 E5 D5:2 A4:2 | E5:3 D5 C5:2 A4:2 | F5:2 A5:2 F5:2 D5:2 | E5:2 C5:2 A4:4 | A5:3 G5 F5:2 C5:2 | G5:3 F5 E5:2 C5:2 | F#5 F#5 D#5 B4:2 D#5 F#5:2 | E5:4 G#5:4' },
    },
    leads: ['guitar', 'mutedTrumpet', 'epiano'], bass: { by: 'bass', style: 'walk' },
    backing: [{ by: 'guitar', style: 'chug' }, { by: 'epiano', style: 'stabs' }], counter: ['horns', 'strings'], answers: ['epiano'],
    beat1: { kick: '5...5.4.', tambourine: '3.4.3.4.' }, beat2: { kick: '6...6.4.', snare: '..6..56.', tambourine: '4.5.4.5.', blockHigh: '...3...3' },
  },
  {
    // Knives on boards all the way through, and a triangle for the oven.
    id: 'cookoff', title: 'Who Taught You to Chop', when: 'cookoff', bpm: 158, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: { chords: 'Dm | Dm | Gm | A7 | Dm | Dm | Gm A7 | Dm', melody: 'D5 r D5 F5 A5:2 F5:2 | D5 r D5 F5 A5:2 r:2 | G5 A5 Bb5 G5 D5:2 G5:2 | A5 G5 F5 E5 C#5:2 A4:2 | D5 r D5 F5 A5:2 F5:2 | D6:2 C6 Bb5 A5:2 F5:2 | Bb5 A5 G5 F5 E5 C#5 A4 C#5 | D5:2 A4:2 D5:2 r:2' },
      B: { chords: 'F | C7 | F | A7 | Bb | Gm | E7 | A7', melody: 'A5:3 Bb5 A5:2 F5:2 | G5:3 A5 G5:2 E5:2 | F5 G5 A5 C6 F5:2 C5:2 | E5:2 C#5:2 A4:4 | D5:2 F5:2 Bb5:3 A5 | G5:2 Bb5:2 D6:2 r:2 | G#5 E5 D5 B4 G#5:2 B5:2 | A5:2 r:2 A4:2 r:2' },
    },
    leads: ['xylophone', 'clarinet', 'fiddle'], bass: { by: 'tuba', style: 'two' },
    backing: [{ by: 'pizzicato', style: 'offbeat' }, { by: 'accordion', style: 'offbeat' }], counter: ['bassoon', 'strings'], answers: ['bassoon', 'pizzicato'],
    beat1: { blockHigh: '4.334.33', kick: '4...4...' }, beat2: { kick: '5...5...', blockHigh: '4.334.33', blockLow: '..4...4.', snare: '..3...35', triangle: '......3.' },
  },
  {
    id: 'chairs', title: 'Nobody Sit Down', when: 'chairs', bpm: 144, beat: 2, bar: 8, swing: 0.2, form: 'AABA',
    sections: {
      A: {
        chords: 'C | C | G7 | C | C | A7 | D7 G7 | C',
        melody: 'E5 C5 r E5 r C5 E5:2 | G5 E5 r G5 r E5 G5:2 | F5 D5 r F5 r D5 B4:2 | C5 E5 G5 E5 C5:2 r:2 | E5 C5 r E5 r C5 E5:2 | E5 C#5 r E5 r G5 A5:2 | F#5 D5 A4 D5 F5 D5 B4 G4 | C5:2 G4:2 C5:2 r:2',
      },
      B: {
        chords: 'F | C | D7 | G7 | F | C | D7 G7 | C',
        melody: 'A5:3 G5 F5:2 C5:2 | G5:3 F5 E5:2 C5:2 | F#5 E5 D5 F#5 A5:2 F#5:2 | G5:2 F5 D5 B4:2 D5:2 | A5 r C6 A5 F5:2 A5:2 | G5 r C6 G5 E5:2 G5:2 | F#5:2 A5 F#5 G5:2 F5 D5 | C5:4 r:4',
      },
    },
    leads: ['piano', 'clarinet', 'mutedTrumpet'], bass: { by: 'tuba', style: 'two' },
    backing: [{ by: 'banjo', style: 'offbeat' }, { by: 'trombone', style: 'stabs' }], counter: ['clarinet', 'trombone'],
    beat1: { kick: '4...4...', blockHigh: '..3...3.' }, beat2: { kick: '5...5...', snare: '..3...3.', blockHigh: '3.3323.2', pedal: '..3...3.' },
  },
  {
    id: 'statues', title: 'Nothing to See Here', when: 'statues', bpm: 122, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: {
        chords: 'Am | Am | E7 | Am | Am | F | Dm E7 | Am',
        melody: 'A4 r C5 r E5 r C5 r | A4 C5 E5 A5 C6:2 r:2 | B4 r D5 r G#4 r B4 r | C5 B4 A4:2 r:4 | A4 r C5 r E5 r C5 r | F5 E5 F5 A5 C6:2 r:2 | D5 F5 A5 F5 G#4 B4 E5:2 | A4:2 r:2 A4 r:3',
      },
      B: {
        chords: 'Dm | Am | E7 | Am | Dm | Am | B7 | E7',
        melody: 'F5:2 r D5 A4:2 r:2 | E5:2 r C5 A4:2 r:2 | G#4 B4 D5 G#5 E5:2 D5:2 | C5:2 E5:2 A5:4 | F5:2 r D5 A5:2 r:2 | E5:2 r C5 A5:2 r:2 | D#5 F#5 A5 F#5 B5:2 A5 F#5 | G#5:2 E5:2 r:4',
      },
    },
    leads: ['pizzicato', 'clarinet', 'xylophone'], bass: { by: 'tuba', style: 'two' },
    backing: [{ by: 'pizzicato', style: 'offbeat' }, { by: 'banjo', style: 'offbeat' }], counter: ['clarinet', 'bassoon'], answers: ['bassoon'],
    // On tiptoe, with one shoe that squeaks.
    beat1: { blockLow: '4...4...', triangle: '......3.' }, beat2: { kick: '4...4...', blockHigh: '..3...3.', blockLow: '4..34...', brush: '..4...4.' },
  },
  {
    id: 'gold-rush', title: 'Mostly Gravel', when: 'gold-rush', bpm: 134, beat: 2, bar: 8, form: 'AABA',
    sections: {
      A: {
        chords: 'G | G | C | G | G | Em | D7 | G',
        melody: 'B4 D5 G5 D5 B4 D5 G4:2 | B4 D5 G5 A5 B5:2 G5:2 | E5 G5 C6 G5 E5 G5 C5:2 | D5:2 B4:2 G4:4 | B4 D5 G5 D5 B4 D5 G4:2 | E5 G5 B5 G5 E5:2 B4:2 | F#5 E5 D5 C5 A4:2 C5:2 | B4:2 G4:2 r:4',
      },
      B: {
        chords: 'Em | Em | C | G | Am | C | D7 | D7',
        melody: 'G5:3 F#5 E5:2 B4:2 | E5:2 G5:2 B5:4 | C6:3 B5 G5:2 E5:2 | D5:2 G5:2 B5:4 | A5:3 G5 E5:2 C5:2 | E5:2 G5:2 C5:4 | D5 F#5 A5 F#5 D5 F#5 A5 C6 | B5 A5 F#5 D5 C5:2 A4:2',
      },
    },
    leads: ['banjo', 'fiddle', 'accordion'], bass: { by: 'bass', style: 'two' },
    backing: [{ by: 'guitar', style: 'offbeat' }, { by: 'banjo', style: 'ripple' }], counter: ['fiddle', 'clarinet'], answers: ['pizzicato', 'mutedTrumpet'],
    beat1: { kick: '4...4...', claves: '..4...4.' }, beat2: { kick: '5...5...', clap: '..4...4.', tambourine: '3.4.3.4.' },
  },
  {
    id: 'brawl', title: 'It Was About a Bun', when: 'brawl', bpm: 152, beat: 2, bar: 8, form: 'ABAB',
    sections: {
      A: {
        chords: 'Em | Em | C | D | Em | Em | Am | B7',
        melody: 'E5 r E5 D5 E5 G5 r:2 | E5 r E5 D5 B4:4 | C5 r C5 B4 C5 E5 r:2 | D5:2 F#5:2 A5:4 | E5 r E5 D5 E5 G5 r:2 | B5:2 A5 G5 E5:4 | C5:2 E5 A5 r G5 E5 C5 | B4:2 D#5:2 F#5:2 r:2',
      },
      B: {
        chords: 'G | D | Am | Em | C | G | F#7 | B7',
        melody: 'B5:3 A5 G5:2 D5:2 | F#5:3 E5 D5:2 A4:2 | C5:3 D5 E5:2 A5:2 | G5:4 E5:4 | E5:3 D5 C5:2 G4:2 | B4:3 C5 D5:2 G5:2 | F#5 E5 C#5 E5 A#4:4 | B4 D#5 F#5 A5 B5:2 r:2',
      },
    },
    leads: ['trumpet', 'xylophone', 'fiddle'], bass: { by: 'bass', style: 'pulse' },
    backing: [{ by: 'guitar', style: 'strum' }, { by: 'strings', style: 'chug' }], counter: ['trombone', 'horns'], answers: ['mutedTrumpet', 'xylophone'],
    beat1: { kick: '6...5...', snare: '..5...5.' }, beat2: { kick: '6..45...', snare: '..6...6.', cowbell: '4.3.4.33', tambourine: '..3...3.' },
  },
];

/** For tiptoeing: every step plays the next note, on plucked strings. A dash is a step without one. */
export const TIPTOE = 'A3 C4 E4 D#4 E4 C4 A3 - G#3 B3 D4 C#4 D4 B3 G#3 - A3 C4 F4 E4 F4 D4 B3 G#3 A3 E3 G#3 B3 A3 - A2 -'.split(' ');

/** Short pieces for one moment. Each part is an instrument, how loud it is, and its notes. `drums` name drums instead. */
export interface Stinger { bpm: number; parts: { by: Player; level?: number; notes: string }[]; drums?: { hit: Drum; at: number; level: number }[] }

const roll = (hit: Drum, from: number, to: number, every: number, loud: number) =>
  Array.from({ length: Math.round((to - from) / every) }, (_, i) => ({ hit, at: from + i * every, level: loud * (0.25 + (0.75 * i * every) / (to - from)) }));

export const STINGERS = {
  eventStart: {
    bpm: 132,
    parts: [
      { by: 'trumpet', level: 0.8, notes: 'G4 G4 C5:2 E5 E5 G5:6' }, { by: 'trombone', level: 0.7, notes: 'E4 E4 G4:2 C4 C4 E4:6' },
      { by: 'horns', level: 0.6, notes: 'C4 C4 E4:2 G4 G4 C5:6' }, { by: 'timpani', level: 0.8, notes: 'G2 G2 C3:2 G2 G2 C3:6' },
    ],
    drums: [{ hit: 'crash', at: 6, level: 0.6 }, { hit: 'bassDrum', at: 6, level: 0.8 }, ...roll('snare', 0, 6, 0.5, 0.35)],
  },
  winner: {
    bpm: 120,
    parts: [
      { by: 'trumpet', level: 0.9, notes: 'C5 C5 C5 F5:3 A5:2 G5 A5 C6:7' }, { by: 'mutedTrumpet', level: 0.4, notes: 'A4 A4 A4 C5:3 F5:2 E5 F5 A5:7' },
      { by: 'trombone', level: 0.7, notes: 'F4 F4 F4 A3:3 D4:2 C4 C4 F4:7' }, { by: 'horns', level: 0.6, notes: 'r:3 F4:3 Bb4:2 Bb4:2 C5:7' },
      { by: 'glockenspiel', level: 0.4, notes: 'r:10 F6:.5 A6:.5 C7:.5 A6:.5 F6:.5 A6:.5 C7:3' }, { by: 'timpani', level: 0.8, notes: 'C3 C3 C3 F2:3 Bb2:2 C3:2 F2:5' },
      // The band has packed up. The tuba has not noticed.
      { by: 'tuba', level: 0.8, notes: 'F2:3 F2:3 Bb2:2 C3:2 F2:6 r:4 C3 r F2:2' },
    ],
    drums: [{ hit: 'crash', at: 3, level: 0.45 }, { hit: 'crash', at: 10, level: 0.65 }, { hit: 'bassDrum', at: 10, level: 0.8 }, ...roll('snare', 6, 10, 0.5, 0.45)],
  },
  arenaCall: {
    bpm: 84,
    parts: [
      { by: 'horns', level: 1, notes: 'D4:1.5 A4:.5 A4:6 D4:1.5 A4:.5 C5:2 A4:5' }, { by: 'trombone', level: 0.6, notes: 'D3:8 F3:4 E3:5' },
      { by: 'choir', level: 0.6, notes: 'r:2 D4:6 F4:4 E4:5' }, { by: 'choir', level: 0.5, notes: 'r:2 A4:6 A4:4 C#5:5' }, { by: 'timpani', level: 0.9, notes: 'D3:8 D3:4 A2:5' },
    ],
    drums: [{ hit: 'taikoLow', at: 0, level: 1 }, { hit: 'taikoLow', at: 1.5, level: 0.6 }, { hit: 'taikoLow', at: 2, level: 1 }, { hit: 'taikoLow', at: 8, level: 1 }, { hit: 'taikoLow', at: 9.5, level: 0.6 }, { hit: 'taikoLow', at: 10, level: 1 }, { hit: 'crash', at: 2, level: 0.35 }],
  },
  lastTwo: {
    bpm: 100,
    parts: [{ by: 'strings', level: 0.9, notes: 'D3:7' }, { by: 'strings', level: 0.7, notes: 'Eb4:7' }, { by: 'timpani', level: 1, notes: 'D3 D3:4' }, { by: 'bells', level: 0.6, notes: 'r D4:5' }],
    drums: [{ hit: 'bassDrum', at: 0, level: 0.9 }, { hit: 'taikoLow', at: 1, level: 1 }],
  },
  brawlWon: {
    bpm: 144,
    parts: [
      { by: 'trumpet', level: 0.8, notes: 'B4:.5 B4:.5 B4 E5 G#5 B5:4' }, { by: 'trombone', level: 0.7, notes: 'G#3:.5 G#3:.5 G#3 B3 E4 G#4:4' }, { by: 'timpani', level: 0.7, notes: 'B2 B2 E3 B2 E3:3' },
      // Nobody comes out of it with much dignity.
      { by: 'bassoon', level: 0.7, notes: 'r:8 B2 E2:2' },
    ],
    drums: [{ hit: 'crash', at: 4, level: 0.4 }, { hit: 'bassDrum', at: 4, level: 0.6 }],
  },
  born: {
    bpm: 120,
    parts: [{ by: 'harp', level: 0.8, notes: 'C4:.5 E4:.5 G4:.5 C5:.5 E5:.5 G5:.5 C6:.5 E6:4' }, { by: 'celesta', level: 0.6, notes: 'r:3.5 G6:.5 E6:.5 C7:3' }, { by: 'bassoon', level: 0.55, notes: 'r:7 G3 C3:2' }],
  },
  level: { bpm: 132, parts: [{ by: 'marimba', level: 0.9, notes: 'C5 E5 G5 C6:3' }, { by: 'glockenspiel', level: 0.4, notes: 'r:3 E6 G6:3' }] },
  strike: {
    bpm: 138,
    parts: [
      { by: 'glockenspiel', level: 0.5, notes: 'E6:.5 G#6:.5 B6:.5 E6:.5 G#6:.5 B6:3' }, { by: 'celesta', level: 0.6, notes: 'r:.25 B5:.5 E6:.5 G#6:.5 B5:.5 E6:.5 G#6:3' }, { by: 'harp', level: 0.6, notes: 'E4 B4 E5:3' },
    ],
  },
  /** Three blows on an anvil, and a horn. */
  forge: {
    bpm: 126,
    parts: [
      { by: 'bells', level: 0.4, notes: 'D6 D6:.5 D6:.5 A6:3' }, { by: 'horns', level: 0.8, notes: 'D4:.5 r:.5 F#4:.5 A4:.5 D5:3' },
      { by: 'trombone', level: 0.6, notes: 'D3:2 F#3:3' }, { by: 'timpani', level: 0.6, notes: 'D3 r D3:3' },
    ],
  },
  spotted: {
    bpm: 168,
    parts: [
      { by: 'strings', level: 0.8, notes: 'Eb5:.5 r:.5 Eb5:3' }, { by: 'strings', level: 0.7, notes: 'A4:.5 r:.5 A4:3' }, { by: 'strings', level: 0.7, notes: 'C4:.5 r:.5 C4:3' },
      { by: 'xylophone', level: 0.6, notes: 'r:2 C6:.5 A5:.5 F#5:.5 Eb5:.5 C5:.5 A4:.5 F#4:.5 Eb4:.5' }, { by: 'bassoon', level: 0.7, notes: 'r:6 A2 r D2:2' },
    ],
  },
  /** Oh well. */
  found: { bpm: 132, parts: [{ by: 'mutedTrumpet', level: 0.65, notes: 'A4 G#4 G4 F#4:3' }, { by: 'bassoon', level: 0.6, notes: 'D3 C#3 C3 B2:3' }, { by: 'xylophone', level: 0.4, notes: 'r:3 F#5:.5 r:.5 D5:.5' }] },
  dish: {
    bpm: 116,
    parts: [{ by: 'bells', level: 0.5, notes: 'G5 C6:4' }, { by: 'celesta', level: 0.5, notes: 'r C5:.5 E5:.5 G5:3' }, { by: 'clarinet', level: 0.5, notes: 'r:2 E5:.5 F5:.5 G5:3' }, { by: 'bassoon', level: 0.5, notes: 'r:2 G3 C3:3' }],
  },
  Common: { bpm: 120, parts: [{ by: 'marimba', level: 0.7, notes: 'G4 C5:3' }] },
  Uncommon: { bpm: 120, parts: [{ by: 'marimba', level: 0.7, notes: 'G4 C5 E5:3' }, { by: 'glockenspiel', level: 0.3, notes: 'r:2 E6:3' }] },
  Rare: { bpm: 126, parts: [{ by: 'harp', level: 0.8, notes: 'C5:.5 E5:.5 G5:.5 B5:.5 D6:.5 G6:4' }, { by: 'glockenspiel', level: 0.45, notes: 'r:2.5 D6 G6:4' }, { by: 'strings', level: 0.45, notes: 'r:2 G4:5' }, { by: 'strings', level: 0.4, notes: 'r:2 D5:5' }] },
  Epic: {
    bpm: 112,
    parts: [
      { by: 'harp', level: 0.8, notes: 'F4:.5 A4:.5 C5:.5 F5:.5 G5:.5 B5:.5 D6:.5 G6:.5 C6:.5 E6:.5 G6:.5 C7:4' }, { by: 'horns', level: 0.8, notes: 'F4:2 G4:2 C5:6' }, { by: 'strings', level: 0.6, notes: 'A4:2 B4:2 E5:6' },
      { by: 'strings', level: 0.5, notes: 'C4:2 D4:2 G4:6' }, { by: 'glockenspiel', level: 0.4, notes: 'r:4 C6 E6 G6 C7:4' }, { by: 'timpani', level: 0.6, notes: 'F2:2 G2:2 C3:4' },
    ],
    drums: [{ hit: 'crash', at: 4, level: 0.35 }],
  },
  Legendary: {
    bpm: 92,
    parts: [
      { by: 'trumpet', level: 0.8, notes: 'r:2 C5 D5 Eb5:2 F5:2 G5:8' }, { by: 'horns', level: 0.8, notes: 'Ab3:4 Bb3:4 C4:8' }, { by: 'choir', level: 0.7, notes: 'C5:4 D5:4 E5:8' }, { by: 'choir', level: 0.6, notes: 'Eb4:4 F4:4 G4:8' },
      { by: 'strings', level: 0.6, notes: 'Ab4:4 Bb4:4 C5:8' }, { by: 'tuba', level: 0.6, notes: 'Ab2:4 Bb2:4 C3:6' }, { by: 'bells', level: 0.6, notes: 'r:8 C5:2 G4:2 C5:4' },
      { by: 'glockenspiel', level: 0.4, notes: 'r:8 G6:.5 C7:.5 G6:.5 E6:.5 G6:.5 C7:.5 G6:.5 C7:3' }, { by: 'timpani', level: 0.8, notes: 'Ab2:4 Bb2:4 C3:4' },
    ],
    drums: [{ hit: 'swell', at: 5.6, level: 0.5 }, { hit: 'crash', at: 8, level: 0.6 }, { hit: 'bassDrum', at: 8, level: 0.8 }],
  },
} satisfies Record<string, Stinger>;
export type StingerId = keyof typeof STINGERS;
