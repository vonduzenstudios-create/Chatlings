import type { Activity } from '../../shared';

/** The small scheduled events in this version. The arena and the beast come later. */
export interface EventDef {
  id: string;
  name: string;
  activity: Activity;
  command: string;
  /** How a score reads on the scoreboard. */
  score: (n: number) => string;
  /** What the winner did, for the ticker. */
  won: (n: number) => string;
}

export const EVENTS: EventDef[] = [
  { id: 'derby', name: 'Fishing derby', activity: 'fish', command: '!fish', score: (n) => `${n.toFixed(1)} lb`, won: (n) => `won the fishing derby with a ${n.toFixed(1)} lb catch` },
  { id: 'dojo', name: 'Dojo contest', activity: 'train', command: '!train', score: (n) => `${Math.floor(n)} hits`, won: (n) => `won the dojo contest with ${Math.floor(n)} hits` },
  { id: 'market', name: 'Market rush', activity: 'work', command: '!work', score: (n) => `${Math.floor(n)} coins`, won: (n) => `won the market rush, earning ${Math.floor(n)} coins` },
];

/** Shorter than the 15 minutes planned for the real game, so a test session sees several. */
export const EVENT_TIMING = { first: 120, every: 360, lasts: 150 };

export interface ScheduledEvent { def: EventDef; start: number }
export interface LiveEvent { def: EventDef; start: number; end: number; scores: Map<number, number> }

export class Schedule {
  upcoming: ScheduledEvent[] = [];
  live: LiveEvent | null = null;
  private count = 0;

  constructor(now = 0) { this.fill(now); }

  private fill(now: number) {
    while (this.upcoming.length < 5) {
      this.upcoming.push({ def: EVENTS[this.count % EVENTS.length], start: now + EVENT_TIMING.first + this.count * EVENT_TIMING.every });
      this.count++;
    }
  }

  /** Advance to `now`. Returns what changed, if anything did. */
  update(now: number): { started?: LiveEvent; ended?: LiveEvent } {
    if (this.live && now >= this.live.end) {
      const ended = this.live;
      this.live = null;
      return { ended };
    }
    if (!this.live && now >= this.upcoming[0].start) {
      const { def, start } = this.upcoming.shift()!;
      this.live = { def, start, end: start + EVENT_TIMING.lasts, scores: new Map() };
      this.fill(0);
      return { started: this.live };
    }
    return {};
  }

  /** Best scores first. */
  static ranking(e: LiveEvent): [number, number][] {
    return [...e.scores].sort((a, b) => b[1] - a[1]);
  }
}
