import type { Scene } from '../engine';
import type { BullFacts } from '../engine/games/bulls/bullRun';
import { bullAt, herdAt, LOOP, onRoute, RING_GATE } from '../engine/games/bulls/herd';
import type { GameStatus } from '../engine/games/game';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The bull run: hooves, tempers, and whoever goes up in the air. */

/** How far the herd can be heard, in metres. */
const REACH = 34;
/** How much faster the band plays by the time they reach the ring. */
const HURRY = 0.2;

export class BullSounds {
  private before = 0;

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time } = scene, { town } = this;
    const before = time - this.before < 1 ? this.before : time;
    this.before = time;
    const facts = status.game?.id === 'bulls' ? (status.game as GameStatus<BullFacts>).facts : null;
    if (!facts) return;
    const { legs, charges, bulls, opens, tossed } = facts;
    const passed = (moment: number) => moment > before && moment <= time;
    const where = (i: number) => { const b = bullAt(legs, charges, i, time), p = onRoute(b.s, b.u); return { x: p.x, y: p.y + 1, z: p.z }; };
    for (const s of [3, 2, 1]) if (passed(opens - s)) this.jukebox.drum('blockHigh', 0.45);
    if (passed(opens)) {
      this.jukebox.drum('crash', 0.35);
      town.at(scene, 'haymaker', where(0), 0.5, REACH);
      town.announce('cheer', 0.3);
    }
    const herd = herdAt(legs, time);
    // A few of them are enough to sound like all of them.
    if (herd.v > 1.5) for (let i = 0; i < Math.min(5, bulls); i++) {
      const beat = 0.21 + i * 0.017;
      if (Math.floor((time + i * 0.07) / beat) > Math.floor((before + i * 0.07) / beat)) town.at(scene, 'wheelThud', where(i), 0.2, REACH, 0, 0.12);
    }
    // Now and then one has something to say, more often while they stand still.
    const every = herd.v < 0.5 ? 2.3 : 4.1;
    if (Math.floor(time / every) > Math.floor(before / every)) town.at(scene, 'moo', where(Math.floor(time / every) % bulls), 0.5, REACH, 0, 0.1);
    for (const c of charges) if (passed(c.at + 0.1)) town.at(scene, 'snort', where(c.bull), 0.6, REACH);
    for (const { id, at } of tossed) if (passed(at)) {
      const p = scene.people[id];
      if (!p) continue;
      town.at(scene, 'haymaker', p, 0.65, REACH);
      if (herd.s > RING_GATE && p.visible) town.announce('smallCheer', 0.25);
    }
    this.jukebox.hurry(1 + HURRY * Math.min(1, Math.max(0, herd.s / LOOP)));
  }
}
