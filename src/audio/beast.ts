import type { Scene } from '../engine';
import { actAt, beastAt, blowOf, type Act, type BeastFacts } from '../engine/games/beast/moves';
import type { GameStatus } from '../engine/games/game';
import { BEAST } from '../models/catalogue';
import type { OneShot } from './effects/library';
import type { Desk } from './desk';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The beast. Everything it does is an act whose times are known, so every sound can come at the right moment. */

/** It is large, so it carries. */
const REACH = 45;
/** While it stands by the monument, everybody fights harder, and the band joins in. */
const FURY = 1.12;

export class BeastSounds {
  private before = 0;

  constructor(private desk: Desk, private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time } = scene, { town } = this;
    const before = time - this.before < 1 ? this.before : time;
    this.before = time;
    const game = status.game?.id === 'beast' ? (status.game as GameStatus<BeastFacts>) : null;
    const facts = game?.facts;
    if (!facts?.acts.length) return town.loop('beastBreath', 0);
    const passed = (moment: number) => moment > before && moment <= time;
    const now = actAt(facts.acts, time), b = beastAt(facts.acts, time), place = { x: b.x, y: b.y + 6, z: b.z };
    const gone = facts.leaves !== null && time > facts.leaves;
    const { level, pan } = town.heard(scene, place, 30);
    town.loop('beastBreath', gone || now.clip === 'collapse' ? 0 : 0.36 * level, pan);
    for (const act of facts.acts) for (const [at, name, loud] of soundsOf(act)) if (passed(at)) {
      town.at(scene, name, place, loud, REACH, 0, 0.06);
      if (name === 'beastRoar' || name === 'beastFalls') this.desk.duck(0.3, name === 'beastRoar' ? 1.8 : 5);
    }
    if (now.clip === 'walk') {
      // Opposite corners come down together, twice in every round.
      const half = BEAST.clips.walk.seconds / 2 / now.pace, step = (t: number) => Math.floor((t - now.at) / half);
      if (time > now.at && step(time) > step(Math.max(before, now.at - 0.001))) {
        town.at(scene, 'beastStep', { x: b.x, y: b.y, z: b.z }, 0.62, REACH);
        if (b.z > 50) town.at(scene, 'plunge', { x: b.x, y: 0, z: b.z }, 0.4, REACH);
      }
    }
    if (facts.train !== null && passed(facts.train)) {
      town.at(scene, 'trainWhistle', place, 0.4, REACH);
      town.at(scene, 'haymaker', place, 0.9, REACH);
      town.at(scene, 'clang', place, 0.7, REACH);
    }
    if (facts.leaves !== null && passed(facts.leaves)) town.announce(facts.lost ? 'plunge' : 'beamUp', 0.3);
    this.jukebox.hurry(game!.part === 'stand' ? FURY : 1);
  }
}

/** What can be heard of one act: when, what, and how loud. */
function soundsOf(act: Act): [at: number, name: OneShot, level: number][] {
  const { at, pace, clip } = act, blow = blowOf(act);
  switch (clip) {
    case 'rise': return [[at + 0.05, 'beastRises', 0.6], [at + 3.9 / pace, 'beastRoar', 0.6]];
    // Its jaw is open from a third of the way in.
    case 'roar': return [[at + 0.75 / pace, 'beastRoar', 0.9]];
    case 'stomp': return [[blow!.time, 'beastStomp', 0.9]];
    case 'swipe': return [[blow!.time - 0.45, 'beastSwipe', 0.7]];
    case 'hurt': return [[at + 0.02, 'beastHurt', 0.7]];
    case 'collapse': return [[at + 0.02, 'beastFalls', 0.95]];
    default: return [];
  }
}
