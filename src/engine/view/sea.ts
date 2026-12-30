import * as THREE from 'three';
import { createKraken, createTentacle, HULLS, makeClock, ShipModel, stageAt, type ShipType, type Tentacle } from '../../models/ships';
import type { Vec3 } from '../../shared';
import type { Person } from '../feed';
import { ARM_THICK, armLine, type ArmStatus, headAt } from '../sea/arms';
import { type Attitude, berthAt, onShip, QUAY, SEA_LEVEL, SLIP } from '../sea/charts';
import { attitudeById, BALL_FLIES, type FightStatus, PIRATE_SHIP, sideBySide, type Volley } from '../sea/fight';
import type { SeaStatus } from '../sea/sea';
import { attitudeOf, gangway, travel, underSail } from '../sea/ships';
import { Puffs } from './games/puffs';
import { afloat } from './water';

/** Everything on the water: ships and the foam they leave behind, the one at the shipyard, pirates, cannonballs and the kraken. */

interface Drawn { model: ShipModel; was: Attitude | null; foam: number; sank: number }
interface Limb { arm: Tentacle; health: number; hitAt: number; slamAt: number; up: boolean }

const BALLS = 10;
const TYPES: ShipType[] = ['tub', 'sloop', 'brig', 'galleon', 'pirate', 'pirate-galleon'];
const SMOKE = ['#e9e6df', '#cfccc6', '#b9b6b1'].map((c) => new THREE.Color(c)), FIRE = new THREE.Color('#ffc46b'), SPLINTER = new THREE.Color('#b0793f');
const FLASH = 0.25;

export class SeaView {
  readonly object = new THREE.Group();
  readonly puffs = new Puffs();
  private clock = makeClock();
  private ships = new Map<number, Drawn>();
  /** Models that nobody sails at the moment, to be used again. */
  private docked: ShipModel[] = [];
  private yard: { type: ShipType; stage: number; model: ShipModel } | null = null;
  /** Every stage of every ship that has been on the slip, to be used again: a town that never stops builds a great many. */
  private stages = new Map<string, ShipModel>();
  private planks: THREE.Mesh[] = [];
  private kraken = createKraken(this.clock);
  private limbs: Limb[] = [];
  private balls: THREE.InstancedMesh;
  private fired = new Set<string>();
  private wet = new Map<number, number>();
  private boil = 0;
  private launched = -1;

  constructor() {
    this.balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshStandardMaterial({ color: '#23262b', roughness: 0.5 }), BALLS);
    this.balls.count = 0;
    this.balls.frustumCulled = false;
    this.kraken.visible = false;
    this.object.add(this.puffs.object, this.kraken, this.balls);
  }

  /** Makes every ship once, so that nothing has to be made when it first comes in sight. */
  *rehearse() {
    for (const type of TYPES) {
      this.docked.push(this.build(type));
      yield;
    }
    for (let i = 0; i < 8; i++) this.limb(i);
    yield;
  }

  private build(type: ShipType) {
    const model = new ShipModel(type, 4, this.clock);
    model.object.visible = false;
    this.object.add(model.object);
    return model;
  }

  private take(type: ShipType): ShipModel {
    const i = this.docked.findIndex((m) => m.type === type);
    return i >= 0 ? this.docked.splice(i, 1)[0] : this.build(type);
  }

  private limb(i: number): Limb {
    let l = this.limbs[i];
    if (l) return l;
    l = this.limbs[i] = { arm: createTentacle(ARM_THICK), health: 1, hitAt: -9, slamAt: 0, up: false };
    l.arm.object.visible = false;
    this.object.add(l.arm.object);
    return l;
  }

  update(dt: number, time: number, sea: SeaStatus, people: readonly Person[], others: readonly Person[], night: number) {
    this.clock.uTime.value = time;
    this.clock.uNight.value = night;
    this.puffs.update(time, night);
    const seen = new Set<number>();
    for (const s of sea.ships) {
      seen.add(s.id);
      const a = attitudeOf(s, time), { v } = travel(s.motion, time), d = this.show(s.id, s.type, a);
      d.model.trim(underSail(s, time) && sea.fight?.ship !== s.id && s.sunkAt === null, dt);
      this.wake(d, a, s.type, s.motion.leg === 'leave-home' || s.motion.leg === 'leave-far' ? -v : v, dt, time);
      if (s.sunkAt !== null && time > s.sunkAt) this.bubble(a, s.type, dt, time, 1);
      if (s.motion.leg === 'slide') this.splashDown(s.id, a, s.type, travel(s.motion, time).s, time);
    }
    const { fight } = sea;
    if (fight?.pirates) {
      const a = attitudeById(PIRATE_SHIP, sea, time);
      if (a) {
        seen.add(PIRATE_SHIP);
        const d = this.show(PIRATE_SHIP, fight.pirates.type, a), { at, leaves, sunkAt } = fight.pirates;
        d.model.trim(time - at < 7 || (leaves !== null && time > leaves), dt);
        this.wake(d, a, fight.pirates.type, d.was ? Math.min(12, Math.hypot(a.x - d.was.x, a.z - d.was.z) / Math.max(dt, 1e-3)) : 0, dt, time);
        d.was = a;
        if (sunkAt !== null && time > sunkAt) this.bubble(a, fight.pirates.type, dt, time, 1);
      }
    }
    for (const [id, d] of this.ships) if (!seen.has(id)) {
      d.model.object.visible = false;
      this.docked.push(d.model);
      this.ships.delete(id);
    }
    this.onTheSlip(sea.yard, time);
    this.gangplanks(sea, time);
    this.volleys(sea, fight, time);
    this.beast(sea, fight, dt, time);
    this.overboard(people, others, time);
  }

  private show(id: number, type: ShipType, a: Attitude): Drawn {
    let d = this.ships.get(id);
    if (d && d.model.type !== type) { d.model.object.visible = false; this.docked.push(d.model); d = undefined; }
    if (!d) {
      this.ships.set(id, (d = { model: this.take(type), was: null, foam: 0, sank: 0 }));
      d.model.setSails(0);
    }
    const { object } = d.model;
    object.visible = true;
    object.position.set(a.x, a.y, a.z);
    object.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
    return d;
  }

  // --- Water ---------------------------------------------------------------

  /** White water at the bow and in its track. */
  private wake(d: Drawn, a: Attitude, type: ShipType, v: number, dt: number, time: number) {
    const { length, beam } = HULLS[type];
    // One on the slip or on its way to the bottom isn't at the waterline.
    const up = a.y - SEA_LEVEL;
    if (up < 0.9 && up > -2.5) afloat.add(a.x, a.z, length * 0.94, beam * 0.92, a.yaw, v);
    if (Math.abs(v) < 0.8) return;
    const ahead = Math.sign(v), fast = Math.min(1, Math.abs(v) / 9);
    d.foam += dt * (6 + 26 * fast);
    for (; d.foam > 1; d.foam--) {
      const side = Math.random() < 0.5 ? -1 : 1, bow = Math.random() < 0.45;
      const p = onShip({ ...a, pitch: 0, roll: 0 }, { x: side * beam * (bow ? 0.12 + Math.random() * 0.3 : Math.random() * 0.42), y: 0, z: ahead * length * (bow ? 0.47 - Math.random() * 0.16 : -0.42 - Math.random() * 0.1) });
      const out = side * (bow ? 1.4 + fast * 1.6 : 0.4), c = Math.cos(a.yaw), s = Math.sin(a.yaw);
      this.puffs.add({ x: p.x, y: -0.36, z: p.z }, { x: c * out, y: bow ? 0.5 + fast * 1.3 : 0.04, z: -s * out }, SMOKE[0], 0.3 + 0.35 * fast, time, bow ? 1.1 : 2.6 + Math.random() * 2, (bow ? 0.8 : 1.3) * (0.6 + beam / 8) * (0.6 + Math.random() * 0.7), bow ? 1.5 : 0);
    }
  }

  private bubble(a: Attitude, type: ShipType, dt: number, time: number, k: number) {
    const { length, beam } = HULLS[type];
    this.boil += dt * 30 * k;
    for (; this.boil > 1; this.boil--) {
      const p = onShip({ ...a, y: 0, pitch: 0, roll: 0 }, { x: (Math.random() - 0.5) * beam * 1.3, y: 0, z: (Math.random() - 0.5) * length });
      if (Math.random() < 0.12) this.puffs.splash(p.x, p.z, time, 1 + Math.random(), 10);
      else this.puffs.foam(p.x, p.z, time, 1.8, 2);
    }
  }

  /** The great splash of a launch. */
  private splashDown(id: number, a: Attitude, type: ShipType, s: number, time: number) {
    if (this.launched === id || s < 8.5) return;
    this.launched = id;
    const { length, beam } = HULLS[type];
    for (let i = 0; i < 14; i++) {
      const p = onShip({ ...a, pitch: 0, roll: 0 }, { x: -beam * 0.55, y: 0, z: ((i + 0.5) / 14 - 0.5) * length * 0.95 });
      this.puffs.splash(p.x, p.z, time + Math.random() * 0.25, 1.6 + beam * 0.16, 26);
    }
  }

  /** Whoever goes over the side makes a splash. */
  private overboard(people: readonly Person[], others: readonly Person[], time: number) {
    for (const p of others) this.dive(p, time);
    for (const p of people) if (p.aboard !== null) this.dive(p, time);
  }

  private dive(p: Person, time: number) {
    if (p.pose !== 'tumble' || !p.visible || p.y > 0.1) return;
    if (time - (this.wet.get(p.id) ?? -9) < 2) return;
    this.wet.set(p.id, time);
    this.puffs.splash(p.x, p.z, time, 1.1, 26);
  }

  // --- The harbour ---------------------------------------------------------

  private onTheSlip({ type, progress, name, empty }: SeaStatus['yard'], time: number) {
    const stage = name ? 4 : Math.min(3, stageAt(progress));
    if (this.yard && (this.yard.type !== type || this.yard.stage !== stage)) {
      const { model } = this.yard;
      this.object.remove(model.object);
      this.yard = null;
      if (time >= empty) this.puffs.dust(SLIP.x, 1.5, SLIP.z0 + HULLS[type].beam / 2, time, HULLS[type].length * 0.4, 40);
    }
    if (!this.yard) {
      const key = `${type} ${stage}`, model = this.stages.get(key) ?? new ShipModel(type, stage, this.clock), { beam, draft } = HULLS[type];
      this.stages.set(key, model);
      model.object.position.set(SLIP.x, SLIP.y + draft, SLIP.z0 + beam / 2);
      model.object.rotation.y = Math.PI / 2;
      this.object.add(model.object);
      this.yard = { type, stage, model };
    }
    this.yard.model.object.visible = time >= empty;
  }

  /** From the jetty up to the rail, for as long as people come and go. */
  private gangplanks({ ships }: SeaStatus, time: number) {
    let n = 0;
    for (const s of ships) {
      const port = s.stage === 'trading' ? 'far' : s.stage === 'boarding' || s.stage === 'calling' || s.stage === 'unloading' || s.stage === 'moored' ? 'home' : null;
      if (!port) continue;
      const mesh = (this.planks[n++] ??= this.plank()), a = attitudeOf(s, time), { side } = berthAt(port, s.motion.berth, s.type);
      const [foot, rail] = gangway(HULLS[s.type], -side, QUAY.y), from = onShip(attitudeOf(s, time, true), foot), to = onShip(a, rail);
      mesh.visible = true;
      mesh.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
      mesh.lookAt(to.x, to.y, to.z);
      mesh.scale.z = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) + 0.5;
    }
    for (let i = n; i < this.planks.length; i++) this.planks[i].visible = false;
  }

  private plank() {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.09, 1), new THREE.MeshStandardMaterial({ color: '#a8743f', roughness: 0.9 }));
    mesh.castShadow = mesh.receiveShadow = true;
    this.object.add(mesh);
    return mesh;
  }

  // --- Pirates -------------------------------------------------------------

  private volleys(sea: SeaStatus, fight: FightStatus | null, time: number) {
    let n = 0;
    if (fight?.pirates) {
      const victim = sea.ships.find((s) => s.id === fight.ship), theirs = attitudeById(PIRATE_SHIP, sea, time);
      if (victim && theirs) {
        const ours = attitudeOf(victim, time), { side, type } = fight.pirates;
        for (const v of fight.volleys) {
          const age = time - v.at;
          if (age < 0 || age > BALL_FLIES + 0.4) continue;
          const [from, to] = this.flight(v, ours, theirs, victim.type, type, side), key = `${fight.id} ${v.at}`;
          if (!this.fired.has(key)) {
            this.fired.add(key);
            this.bang(from, to, time);
          }
          if (age < BALL_FLIES) {
            const u = age / BALL_FLIES;
            if (n < BALLS) this.balls.setMatrixAt(n++, M.makeTranslation(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u + 14 * u * (1 - u), from.z + (to.z - from.z) * u));
          } else if (!this.fired.has(`${key} down`)) {
            this.fired.add(`${key} down`);
            if (to.y < 0.6) this.puffs.splash(to.x, to.z, time, 1.8, 34);
            else this.crash(to, time);
          }
        }
      }
    } else if (this.fired.size) this.fired.clear();
    this.balls.count = n;
    this.balls.instanceMatrix.needsUpdate = n > 0;
  }

  private flight(v: Volley, ours: Attitude, theirs: Attitude, type: ShipType, pirates: ShipType, side: 1 | -1): [Vec3, Vec3] {
    const hull = HULLS[v.pirates ? pirates : type], from = onShip(v.pirates ? theirs : ours, { x: (v.pirates ? -side : side) * hull.beam * 0.52, y: hull.deck + 0.5, z: v.z });
    // Theirs land in the terms of the ship they shoot at, ours in the same terms, wherever the other ship is by then.
    const hit = onShip(ours, v.to), off = v.pirates ? null : onShip(theirs, { x: v.to.x - side * sideBySide(type, pirates), y: v.to.y, z: v.to.z });
    return [from, off ?? hit];
  }

  private bang(from: Vec3, to: Vec3, time: number) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1;
    this.puffs.add(from, { x: (dx / d) * 2, y: 0.2, z: (dz / d) * 2 }, FIRE, 1, time, 0.25, 1.8);
    for (let i = 0; i < 12; i++) this.puffs.add(from, { x: (dx / d) * (2 + Math.random() * 8) + Math.random() - 0.5, y: Math.random() * 1.2, z: (dz / d) * (2 + Math.random() * 8) + Math.random() - 0.5 }, SMOKE[i % 3], 0.65, time + 0.02, 1.4 + Math.random() * 1.6, 1.2 + Math.random() * 1.4);
  }

  private crash(at: Vec3, time: number) {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.3, out = 1 + Math.random() * 4;
      this.puffs.add(at, { x: Math.sin(a) * out, y: 2 + Math.random() * 4.5, z: Math.cos(a) * out }, i % 3 ? SPLINTER : SMOKE[i % 2], 0.9, time, 0.7 + Math.random() * 0.6, i % 3 ? 0.18 + Math.random() * 0.2 : 1.6, i % 3 ? 9.8 : 0);
    }
  }

  // --- The kraken ----------------------------------------------------------

  private beast(sea: SeaStatus, fight: FightStatus | null, dt: number, time: number) {
    const victim = fight?.kind === 'kraken' ? sea.ships.find((s) => s.id === fight.ship) : undefined;
    this.kraken.visible = !!victim;
    if (!fight || !victim) {
      for (const l of this.limbs) l.arm.object.visible = false;
      return;
    }
    // It holds on to the ship, but it doesn't go down with it so soon.
    const ship = attitudeOf({ ...victim, sunkAt: null }, time), still = { ...ship, pitch: 0, roll: 0 };
    const head = headAt(fight.side, victim.type, fight.phase, fight.phaseAt, time), at = onShip(still, head);
    this.kraken.position.set(at.x, at.y, at.z);
    this.kraken.rotation.set(0.05 * Math.sin(time * 0.8), still.yaw + head.yaw, 0.05 * Math.sin(time * 0.6));
    this.kraken.visible = head.up > 0.01;
    if (this.kraken.visible) afloat.add(at.x, at.z, 11 * head.up, 11 * head.up, 0, 0, 1.15);
    const age = time - fight.phaseAt, moving = head.up > 0.01 && head.up < 0.99;
    if (moving || fight.phase === 'sighted') {
      this.boil += dt * (moving ? 40 : 6 + age * 4);
      for (; this.boil > 1; this.boil--) {
        const a = Math.random() * 6.3, r = 3 + Math.random() * 3;
        if (moving && Math.random() < 0.4) this.puffs.splash(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, time, 1.2 + Math.random() * 1.3, 12);
        else this.puffs.foam(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, time, 1.6, 2);
      }
    }
    fight.arms.forEach((arm, i) => this.reach(this.limb(i), arm, still, victim.type, time));
    for (let i = fight.arms.length; i < this.limbs.length; i++) this.limbs[i].arm.object.visible = false;
  }

  private reach(l: Limb, arm: ArmStatus, ship: Attitude, type: ShipType, time: number) {
    const age = time - arm.at;
    l.arm.object.visible = !(arm.act === 'sink' && age > 1.7) && !(arm.act === 'rise' && age < 0);
    if (!l.arm.object.visible) { l.up = false; return; }
    const line = armLine(arm, type, time).map((p, i) => { const w = onShip(ship, p); return (POINTS[i] ??= new THREE.Vector3()).set(w.x, w.y, w.z); });
    // The suckers are towards the ship.
    const c = Math.cos(ship.yaw), s = Math.sin(ship.yaw);
    l.arm.bend(line, UNDER.set(-arm.side * c, -0.6, arm.side * s));
    afloat.add(line[0].x, line[0].z, ARM_THICK * 2.4, ARM_THICK * 2.4, 0, 0, 1.1);
    if (!l.up) {
      l.up = true;
      l.health = arm.health;
      this.puffs.splash(line[0].x, line[0].z, time, 2, 34);
    }
    if (arm.health < l.health) l.hitAt = time;
    l.health = arm.health;
    l.arm.flash(0.35 * Math.max(0, 1 - (time - l.hitAt) / FLASH));
    if (arm.act === 'slam' && age > 0.18 && l.slamAt !== arm.at) {
      l.slamAt = arm.at;
      if (age < 0.8) for (const k of [2, 3, 4, 5]) this.puffs.dust(line[k].x, line[k].y - 0.4, line[k].z, time, 1.1, 7);
      if (age < 0.8) this.crash({ ...line[4] }, time);
    }
    if (arm.act === 'sink' && age < 0.05) this.puffs.splash(line[0].x, line[0].z, time, 2.4, 40);
  }
}

const M = new THREE.Matrix4(), UNDER = new THREE.Vector3(), POINTS: THREE.Vector3[] = [];
