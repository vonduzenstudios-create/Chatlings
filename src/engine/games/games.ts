import { BEAST_ATTACK } from './beast/beast';
import { BULL_RUN } from './bulls/bullRun';
import { CHAIRS } from './chairs/chairs';
import { cheeseRoll } from './cheese/cheeseRoll';
import { COOKOFF } from './cookoff/cookoff';
import type { GameId, GameRules } from './game';
import { GAUNTLET } from './gauntlet/gauntlet';
import { HIDE } from './hide/hide';
import { ICE } from './ice/ice';
import { PAINTBALL } from './paintball/paintball';
import { TUG_OF_WAR } from './pull/pull';
import { RACE } from './race/race';
import { TRIATHLON } from './triathlon/triathlon';
import { SKATE } from './skate/skate';
import { TOMATO } from './tomato/tomato';
import { STATUES } from './statues/statues';

/** Every game that can be played. A new one needs a line here, one in EVENTS and one in the list of commands. */
export const GAMES: Partial<Record<GameId, GameRules>> = {
  beast: BEAST_ATTACK,
  bulls: BULL_RUN,
  chairs: CHAIRS,
  cheese: cheeseRoll,
  cookoff: COOKOFF,
  gauntlet: GAUNTLET,
  hide: HIDE,
  ice: ICE,
  paintball: PAINTBALL,
  pull: TUG_OF_WAR,
  race: RACE,
  skate: SKATE,
  tomato: TOMATO,
  triathlon: TRIATHLON,
  statues: STATUES,
};
