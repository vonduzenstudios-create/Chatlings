import type { TickerLine } from './gameEvents';

/** What the engine tells the stream screen. Everything is ready to show; the screen does no game logic. */

/** x and y run from 0 to 1 across the camera view, from its top left. They mark the point just above the head. */
export interface NameTag { id: number; name: string; player: boolean; /** Their chat colour, if they have one. */ color: string | null; x: number; y: number }

export interface CameraInfo {
  /** Changes with every new shot. */
  shot: number;
  /** "The pier" */
  place: string;
  /** One plain sentence about what is happening: "Rook and Bea are arguing about a boat". May be empty. */
  caption: string;
  tags: NameTag[];
}

export interface ScoreRow { name: string; player: boolean; score: string }

export interface StreamState {
  /** Game time in seconds. */
  time: number;
  /** 0 is midnight, 0.5 is noon. */
  dayTime: number;
  main: CameraInfo;
  alt: CameraInfo;
  /** Soonest first. Seconds until each starts. `joined` is null until people can gather for it, then counts them. */
  upcoming: { name: string; command: string; startsIn: number; joined?: number | null }[];
  /** The event going on now, best score first. `joined` counts everyone who has set out for it so far, and never goes down. */
  live: { name: string; command: string; endsIn: number; scores: ScoreRow[]; joined?: number } | null;
  /** A large title over the main camera, for an event's opening and its winner. It is up for as long as this is set. */
  title?: { text: string; note: string } | null;
  population: { residents: number; players: number; asleep: number };
}

export interface StreamSource {
  state(): StreamState;
  /** Takes the next line off the ticker's queue. Ask only when there is room for it. */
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
