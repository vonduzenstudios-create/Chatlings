import { expect, it } from 'vitest';
import { liveliness, said, SILENT } from './chatter';

const talk = (times: number, every: number, from = 0) => { let c = SILENT; for (let i = 0; i < times; i++) c = said(c, from + i * every); return c; };

it('counts whoever chats more, and more lately, as livelier', () => {
  const one = talk(1, 1), many = talk(8, 30);
  expect(liveliness(null, 0)).toBe(0);
  expect(liveliness(one, 0)).toBeGreaterThan(liveliness(SILENT, 0));
  expect(liveliness(many, 210)).toBeGreaterThan(liveliness(one, 0) + 0.2);
  expect(liveliness(many, 1800)).toBeLessThan(liveliness(many, 210) - 0.3);
  expect(liveliness(talk(500, 5), 2500)).toBeLessThanOrEqual(1);
});

it('gives nothing for flooding the chat', () => {
  expect(talk(20, 0.2).said).toBe(1);
});
