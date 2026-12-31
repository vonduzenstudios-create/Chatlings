import { describe, expect, it } from 'vitest';
import { viewOf } from '../shared/api';
import { DemoTown } from '../shared/demoTown';
import { later } from './backend/online';
import { awakeLine, born, commandFor, doing, foldDiary, gathered, inBed, mealLine, minutesLeft, timeLeft, names, packLine, packShown, pastime, portrait, toolLines } from './words';

const town = new DemoTown();
const jorm = viewOf(town, 'demo-jorm')!;
const kiki = viewOf(town, 'demo-kiki')!;

describe('words on the page', () => {
  it('shows somebody in the stands up and about, although their player is away', () => {
    const c = { ...jorm, asleep: true, now: 'is watching the bull run from the stands' };
    expect([doing(c), pastime(c).clip, inBed(c)]).toEqual(['Watching the bull run from the stands', 'cheer', false]);
    expect(awakeLine(c, true)).toBe('Any message you type in chat brings them back to town.');
  });

  it('describes what someone is doing', () => {
    expect(doing({ ...jorm, now: 'is fishing off the pier' })).toBe('Fishing off the pier');
    expect(doing({ ...jorm, now: 'has gone missing' })).toBe('Jorm has gone missing');
    expect(awakeLine({ ...jorm, sleepsIn: 90 }, true)).toBe('Awake for 1 more minute unless you chat.');
    expect(awakeLine(kiki, true)).toMatch(/wakes them up/);
  });

  it('lists what they gathered by kind, and nothing they have none of', () => {
    expect(gathered({})).toEqual([]);
    expect(gathered({ 'oak-log': 1200, 'pine-log': 1, 'yew-log': 0 })).toEqual([{ kind: 'Wood', amounts: ['1 pine log', '1,200 oak logs'] }]);
  });

  it('shows them fishing only once they are at the water', () => {
    const c = { ...jorm, asleep: false };
    expect(pastime({ ...c, now: 'is fishing off the pier' })).toEqual({ clip: 'fish', tool: 'fishing-rod' });
    expect(pastime({ ...c, now: 'is walking to the pier' })).toEqual({ clip: 'idle', tool: null });
    expect(pastime({ ...c, now: 'is helping Ada patch up Vex' })).toEqual({ clip: 'tend', tool: null });
    expect(pastime(kiki)).toEqual({ clip: 'idle', tool: null });
  });

  it('shows a trade pack only while it is on their back', () => {
    const c = { ...jorm, asleep: false, now: 'is carrying a timber pack to Saltmere', pack: { goods: 'timber', value: 40, to: 'saltmere' } as const };
    expect(packShown(c)).toBe('timber');
    expect(packShown({ ...c, now: 'is fishing off the pier' })).toBeNull();
    expect(packShown({ ...c, pack: null })).toBeNull();
    expect(packLine(c)).toMatch(/^A timber pack for Saltmere, worth about \d+ coins there\.$/);
    expect(commandFor('Hauling')).toBe('!pack');
  });

  it('counts ages', () => {
    expect([10, 60, 7300, 86_400 * 19].map(born)).toEqual(['Born just now', 'Born 1 minute ago', 'Born 2 hours ago', 'Born 19 days ago']);
  });

  it('says how long that is, in hours once it is long', () => {
    expect([0.4, 40, 180].map(timeLeft)).toEqual(['Under a minute', 'About 40 minutes', 'About 3 hours']);
  });

  it('works out the time to the next point from the skill curve', () => {
    const c = { ...jorm, asleep: false, activity: 'train' as const, fed: null };
    expect(minutesLeft(c, 'Self-defense', 100, 0.5)).toBe(16.5);
    expect(minutesLeft(c, 'Toughness', 100, 0.5)).toBe(33);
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
    expect(foldDiary(diary)).toEqual([
      { ago: 1, text: 'caught 2 fish. Biggest: eel, 8.0 lb' }, { ago: 3, text: 'reeled in a boot' }, { ago: 4, text: 'caught a cod, 2.0 lb' },
    ]);
  });

  it('folds a run of smithing, but leaves masterworks and what they keep alone', () => {
    const diary = [
      'forged a spear for the arena', 'cracked an iron sword on the anvil', 'forged a silver axe for the shop', 'sold a copper pickaxe to Dan',
      'forged a masterwork katana for the arena', 'forged an Epic crown', 'cracked a spear on the anvil', 'cracked a bow on the anvil',
    ].map((text, ago) => ({ ago, text }));
    expect(foldDiary(diary)).toEqual([
      { ago: 0, text: 'forged 2 pieces, 1 for the arena, cracked 1 and sold 1' },
      { ago: 4, text: 'forged a masterwork katana for the arena' }, { ago: 5, text: 'forged an Epic crown' }, { ago: 6, text: 'cracked 2 pieces' },
    ]);
  });

  it('says who made their tools and what those do', () => {
    expect(toolLines(kiki)).toEqual([]);
    expect(toolLines(jorm)).toEqual([{ name: 'Masterwork silver fishing rod by Fern', does: '19% faster fishing' }, { name: 'Iron axe by Jorm', does: '10% faster woodcutting' }]);
    expect(commandFor('Smithing')).toBe('!smith');
  });

  it('folds a run of cooking, but leaves perfect dishes and single lines alone', () => {
    const diary = [
      'cooked a fried trout', 'fed Dan a trout pie', 'cooked halibut soup', 'burned a smoked eel', 'fed Ada 2 trout soup', 'fed Dan a cod roast',
      'cooked a perfect halibut pie', 'cooked a trout pie', "ate Eve's trout pie and learns 24% faster", 'burned an eel pie', 'burned cod curry',
    ].map((text, ago) => ({ ago, text }));
    expect(foldDiary(diary)).toEqual([
      { ago: 0, text: 'cooked 2 dishes and burned 1. Fed Dan, Ada 2' },
      { ago: 6, text: 'cooked a perfect halibut pie' }, { ago: 7, text: 'cooked a trout pie' },
      { ago: 8, text: "ate Eve's trout pie and learns 24% faster" }, { ago: 9, text: 'burned 2 dishes' },
    ]);
    expect(foldDiary(diary.slice(1, 2).concat(diary.slice(4, 5)))).toEqual([{ ago: 1, text: 'fed Dan, Ada 2' }]);
  });

  it('adds up what woodcutters and miners bring in', () => {
    const lines = ['cut 3 oak logs', 'cut 1 pine log', 'cut 1 oak log', 'dug up 2 iron ore', 'cut 2 oak logs', 'cut the ribbon'];
    expect(foldDiary(lines.map((text, ago) => ({ ago, text })))).toEqual([
      { ago: 0, text: 'cut 4 oak logs, 1 pine log' }, { ago: 3, text: 'dug up 2 iron ore' }, { ago: 4, text: 'cut 2 oak logs' }, { ago: 5, text: 'cut the ribbon' },
    ]);
  });

  it('says how long a meal helps, and counts it in', () => {
    const c = { ...jorm, asleep: false, activity: 'fish' as const };
    expect(mealLine({ ...c, fed: null })).toBeNull();
    expect(mealLine({ ...c, fed: { boost: 0.24, left: 750 } })).toBe('Well fed: learns every skill 24% faster for 12 more minutes.');
    expect(minutesLeft({ ...c, fed: { boost: 0.25, left: 750 } }, 'Fishing', 25, 0)).toBeCloseTo(minutesLeft({ ...c, fed: null }, 'Fishing', 25, 0)! / 1.25);
  });

  it('lets a meal wear off while nothing new comes from the town', () => {
    const c = { ...jorm, fed: { boost: 0.24, left: 60 } };
    expect(later(c, 20, true).fed).toEqual({ boost: 0.24, left: 40 });
    expect(later(c, 60, true).fed).toBeNull();
    expect(later(c, 60, false).fed).toEqual(c.fed);
  });

  it('shortens long lists of names', () => {
    expect(names(['A', 'B'])).toBe('A, B');
    expect(names(['A', 'B', 'C'], 2)).toBe('A, B and 1 more');
  });
});
