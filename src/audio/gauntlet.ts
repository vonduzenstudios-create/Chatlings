import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import { BOUNCERS, BRIDGE, bridgeY, FINISH, inWorld, laneAt, onCourse, STRETCHES, type GauntletFacts } from '../engine/games/gauntlet/course';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The gauntlet: motors, blows, bouncers, bridges and the bell. Screams, splashes and feet are in town.ts, with everybody else's. */

/** Blows and bounces that may be heard each second. In a big crowd there are far more. */
const BLOWS = 5;
/** How much faster the band plays by the time that somebody is at the bell, over the last metres. */
const HURRY = 0.2, LAST = 14;

export class GauntletSounds {
  private before = 0;
  private budget = BLOWS;
  private told = 0;
  private bouncing = new Set<number>();
  private flips: (number | null)[] = [];

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, people } = scene, { before, town } = this;
    this.before = time;
    const facts = status.game?.id === 'gauntlet' ? (status.game as GameStatus<GauntletFacts>).facts : null;
    if (!facts?.hits) {
      this.bouncing.clear();
      this.flips = [];
      return;
    }
    const passed = (moment: number) => moment > before && moment <= time && time - before < 1;
    this.budget = Math.min(BLOWS, this.budget + Math.min(1, Math.max(0, time - before)) * BLOWS);
    if (passed(facts.wakesAt)) town.announce('machines', 0.34);
    for (const s of [3, 2, 1]) if (passed(facts.goAt - s)) this.jukebox.drum('blockHigh', 0.45);
    if (passed(facts.goAt)) {
      this.jukebox.drum('crash', 0.35);
      town.announce('cheer', 0.3);
    }
    if (facts.wonAt !== null && passed(facts.wonAt + 0.8)) {
      town.announce('summitBell', 0.5);
      town.announce('cheer', 0.4);
    }
    for (const h of facts.hits) {
      const p = people[h.id];
      if (h.at <= this.told || time - h.at > 0.6 || !p || this.budget < 1) continue;
      this.budget--;
      town.at(scene, h.by === 'fish' ? 'slap' : h.by === 'ball' ? 'boing' : 'wallop', p, 0.6, 14);
    }
    if (facts.hits.length) this.told = Math.max(this.told, facts.hits[0].at);
    for (const p of people) {
      const { s } = onCourse(p.x, p.z), on = p.pose === 'wobble' && s > STRETCHES[3].from && s < STRETCHES[3].to && p.y > BOUNCERS.top - 0.5;
      if (on === this.bouncing.has(p.id)) continue;
      this.bouncing[on ? 'add' : 'delete'](p.id);
      if (!on || this.budget < 1) continue;
      this.budget -= 0.7;
      town.at(scene, 'boing', p, 0.42, 11);
    }
    facts.flips.forEach((at, lane) => {
      if (at === null || at === this.flips[lane]) return;
      this.flips[lane] = at;
      const middle = (STRETCHES[2].from + STRETCHES[2].to) / 2, place = { ...inWorld(middle, laneAt(lane)), y: bridgeY(middle) };
      if (at - time > 0) town.at(scene, 'creak', place, 0.6, 18);
      if (at - time > -0.5) town.at(scene, 'haymaker', place, 0.4, 18, Math.max(0, Math.min(BRIDGE.warns, at - time)));
    });
    this.jukebox.hurry(1 + HURRY * Math.min(1, Math.max(0, 1 - (FINISH - facts.lead) / LAST)));
  }
}
