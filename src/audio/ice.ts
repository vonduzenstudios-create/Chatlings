import type { Scene } from '../engine';
import { GIVES_WAY, ICE_TOP, iceField, type IceFacts } from '../engine/games/ice/field';
import type { GameStatus } from '../engine/games/game';
import type { Desk } from './desk';
import type { TownSounds } from './town';

/** Thin ice: the lake cracks, creaks, and goes to pieces. The people on it are in town.ts, with everybody else. */

/** Floes that may be heard breaking each second. In a big game far more of them do. */
const FLOES = 3.5;
/** Seconds ahead that single big moments are handed to the audio clock. */
const AHEAD = 0.4;

export class IceSounds {
  private budget = FLOES;
  private before = 0;
  /** Floes whose end has been dealt with, by the time of it. */
  private told = new Map<number, number>();
  private announced = new Set<number>();

  constructor(private desk: Desk, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, eye } = scene;
    const passed = Math.min(1, Math.max(0, time - this.before));
    this.before = time;
    const game = status.game?.id === 'ice' ? (status.game as GameStatus<IceFacts>) : null;
    const facts = game?.facts;
    if (!facts) {
      this.told.clear();
      this.announced.clear();
      return;
    }
    this.budget = Math.min(FLOES, this.budget + passed * FLOES);
    this.once(facts.cracksAt, time, (wait) => this.town.announce('bolt', 0.45, wait));
    this.once(facts.shelfGoesAt, time, (wait) => this.town.announce('iceShelf', 0.42, wait));
    // It freezes over again.
    if (facts.closesAt < 1e9) this.once(facts.closesAt, time, (wait) => this.town.announce('frost', 0.3, wait));
    if (facts.bolt) this.once(facts.bolt.at, time, (wait) => {
      this.desk.duck(0.15, 2.2 + wait);
      this.town.announce('bolt', 0.5, wait);
    });
    const { floes } = iceField(facts.seed, facts.players);
    const news = facts.breaks.filter(([floe, at]) => this.told.get(floe) !== at && at - time < GIVES_WAY);
    if (!news.length) return;
    const far = ([floe]: [number, number]) => Math.hypot(floes[floe].x - eye.x, floes[floe].z - eye.z);
    for (const one of news.sort((a, b) => far(a) - far(b))) {
      const [floe, at] = one, { x, z } = floes[floe];
      this.told.set(floe, at);
      if (at < time || this.budget < 1) continue;
      this.budget--;
      // A little late is fine for the creaks, but not for the end of them.
      if (at - time > 0.6) this.town.at(scene, 'iceCreak', { x, y: ICE_TOP, z }, 0.42, 17, 0, 0);
      this.town.at(scene, 'iceBreak', { x, y: ICE_TOP, z }, 0.62, 20, at - time);
    }
  }

  /** Something that happens at one moment, unless it is long gone. */
  private once(at: number, time: number, sound: (wait: number) => void) {
    if (this.announced.has(at) || at - time > AHEAD) return;
    this.announced.add(at);
    if (time - at < 0.7) sound(Math.max(0, at - time));
  }
}
