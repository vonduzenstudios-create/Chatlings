import { expect, it } from 'vitest';
import { item } from '../../shared';
import { oneOf } from './loot';

it('names a find the way people would say it', () => {
  expect(oneOf(item('swim-fins'))).toBe('a pair of swim fins');
  expect(oneOf(item('iron-sword'))).toBe('an iron sword');
  expect(oneOf(item('swim-fins'), 'Epic')).toBe('a pair of Epic swim fins');
  expect(oneOf(item('iron-sword'), 'Rare')).toBe('a Rare iron sword');
});
