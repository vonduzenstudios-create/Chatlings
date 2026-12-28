import { PRIORITY, type TickerLine } from '../../shared';

interface Queued extends TickerLine { group?: string; at: number; order: number }

const GROUP_FROM = 3;
const NAMES_SHOWN = 3;
const STALE_AFTER = 90;
const MAX_QUEUED = 400;

/**
 * The ticker's queue: a plain log of names and achievements.
 * Lower priority numbers go first. Within a priority, whoever has waited longest to be named goes first.
 */
export class Ticker {
  private queue: Queued[] = [];
  private lastNamed = new Map<string, number>();
  private order = 0;

  push(line: TickerLine & { group?: string }, now: number) {
    this.queue.push({ ...line, at: now, order: this.order++ });
    if (this.queue.length > MAX_QUEUED) {
      const worst = Math.max(...this.queue.map((q) => q.priority));
      this.queue.splice(this.queue.findIndex((q) => q.priority === worst), 1);
    }
  }

  get waiting() { return this.queue.length; }

  /** The next line to show, or null if there is nothing worth saying. */
  next(now: number): TickerLine | null {
    this.queue = this.queue.filter((q) => q.priority <= PRIORITY.big || now - q.at < STALE_AFTER);
    if (!this.queue.length) return null;
    const heard = (q: Queued) => Math.max(-Infinity, ...q.names.map((n) => this.lastNamed.get(n) ?? -Infinity));
    const best = this.queue.reduce((a, b) => {
      if (a.priority !== b.priority) return a.priority < b.priority ? a : b;
      const ha = heard(a), hb = heard(b);
      if (ha !== hb) return ha < hb ? a : b;
      return a.order < b.order ? a : b;
    });
    const same = best.group ? this.queue.filter((q) => q.group === best.group) : [best];
    const merged = same.length >= GROUP_FROM ? same : [best];
    this.queue = this.queue.filter((q) => !merged.includes(q));
    let names = [...new Set(merged.flatMap((q) => q.names))];
    for (const n of names) this.lastNamed.set(n, now);
    let text = best.text;
    if (merged.length > 1 && names.length > NAMES_SHOWN) {
      text = `and ${names.length - NAMES_SHOWN} more ${text}`;
      names = names.slice(0, NAMES_SHOWN);
    }
    return { priority: best.priority, names, text };
  }
}
