import { PRIORITY, type TickerLine } from '../../shared';

export interface NewLine extends TickerLine {
  /** Lines with the same group can be merged when there are several. */
  group?: string;
  /** How a merged line reads, if that differs: "were born". */
  plural?: string;
  /** Not worth showing from this moment on. */
  until?: number;
  /** Only worth showing while this event is open. See `over`. */
  during?: string;
}
interface Queued extends NewLine { at: number; order: number }

const GROUP_FROM = 3;
const NAMES_SHOWN = 3;
/** Seconds for which something counts as news. In a busy town most small news never gets its turn: better that than all of it late. */
const FRESH_FOR = { big: 120, small: 45 };
const MAX_QUEUED = 400;

/**
 * The ticker's queue: a plain log of names and achievements.
 * Lower priority numbers go first. News of events goes in the order in which it happened. Within the other priorities,
 * whoever has waited longest to be named goes first, with their latest news.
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

  /** An event has closed, so nobody needs to hear any more that they can join it. */
  over(event: string) { this.queue = this.queue.filter((q) => q.during !== event); }

  get waiting() { return this.queue.length; }

  /** The next line to show, or null if there is nothing worth saying. */
  next(now: number): TickerLine | null {
    this.queue = this.queue.filter((q) => now - q.at < (q.priority <= PRIORITY.big ? FRESH_FOR.big : FRESH_FOR.small) && now < (q.until ?? Infinity));
    if (!this.queue.length) return null;
    const heard = (q: Queued) => Math.max(-Infinity, ...q.names.map((n) => this.lastNamed.get(n) ?? -Infinity));
    const best = this.queue.reduce((a, b) => {
      if (a.priority !== b.priority) return a.priority < b.priority ? a : b;
      if (a.priority !== PRIORITY.event) {
        const ha = heard(a), hb = heard(b);
        if (ha !== hb) return ha < hb ? a : b;
        if (a.at !== b.at) return a.at > b.at ? a : b;
      }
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
