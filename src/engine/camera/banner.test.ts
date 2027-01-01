import { expect, it } from 'vitest';
import { Banner, readingTime, type Title } from './banner';

const title = (text: string, note = ''): Title => ({ text, note });
/** What is up at every tenth of a second. */
function watch(wanted: (t: number) => Title | null, seconds: number) {
  const banner = new Banner(), seen: [string, number][] = [];
  for (let i = 0; i < seconds * 10; i++) {
    const text = banner.next(wanted(i / 10), i / 10)?.text ?? '';
    if (seen.at(-1)?.[0] !== text) seen.push([text, i / 10]);
  }
  return { banner, seen };
}

it('leaves a title up until it has been read, also when the picture has moved on', () => {
  const t = title('Dan sneezed', 'And took 13 others down');
  const { seen } = watch((s) => (s < 1 ? t : null), 10);
  expect(seen).toHaveLength(2);
  expect(seen[1][1]).toBeCloseTo(readingTime(t), 0);
});

it('makes the next title wait, but never for long', () => {
  const { seen } = watch((s) => (s < 1 ? title('Hang on, Dan!', 'This is a note with a good number of words') : title('Over the edge!')), 5);
  expect(seen).toEqual([['Hang on, Dan!', 0], ['Over the edge!', 2.5]]);
});

it('counts down without any delay', () => {
  const { seen } = watch((s) => (s < 3 ? title(`${3 - Math.floor(s)}`, 'Take the strain') : title('Go!')), 4);
  expect(seen).toEqual([['3', 0], ['2', 1], ['1', 2], ['Go!', 3]]);
  const banner = new Banner();
  banner.next(title('Town race', 'Starts in 8'), 0);
  expect(banner.next(title('Town race', 'Starts in 7'), 0.5)!.note).toBe('Starts in 7');
});

it('knows when there has been no title for a while', () => {
  const { banner } = watch((s) => (s < 4 ? title('Strike!') : null), 6);
  expect(banner.isQuiet(6)).toBe(false);
  expect(banner.isQuiet(15)).toBe(true);
});
