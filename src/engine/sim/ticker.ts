import { PRIORITY, type TickerLine } from '../../shared';

export interface NewLine extends TickerLine {
  /** Lines with the same group can be merged when there are several. */
  group?: string;
  /** How a merged line reads, if that differs: "were born". */
  plural?: string;
}
interface Queued extends NewLine { at: number; order: number }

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

  push(line: NewLine, now: number) {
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
    if (same.length < GROUP_FROM) return this.show([best], best.names, best.text, now);
    // Name the ones who have waited longest. The rest are only counted, so they keep their turn for later.
    const everyone = [...new Set(same.sort((a, b) => heard(a) - heard(b) || a.order - b.order).flatMap((q) => q.names))];
    const more = everyone.length - NAMES_SHOWN;
    const text = best.plural ?? best.text;
    return this.show(same, everyone.slice(0, NAMES_SHOWN), more > 0 ? `and ${more} more ${text}` : text, now);
  }

  private show(used: Queued[], names: string[], text: string, now: number): TickerLine {
    this.queue = this.queue.filter((q) => !used.includes(q));
    for (const n of names) this.lastNamed.set(n, now);
    return { priority: used[0].priority, names, text };
  }
}
