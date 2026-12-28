import { expect, it } from 'vitest';
import { ITEMS } from '../../shared';
import { oneOf } from './loot';

it('names a find the way people would say it', () => {
  expect(oneOf(ITEMS['swim-fins'])).toBe('a pair of swim fins');
  expect(oneOf(ITEMS['iron-sword'])).toBe('an iron sword');
  expect(oneOf(ITEMS['swim-fins'], 'Epic')).toBe('a pair of Epic swim fins');
  expect(oneOf(ITEMS['iron-sword'], 'Rare')).toBe('a Rare iron sword');
});
