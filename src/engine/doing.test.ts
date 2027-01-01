import { expect, it } from 'vitest';
import type { Activity } from '../shared';
import { doingOf } from './feed';

it('counts what players who are awake were told to do, most popular first', () => {
  const who = (activity: Activity, userId: string | null = 'viewer', asleep = false) => ({ activity, userId, asleep });
  expect(doingOf([who('mine'), who('fish'), who('fish'), who('train', null), who('train', 'viewer', true), who('home'), who('hangout'), who('chop')])).toEqual([
    { command: 'fish', people: 2 }, { command: 'chop', people: 1 }, { command: 'mine', people: 1 },
  ]);
});
