import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import { BEAT, FIELD, inWorld, lineup, out, READY, type PullFacts } from '../engine/games/pull/field';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The tug of war: both sides pull by turns and in time, the rope complains, and then somebody goes over the edge. */

/** Seconds into the beat at which the side in the west begins to shout. The pull itself comes with the second syllable. */
const SHOUTS = 0.1;
/** How much faster the band plays when one side has its toes over the edge. */
const HURRY = 0.14;

export class PullSounds {
  private before = 0;
  private creaks = 0;
  private thuds = 0;
  private landed = new Set<number>();
  private screams = 0;
  private screamed = new Set<number>();

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, people } = scene, { town, before } = this;
    this.before = time;
    const game = status.game?.id === 'pull' && status.game.stage !== 'gathering' ? (status.game as GameStatus<PullFacts>) : null;
    if (!game?.facts) { this.landed.clear(); this.screamed.clear(); return; }
    const { part, partAt, facts, stage } = game, { front, deep } = lineup(facts.most), { need } = facts;
    const passed = (moment: number) => moment > before && moment <= time && time - before < 1;

    if (part === 'ready') for (const s of [3, 2, 1]) if (passed(partAt + READY - s)) this.jukebox.drum('blockHigh', 0.45);
    if (part === 'pull') {
      if (passed(partAt)) this.jukebox.drum('crash', 0.35);
      for (const side of [0, 1] as const) {
        const at = SHOUTS + (side * BEAT) / 2, last = Math.floor((time - at) / BEAT) * BEAT + at;
        // Five hundred people are louder than ten, but not fifty times.
        const many = 0.3 + 0.13 * Math.log10(Math.max(1, facts.sides[side]));
        if (passed(last)) town.at(scene, 'heave', { ...inWorld(out(side) * (front + deep / 3), 0), y: FIELD.y + 1 }, many, 16 + facts.sides[side] * 0.03);
      }
      if (time >= this.creaks) {
        this.creaks = time + 3 + Math.random() * 5;
        town.at(scene, 'creak', { ...inWorld(facts.rope.along, 0), y: FIELD.y + 1 }, 0.25, 12);
      }
    }
    if (stage === 'playing') this.jukebox.hurry(1 + (part === 'pull' ? HURRY * Math.min(1, Math.abs(facts.rope.along) / need) ** 2 : 0));
    if (part === 'drag' && passed(partAt)) {
      town.announce('gasp', 0.16);
      town.announce('cheer', 0.3, 1.1);
    }
    // On the way down they scream, the first of them always, and the others as far as they can be told apart.
    for (const p of people) {
      if (!p.inEvent || !(p.pose === 'tumble' || p.pose === 'panic') || p.y > FIELD.y - 2 || p.y < FIELD.y - 40 || this.screamed.has(p.id)) continue;
      this.screamed.add(p.id);
      if (time < this.screams) continue;
      const many = part === 'drag' && facts.most > 60;
      this.screams = time + (many ? 1.1 : 0.45);
      town.at(scene, many ? 'screams' : 'scream', p, many ? 0.6 : 0.42, 26);
    }
    // Every one of them lands with a sound of their own, as far as there is room for it. The first of a round make the largest splash.
    if (part === 'ready') this.landed.clear();
    for (const p of people) {
      if (!p.inEvent || p.pose !== 'floored' || p.y > FIELD.y - 5 || this.landed.has(p.id)) continue;
      const first = !this.landed.size;
      this.landed.add(p.id);
      if (time < this.thuds && !first) continue;
      this.thuds = time + 0.09;
      town.at(scene, first ? 'mudSplash' : 'squelch', p, first ? 0.75 : 0.45, first ? 60 : 26);
    }
  }
}
