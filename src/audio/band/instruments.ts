import book from './instruments.json';

/** The instruments that make_samples.py recorded. */
export type Instrument = keyof typeof book;
export interface Recording { /** MIDI pitch of each note in the file, in order. */ notes: number[]; /** Seconds from one note to the next. */ slot: number; /** Brings every instrument to the same loudness. */ gain: number; held: boolean; names?: string[] }

export const RECORDINGS = book as Record<Instrument, Recording>;
/** Silence at the start of every note. */
export const LEAD = 0.032;

const DRUMS = ['kick', 'brush', 'slap', 'swirl', 'hat', 'pedal', 'ride', 'sidestick', 'snare', 'crash', 'tambourine', 'cowbell', 'bongoHigh', 'bongoLow', 'congaHigh', 'congaLow',
  'cabasa', 'maracas', 'claves', 'blockHigh', 'blockLow', 'triangle', 'clap', 'taikoLow', 'taiko', 'taikoHigh', 'bassDrum', 'swell'] as const;
export type Drum = (typeof DRUMS)[number];
export const drumPitch = (d: Drum) => DRUMS.indexOf(d);
export { DRUMS };

/** Where each instrument sounds best, as MIDI pitches. Tunes are moved by octaves to fit. */
export const RANGE: Record<Exclude<Instrument, 'drums'>, [number, number]> = {
  accordion: [57, 86], banjo: [48, 77], bass: [28, 50], bassoon: [36, 65], bells: [60, 80], celesta: [64, 98], choir: [50, 78], clarinet: [55, 84],
  epiano: [45, 84], fiddle: [57, 90], flute: [62, 91], glockenspiel: [72, 98], guitar: [42, 76], harp: [42, 88], horns: [43, 74], koto: [52, 84],
  marimba: [50, 88], mutedTrumpet: [56, 82], piano: [40, 88], pizzicato: [40, 80], recorder: [64, 90], shamisen: [50, 78], strings: [40, 86],
  timpani: [36, 53], trombone: [42, 67], trumpet: [56, 81], tuba: [29, 52], ukulele: [57, 81], vibraphone: [55, 86], xylophone: [62, 92],
};
