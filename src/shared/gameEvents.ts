import type { ItemId } from './items';
import type { Skill } from './people';

export interface PersonRef { id: number; name: string; player: boolean }

export type GameEventKind =
  | 'born' | 'home' | 'level' | 'catch' | 'dig' | 'timber' | 'strike' | 'loot' | 'bank' | 'dish' | 'meal' | 'friends' | 'rivals' | 'scuffle'
  | 'knockout' | 'medal' | 'prize' | 'game' | 'sneak' | 'tame' | 'pack' | 'deliver' | 'sail' | 'ship' | 'run' | 'rescue' | 'forge' | 'shop' | 'built' | 'ride' | 'skate' | 'explore' | 'pray' | 'faith'
  | 'event-start' | 'event-lead' | 'event-end';

/** Lower numbers are shown first on the ticker. `everyday` is a player's ordinary catch or meal. Whatever residents do comes as `filler`, unless it is big. */
export const PRIORITY = { event: 1, big: 2, milestone: 3, progress: 4, everyday: 5, filler: 6 } as const;

/** Something that really happened in the town. The ticker, diaries and website are all made from these. */
export interface GameEvent {
  /** Game time in seconds. */
  at: number;
  kind: GameEventKind;
  who: PersonRef[];
  /** Plain statement of fact that reads on from the names: "reached Fishing 50". */
  text: string;
  place: string;
  priority: number;
  /** Events with the same group can be merged on a busy ticker: "Ada, Bram and 6 more reached Fishing 50". */
  group?: string;
  skill?: Skill;
  level?: number;
  item?: ItemId;
}

export interface TickerLine {
  /** Shown in bold, first. */
  names: string[];
  text: string;
  priority: number;
}
