import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import type { PaintballFacts } from '../engine/games/paintball/paintball';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** Paintball: the countdown, the pop of the guns, and what comes at the other end. */

/** Shots, and hits on things, that may be heard each second. In a big game there are far more of them. */
const SHOTS = 13;

export class PaintballSounds {
  private before = 0;
  private budget = SHOTS;
  private fired = new Map<number, number>();
  private hits = new Set<string>();
  private teams = 0;

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, people, eye } = scene, { before, town } = this;
    this.before = time;
    const facts = status.game?.id === 'paintball' ? (status.game as GameStatus<PaintballFacts>).facts : null;
    if (!facts) {
      if (this.fired.size || this.hits.size) { this.fired.clear(); this.hits.clear(); }
      this.teams = 0;
      return;
    }
    const passed = (moment: number) => moment > before && moment <= time && time - before < 1;
    this.budget = Math.min(SHOTS, this.budget + Math.min(1, Math.max(0, time - before)) * SHOTS);
    if (facts.coloured > this.teams) town.announce('paintPop', 0.4);
    this.teams = facts.coloured;
    if (facts.goAt !== null) {
      for (const s of [3, 2, 1]) if (passed(facts.goAt - s)) this.jukebox.drum('blockHigh', 0.45);
      if (passed(facts.goAt)) town.announce('airHorn', 0.32);
    }
    for (const { id, at } of facts.splats) {
      const key = `${id}/${at}`;
      if (this.hits.has(key)) continue;
      this.hits.add(key);
      if (time - at < 1 && people[id]) town.at(scene, 'paintHit', people[id], 0.75, 13);
    }
    const near = people.filter((p) => p.shot?.missile === 'paint' && this.fired.get(p.id) !== p.shot.at);
    const far = (p: (typeof people)[0]) => Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
    for (const p of near.sort((a, b) => far(a) - far(b))) {
      const shot = p.shot!;
      this.fired.set(p.id, shot.at);
      if (time - shot.at > 0.5 || this.budget < 1) continue;
      this.budget--;
      town.at(scene, 'paintGun', p, 0.42, 10);
      if (shot.hits === null) town.at(scene, 'paintMiss', shot, 0.35, 8, Math.max(0, shot.lands - time));
    }
  }
}
