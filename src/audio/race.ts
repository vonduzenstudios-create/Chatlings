import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import type { RaceFacts } from '../engine/games/race/race';
import { HOME_STRAIGHT, LAP } from '../engine/run/track';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The town race: the countdown, the start, and a band that hurries on the home straight. Feet and falls are in town.ts, with everybody else's. */

/** How much faster the band plays by the time that somebody wins. */
const HURRY = 0.2;

export class RaceSounds {
  private before = 0;

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update({ status, time }: Scene) {
    const { before, town } = this;
    this.before = time;
    const facts = status.game?.id === 'race' ? (status.game as GameStatus<RaceFacts>).facts : null;
    if (!facts) return;
    const passed = (moment: number) => moment > before && moment <= time && time - before < 1;
    for (const s of [3, 2, 1]) if (passed(facts.goAt - s)) this.jukebox.drum('blockHigh', 0.45);
    if (passed(facts.goAt)) {
      this.jukebox.drum('crash', 0.35);
      town.announce('cheer', 0.3);
    }
    if (facts.wonAt !== null && passed(facts.wonAt)) town.announce('cheer', 0.4);
    this.jukebox.hurry(1 + HURRY * Math.min(1, Math.max(0, 1 - (LAP - facts.lead) / HOME_STRAIGHT)));
  }
}
