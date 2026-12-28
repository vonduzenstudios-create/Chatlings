import { cheeseRoll } from './cheese/cheeseRoll';
import type { GameId, GameRules } from './game';

/** Every game there is. To add one, see "Games" in the README. */
export const GAMES: Partial<Record<GameId, GameRules>> = {
  cheese: cheeseRoll,
};
