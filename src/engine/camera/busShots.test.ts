import { expect, it } from 'vitest';
import type { Trip } from '../coach/trips';
import { busPart } from './busShots';

const trip = (there: number, stop: Trip['stop'] = 'crown'): Trip => ({ stop, buses: 1, off: there - 80, there, leaves: null, back: null });

it('leaves the empty train when it was early, and stays when the start is close', () => {
  expect(busPart(trip(100), 145, 105)).toBe('bus-there');
  expect(busPart(trip(100), 145, 113)).toBeNull();
  // Not for a glimpse of something else just before the countdown.
  expect(busPart(trip(100), 122, 113)).toBe('bus-there');
  expect(busPart(trip(100, 'canyon'), 145, 125)).toBe('bus-there');
});
