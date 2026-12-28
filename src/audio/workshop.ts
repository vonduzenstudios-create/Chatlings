import type { Sound } from './effects/dsp';
import { fulfil, type Order } from './effects/orders';

/**
 * Where sounds are made. Some take a fifth of a second, which would hold up the picture, so a worker makes them
 * beside the page, one at a time.
 */

interface Job { order: Order; done(sound: Sound): void }

const hire = () => new Worker(new URL('./effects/worker.ts', import.meta.url), { type: 'module' });

export class Workshop {
  /** Wanted right now, and wanted some day. */
  private now: Job[] = [];
  private later: Job[] = [];
  private busy: Job | null = null;
  private worker: Worker | null = null;

  constructor(hireWorker: () => Worker = hire) {
    try {
      this.worker = hireWorker();
      this.worker.onmessage = ({ data }: MessageEvent<Sound>) => this.finish(data);
      this.worker.onerror = (e) => this.alone(e.message);
    } catch (error) {
      this.alone(error);
    }
  }

  make(order: Order, soon = false): Promise<Sound> {
    return new Promise((done) => {
      (soon ? this.now : this.later).push({ order, done });
      if (!this.busy) this.next();
    });
  }

  stop() {
    this.now = [];
    this.later = [];
    this.worker?.terminate();
  }

  private next() {
    this.busy = this.now.shift() ?? this.later.shift() ?? null;
    if (this.busy) this.start(this.busy);
  }

  private start({ order }: Job) {
    if (this.worker) this.worker.postMessage(order);
    // Without a worker the page has to do it, with a pause after each one.
    else setTimeout(() => this.finish(fulfil(order, Math.random)), 30);
  }

  private finish(sound: Sound) {
    const job = this.busy;
    this.next();
    job?.done(sound);
  }

  /** The worker didn't turn up. Whatever it was asked for still has to be made. */
  private alone(why: unknown) {
    console.warn('Sounds are made on the page, because the worker could not start', why);
    this.worker?.terminate();
    this.worker = null;
    if (this.busy) this.start(this.busy);
  }
}
