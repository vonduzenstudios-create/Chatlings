import type { Scene } from '../engine';
import { partAt } from '../engine/fair/coaster';
import { CAROUSEL, carFrame, RIDES, serpentAt, unitOf, visitOf } from '../engine/fair/rides';
import type { TownSounds } from './town';

/** The rides at Whirligig Pier. Where everything is follows from the time, so only the screams have to ask who is on board. */

const REACH = 26;

export class FairSounds {
  private before = 0;

  constructor(private town: TownSounds) {}

  update(scene: Scene) {
    const { time, people, eye } = scene, { town } = this;
    const before = time - this.before < 1 ? this.before : time;
    this.before = time;
    const passed = (moment: number) => moment > before && moment <= time;
    // From the other end of town none of this can be heard.
    const near = Math.hypot(eye.x - 262, eye.z - 72) < 190;
    let lift = { level: 0, pan: 0 }, rush = { level: 0, pan: 0, v: 0 };
    if (near) for (let train = 0; train < RIDES.coaster.units; train++) {
      const { s, v } = serpentAt(time, train), was = serpentAt(before, train), at = carFrame(s, 2).at, part = partAt(s), h = town.heard(scene, at, 12);
      const { began, since } = visitOf('coaster', train, time), left = began + RIDES.coaster.stays;
      if ((part === 'climb' || part === 'top') && h.level > lift.level) lift = h;
      const loud = h.level * Math.min(1, v / 14);
      if (loud > rush.level) rush = { level: loud, pan: h.pan, v };
      if (passed(began + 1.2) || passed(left - 2.2)) town.at(scene, 'bars', at, 0.35, 14);
      if (passed(began)) town.at(scene, 'airBrakes', at, 0.4, 16);
      // Only those who are on board can scream, and an empty train goes round in silence.
      const on = people.reduce((n, p) => n + Number(p.seat?.ride === 'coaster' && unitOf(p.seat) === train), 0);
      if (!on || since < RIDES.coaster.stays) continue;
      const name = on > 5 ? 'screams' : 'scream', loudness = on > 5 ? 0.75 : 0.5, partBefore = partAt(was.s);
      if (partBefore !== part && (part === 'drop' || part === 'loop' || part === 'hills')) town.at(scene, name, at, loudness * (part === 'hills' ? 0.6 : 1), REACH);
      if (part === 'drop' && town.rested(`drop ${train}`, 1.3) && partBefore === part) town.at(scene, 'scream', at, 0.4, REACH, 0.5);
    }
    town.loop('liftChain', 0.3 * lift.level, lift.pan);
    town.loop('coasterRush', 0.55 * rush.level, rush.pan, 0.7 + rush.v * 0.03);

    // The organ winds down with the carousel, and up again.
    const { since } = visitOf('carousel', 0, time), { stays, every } = RIDES.carousel, organ = near ? town.heard(scene, { ...CAROUSEL, y: 3 }, 11) : { level: 0, pan: 0 };
    const wind = Math.min(1, Math.max(0, (since - stays) / 4)) * Math.min(1, Math.max(0, (every - since) / 4));
    town.loop('carouselOrgan', 0.24 * organ.level * Math.min(1, wind * 1.6), organ.pan, 0.55 + 0.45 * wind);
  }
}
