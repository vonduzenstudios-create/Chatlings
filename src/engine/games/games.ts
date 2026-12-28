import type { GameId, GameRules } from './game';
import { ICE } from './ice/ice';

/** Every game there is. To add one, see "Games" in the README. */
export const GAMES: Partial<Record<GameId, GameRules>> = {
  ice: ICE,
};
