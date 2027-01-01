import { describe, expect, it } from 'vitest';
import type { BrawlState, NameTag } from '../shared';
import { clock, wait } from './format';
import { clampRect, DEFAULT_LAYOUT, parseLayout } from './layout';
import { altText } from './panels/altLabel';
import { callFor } from './panels/brawl';
import { SteadyWords } from './panels/caption';
import { PIECES, shapeOf } from './panels/chart';
import { rowsFor } from './panels/doing';
import { chartFor, headline, openEvent, restOf } from './panels/events';
import { findLift } from './panels/nameTags';
import { isDay, missing } from './panels/status';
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
  });
});

describe('layout', () => {
  it('survives broken saved layouts', () => {
    expect(parseLayout('nonsense')).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout('{"alt":{"x":"a"}}')).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout('{"alt":{"x":5000,"y":0,"w":400,"h":200}}').alt).toEqual({ x: 1520, y: 0, w: 400, h: 200 });
    expect(clampRect({ x: -9, y: 0, w: 1, h: 9999 })).toEqual({ x: 0, y: 0, w: 30, h: 1080 });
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

describe('the line at the top', () => {
  it('says what the town is short of', () => {
    const short = (wood: number, stone: number) => missing({ title: 'Library', wood, stone, share: 0.5, builders: 9 });
    expect(short(0.6, 0.3)).toBe('Needs stone');
    expect(short(0.3, 0.6)).toBe('Needs logs');
    expect(short(0.5, 0.5)).toBe('');
  });

  it('knows day from night', () => {
    expect([0, 0.2, 0.3, 0.8, 0.9].map(isDay)).toEqual([false, false, true, true, false]);
  });
});

describe('what players are doing', () => {
  it('always has something to try, and never the same thing twice', () => {
    expect(rowsFor([]).map((r) => r.command)).toEqual(['fish', 'train', 'work', 'mine', 'chop']);
    expect(rowsFor([{ command: 'mine', people: 3 }]).map((r) => r.command)).toEqual(['mine', 'fish', 'train', 'work', 'chop']);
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
  const tag = (name: string, player: boolean): NameTag => ({ id: 1, name, player, color: null, level: 1, x: 0, y: 0 });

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
  const arena = { name: 'Arena', phase: 'fight' as const, left: 23, entered: 24, last: [], storm: { closing: false, seconds: 14 }, knockouts: [], winner: null };

  it('counts down to the start, then counts who is left', () => {
    const entries = { live: null, entrants: [], results: null, pool: null, board: null, arena: null, upcoming: [{ name: 'Arena', command: '!arena', startsIn: 60, joined: 3 }] };
    expect(headline(entries)).toEqual(['Arena', '01:00', 'Type !arena to join in', '']);
    expect(headline({ live, upcoming: later, entrants: [], results: null, pool: null, board: null, arena })).toEqual(['Arena', '00:14', 'Storm closes in', '']);
    expect(chartFor({ live, upcoming: later, entrants: [], results: null, pool: null, board: null, arena })).toMatchObject({ kind: 'ring', left: 23, of: 24 });
    expect(headline({ live, upcoming: later, entrants: [], results: null, pool: null, board: null, arena: { ...arena, phase: 'won', left: 1, winner: 'Bea' } })).toEqual(['Arena', 'Over', 'Bea won', '']);
    // A cup goes by its rounds.
    const round = { name: 'Semifinals', fighting: true, seconds: 9 };
    expect(headline({ live, upcoming: later, entrants: [], results: null, pool: null, board: null, arena: { ...arena, storm: null, round } })).toEqual(['Arena', '00:09', 'Semifinals', '']);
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
    expect(chartFor(state)).toEqual({ kind: 'bars', bars: [{ name: 'Bea', player: true, medal: 'gold', share: 1, text: '1,210 coins' }] });
    expect(restOf(state)).toBe('Everyone else gets 10 to 60 coins');
    expect(restOf({ ...state, results: { event: 'Fishing derby', medals: [], brackets: [{ label: 'Everyone', people: 3, coins: 10 }] } })).toBe('Everyone gets 10 coins');
    expect(headline({ ...state, upcoming: [{ ...next, joined: 3 }] })[0]).toBe('Dojo contest');
  });

  it('name the team where one has won', () => {
    const state = { live: null, upcoming: [next], entrants: [], arena: null, board: null, pool: null, results: { event: 'Paintball', team: { name: 'The Red team', people: 5, coins: 100 }, medals: [], brackets: [{ label: 'Everyone else', people: 5, coins: 10 }] } };
    expect(headline(state)).toEqual(['Paintball', 'Over', 'The Red team won', '']);
    expect(chartFor(state)).toMatchObject({ kind: 'bars', bars: [{ name: '5 winners', medal: 'gold', text: '100 coins each' }] });
    expect(restOf(state)).toBe('Everyone else gets 10 coins');
  });
});

describe('the graph of an event', () => {
  const contest = { name: 'Fishing derby', command: '!fish', endsIn: 60, joined: 9 };
  const state = { upcoming: [], entrants: [], arena: null, board: null, pool: null, results: null };

  it('compares the best few in a contest with the leader, once somebody has scored', () => {
    const scores = [10, 8, 6, 4, 2].map((n) => ({ name: `P${n}`, player: true, score: `${n} lb`, share: n / 10 }));
    expect(chartFor({ ...state, live: { ...contest, scores: [] } })).toBeNull();
    expect(chartFor({ ...state, live: { ...contest, scores } })).toMatchObject({ bars: [{ name: 'P10', share: 1, text: '10 lb' }, {}, {}, { share: 0.4 }] });
  });

  it('is only drawn anew when it is a different graph, so that it can glide', () => {
    const ring = (left: number, of: number) => shapeOf({ kind: 'ring', left, of, label: '', names: [] });
    expect(ring(3, 20)).toBe(ring(20, 20));
    // Somebody came late, and needs a piece as well.
    expect(ring(20, 20)).not.toBe(ring(21, 21));
    expect(ring(PIECES + 1, PIECES + 1)).toBe(ring(1, 1000));
  });
});

describe('the words across a street fight', () => {
  const fighter = (name: string) => ({ name, player: true, color: null, health: 1, level: 1, style: 'box' as const, selfDefense: 0, toughness: 0, won: 0, lost: 0 });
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
