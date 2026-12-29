import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import { headAt, HEAD, type StatuesFacts } from '../engine/games/statues/gaze';
import { POST } from '../engine/sim/crowField';
import type { Vec3 } from '../shared';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/**
 * Statues. There is music while the scarecrow has its back turned, and it stops dead as soon as its head begins to move.
 * After that there is only the creaking of its neck, the wings of a hundred crows, and whoever has to sneeze.
 */

/** Seconds that sounds are handed to the audio clock ahead of time. Longer than a slow frame. */
const AHEAD = 0.3;
/** Metres that the first one has to go when the music starts to hurry. */
const NEAR = 16;

export class StatuesSounds {
  /** The moment at which the record that is playing now has to stop. */
  private stops: number | null = null;
  private laidOn = false;
  private before = 0;
  private caught = -Infinity;
  private nextCaw = 0;

  constructor(private jukebox: Jukebox, private town: TownSounds, private random: () => number = Math.random) {}

  update(scene: Scene) {
    const { status, time, people } = scene, { jukebox, town } = this;
    const { before } = this;
    this.before = time;
    const game = status.game?.id === 'statues' ? (status.game as GameStatus<StatuesFacts>) : null, facts = game?.facts;
    if (!game || game.stage === 'won') {
      if (this.laidOn) jukebox.putAway();
      this.laidOn = false;
      this.stops = null;
      return;
    }
    if (!this.laidOn) {
      this.laidOn = true;
      void jukebox.layOn('statues');
    }
    if (!facts) return;
    /** Is it time to hand over something that happens at this moment? */
    const due = (moment: number) => moment - AHEAD > before && moment - AHEAD <= time && time - before < 1;
    const wait = (moment: number) => Math.max(0, moment - time);

    const until = facts.stopsAt ?? (game.part === 'dash' ? Infinity : 0);
    if (this.stops === null && until - time > 1 && (game.part === 'rise' ? time - game.partAt > 1 : game.part !== 'look')) {
      this.stops = until;
      jukebox.needleDown(facts.toGo < NEAR);
    }
    if (this.stops !== null && until - time < AHEAD) {
      jukebox.needleUp(wait(until));
      this.stops = null;
    }

    const at = (id: number): Vec3 | undefined => people[id];
    const head = headAt(facts, time, at);
    facts.turns.forEach(([from, turn], i) => {
      const next = facts.turns[i + 1];
      if (next && Math.abs(next[1] - turn) > 0.2 && due(from)) {
        // Everybody hears it look round. The way back matters less.
        const closer = next[1] > turn;
        town.announce('neck', closer ? 0.5 : 0.22, wait(from));
        if (next[0] - from > 1.6) town.announce('neck', 0.4, wait(from) + (next[0] - from) * 0.55);
      }
    });
    // All the crows on the walls take off at once.
    if (facts.stopsAt !== null && due(facts.stopsAt + 0.15)) for (const [side, late] of [[-1, 0], [1, 0.25]] as const) town.at(scene, 'flutter', { x: POST.x + side * 18, y: 16, z: POST.z + 24 }, 0.6, 60, wait(facts.stopsAt + 0.15 + late));
    const { close, crow, caught } = facts;
    if (close) for (const moment of [close.from, close.from + 0.7, close.until]) if (due(moment)) town.at(scene, 'neck', head, 0.8, 24, wait(moment));
    const who = crow && people[crow.id];
    if (crow && who) {
      const over = { x: who.x, y: who.y + 2, z: who.z };
      if (due(crow.from - 1.3)) town.at(scene, 'flutter', over, 0.5, 16, wait(crow.from - 1.3));
      if (due(crow.from + 0.9)) town.at(scene, 'caw', over, 0.7, 20, wait(crow.from + 0.9));
      if (due(crow.until)) town.at(scene, 'flutter', over, 0.5, 16, wait(crow.until));
    }
    // One for everybody who is thrown, as long as there aren't too many.
    if (caught && caught.at > this.caught + 0.12) {
      const p = people[caught.id];
      if (p && time - caught.at < 1) town.at(scene, 'sling', { x: p.x, y: p.y + 1, z: p.z }, 0.8, 22, Math.max(0, caught.at + 0.7 - time));
      this.caught = caught.at;
    }
    if (time > this.nextCaw) {
      if (this.nextCaw && game.part !== 'rise') town.at(scene, 'caw', { x: POST.x, y: HEAD.y, z: POST.z }, 0.4, 40);
      this.nextCaw = time + 9 + this.random() * 14;
    }
  }
}
