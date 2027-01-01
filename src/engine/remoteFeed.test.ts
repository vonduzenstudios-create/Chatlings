import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PRIORITY, type TickerLine } from '../shared';
import { RemoteFeed } from './remoteFeed';

interface Socket { onopen(): void; onmessage(m: { data: string }): void }
let sockets: Socket[], wanted: number;
beforeEach(() => {
  [sockets, wanted] = [[], 0];
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', class { static OPEN = 1; readyState = 1; constructor() { sockets.push(this as unknown as Socket); } send() { wanted++; } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const open = () => { const feed = new RemoteFeed('', () => {}); sockets.at(-1)!.onopen(); return feed; };
/** What the town does: whoever asks, every page gets the line. */
const tell = (text: string, priority: number = PRIORITY.progress) => {
  const line: TickerLine = { names: [], text, priority };
  for (const s of sockets) s.onmessage({ data: JSON.stringify({ type: 'line', line }) });
};

it('asks for a line once, and only when there is room for it', () => {
  const page = open();
  expect(page.nextTickerLine()).toBeNull();
  expect(page.nextTickerLine()).toBeNull();
  expect(wanted).toBe(1);
  tell('one');
  expect(page.nextTickerLine()!.text).toBe('one');
  expect(wanted).toBe(1);
});

it('does not fall behind when another page shows the news faster', () => {
  const slow = open(), fast = open();
  for (let i = 1; i <= 100; i++) {
    fast.nextTickerLine();
    tell(`${i}`);
    expect(fast.nextTickerLine()!.text).toBe(`${i}`);
    vi.advanceTimersByTime(4000);
    if (i % 3 === 0) expect(slow.nextTickerLine()!.text).toBe(`${i}`);
  }
});

it('keeps a line that matters over a small one that comes after it, but not for long', () => {
  const page = open();
  tell('Bull run has started', PRIORITY.event);
  tell('caught a perch');
  expect(page.nextTickerLine()!.text).toBe('Bull run has started');
  tell('Bull run has started', PRIORITY.event);
  vi.advanceTimersByTime(60_000);
  expect(page.nextTickerLine()).toBeNull();
});
