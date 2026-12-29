import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import { BEAT, inWorld, lineup, onField, out, READY, type PullFacts } from '../engine/games/pull/field';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The tug of war: both sides pull by turns and in time, the rope complains, and then somebody goes into the mud. */

/** Seconds into the beat at which the side in the north begins to shout. The pull itself comes with the second syllable. */
const SHOUTS = 0.1;
/** How much faster the band plays when one side has its toes in the mud. */
const HURRY = 0.14;

export class PullSounds {
  private before = 0;
  private creaks = 0;
  private squelches = 0;
  private inMud = new Set<number>();

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, people } = scene, { town, before } = this;
    this.before = time;
    const game = status.game?.id === 'pull' && status.game.stage !== 'gathering' ? (status.game as GameStatus<PullFacts>) : null;
    if (!game?.facts) return void this.inMud.clear();
    const { part, partAt, facts, stage } = game, { front, deep, mud, need } = lineup(facts.most);
    const passed = (moment: number) => moment > before && moment <= time && time - before < 1;

    if (part === 'ready') for (const s of [3, 2, 1]) if (passed(partAt + READY - s)) this.jukebox.drum('blockHigh', 0.45);
    if (part === 'pull') {
      if (passed(partAt)) this.jukebox.drum('crash', 0.35);
      for (const side of [0, 1] as const) {
        const at = SHOUTS + (side * BEAT) / 2, last = Math.floor((time - at) / BEAT) * BEAT + at;
        // Five hundred people are louder than ten, but not fifty times.
        const many = 0.3 + 0.13 * Math.log10(Math.max(1, facts.sides[side]));
        if (passed(last)) town.at(scene, 'heave', { ...inWorld(out(side) * (front + deep / 3), 0), y: 1 }, many, 16 + facts.sides[side] * 0.03);
      }
      if (time >= this.creaks) {
        this.creaks = time + 3 + Math.random() * 5;
        town.at(scene, 'creak', { ...inWorld(facts.rope.along, 0), y: 1 }, 0.25, 12);
      }
    }
    if (stage === 'playing') this.jukebox.hurry(1 + (part === 'pull' ? HURRY * Math.min(1, Math.abs(facts.rope.along) / need) ** 2 : 0));
    if (part === 'drag' && passed(partAt)) {
      town.announce('gasp', 0.16);
      town.at(scene, 'mudSplash', { ...inWorld(out(facts.drag!.loser) * mud.half * 0.6, 0), y: 0 }, 0.7, 22, 0.35);
      town.announce('cheer', 0.3, 1.1);
    }
    // Every one of them goes in with a sound of their own, as far as there is room for it.
    for (const p of people) {
      if (!p.inEvent) continue;
      const at = onField(p.x, p.z), inside = (p.pose === 'slide' || p.pose === 'tumble') && Math.abs(at.along) < mud.half && Math.abs(at.across) < mud.wide;
      if (!inside) this.inMud.delete(p.id);
      else if (!this.inMud.has(p.id)) {
        this.inMud.add(p.id);
        if (time < this.squelches) continue;
        this.squelches = time + 0.09;
        town.at(scene, 'squelch', p, 0.45, 12);
      }
    }
  }
}
