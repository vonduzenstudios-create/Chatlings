import { describe, expect, it } from 'vitest';
import { viewOf } from '../shared/api';
import { DemoTown } from '../shared/demoTown';
import { awakeLine, born, commandFor, doing, foldCatches, gathered, minutesLeft, names, pastime, portrait } from './words';

const town = new DemoTown();
const jorm = viewOf(town, 'demo-jorm')!;
const kiki = viewOf(town, 'demo-kiki')!;

describe('words on the page', () => {
  it('describes what someone is doing', () => {
    expect(doing({ ...jorm, now: 'is fishing off the pier' })).toBe('Fishing off the pier');
    expect(doing({ ...jorm, now: 'has gone missing' })).toBe('Jorm has gone missing');
    expect(awakeLine({ ...jorm, sleepsIn: 90 })).toBe('Awake for 1 more minute unless you chat.');
    expect(awakeLine(kiki)).toMatch(/wakes them up/);
  });

  it('lists what they gathered by kind, and nothing they have none of', () => {
    expect(gathered({})).toEqual([]);
    expect(gathered({ 'oak-log': 1200, 'pine-log': 1, 'yew-log': 0 })).toEqual([{ kind: 'Wood', amounts: ['1 pine log', '1,200 oak logs'] }]);
  });

  it('shows them fishing only once they are at the water', () => {
    const c = { ...jorm, asleep: false };
    expect(pastime({ ...c, now: 'is fishing off the pier' })).toEqual({ clip: 'fish', tool: 'fishing-rod' });
    expect(pastime({ ...c, now: 'is walking to the pier' })).toEqual({ clip: 'idle', tool: null });
    expect(pastime(kiki)).toEqual({ clip: 'idle', tool: null });
  });

  it('counts ages', () => {
    expect([10, 60, 7300, 86_400 * 19].map(born)).toEqual(['Born just now', 'Born 1 minute ago', 'Born 2 hours ago', 'Born 19 days ago']);
  });

  it('works out the time to the next point from the skill curve', () => {
    const c = { ...jorm, asleep: false, activity: 'train' as const };
    expect(minutesLeft(c, 'Self-defense', 100, 0.5)).toBe(2.5);
    expect(minutesLeft(c, 'Toughness', 100, 0.5)).toBe(5);
    expect(minutesLeft(c, 'Fishing', 100, 0.5)).toBeNull();
    expect(minutesLeft({ ...c, asleep: true }, 'Toughness', 100, 0.5)).toBeNull();
  });

  it('only suggests commands that work', () => {
    expect(commandFor('Fishing')).toBe('!fish');
    expect(commandFor('Mining')).toBe('!mine');
    expect(commandFor('Tinkering')).toBeNull();
  });

  it('sums people up by their strongest sides', () => {
    expect(portrait({ bold: 5, patient: -10, kind: 0, sociable: 20 })).toMatch(/Too early/);
    expect(portrait({ bold: -50, patient: 90, kind: 0, sociable: 20 })).toBe(
      'Drifts back to the water whenever there is nothing else to do. Walks away from most fights.',
    );
  });

  it('folds a run of catches into one diary line', () => {
    const diary = [
      { ago: 1, text: 'caught a perch, 0.3 lb' }, { ago: 2, text: 'caught an eel, 8.0 lb' },
      { ago: 3, text: 'reeled in a boot' }, { ago: 4, text: 'caught a cod, 2.0 lb' },
    ];
    expect(foldCatches(diary)).toEqual([
      { ago: 1, text: 'caught 2 fish. Biggest: eel, 8.0 lb' }, { ago: 3, text: 'reeled in a boot' }, { ago: 4, text: 'caught a cod, 2.0 lb' },
    ]);
  });

  it('shortens long lists of names', () => {
    expect(names(['A', 'B'])).toBe('A, B');
    expect(names(['A', 'B', 'C'], 2)).toBe('A, B and 1 more');
  });
});
