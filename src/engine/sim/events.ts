import type { Activity, PlaceId } from '../../shared';

/** The small scheduled events in this version. The arena and the beast come later. */
export interface EventDef {
  id: string;
  name: string;
  activity: Activity;
  command: string;
  /** Where it is held, main place first. */
  places: PlaceId[];
  /** How a score reads on the scoreboard. */
  score: (n: number) => string;
  /** Reads after "won the". */
  prize: string;
  /** What the winner did it with. */
  wonWith: (n: number) => string;
}

export const EVENTS: EventDef[] = [
  { id: 'derby', name: 'Fishing derby', activity: 'fish', command: '!fish', places: ['pier', 'beach'], score: (n) => `${n.toFixed(1)} lb`, prize: 'fishing derby', wonWith: (n) => `a ${n.toFixed(1)} lb catch` },
  { id: 'dojo', name: 'Dojo contest', activity: 'train', command: '!train', places: ['dojo'], score: (n) => `${Math.floor(n)} hits`, prize: 'dojo contest', wonWith: (n) => `${Math.floor(n)} hits` },
  { id: 'market', name: 'Market rush', activity: 'work', command: '!work', places: ['market', 'station'], score: (n) => `${Math.floor(n)} coins`, prize: 'market rush', wonWith: (n) => `${Math.floor(n)} coins` },
];

/**
 * Shorter than the 15 minutes planned for the real game, so a test session sees several.
 * `gathers` is how long before the start people can join and make their way there.
 */
export const EVENT_TIMING = { first: 120, every: 360, lasts: 150, gathers: 45 };

export interface ScheduledEvent { def: EventDef; start: number }
export interface OpenEvent {
  def: EventDef;
  start: number;
  end: number;
  /** Everyone who has set out for it since people began to gather. */
  joined: Set<number>;
  scores: Map<number, number>;
}

export class Schedule {
  /** Everything that has not started yet, including one that people are gathering for. */
  upcoming: ScheduledEvent[] = [];
  /** The event people can join now, whether or not it has started. */
  open: OpenEvent | null = null;
  private started = false;
  private count = 0;

  constructor() { this.fill(); }

  /** The event that is under way. */
  get live(): OpenEvent | null { return this.started ? this.open : null; }

  private fill() {
    while (this.upcoming.length < 5) {
      this.upcoming.push({ def: EVENTS[this.count % EVENTS.length], start: EVENT_TIMING.first + this.count * EVENT_TIMING.every });
      this.count++;
    }
  }

  /** Advance to `now`. Returns what changed, if anything did. */
  update(now: number): { gathering?: OpenEvent; started?: OpenEvent; ended?: OpenEvent } {
    if (this.live && now >= this.live.end) {
      const ended = this.live;
      this.open = null;
      this.started = false;
      return { ended };
    }
    if (!this.open && now >= this.upcoming[0].start - EVENT_TIMING.gathers) {
      const { def, start } = this.upcoming[0];
      this.open = { def, start, end: start + EVENT_TIMING.lasts, joined: new Set(), scores: new Map() };
      return { gathering: this.open };
    }
    if (this.open && !this.started && now >= this.open.start) {
      this.upcoming.shift();
      this.fill();
      this.started = true;
      return { started: this.open };
    }
    return {};
  }

  /** Best scores first. */
  static ranking(e: OpenEvent): [number, number][] {
    return [...e.scores].sort((a, b) => b[1] - a[1]);
  }
}
