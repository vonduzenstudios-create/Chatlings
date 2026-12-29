import type { CommandName } from './chat';
import type { ItemId } from './items';
import type { PlaceId } from './layout';
import type { Skill } from './people';

/** What the admin page and the town say to each other. The rules are in src/engine/admin/admin.ts. */

export const ADMIN_SPEEDS = [0.25, 1, 2, 4, 8] as const;
export const MAX_TESTERS = 1000;

/** `who` is a name, in any mix of capitals. */
export type AdminOrder =
  /** Ends whatever is on, and has people gather for this event. */
  | { do: 'event'; id: string }
  /** Races through the countdown. */
  | { do: 'skip' }
  | { do: 'stop' }
  /** Whether events may begin by themselves. */
  | { do: 'hold'; on: boolean }
  | { do: 'add-testers'; count: number }
  | { do: 'remove-testers' }
  /** Whether test players enter every event. */
  | { do: 'testers-join'; on: boolean }
  | { do: 'testers-do'; command: CommandName }
  | { do: 'command'; who: string; command: CommandName }
  | { do: 'coins'; who: string; count: number }
  | { do: 'item'; who: string; item: ItemId }
  | { do: 'level'; who: string; level: number }
  | { do: 'skill'; who: string; skill: Skill; level: number }
  /** Without a name, anybody will do. */
  | { do: 'fight'; who: string; mobs: boolean }
  | { do: 'sea'; foe: 'pirates' | 'kraken' }
  /** `who` or `place` stays on the main camera. With neither, the cameras choose for themselves again. */
  | { do: 'watch'; who?: string; place?: PlaceId }
  /** With none of them, back to what it really is. */
  | { do: 'sky'; season?: string; weather?: string; hour?: number }
  | { do: 'speed'; speed: number }
  | { do: 'reload' };

export interface AdminState {
  /** Real chat, which means that real viewers may be watching. */
  live: boolean;
  /** Stream pages that are open. Null when the town lives in this page. */
  pages: number | null;
  /** 0 to 24. */
  hour: number;
  season: string;
  weather: string;
  /** The season, weather or hour was changed here. */
  visiting: boolean;
  speed: number;
  /** Racing on until the next event starts, or until this one is over. */
  racing: 'start' | 'end' | null;
  held: boolean;
  event: { id: string; name: string; command: string; stage: 'gathering' | 'on' | 'won'; joined: number; /** Until it starts, or until it ends if that is known. */ seconds: number | null } | null;
  /** The event that begins as soon as the present one is over. */
  next: string | null;
  upcoming: { name: string; seconds: number }[];
  events: { id: string; name: string; command: string }[];
  people: { residents: number; players: number; awake: number };
  testers: { here: number; coming: number; leaving: number; join: boolean };
  /** Players and test players, those who are awake first. Not all of them in a big town. */
  names: { name: string; tester: boolean; level: number; doing: string }[];
  watching: string | null;
  /** What came of the latest orders, newest first. */
  log: { n: number; ok: boolean; text: string }[];
}
