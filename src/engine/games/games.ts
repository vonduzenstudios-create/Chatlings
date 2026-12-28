import { BEAST_ATTACK } from './beast/beast';
import { CHAIRS } from './chairs/chairs';
import type { GameId, GameRules } from './game';

/** Every game there is. To add one, see "Games" in the README. */
export const GAMES: Partial<Record<GameId, GameRules>> = {
  beast: BEAST_ATTACK,
  chairs: CHAIRS,
};
