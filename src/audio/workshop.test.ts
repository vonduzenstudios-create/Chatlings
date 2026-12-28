import { expect, it, vi } from 'vitest';
import type { Order } from './effects/orders';
import { Workshop } from './workshop';

const step = (version: number): Order => ({ kind: 'shot', name: 'stone', version });

class PretendWorker {
  asked: Order[] = [];
  onmessage: (e: { data: Float32Array }) => void = () => {};
  onerror: (e: { message: string }) => void = () => {};
  postMessage(order: Order) { this.asked.push(order); }
  terminate() {}
  answer() { this.onmessage({ data: new Float32Array(3) }); }
}

it('makes one sound at a time, and first what is needed now', async () => {
  const worker = new PretendWorker(), shop = new Workshop(() => worker as unknown as Worker);
  const done: string[] = [];
  void shop.make(step(0)).then(() => done.push('first'));
  void shop.make(step(1)).then(() => done.push('some day'));
  void shop.make({ kind: 'voice', of: 7, words: 'ouch' }, true).then(() => done.push('ouch'));
  expect(worker.asked).toHaveLength(1);
  for (let i = 0; i < 3; i++) { worker.answer(); await Promise.resolve(); }
  expect(done).toEqual(['first', 'ouch', 'some day']);
  expect(worker.asked).toHaveLength(3);
});

it('makes the sounds on the page when there is no worker', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const refused = new Workshop(() => { throw new Error('not here'); });
  expect((await refused.make(step(0))).length).toBeGreaterThan(1000);
  const worker = new PretendWorker(), shop = new Workshop(() => worker as unknown as Worker);
  const waiting = [shop.make(step(0)), shop.make({ kind: 'voice', of: 3, words: 'calm' })];
  worker.onerror({ message: 'gone' });
  for (const sound of await Promise.all(waiting)) expect(sound.some((v) => v !== 0)).toBe(true);
  expect(warn).toHaveBeenCalledTimes(2);
  warn.mockRestore();
});
