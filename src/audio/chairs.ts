import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import type { Vec3 } from '../shared';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/**
 * Musical chairs, where the music is the game. The record has to stop at exactly the moment that everybody on the
 * stage runs for a chair, so the stop is put on the audio clock a little ahead of time.
 */

interface ChairsFacts {
  /** Game time that the music stops. Known as soon as it starts. */
  stopsAt: number;
  /** The record sticks between these two, and plays on. */
  hiccup: [number, number] | null;
  horn: Vec3;
  /** Two people, one chair. */
  final: boolean;
}

/** Seconds ahead that a stop is handed to the audio clock. Longer than a slow frame, and too short to drift. */
const AHEAD = 0.3;

export class ChairsMusic {
  /** Start of the round that the record is playing for. */
  private round: number | null = null;
  private stuck = false;
  private laidOn = false;

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update({ status, time }: Pick<Scene, 'status' | 'time'>) {
    const game = status.game?.id === 'chairs' ? (status.game as GameStatus<ChairsFacts>) : null;
    this.town.loop('vinyl', this.round === null ? 0 : 0.05);
    if (!game || game.stage === 'won') {
      if (this.laidOn) this.jukebox.putAway();
      this.laidOn = false;
      this.round = null;
      return;
    }
    if (!this.laidOn) {
      this.laidOn = true;
      void this.jukebox.layOn();
    }
    const { facts, part, partAt } = game;
    if (part === 'music' && facts && this.round !== partAt && facts.stopsAt - time > 1) {
      this.round = partAt;
      this.stuck = false;
      this.jukebox.needleDown(facts.final);
      this.town.announce('needle', 0.2);
    }
    if (this.round === null) return;
    // The next part has begun without us, for example because the page stood still.
    if (part !== 'music' || !facts) return this.stop(0);
    const { hiccup, stopsAt } = facts;
    if (hiccup && !this.stuck && hiccup[0] - time < AHEAD) {
      this.stuck = true;
      if (hiccup[1] > time) {
        this.jukebox.needleSticks(Math.max(0, hiccup[0] - time), hiccup[1] - time);
        this.town.announce('skip', 0.2, Math.max(0, hiccup[0] - time));
      }
    }
    if (stopsAt - time < AHEAD) this.stop(Math.max(0, stopsAt - time));
  }

  private stop(wait: number) {
    this.jukebox.needleUp(wait);
    this.town.announce('scratch', 0.32, wait);
    this.round = null;
  }
}
