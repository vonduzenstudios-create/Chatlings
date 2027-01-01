import { expect, it } from 'vitest';
import { PRIORITY } from '../../shared';
import type { Character } from './character';
import { Sim } from './sim';
import { Ticker } from './ticker';

const line = (name: string, text: string, priority: number = PRIORITY.progress, group?: string) => ({ names: [name], text, priority, group });

it('shows events before small progress', () => {
  const t = new Ticker();
  t.push(line('Ada', 'caught a perch'), 0);
  t.push(line('Fishing derby', 'has started', PRIORITY.event), 1);
  expect(t.next(2)!.names).toEqual(['Fishing derby']);
});

it('lets whoever has waited longest go first', () => {
  const t = new Ticker();
  t.push(line('Ada', 'one'), 0);
  t.next(1);
  t.push(line('Ada', 'two'), 2);
  t.push(line('Bram', 'one'), 3);
  expect(t.next(4)!.names).toEqual(['Bram']);
});

it('merges the same milestone reached by many', () => {
  const t = new Ticker();
  for (const n of ['A', 'B', 'C', 'D', 'E']) t.push(line(n, 'reached Fishing 10', PRIORITY.progress, 'Fishing 10'), 0);
  expect(t.next(1)).toMatchObject({ names: ['A', 'B', 'C'], text: 'and 2 more reached Fishing 10' });
  expect(t.next(2)).toBeNull();
});

it('drops news that has gone stale, small news sooner than big news', () => {
  const t = new Ticker();
  t.push(line('Ada', 'caught a perch'), 0);
  t.push(line('Bram', 'was born', PRIORITY.big), 0);
  t.push(line('Cleo', 'won the market rush', PRIORITY.event), 0);
  expect(t.next(60)!.names).toEqual(['Cleo']);
  expect(t.next(60)!.names).toEqual(['Bram']);
  expect(t.next(60)).toBeNull();
  t.push(line('Cleo', 'won the market rush', PRIORITY.event), 60);
  expect(t.next(500)).toBeNull();
});

it('tells about events in the order in which things happened', () => {
  const t = new Ticker();
  t.push(line('Market rush', 'starts soon', PRIORITY.event), 0);
  t.next(1);
  t.push(line('Market rush', 'has started', PRIORITY.event), 2);
  t.push(line('Poppy', 'won the market rush', PRIORITY.event), 3);
  expect([t.next(4)!.text, t.next(5)!.text]).toEqual(['has started', 'won the market rush']);
});

it('no longer asks people to join what they can no longer join', () => {
  const t = new Ticker();
  t.push({ ...line('Bull run', 'starts soon', PRIORITY.event), until: 50 }, 0);
  t.push({ ...line('Bull run', 'has begun', PRIORITY.event), during: 'Bull run' }, 1);
  t.push(line('Bull run', 'is called off', PRIORITY.event), 2);
  t.over('Bull run');
  expect(t.next(51)!.text).toBe('is called off');
  expect(t.next(52)).toBeNull();
});

it('shows the latest small news when there is too much of it', () => {
  const t = new Ticker();
  for (let i = 0; i < 40; i++) t.push(line(`P${i}`, 'caught a perch'), i);
  expect(t.next(40)!.names).toEqual(['P39']);
});

it('puts players before residents, and what they achieve before what they do all day', () => {
  const sim = new Sim({ seed: 1, residents: 5 }), player = sim.hear({ userId: '1', name: 'Ada', color: null, command: 'birth' })!;
  while (sim.ticker.next(sim.time));
  const resident = sim.characters.find((c) => !c.userId)!;
  const emit = (sim as unknown as { emit(priority: number, kind: string, who: Character[], text: string): void }).emit.bind(sim);
  emit(PRIORITY.milestone, 'loot', [resident], 'found a satchel');
  emit(PRIORITY.progress, 'catch', [player], 'caught a perch');
  emit(PRIORITY.progress, 'level', [player], 'reached level 4');
  const shown = [1, 2, 3].map(() => sim.ticker.next(sim.time)!.text);
  expect(shown).toEqual(['reached level 4', 'caught a perch', 'found a satchel']);
});

it('gives merged lines plural wording, and keeps a turn for those who were only counted', () => {
  const t = new Ticker();
  for (const n of ['A', 'B', 'C', 'D']) t.push({ ...line(n, 'was born', PRIORITY.big, 'born'), plural: 'were born' }, 0);
  expect(t.next(1)!.text).toBe('and 1 more were born');
  t.push(line('A', 'caught a perch'), 2);
  t.push(line('D', 'caught an eel'), 3);
  expect(t.next(4)!.names).toEqual(['D']);
});

it('always has something to say in a quiet town, but only small talk when there is no news', () => {
  const sim = new Sim({ seed: 1, residents: 150 });
  for (let s = 0; s < 120; s += 0.1) sim.tick(0.1);
  while (sim.ticker.next(sim.time));
  for (let i = 0; i < 20; i++) expect(sim.nextNews()!.priority).toBe(PRIORITY.filler);
  sim.ticker.push(line('Ada', 'won the market rush', PRIORITY.event), sim.time);
  expect(sim.nextNews()!.names).toEqual(['Ada']);
});
