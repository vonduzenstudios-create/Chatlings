import type { FaithId } from './faiths';
import type { CommandName } from './chat';
import type { FightStyle } from './fighting';
import type { TickerLine } from './gameEvents';
import type { Grade } from './items';
import type { Medal } from './people';

/** What the engine tells the stream screen. Everything is ready to show; the screen does no game logic. */

/** x and y run from 0 to 1 across the camera view, from its top left. They mark the point just above the head. */
export interface NameTag { id: number; name: string; player: boolean; level: number; /** What they believe in, for the ring around their level. */ faith: FaithId | null; x: number; y: number }

export interface CameraInfo {
  /** Changes with every new shot. */
  shot: number;
  /** "The pier" */
  place: string;
  /** One plain sentence about what is happening: "Rook and Bea are arguing about a boat". May be empty. */
  caption: string;
  tags: NameTag[];
}

export interface ScoreRow { name: string; player: boolean; score: string; /** From 0 to 1, where 1 is the best score so far. */ share: number }

/**
 * The one graph that fills the events panel while an event is on, so that the state of the whole event can be read at a glance. It has
 * to work for 5 people and for 1,000: the people who are mentioned are only ever the few at the front, or the last few left.
 */
export type EventChart =
  /** How many are left out of how many: a ring that runs out, with a piece of its own for each person as long as there are few. */
  | { kind: 'ring'; left: number; of: number; /** Under the number: "still dry". */ label: string; /** The last few, once there are only that many. */ names: ChartName[] }
  /** Teams against each other, always in the same order. */
  | { kind: 'columns'; /** The value of a full column. */ full: number; columns: { name: string; color: string; value: number; /** What a column that runs out began with. */ of?: number }[] }
  /**
   * A race, seen from above: everybody on their way to the finish at the right end. `dots` has how far each of them has come, from 0 to 1,
   * and where they are across the track. Its first ones are `front`, in the order of their places. In a large field not everybody has a dot.
   */
  | { kind: 'race'; front: ChartName[]; dots: [far: number, across: number][] }
  /** The few with the best scores, best first. `share` runs from 0 to 1. */
  | { kind: 'bars'; bars: (ChartName & { share: number; text: string; medal?: Medal })[] };
export interface ChartName { name: string; player: boolean }
/** So many bars fit into the panel, and so many names under a ring or a race. */
export const MOST_BARS = 4, MOST_NAMES = 3;
/** And so many things that players are doing, while there is no event. */
export const MOST_DOING = 5;

/** The arena battle, from the moment entries close until the winner has had their cheer. */
export interface ArenaState {
  /** The name of the event. */
  name: string;
  phase: 'lift-off' | 'drop' | 'fight' | 'won';
  /** How many are still standing, out of how many went up. */
  left: number;
  entered: number;
  /** The last few who are standing, once there are only that many. */
  last: ChartName[];
  /** Seconds until the storm starts to close in, or until it stops. Null when there is no storm. */
  storm: { closing: boolean; seconds: number } | null;
  /** In a cup of duels: which round it is, and the seconds until it is over, or until the next one begins. */
  round?: { name: string; fighting: boolean; seconds: number } | null;
  /** Latest first. `by` is null when the storm did it. */
  knockouts: { name: string; player: boolean; by: string | null }[];
  winner: string | null;
}

export interface DuelSide { name: string; color: string; people: number; wins: number }

/** The game that is being played, such as hide and seek. Shown at the top of the events panel, in place of the countdown. */
export interface GameBoard {
  name: string;
  /** A number that the graph doesn't show already: "240 m". Often empty. */
  value: string;
  /** A few words under the name, and a word or two under the number. Either may be empty. */
  note: string;
  until: string;
  chart: EventChart;
  /** One large bar along the top of the main camera, such as the beast's health. `value` runs from 1 down to 0. */
  bar?: {
    name: string;
    value: number;
    text: string;
    /** A thin line under it for how far something has come, from 0 to 1. */
    way?: { value: number; text: string };
  };
  /** Two sides against each other, across the top of the main camera. */
  duel?: {
    sides: [DuelSide, DuelSide];
    /** Who is ahead, from -1, where the left side wins, to 1. */
    at: number;
    /** Rounds that it takes to win. */
    wins: number;
  };
}

export interface BrawlFighter {
  name: string;
  player: boolean;
  level: number;
  /** What they believe in, for the ring around their level. */
  faith: FaithId | null;
  /** 1 is unhurt, 0 is knocked out. */
  health: number;
  selfDefense: number;
  toughness: number;
  /** Street fights before this one. */
  won: number;
  lost: number;
  /** How they fight. */
  style: FightStyle;
}

/** One side of a mob battle. Whoever owns the mobs is the fighter on the same side, whose `health` is that of the mob that is out. */
export interface MobTeam {
  /** The one that is out: "Kevin", "Boltbeard". */
  name: string;
  kind: string;
  grade: Grade;
  /** Health of each, from 0 to 1, in the order that they come out. */
  team: number[];
  /** Which of them is out. */
  now: number;
  taming: number;
  /** Mob battles won before this one. */
  won: number;
}

/** The street fight that the main camera is on. */
export interface BrawlState {
  /** Different for every fight. */
  id: number;
  /** They square up, they fight, and then one of them is on the ground. */
  phase: 'face-off' | 'fight' | 'over';
  /** Seconds until the fight has to end. Null before it starts and once it is over. */
  left: number | null;
  /** What it is about. Reads on from "over": "the last bun". */
  about: string;
  /** In the order they stand in the picture, from left to right. */
  fighters: [BrawlFighter, BrawlFighter];
  winner: 0 | 1 | null;
  /** Coins that the winner took. Usually 0. */
  taken: number;
  /** When their mobs settle it instead of their fists. */
  mobs: {
    teams: [MobTeam, MobTeam];
    /** What one of them is doing, or has just done. `id` is different for each move, and `missed` is false until it does. */
    move: { id: number; side: 0 | 1; name: string; missed: boolean } | null;
  } | null;
}

/** Who won what in the event that has just ended. */
export interface EventResults {
  /** "Fishing derby" */
  event: string;
  /** Where everybody won or lost together: "The town wins". */
  together?: string;
  /** The team that won, where people played in teams: "The Red team". `coins` is for each of them, and everybody on it got gold. Then `medals` is empty. */
  team?: { name: string; people: number; coins: number };
  /** Best first. `coins` is what each of them got. */
  medals: { medal: Medal; name: string; player: boolean; coins: number }[];
  /** Everyone after the medals. `coins` is for each person. */
  brackets: { label: string; people: number; coins: number }[];
}

export interface StreamState {
  /** Game time in seconds. */
  time: number;
  /** 0 is midnight, 0.5 is noon. */
  dayTime: number;
  /** Ready to show: "Winter", "Snow". */
  season: string;
  weather: string;
  main: CameraInfo;
  alt: CameraInfo;
  /** Soonest first. Seconds until each starts. `joined` is null until people start gathering for it. */
  upcoming: { name: string; command: string; startsIn: number; joined: number | null }[];
  /** The latest people to enter the arena or a game, newest first. Empty unless entries are open. `ago` is in seconds. */
  entrants: { name: string; player: boolean; ago: number }[];
  /** Coins to be won in the event that people can join now. It grows with everyone who joins. Null when there is none. */
  pool: number | null;
  /** Shown for a while after each event. */
  results: EventResults | null;
  arena: ArenaState | null;
  /** Null while people are still gathering for a game. */
  board: GameBoard | null;
  brawl: BrawlState | null;
  /** What a ship's crew is fighting on the main camera. Shown like the bar of a game. */
  foe: GameBoard['bar'] | null;
  /** The event going on now, best score first. For the arena and for games `endsIn` is 0, because nobody knows. */
  live: { name: string; command: string; endsIn: number; /** Everyone who has set out for it since it opened. Never goes down. */ joined: number; scores: ScoreRow[] } | null;
  /** A large title over the main camera, for openings and winners. Only the note changes during a countdown. */
  title: { text: string; note: string } | null;
  population: {
    residents: number; players: number; asleep: number;
    /** What the players who are awake have been told to do, and how many are at it: most first, at most `MOST_DOING`. */
    doing: { command: CommandName; people: number }[];
  };
  /** What the whole town is building together. `wood`, `stone` and `share`, which is both, run from 0 to 1. */
  project: { title: string; wood: number; stone: number; share: number; /** At work on it now. */ builders: number } | null;
}

export interface StreamSource {
  state(): StreamState;
  /** Takes the next line off the ticker's queue, or null if there is none yet. Ask only when there is room for it, so that it is still news when it shows. */
  nextTickerLine(): TickerLine | null;
}

/**
 * The stream screen. It draws panels over one full-size 3D canvas and leaves two see-through windows.
 * The engine draws each camera behind its window, wherever the layout puts it.
 */
export interface StreamUi {
  mainView: HTMLElement;
  altView: HTMLElement;
  /** Called once a frame. */
  update(state: StreamState): void;
}
