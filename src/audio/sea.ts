import type { Scene } from '../engine';
import { armLine, headAt, TAKES } from '../engine/sea/arms';
import { onShip } from '../engine/sea/charts';
import { attitudeById, BALL_FLIES, type FightStatus, PIRATE_SHIP } from '../engine/sea/fight';
import { travel, underSail } from '../engine/sea/ships';
import type { Vec3 } from '../shared';
import type { Desk } from './desk';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** Ships and what comes after them. Everything has a time in the status, so every sound can come at the right moment. */

/** Guns and beasts carry a long way. */
const REACH = 40;
/** From where the gun hits the slip to the splash, in seconds. */
const INTO_WATER = 4.2;

export class SeaSounds {
  private before = 0;
  private stages = new Map<number, string>();
  private fight: { id: number; phase: string; foes: number } | null = null;

  constructor(private desk: Desk, private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status: { sea }, time, shot } = scene, { town } = this;
    const news = time - this.before < 1, before = news ? this.before : time;
    this.before = time;
    const passed = (moment: number) => moment > before && moment <= time;
    const at = (id: number, p: Vec3): Vec3 | null => { const a = attitudeById(id, sea, time); return a && onShip(a, p); };

    let level = 0, pan = 0;
    const stages = new Map<number, string>();
    for (const ship of sea.ships) {
      const middle = at(ship.id, { x: 0, y: 3, z: 0 })!, { v } = travel(ship.motion, time);
      const h = town.heard(scene, middle, 13), loud = h.level * Math.min(1, v / 5);
      if (loud > level) [level, pan] = [loud, h.pan];
      stages.set(ship.id, ship.stage);
      const changed = news && this.stages.has(ship.id) && this.stages.get(ship.id) !== ship.stage;
      if (changed && (ship.stage === 'leaving' || ship.stage === 'leaving-far')) town.at(scene, 'shipBell', middle, 0.4, 22);
      if (changed && (ship.stage === 'crossing' || ship.stage === 'venturing')) town.at(scene, 'sail', middle, 0.5, 20);
      if (changed && ship.stage === 'nearing') { town.at(scene, 'shipBell', middle, 0.5, REACH); town.at(scene, 'cheer', middle, 0.4, REACH, 0.8); }
      if (ship.motion.leg === 'slide') {
        if (passed(ship.motion.at)) town.at(scene, 'slipway', middle, 0.7, REACH);
        if (passed(ship.motion.at + INTO_WATER)) {
          town.at(scene, 'plunge', middle, 0.9, REACH);
          town.at(scene, 'cheer', middle, 0.4, REACH, 0.5);
        }
      }
      if (underSail(ship, time) && town.rested(`timbers ${ship.id}`, 5)) town.at(scene, 'timbers', middle, 0.16, 11);
      if (ship.sunkAt !== null && passed(ship.sunkAt + 1.5)) town.at(scene, 'slipway', middle, 0.6, REACH);
    }
    this.stages = stages;
    town.loop('underWay', 0.32 * level, pan);
    if (sea.fight) this.battle(scene, sea.fight, passed, at, shot.kind.startsWith('sea-'));
    this.fight = sea.fight && { id: sea.fight.id, phase: sea.fight.phase, foes: sea.fight.foes.left };
  }

  private battle(scene: Scene, f: FightStatus, passed: (moment: number) => boolean, at: (id: number, p: Vec3) => Vec3 | null, starring: boolean) {
    const { town } = this, { time, status: { sea } } = scene, type = sea.ships.find((s) => s.id === f.ship)?.type;
    const was = this.fight?.id === f.id ? this.fight : null, turned = was && was.phase !== f.phase && time - f.phaseAt < 1.5;
    const deck = at(f.ship, { x: 0, y: 3, z: 0 });
    if (!type || !deck) return;
    for (const v of f.volleys) {
      const from = passed(v.at) && at(v.pirates ? PIRATE_SHIP : f.ship, { x: 0, y: 2.5, z: v.z }), to = passed(v.at + BALL_FLIES) && at(f.ship, v.to);
      if (from) town.at(scene, 'cannon', from, 0.8, REACH);
      if (to) town.at(scene, v.to.y > 0.3 ? 'smash' : 'plunge', to, 0.55, 26);
    }
    if (f.kind === 'kraken') {
      const head = at(f.ship, headAt(f.side, type, f.phase, f.phaseAt, time))!;
      if (f.phase === 'sighted' && passed(f.phaseAt + 1)) town.at(scene, 'krakenCall', deck, 0.35, REACH);
      if (f.phase === 'sighted' && passed(f.phaseAt + 8)) {
        town.at(scene, 'krakenCall', head, 0.85, REACH);
        this.desk.duck(0.3, 3);
      }
      for (const arm of f.arms) {
        const tip = () => at(f.ship, armLine(arm, type, time).at(-1)!)!, root = () => at(f.ship, { ...armLine(arm, type, time)[0], y: 0 })!;
        if (arm.act === 'rise' && passed(arm.at + 0.4)) town.at(scene, 'plunge', root(), 0.4, 22);
        if (arm.act === 'raise' && passed(arm.at + 0.2)) town.at(scene, 'swish', tip(), 0.3, 18);
        if (arm.act === 'slam' && passed(arm.at + TAKES.slam)) town.at(scene, 'armSlam', tip(), 0.75, 26);
        if (arm.act === 'toss' && passed(arm.at + TAKES.toss + 1)) town.at(scene, 'plunge', tip(), 0.45, 22);
        if (arm.act === 'sink' && passed(arm.at + 0.05)) town.at(scene, 'krakenHurt', head, 0.6, REACH);
      }
      if (turned && f.phase === 'over') town.at(scene, f.result === 'won' ? 'krakenSinks' : 'krakenCall', head, 0.8, REACH);
    } else if (turned && f.phase === 'fight') town.at(scene, 'timbers', deck, 0.6, 22);
    if (!starring || !turned) return;
    if (f.phase === 'fight') this.jukebox.drum('crash', 0.3);
    if (f.phase === 'over') {
      this.desk.duck(0, 5);
      if (f.result === 'won') {
        this.jukebox.sting('brawlWon', 0.8, 1.5);
        town.announce('smallCheer', 0.3, 1.7);
      } else town.announce('gasp', 0.25, 0.3);
    }
  }
}
