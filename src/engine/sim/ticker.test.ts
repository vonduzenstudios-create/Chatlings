import { expect, it } from 'vitest';
import { PRIORITY } from '../../shared';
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

it('drops small news that has gone stale, but keeps big news', () => {
  const t = new Ticker();
  t.push(line('Ada', 'caught a perch'), 0);
  t.push(line('Bram', 'was born', PRIORITY.big), 0);
  expect(t.next(500)!.names).toEqual(['Bram']);
  expect(t.next(501)).toBeNull();
});

it('gives merged lines plural wording, and keeps a turn for those who were only counted', () => {
  const t = new Ticker();
  for (const n of ['A', 'B', 'C', 'D']) t.push({ ...line(n, 'was born', PRIORITY.big, 'born'), plural: 'were born' }, 0);
  expect(t.next(1)!.text).toBe('and 1 more were born');
  t.push(line('A', 'caught a perch'), 2);
  t.push(line('D', 'caught an eel'), 3);
  expect(t.next(4)!.names).toEqual(['D']);
});
