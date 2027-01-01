import { describe, expect, it } from 'vitest';
import type { BrawlState, NameTag } from '../shared';
import { clock, either, wait } from './format';
import { clampRect, DEFAULT_LAYOUT, parseLayout } from './layout';
import { altText } from './panels/altLabel';
import { callFor } from './panels/brawl';
import { SteadyWords } from './panels/caption';
import { blocks, headline, openEvent } from './panels/events';
import { findLift } from './panels/nameTags';
import { projectNote } from './panels/project';
import { fitted } from './panels/title';

describe('times', () => {
  it('reads as on the mockup', () => {
    expect(clock(240)).toBe('04:00');
    expect(clock(0.1)).toBe('00:01');
    expect(clock(-5)).toBe('00:00');
    expect(clock(3900)).toBe('1:05:00');
    expect(wait(59.5)).toBe('1 min');
    expect(wait(19 * 60)).toBe('19 min');
    expect(wait(59.5 * 60)).toBe('1 hr');
    expect(wait(64 * 60)).toBe('1 hr 4 min');
    expect(wait(0)).toBe('now');
    expect(either(['!fish', '!train', '!work'])).toBe('!fish, !train or !work');
  });
});

describe('layout', () => {
  it('survives broken saved layouts', () => {
    expect(parseLayout('nonsense')).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout('{"alt":{"x":"a"}}')).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout('{"alt":{"x":5000,"y":0,"w":400,"h":200}}').alt).toEqual({ x: 1520, y: 0, w: 400, h: 200 });
    expect(clampRect({ x: -9, y: 0, w: 1, h: 9999 })).toEqual({ x: 0, y: 0, w: 40, h: 1080 });
  });
});

describe('name tags', () => {
  it('lifts a tag clear of another, and gives up when too crowded', () => {
    const box = { x: 0, y: 200, w: 100, h: 40 };
    expect(findLift(box, [])).toBe(0);
    expect(findLift(box, [{ ...box, x: 50 }])).toBe(44);
    expect(findLift(box, [0, 44, 88, 132, 176].map((d) => ({ ...box, y: 200 - d })))).toBeNull();
  });
});

describe('the large title', () => {
  it('shrinks until it fits, and then takes two lines instead of being cut off', () => {
    const sizes = { most: 80, least: 52 };
    expect(fitted(600, 1200, sizes)).toEqual({ size: 80, wraps: false });
    expect(fitted(1500, 1200, sizes)).toEqual({ size: 64, wraps: false });
    expect(fitted(3000, 1200, sizes)).toEqual({ size: 52, wraps: true });
  });
});

describe('what the town is building', () => {
  it('says what is missing, or how many are at work', () => {
    const note = (wood: number, stone: number, builders = 0) => projectNote({ title: 'Library', wood, stone, share: 0.5, builders });
    expect(note(0.6, 0.3, 9)).toBe('Needs stone');
    expect(note(0.3, 0.6, 9)).toBe('Needs logs');
    expect(note(0.5, 0.5, 1200)).toBe('1,200 at work');
    expect(note(0.5, 0.5)).toBe('Needs builders');
  });
});

describe('the caption', () => {
  const STEP = 200;
  const bulls = (left: number, shot = 1) => ({ shot, place: 'The streets of town', caption: `14 players left, and ${left} metres to the Bullring` });

  it('does not run along with a number that is counted live', () => {
    const steady = new SteadyWords(), shown: string[] = [];
    for (let t = 0; t <= 10_000; t += STEP) {
      const { caption } = steady.next(bulls(300 - t / 100), t);
      if (shown.at(-1) !== caption) shown.push(caption);
    }
    expect(shown).toEqual([300, 270, 240, 210].map((left) => bulls(left).caption));
  });

  it('goes along with a new shot at once', () => {
    const steady = new SteadyWords();
    steady.next(bulls(300), 0);
    expect(steady.next(bulls(299), STEP)).toEqual(bulls(300));
    expect(steady.next(bulls(298, 2), 2 * STEP)).toEqual(bulls(298, 2));
  });

  it('gives other words their turn sooner than other numbers, but not right away', () => {
    const steady = new SteadyWords(), out = { ...bulls(0), caption: 'There is nobody left to chase' };
    steady.next(bulls(300), 0);
    expect(steady.next(out, 1400)).toEqual(bulls(300));
    expect(steady.next(out, 1600)).toEqual(out);
    // Gone and back again within a moment, as when somebody is at the edge of the picture.
    expect(steady.next({ ...out, caption: '' }, 1800)).toEqual(out);
    expect(steady.next(out, 2000)).toEqual(out);
  });
});

describe('second camera label', () => {
  const tag = (name: string, player: boolean): NameTag => ({ id: 1, name, player, level: 1, faith: null, x: 0, y: 0 });

  it('names players before residents', () => {
    const camera = { shot: 1, place: 'The pier', caption: '', tags: [tag('Ada', false), tag('Jorm', true), tag('Ana', true)] };
    expect(altText(camera)).toBe('The pier: Jorm, Ana');
    expect(altText({ ...camera, tags: [] })).toBe('The pier');
  });
});

describe('the event people can join', () => {
  const next = { name: 'Fishing derby', command: '!fish', startsIn: 40 };
  const live = { name: 'Dojo contest', command: '!train', endsIn: 60, scores: [], joined: 4 };

  it('opens when gathering starts, even with nobody there yet', () => {
    expect(openEvent({ live: null, upcoming: [] })).toBeNull();
    expect(openEvent({ live: null, upcoming: [{ ...next, joined: null }] })).toBeNull();
    expect(openEvent({ live: null, upcoming: [{ ...next, joined: 0 }] })?.name).toBe('Fishing derby');
    expect(openEvent({ live, upcoming: [{ ...next, joined: 0 }] })?.name).toBe('Dojo contest');
  });
});

describe('the arena on the events panel', () => {
  const later = [{ name: 'Fishing derby', command: '!fish', startsIn: 300, joined: null }];
  const live = { name: 'Arena', command: '!arena', endsIn: 0, scores: [], joined: 24 };
  const arena = { name: 'Arena', phase: 'fight' as const, left: 23, entered: 24, storm: { closing: false, seconds: 14 }, knockouts: [], winner: null };

  it('counts down to the start, then counts who is left', () => {
    const entries = { live: null, entrants: [], results: null, pool: null, board: null, arena: null, upcoming: [{ name: 'Arena', command: '!arena', startsIn: 60, joined: 3 }] };
    expect(headline(entries)).toEqual(['Arena', '01:00', 'Type !arena to join in', 'to start']);
    expect(headline({ live, upcoming: later, entrants: [], results: null, pool: null, board: null, arena })).toEqual(['Arena', '23 left', 'Storm closes in', '00:14']);
    expect(headline({ live, upcoming: later, entrants: [], results: null, pool: null, board: null, arena: { ...arena, phase: 'won', left: 1, winner: 'Bea' } })).toEqual(['Arena', 'Over', 'Bea won', '']);
    // A cup goes by its rounds.
    const round = { name: 'Semifinals', fighting: true, seconds: 9 };
    expect(headline({ live, upcoming: later, entrants: [], results: null, pool: null, board: null, arena: { ...arena, storm: null, round } })).toEqual(['Arena', '23 left', 'Semifinals', '00:09']);
  });
});

describe('the prizes on the events panel', () => {
  const next = { name: 'Dojo contest', command: '!train', startsIn: 200, joined: null as number | null };
  const results = {
    event: 'Fishing derby', medals: [{ medal: 'gold' as const, name: 'Bea', player: true, coins: 1210 }],
    brackets: [{ label: '4th place', people: 1, coins: 60 }, { label: 'Everyone else', people: 1200, coins: 10 }],
  };

  it('are shown until people can join the next event', () => {
    const state = { live: null, upcoming: [next], entrants: [], arena: null, board: null, pool: null, results };
    expect(headline(state)).toEqual(['Fishing derby', 'Over', 'Bea won', '']);
    expect(blocks(state).map((b) => b.rows.map((r) => `${r.who}: ${r.what}`))).toEqual([['Bea: 1,210 coins'], ['4th place: 60 coins', 'Everyone else (1,200): 10 coins each']]);
    expect(headline({ ...state, upcoming: [{ ...next, joined: 3 }] })[0]).toBe('Dojo contest');
  });

  it('name the team where one has won', () => {
    const state = { live: null, upcoming: [next], entrants: [], arena: null, board: null, pool: null, results: { event: 'Paintball', team: { name: 'The Red team', people: 5, coins: 100 }, medals: [], brackets: [{ label: 'Everyone else', people: 5, coins: 10 }] } };
    expect(headline(state)).toEqual(['Paintball', 'Over', 'The Red team won', '']);
    expect(blocks(state).map((b) => [b.heading, ...b.rows.map((r) => `${r.medal}: ${r.who}: ${r.what}`)])).toEqual([['The Red team', 'gold: 5 winners: 100 coins each'], ['More prizes', 'undefined: Everyone else (5): 10 coins each']]);
  });
});

describe('the words across a street fight', () => {
  const fighter = (name: string) => ({ name, player: true, health: 1, level: 1, faith: null, style: 'box' as const, selfDefense: 0, toughness: 0, won: 0, lost: 0 });
  const b: BrawlState = { id: 1, phase: 'face-off', left: null, about: 'the last bun', fighters: [fighter('Jorm'), fighter('Ana')], winner: null, taken: 0, mobs: null };

  it('says what it is about, then calls the fight, the knockout and the winner', () => {
    expect(callFor(b, 1, true)?.text).toBe('The last bun');
    expect(callFor({ ...b, phase: 'fight', left: 60 }, 0.2, true)?.text).toBe('Fight!');
    expect(callFor({ ...b, phase: 'fight', left: 60 }, 0.2, false)).toBeNull();
    expect(callFor({ ...b, phase: 'over', winner: 1 }, 0.2, true)?.text).toBe('K.O.');
    expect(callFor({ ...b, phase: 'over', winner: 1 }, 3, true)).toEqual({ kind: 'winner', text: 'Ana wins', note: '' });
    expect(callFor({ ...b, phase: 'over', winner: 0, taken: 1 }, 3, true)?.note).toBe('And takes a coin');
  });
});
