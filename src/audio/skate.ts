import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import { READY, type SkateFacts } from '../engine/games/skate/skate';
import { FLOOD, FOAM, outOf, POOL, SPOUT } from '../engine/skate/pool';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The Deep End: wheels on tiles whenever anybody skates there, and during the big shred the tap, the plughole and the judges. */

/** The mouth of the tap. */
const TAP = { x: POOL.x, y: POOL.rim + 6, z: POOL.z + 34 };
const HOLE = { x: POOL.x, y: 1, z: POOL.z };
/** Pulls at the handles, in seconds after somebody first touches them. */
const PULLS = [0.15, 1.15, 2.15];
/** Boards that may be heard coming down each second. */
const BOARDS = 7;
/** How much faster the band plays with only a few of them left. */
const HURRY = 0.12;

export class SkateSounds {
  private before = 0;
  private budget = BOARDS;
  private up = new Set<number>();
  private rolling = new Set<number>();
  private spat = 0;
  private inFoam = new Set<number>();

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, people, eye } = scene, { before, town } = this;
    this.before = time;
    this.boards(scene, Math.min(1, Math.max(0, time - before)));
    const game = status.game?.id === 'skate' && status.game.stage !== 'gathering' ? (status.game as GameStatus<SkateFacts>) : null, facts = game?.facts;
    const flood = facts?.tapAt != null ? time - facts.tapAt : -1;
    const water = flood > FLOOD.comes - 0.3 && flood < FLOOD.sinks + 0.5 ? town.heard(scene, TAP, 34) : null;
    town.loop('torrent', water ? 0.5 * water.level : 0, water?.pan ?? 0);
    if (!game || !facts) return;
    const passed = (moment: number) => moment > before && moment <= time && time - before < 1, { part, partAt } = game, [name] = part.split('-');
    if (part === 'ready') for (const s of [3, 2, 1]) if (passed(partAt + READY - s)) this.jukebox.drum('blockHigh', 0.45);
    if (passed(facts.goAt)) {
      this.jukebox.drum('crash', 0.4);
      town.announce('cheer', 0.34);
    }
    if (facts.tapAt !== null) {
      for (const [i, at] of PULLS.entries()) if (passed(facts.tapAt + at)) town.announce('tapCreak', 0.3 + i * 0.05);
      if (passed(facts.tapAt + FLOOD.comes)) town.announce('gasp', 0.3);
      if (passed(facts.tapAt + FLOOD.gone - 2.6)) town.at(scene, 'gurgle', HOLE, 0.9, 40, 0, 0);
    }
    if (game.stage === 'playing') this.jukebox.hurry(1 + (part === 'flood' || part === 'slippery' ? HURRY * Math.min(1, 12 / Math.max(4, game.left)) : 0));
    for (const { at } of facts.spat) if (at > this.spat && time - at < 0.6 && town.rested('spout', 0.16)) town.at(scene, 'pipePop', SPOUT, 0.7, 16);
    if (facts.spat.length) this.spat = Math.max(this.spat, facts.spat[0].at);
    const jump = facts.jumps.at(-1);
    if (jump && passed(partAt)) {
      if (name === 'air') town.announce('gasp', 0.22);
      if (name === 'land') town.announce(jump.lands ? 'cheer' : 'gasp', 0.4);
    }
    if (jump && name === 'score') {
      jump.marks.forEach((_, i) => { if (passed(partAt + 0.35 + i * 0.7)) town.announce('verdict', 0.3); });
      if (passed(partAt + 2) && jump.marks.reduce((a, b) => a + b, 0) >= 21) town.announce('cheer', 0.35);
    }
    for (const p of people) {
      const inside = p.pose === 'hide' && p.inEvent && Math.hypot(p.x - FOAM.x, p.z - FOAM.z) < FOAM.r + 1;
      if (!inside) this.inFoam.delete(p.id);
      else if (!this.inFoam.has(p.id)) {
        this.inFoam.add(p.id);
        if (Math.hypot(p.x - eye.x, p.z - eye.z) < 60 && town.rested('foam', 0.12)) town.at(scene, 'foamPlop', p, 0.5, 11);
      }
    }
  }

  /** Whoever has a board under their feet, whether there is an event or not. */
  private boards(scene: Scene, dt: number) {
    const { town, up, rolling } = this, { people, eye } = scene;
    this.budget = Math.min(BOARDS, this.budget + dt * BOARDS);
    let level = 0, pan = 0;
    if (Math.hypot(eye.x - POOL.x, eye.z - POOL.z) < 130) for (const p of people) {
      const on = p.board && p.visible && p.pose.startsWith('skate') && outOf(p.x, p.z) < POOL.r + 0.2, air = on && p.y > POOL.rim + 0.25;
      if (on && !air) {
        const h = town.heard(scene, p, 8);
        level += h.level ** 2;
        pan += h.level ** 2 * h.pan;
        if (up.has(p.id) && this.budget >= 1) {
          this.budget--;
          town.at(scene, 'boardLands', p, 0.5, 10);
        }
      } else if (!on && rolling.has(p.id) && (p.pose === 'tumble' || p.pose === 'swim') && this.budget >= 1) {
        this.budget--;
        town.at(scene, 'boardClatter', p, 0.45, 10);
      }
      if (air) up.add(p.id); else up.delete(p.id);
      if (on) rolling.add(p.id); else rolling.delete(p.id);
    }
    // Added up like any noise, so a hundred of them are louder than ten, but not ten times.
    town.loop('wheels', Math.min(0.42, 0.3 * Math.sqrt(level)), level ? pan / level : 0);
  }
}
