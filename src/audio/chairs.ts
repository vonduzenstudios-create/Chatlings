import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import { layoutOf, STAGE, TIMES, type ChairsFacts } from '../engine/games/chairs/stage';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/**
 * Musical chairs, where the music is the game. The record has to stop at exactly the moment that everybody on the
 * stage runs for a chair, so the stop is put on the audio clock a little ahead of time.
 */

/** Seconds ahead that a stop is handed to the audio clock. Longer than a slow frame, and too short to drift. */
const AHEAD = 0.3;

/** The most that can be told apart. */
const CHAIRS = 14, TRAPDOORS = 5;
/** Seconds from thin air until the horn blows them out again, and until their umbrella opens. */
const BLOWN_AFTER = TIMES.hangs + TIMES.blown, OPENS_AFTER = TIMES.hangs + TIMES.opened;

export class ChairsMusic {
  /** Start of the round that the record is playing for. */
  private round: number | null = null;
  private stuck = false;
  private laidOn = false;
  /** Start of the latest part that has been dealt with. */
  private partAt = 0;

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time } = scene;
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
    if (facts && partAt !== this.partAt) {
      this.partAt = partAt;
      if (time - partAt < 0.8) this.furniture(scene, part, partAt - time, facts);
    }
    if (part === 'music' && facts?.stopsAt && this.round !== partAt && facts.stopsAt - time > 1) {
      this.round = partAt;
      this.stuck = false;
      this.jukebox.needleDown(facts.final);
      this.town.announce('needle', 0.2);
    }
    if (this.round === null) return;
    // The next part has begun without us, for example because the page stood still.
    if (part !== 'music' || !facts?.stopsAt) return this.stop(0);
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

  /** Chairs that come and people that go. `from` is when this part began, in seconds from now. */
  private furniture(scene: Scene, part: string, from: number, { chairs, people }: ChairsFacts) {
    if (part === 'rise') this.town.announce('beamUp', 0.2);
    if (part === 'set') {
      const { seats } = layoutOf(chairs, people), few = Math.min(CHAIRS, chairs);
      for (let k = 0; k < few; k++) {
        const i = Math.floor((k / few) * chairs), { x, z } = seats[i];
        this.town.at(scene, 'chair', { x: STAGE.x + x, y: STAGE.y, z: STAGE.z + z }, 0.42, 16, from + TIMES.placed + (i / chairs) * (TIMES.popped - TIMES.placed));
      }
    }
    if (part === 'out') {
      const out = Math.min(TRAPDOORS, Math.max(1, people - chairs));
      for (let k = 0; k < out; k++) {
        const at = from + TIMES.opens + (k / out) * 0.8, level = 1 / Math.sqrt(out);
        this.town.announce('trapdoor', 0.36 * level, at);
        this.town.announce('sling', 0.4 * level, at + BLOWN_AFTER);
        this.town.announce('umbrella', 0.24 * level, at + OPENS_AFTER);
      }
    }
  }

  private stop(wait: number) {
    this.jukebox.needleUp(wait);
    this.town.announce('scratch', 0.4, wait);
    this.round = null;
  }
}
