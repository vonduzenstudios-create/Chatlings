import type { Activity, PlaceId } from '../../shared';
import type { VenueId } from '../arena/venues';
import type { GameId } from '../games/game';
import type { Season } from './climate';

interface EventBase {
  id: string;
  name: string;
  command: string;
  /** Where it is held, main place first. */
  places: PlaceId[];
  /** Seconds before the start that people can join. */
  gathers: number;
}

/** People keep doing one activity, and whoever does best before time is up wins. */
export interface Contest extends EventBase {
  kind: 'contest';
  activity: Activity;
  /** How a score reads on the scoreboard. */
  score: (n: number) => string;
  /** Reads after "won the". */
  prize: string;
  /** What the winner did it with. */
  wonWith: (n: number) => string;
}

/** A battle in src/engine/arena. It begins with an airship over the town square, and lasts until one fighter is left. */
export interface ArenaEvent extends EventBase {
  kind: 'arena';
  /** Where it is fought, and how: see arena/venues.ts. */
  venue: VenueId;
  /** Reads after "finished 4th in the". */
  prize: string;
}

/** A game with rules of its own, from src/engine/games. Its id is the game's. It lasts until somebody has won. */
export interface GameEventDef extends EventBase {
  kind: 'game';
  id: GameId;
  /** Reads after "finished 4th in the", if that isn't simply its name. */
  prize?: string;
  /** What it is called in these seasons, if it isn't the same all year. The other command still works. */
  seasonal?: Partial<Record<Season, Pick<EventBase, 'name' | 'command'>>>;
}

export type EventDef = Contest | ArenaEvent | GameEventDef;

/**
 * Shorter than the 15 minutes planned for the real game, so a test session sees several.
 * The arena's entries stay open for longer than a contest's; the real game gives them 5 minutes.
 * Whatever is out of town also leaves time for the way there: about a minute to get to the bus station, the cable car or the train, and then
 * the ride itself, which is up to two and a half minutes. events.test.ts sends people to each of them.
 *
 * `forgives` is how long the arena goes on taking entries after its countdown shows zero. The stream reaches
 * viewers a few seconds late, three of them because the picture runs behind the town, so they still see time on the clock. The screen never mentions it. Contests
 * don't need it, because people can join those until the end.
 */
export const EVENT_TIMING = { first: 120, every: 480, lasts: 150, gathers: 45, arenaGathers: 90, gameGathers: 75, forgives: 8 };

/** They come round in this order, contests and games in turn. There are too many games for that, so from the town race on, games follow each other. */
export const EVENTS: EventDef[] = [
  { kind: 'arena', id: 'arena', name: 'Arena', command: '!arena', places: ['square'], gathers: EVENT_TIMING.arenaGathers, venue: 'royale', prize: 'arena' },
  { kind: 'contest', gathers: EVENT_TIMING.gathers, id: 'derby', name: 'Fishing derby', activity: 'fish', command: '!fish', places: ['pier', 'beach'], score: (n) => `${n.toFixed(1)} lb`, prize: 'fishing derby', wonWith: (n) => `a ${n.toFixed(1)} lb catch` },
  { kind: 'game', gathers: EVENT_TIMING.gameGathers, id: 'hide', name: 'Hide and seek', command: '!hide', places: ['square'], prize: 'game of hide and seek' },
  { kind: 'contest', gathers: EVENT_TIMING.gathers, id: 'dojo', name: 'Dojo contest', activity: 'train', command: '!train', places: ['dojo'], score: (n) => `${Math.floor(n)} hits`, prize: 'dojo contest', wonWith: (n) => `${Math.floor(n)} hits` },
  { kind: 'game', id: 'beast', name: 'Beast attack', command: '!defend', places: ['beach', 'square'], gathers: EVENT_TIMING.gameGathers },
  { kind: 'contest', gathers: EVENT_TIMING.gathers, id: 'market', name: 'Market rush', activity: 'work', command: '!work', places: ['market', 'station'], score: (n) => `${Math.floor(n)} coins`, prize: 'market rush', wonWith: (n) => `${Math.floor(n)} coins` },
  { kind: 'arena', id: 'duels', name: 'Duel Cup', command: '!duel', places: ['square'], gathers: EVENT_TIMING.arenaGathers, venue: 'duels', prize: 'Duel Cup' },
  { kind: 'game', id: 'chairs', name: 'Musical chairs', command: '!chairs', places: ['green'], gathers: 180, prize: 'game of musical chairs' },
  { kind: 'contest', gathers: 220, id: 'gold-rush', name: 'Gold rush', activity: 'mine', command: '!mine', places: ['mine'], score: (n) => `${Math.floor(n)} ore`, prize: 'gold rush', wonWith: (n) => `${Math.floor(n)} ore` },
  { kind: 'game', gathers: 210, id: 'ice', name: 'Thin ice', command: '!ice', places: ['crown'], prize: 'thin ice contest' },
  // It is a long walk, so people get more time to come.
  { kind: 'contest', gathers: 80, id: 'timber', name: 'Timber contest', activity: 'chop', command: '!chop', places: ['forest'], score: (n) => `${Math.floor(n)} blows`, prize: 'timber contest', wonWith: (n) => `${Math.floor(n)} blows of the axe` },
  // The whole field walks to the start, right by the town.
  { kind: 'game', id: 'race', name: 'Town race', command: '!race', places: ['track'], gathers: EVENT_TIMING.gameGathers },
  // Swimming, a long bike ride and most of the way round the town. It starts from a deck a good walk west of the town.
  { kind: 'game', id: 'triathlon', name: 'Triathlon', command: '!triathlon', places: ['whalebay'], gathers: 145 },
  { kind: 'game', id: 'paintball', name: 'Paintball', command: '!paintball', places: ['splatter'], gathers: 180, prize: 'paintball match' },
  { kind: 'game', id: 'bulls', name: 'Bull run', command: '!bulls', places: ['station', 'bullring'], gathers: EVENT_TIMING.gameGathers },
  // A round stadium in the hills far to the west.
  { kind: 'game', id: 'cookoff', name: 'The cook-off', command: '!cookoff', places: ['cookoff'], gathers: 190, prize: 'cook-off' },
  { kind: 'arena', id: 'melee', name: 'Grand Melee', command: '!melee', places: ['square'], gathers: EVENT_TIMING.arenaGathers, venue: 'colosseum', prize: 'Grand Melee' },
  { kind: 'game', id: 'gauntlet', name: 'The gauntlet', command: '!gauntlet', places: ['gauntlet'], gathers: 155, prize: 'gauntlet' },
  { kind: 'game', id: 'tomato', name: 'Tomato fight', command: '!tomato', places: ['square'], gathers: EVENT_TIMING.gameGathers,
    seasonal: { summer: { name: 'Water balloon fight', command: '!balloon' }, winter: { name: 'Snowball fight', command: '!snowball' } } },
  { kind: 'game', id: 'cheese', name: 'Cheese roll', command: '!cheese', places: ['cheese'], gathers: 195 },
  { kind: 'game', id: 'skate', name: 'The big shred', command: '!shred', places: ['deepend'], gathers: 200, prize: 'big shred' },
  { kind: 'game', id: 'statues', name: 'Statues', command: '!statues', places: ['crowfield'], gathers: 160, prize: 'game of statues' },
  // The road up to the canyon is a long one.
  { kind: 'game', id: 'pull', name: 'Tug of war', command: '!pull', places: ['canyon'], gathers: 245 },
];

const seasonal = new Map<string, EventDef>();
/** An event as it is called at this time of year. Always the same object for the same season. */
export function inSeason(def: EventDef, season: Season): EventDef {
  const base = EVENTS.find((e) => e.id === def.id) ?? def, own = base.kind === 'game' ? base.seasonal?.[season] : undefined;
  if (!own) return base;
  const key = `${base.id} ${season}`;
  if (!seasonal.has(key)) seasonal.set(key, { ...base, ...own });
  return seasonal.get(key)!;
}

export interface ScheduledEvent { def: EventDef; start: number }
export interface OpenEvent {
  def: EventDef;
  start: number;
  /** The time of year at its start. */
  season: Season;
  /** Infinity for the arena and for games, until there is a winner. */
  end: number;
  /** Everyone who has set out for it since people began to gather. */
  joined: Set<number>;
  /** Everyone who was there and did something while it was on. They all get a prize. The arena keeps its own count. */
  there: Set<number>;
  scores: Map<number, number>;
  /** In a contest: how good a day somebody has, which multiplies what they get done. Drawn when they begin. */
  days: Map<number, number>;
}

export class Schedule {
  /** Everything that has not started yet, including one that people are gathering for. */
  upcoming: ScheduledEvent[] = [];
  /** The event people can join now, whether or not it has started. */
  open: OpenEvent | null = null;
  private started = false;
  private count = 0;
  /** Seconds that everything has been put off by. */
  private late = 0;
  /** While this is true, no event begins by itself: they are all put off. One that was brought forward still does. */
  held = false;
  private forced: ScheduledEvent | null = null;
  private now = 0;

  /** `seasonAt` takes game time. */
  constructor(private seasonAt: (time: number) => Season = () => 'spring') { this.fill(); }

  /** The event that is under way. */
  get live(): OpenEvent | null { return this.started ? this.open : null; }

  private fill() {
    while (this.upcoming.length < 5) {
      this.upcoming.push({ def: EVENTS[this.count % EVENTS.length], start: EVENT_TIMING.first + this.count * EVENT_TIMING.every + this.late });
      this.count++;
    }
  }

  /** For trying things out: puts this event in front of all the others, unless one is open already. */
  bringForward(id: string, now: number): boolean {
    const def = EVENTS.find((e) => e.id === id);
    if (!def || this.open) return false;
    this.forced = { def, start: now + def.gathers };
    this.upcoming.unshift(this.forced);
    const [first, second] = this.upcoming;
    // Leave time for it to finish.
    const wait = first.start + EVENT_TIMING.every - second.start;
    if (wait > 0) {
      for (const e of this.upcoming.slice(1)) e.start += wait;
      this.late += wait;
    }
    return true;
  }

  /** Advance to `now`. Returns what changed, if anything did. */
  update(now: number): { gathering?: OpenEvent; started?: OpenEvent; ended?: OpenEvent } {
    if (this.held) this.putOff(now - this.now);
    this.now = now;
    // What people are gathering for keeps its name, even if a new season begins meanwhile.
    for (const e of this.upcoming) if (this.open?.def !== e.def) e.def = inSeason(e.def, this.seasonAt(e.start));
    if (this.live && now >= this.live.end) {
      const ended = this.live;
      this.open = null;
      this.started = false;
      return { ended };
    }
    if (!this.open && (!this.held || this.upcoming[0] === this.forced) && now >= this.upcoming[0].start - this.upcoming[0].def.gathers) {
      const { def, start } = this.upcoming[0];
      this.open = { def, start, season: this.seasonAt(start), end: def.kind === 'contest' ? start + EVENT_TIMING.lasts : Infinity, joined: new Set(), there: new Set(), scores: new Map(), days: new Map() };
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

  /** Later, by some seconds. Not the event that people are gathering for, nor one that was brought forward. */
  private putOff(seconds: number) {
    const gathering = this.open && !this.started ? this.upcoming[0] : null;
    for (const e of this.upcoming) if (e !== gathering && e !== this.forced) e.start += seconds;
    this.late += seconds;
  }

  /** Forgets the event that people are gathering for. */
  drop() {
    if (!this.open || this.started) return;
    this.upcoming.shift();
    this.fill();
    this.open = null;
  }

  /** Best scores first. */
  static ranking(e: Pick<OpenEvent, 'scores'>): [number, number][] {
    return [...e.scores].sort((a, b) => b[1] - a[1]);
  }
}
