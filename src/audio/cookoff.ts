import type { Scene } from '../engine';
import { chefAt, HISS, type CookoffFacts } from '../engine/games/cookoff/gaze';
import { OPENING } from '../engine/games/cookoff/cookoff';
import { KITCHEN, passAngle, polar } from '../engine/games/cookoff/kitchen';
import type { GameStatus } from '../engine/games/game';
import type { Desk } from './desk';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The cook-off. The hiss is the most important sound, because it says that it is time to hide. All that he does is planned ahead, so it can come right on time. */

/** He is large, so he carries. */
const REACH = 34;
/** People who may be heard turning to stone each second. */
const STONES = 7;
/** How much faster the band plays when time is nearly up. */
const HURRY = 1.12;

export class CookoffSounds {
  private before = 0;
  private stone = new Set<number>();
  private budget = STONES;
  private dishes: number[] = [];

  constructor(private desk: Desk, private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, people } = scene, { before, town } = this, dt = Math.min(1, Math.max(0, time - before));
    this.before = time;
    const game = status.game?.id === 'cookoff' && status.game.stage !== 'gathering' ? (status.game as GameStatus<CookoffFacts>) : null, facts = game?.facts;
    if (!game || !facts) { this.stone.clear(); this.dishes = []; return; }
    const passed = (moment: number) => moment > before && moment <= time && time - before < 1;
    const chef = chefAt(facts, time), mouth = { x: chef.x, y: chef.y + 4, z: chef.z }, { began, cook, ends } = facts;
    if (passed(began + OPENING.lid - 0.05)) town.announce('lid', 0.5);
    if (passed(began + OPENING.up)) town.announce('gasp', 0.32);
    if (passed(began + OPENING.roar)) { town.at(scene, 'beastRoar', mouth, 0.6, REACH, 0, 0); this.desk.duck(0.4, 1.6); }
    if (passed(cook)) { town.announce('serviceBell', 0.3); town.announce('cheer', 0.34); }
    for (const g of facts.glares) {
      if (passed(g.from)) { town.at(scene, 'snakes', mouth, 0.85, REACH, 0, 0.06); this.desk.duck(0.55, HISS + 0.6); }
      if (passed(g.hit)) town.at(scene, 'glare', mouth, 0.5, REACH, 0, 0.05);
    }
    if (facts.stone) {
      if (passed(facts.stone[0])) { town.at(scene, 'petrified', mouth, 1, REACH, 0, 0); town.announce('cheer', 0.45, 0.5); }
      if (passed(facts.stone[1])) { town.at(scene, 'crumbles', mouth, 0.8, REACH); town.at(scene, 'shouts', mouth, 0.8, REACH, 0.6); }
    }
    // Between two glares he has a word with everybody.
    const playing = game.part === 'cook' || game.part === 'rush';
    if (playing && time > cook && chef.hiss < 0.05 && !chef.stone && town.rested('chef shouts', 2.6)) town.at(scene, 'shouts', mouth, 0.55, 20, 0.3);
    this.budget = Math.min(STONES, this.budget + dt * STONES);
    for (const p of people) {
      if (!p.inEvent || p.stone < 0.5) { if (this.stone.size) this.stone.delete(p.id); continue; }
      if (this.stone.has(p.id)) continue;
      this.stone.add(p.id);
      if (this.budget < 1) continue;
      this.budget--;
      town.at(scene, 'petrified', { x: p.x, y: p.y + 1, z: p.z }, 0.7, 16);
    }
    facts.dishes.forEach((n, i) => {
      if (n > (this.dishes[i] ?? n) && town.rested('service', 0.5)) town.at(scene, 'serviceBell', { ...polar(KITCHEN.pass, passAngle(i, facts.dishes.length)), y: 1.2 }, 0.2, 12);
      this.dishes[i] = n;
    });
    if (passed(ends)) { town.announce('airHorn', 0.3); town.announce('cheer', 0.3, 0.7); }
    for (const t of facts.tastes) {
      if (passed(t.at)) town.at(scene, 'slurp', mouth, 0.7, REACH);
      if (passed(t.at + 0.8)) town.announce('cheer', 0.3);
    }
    if (game.stage === 'playing') this.jukebox.hurry(game.part === 'rush' ? HURRY : 1);
  }
}
