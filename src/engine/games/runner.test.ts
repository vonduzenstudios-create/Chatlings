import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LocalFeed } from '../feed';
import { EVENT_TIMING, EVENTS, type EventDef } from '../sim/events';
import { Sim } from '../sim/sim';
import type { Game, GameRules, Player } from './game';
import { GAMES } from './games';
import { LONGEST, WON_FOR } from './runner';

/** The dullest game there is: whoever has the lowest number wins after 30 seconds. */
const dull = (home: GameRules['home']): GameRules => ({
  id: 'chairs', fewest: 8, home,
  meet: (i) => ({ x: -6 + (i % 13), y: 0.1, z: -2 - Math.floor(i / 13) * 0.4, node: 2, heading: 0 }),
  start(host, players): Game {
    const all = [...players], began = host.time;
    return {
      part: 'wait', partAt: began, left: all.length, spots: [], result: null,
      add(p: Player) { all.push(p); },
      step() {
        for (const p of all) if (p.task === 'playing') p.pose = 'stand';
        if (host.time - began < 30 || this.result) return;
        const places = all.map((p) => [p.c]).sort((a, b) => a[0].id - b[0].id);
        Object.assign(this, { result: { places, won: 'won the dull game', note: 'By being first' } });
      },
      board: () => ({ name: 'Dull game', value: `${all.length} left`, note: '', until: '', chart: { kind: 'ring', left: all.length, of: all.length, label: 'left', names: [] } }),
      facts: () => null,
    };
  },
});
const event: EventDef = { kind: 'game', id: 'chairs', name: 'Dull game', command: '!chairs', places: ['square'], gathers: 60 };
/** Its own place in the running order is taken for as long as this lasts. */
const before = GAMES.chairs, at = EVENTS.findIndex((e) => e.id === 'chairs'), real = EVENTS[at];

beforeAll(() => { EVENTS[at] = event; });
afterAll(() => { GAMES.chairs = before; EVENTS[at] = real; });

const say = (sim: Sim, name: string, command: 'birth' | 'chairs' | 'fish' | 'mine') => sim.hear({ userId: name, name, color: null, command })!;

describe.each(['walk', 'beam'] as const)('a game that sends people home by %s', (home) => {
  const open = (sim: Sim) => {
    GAMES.chairs = dull(home);
    sim.schedule.bringForward('chairs', sim.time + 1);
    sim.tick(2);
  };

  it('takes people in, names a winner and gives everybody their life back', () => {
    const sim = new Sim({ residents: 12 });
    for (const e of sim.schedule.upcoming) e.start += 10_000;
    const names = ['Ada', 'Bea', 'Cem'];
    const [ada, , cem] = names.map((n) => say(sim, n, 'birth'));
    say(sim, 'Ada', 'fish');
    say(sim, 'Cem', 'mine');
    sim.tick(150);
    open(sim);
    const heard: string[] = [];
    sim.onEvent((e) => { if (e.kind === 'event-end') heard.push(`${e.who[0].name} ${e.text}`); });
    for (const n of names) say(sim, n, 'chairs');
    expect(ada.game?.task).toBe('coming');
    // Too far up the mountain to walk.
    expect(cem.game).toBeNull();
    sim.tick(61);
    expect(sim.games.stage).toBe('playing');
    expect(cem.game?.task).toBe('dropping');
    // Somebody new, just after the countdown.
    say(sim, 'Dan', 'birth');
    say(sim, 'Dan', 'chairs');
    const { entered } = sim.games;
    sim.tick(EVENT_TIMING.forgives);
    say(sim, 'Eve', 'birth');
    say(sim, 'Eve', 'chairs');
    expect(sim.games.entered).toBe(entered);
    const feed = new LocalFeed(sim);
    feed.sync();
    expect(feed.status()).toMatchObject({ game: { id: 'chairs', stage: 'playing', entered }, board: { name: 'Dull game' } });
    // An order during the game waits until it is over.
    say(sim, 'Ada', 'mine');
    expect(ada.game?.task).toBe('playing');
    sim.tick(32 - EVENT_TIMING.forgives);
    expect(heard).toHaveLength(1);
    expect(sim.takeMoments().filter((m) => m.kind === 'winner')).toHaveLength(1);
    sim.tick(WON_FOR + 8);
    expect(sim.characters.every((c) => c.game === null)).toBe(true);
    expect(sim.schedule.open).toBeNull();
    sim.tick(200);
    // Unless it is time for bed, which puts the order off until the morning.
    expect([ada.activity, ada.resume]).toContain('mine');
  });

  it('works with nobody but a handful of residents, and keeps those who were too late for the next time', () => {
    const sim = new Sim({ residents: 3 });
    const c = say(sim, 'Ada', 'birth');
    say(sim, 'Ada', 'chairs');
    expect(c.game).toBeNull();
    open(sim);
    expect(sim.schedule.open!.joined.has(c.id)).toBe(true);
    sim.tick(60 + EVENT_TIMING.forgives + 26 + WON_FOR + 6);
    expect(sim.schedule.open).toBeNull();
  });
});

it('ends a game that never gets a winner, so that the next events can start', () => {
  const rules = dull('walk'), complain = vi.spyOn(console, 'error').mockImplementation(() => {});
  GAMES.chairs = { ...rules, start: (host, players) => Object.assign(rules.start(host, players), { step() {} }) };
  const sim = new Sim({ residents: 12 });
  const ada = say(sim, 'Ada', 'birth');
  for (const e of sim.schedule.upcoming) e.start += 10_000;
  sim.schedule.bringForward('chairs', sim.time + 1);
  sim.tick(2);
  say(sim, 'Ada', 'chairs');
  while (sim.games.stage !== 'playing') sim.tick(1);
  const { coins } = ada, heard: string[] = [];
  sim.onEvent((e) => { if (e.kind === 'event-end') heard.push(e.text); });
  sim.tick(LONGEST - 5);
  expect(sim.games.stage).toBe('playing');
  sim.tick(10 + WON_FOR);
  expect(sim.schedule.open).toBeNull();
  expect(sim.characters.every((c) => c.game === null)).toBe(true);
  expect(ada.coins).toBeGreaterThan(coins);
  expect(heard).toHaveLength(1);
  expect(sim.takeMoments().filter((m) => m.kind === 'winner')).toHaveLength(0);
  expect(complain).toHaveBeenCalledOnce();
  complain.mockRestore();
});
