import { BEAST_ATTACK } from './beast/beast';
import { BULL_RUN } from './bulls/bullRun';
import { CHAIRS } from './chairs/chairs';
import { cheeseRoll } from './cheese/cheeseRoll';
import type { GameId, GameRules } from './game';
import { HIDE } from './hide/hide';
import { ICE } from './ice/ice';
import { TUG_OF_WAR } from './pull/pull';
import { RACE } from './race/race';

/** Every game that can be played. A new one needs a line here, one in EVENTS and one in the list of commands. */
export const GAMES: Partial<Record<GameId, GameRules>> = {
  beast: BEAST_ATTACK,
  bulls: BULL_RUN,
  chairs: CHAIRS,
  cheese: cheeseRoll,
  hide: HIDE,
  ice: ICE,
  pull: TUG_OF_WAR,
  race: RACE,
};
