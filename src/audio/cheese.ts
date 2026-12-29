import type { Scene } from '../engine';
import type { CheeseFacts } from '../engine/games/cheese/cheeseRoll';
import { wheelAt, wheelInWorld } from '../engine/games/cheese/wheel';
import type { GameStatus } from '../engine/games/game';
import { SNAP, TRAP_AT } from '../engine/sim/cheeseHill';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The cheese roll. The cheese does most of the talking. Whoever falls over is in town.ts, with everybody else. */

/** Where the band starts to hurry, where the race ends, in metres, and how much faster it plays by then. */
const HURRY = { from: 138, to: 178, by: 0.24 };

export class CheeseSounds {
  private before = 0;
  private legs = new Set<number>();
  /** The highest that the wheel has been since it was last on the ground. */
  private leapt = 0;
  private hitsUntil = -Infinity;
  private nextHit = 0;

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, people } = scene, { town } = this;
    const before = this.before;
    this.before = time;
    const game = status.game?.id === 'cheese' ? (status.game as GameStatus<CheeseFacts>) : null;
    const facts = game?.facts;
    if (!facts?.legs.length) {
      town.loop('wheel', 0);
      this.legs.clear();
      return;
    }
    const passed = (moment: number) => moment > before && moment <= time && time - before < 1;

    const wheel = wheelAt(facts.legs, time), place = wheelInWorld(wheel);
    const { level, pan } = town.heard(scene, place, 24);
    const rolling = wheel.air > 0.05 ? 0 : wheel.kind === 'roll' ? Math.min(1, wheel.speed / 14) : wheel.kind === 'spin' ? 0.45 : 0;
    town.loop('wheel', 0.75 * level * rolling, pan, 0.7 + 0.6 * Math.min(1, wheel.speed / 20));
    if (wheel.air > 0.05) this.leapt = Math.max(this.leapt, wheel.air);
    else if (this.leapt) {
      town.at(scene, 'wheelThud', place, 0.35 + 0.35 * Math.min(1, this.leapt / 1.7), 26);
      this.leapt = 0;
    }
    for (const leg of facts.legs) {
      if (leg.kind !== 'topple' || this.legs.has(leg.at) || time < leg.at) continue;
      this.legs.add(leg.at);
      if (time - leg.at < 0.3) town.at(scene, 'wheelTopples', place, 0.6, 26, 0, 0);
    }

    for (const { id, at } of facts.hits) {
      if (at <= this.hitsUntil) continue;
      const p = time - at < 1 && time >= this.nextHit ? people.find((q) => q.id === id) : null;
      if (!p) continue;
      this.nextHit = time + 0.14;
      town.at(scene, 'wheelHit', { x: p.x, y: p.y + 1, z: p.z }, 0.6, 18);
      town.say(scene, p, 'ouch', 0.5);
    }
    this.hitsUntil = facts.hits.reduce((latest, h) => Math.max(latest, h.at), this.hitsUntil);

    for (const s of [3, 2, 1]) if (passed(facts.letGo - s)) this.jukebox.drum('blockHigh', 0.45);
    if (passed(facts.letGo)) {
      this.jukebox.drum('crash', 0.35);
      town.announce('cheer', 0.3);
    }
    if (facts.wonAt !== null && passed(facts.wonAt)) town.announce('cheer', 0.4);
    if (facts.wonAt !== null && passed(facts.wonAt + SNAP.after)) town.at(scene, 'trapSnap', { ...TRAP_AT, y: TRAP_AT.y + 5 }, 0.8, 40, 0, 0);
    this.jukebox.hurry(1 + HURRY.by * Math.min(1, Math.max(0, (facts.lead - HURRY.from) / (HURRY.to - HURRY.from))));
  }
}
