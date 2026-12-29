import * as THREE from 'three';
import type { Field, PlaceOptions } from '../../../shared';
import type { GameStatus } from '../../games/game';
import { chairsFor, labelFor, TIMES, type ChairsFacts } from '../../games/chairs/stage';
import { ARM, ARM_RESTS, armYaw, CASE, CRANK, GROUPS, HALL, HORN, LIP, makesRoom, RECORD, rowsOf, SHELL, shellAt } from '../../games/chairs/venue';
import type { Audience } from '../audience';

/**
 * The parts of the Grand Gramophone that move, and the people in its seats. It stands there all the time, playing or not.
 * The record turns, the arm comes down on it and the horn nods for as long as there is music, and all of it stops at once.
 */

/** Radians per second: the record, and the crank on its side. */
const SPINS = 0.62, CRANKS = 2.4;
/** How far the arm is lifted between two tunes, and how fast it comes down and goes up, in radians per second. */
const LIFTED = -0.135, FALLS = 0.32, SNAPS = 0.85;
/** Radians per second that it swings to the side. */
const SWINGS = 0.24;
const REST_AT = { x: ARM.x + Math.sin(ARM_RESTS) * (ARM.long - 5), z: ARM.z + Math.cos(ARM_RESTS) * (ARM.long - 5) };
const towards = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, to - from));
const TIPS = Array.from({ length: SHELL.ribs + 1 }, (_, i) => shellAt(SHELL.from + (i / SHELL.ribs) * (SHELL.to - SHELL.from), 1));

export interface Playing {
  game: GameStatus | null;
  facts: ChairsFacts | null;
  /** Height of the label. */
  deck: number;
  /** Is there music right now, and where in its beat is it? The beat goes from 0 to 1. */
  sounds: boolean;
  beat: number;
  stuck: boolean;
  night: number;
}

export class Gramophone {
  readonly object = new THREE.Group();
  private record: number;
  private horn: number;
  private arm: number;
  private crank: number;
  private spin = 0;
  private speed = 0;
  private wound = 0;
  private swing = ARM_RESTS;
  private lift = -0.02;
  private droop = 0;
  private groups: number[];
  /** A large pearl on the tip of every rib, that lights up in time with the music. */
  private pearls = new THREE.InstancedMesh(new THREE.SphereGeometry(1.15, 18, 12), new THREE.MeshBasicMaterial(), TIPS.length);
  private color = new THREE.Color();

  constructor(private field: Field, private audience: Audience) {
    const add = (model: string, x: number, y: number, z: number) => field.add(model, { x: HALL.x + x, y, z: HALL.z + z, yaw: 0, seed: 1 });
    add('gramophone_tower', ARM.x, CASE.top, ARM.z);
    add('gramophone_rest', REST_AT.x, CASE.top, REST_AT.z);
    this.record = add('gramophone_record', 0, 6, 0);
    this.horn = add('gramophone_horn', HORN.foot.x, HORN.foot.y, HORN.foot.z);
    this.arm = add('gramophone_arm', ARM.x, ARM.y, ARM.z);
    this.crank = add('gramophone_crank', CRANK.x, CRANK.y, CRANK.z);
    this.groups = GROUPS.map(([from, to], i) => audience.add(rowsOf(from, to), { full: 0.88, seed: 40 + i }));
    const at = new THREE.Matrix4();
    TIPS.forEach(({ x, y, z }, i) => {
      this.pearls.setMatrixAt(i, at.makeTranslation(HALL.x + x, y, HALL.z + z));
      this.pearls.setColorAt(i, this.color.set(0xffffff));
    });
    this.pearls.computeBoundingSphere();
    this.object.add(this.pearls);
  }

  update(dt: number, time: number, { game, facts, deck, sounds, beat, stuck, night }: Playing) {
    const { field } = this, on = !!game && game.stage !== 'gathering', out = game?.part === 'out' || game?.part === 'scramble';
    const put = (handle: number, x: number, y: number, z: number, more: Partial<PlaceOptions>) => field.move(handle, { x: HALL.x + x, y, z: HALL.z + z, yaw: 0, ...more });

    // The record takes a moment to get going, and stops dead.
    this.speed = sounds ? Math.min(SPINS, this.speed + dt * SPINS * 2) : Math.max(0, this.speed - dt * SPINS * 7);
    this.spin -= this.speed * dt;
    put(this.record, 0, deck - LIP, 0, { yaw: this.spin });
    // Whoever is backstage winds it up while people get ready, and it runs down as it plays.
    const winds = on && (game.part === 'rise' || game.part === 'set') ? CRANKS : this.speed * 0.5;
    this.wound = (this.wound + winds * dt) % (Math.PI * 2);
    put(this.crank, CRANK.x, CRANK.y, CRANK.z, { tilt: this.wound });

    // The needle starts at the edge and gets nearer to the label with every round, as on any record.
    let swing = ARM_RESTS;
    if (on && facts && game.stage === 'playing') {
      const rounds = Math.max(1, chairsFor(game.entered).length - 1), inner = labelFor(facts.radius[1]) + 2.6;
      swing = armYaw(Math.min(RECORD - 1, Math.max(inner, RECORD - 1.6 + (inner - RECORD + 1.6) * ((Math.max(1, facts.round) - 1) / rounds))));
    }
    const lies = Math.abs(this.swing - ARM_RESTS) < 0.02 && swing === ARM_RESTS;
    const down = Math.asin(Math.min(0.2, (ARM.y - ARM.hangs - (deck - LIP)) / ARM.long));
    // It comes down just before the music starts, so that the two begin together.
    const plays = sounds || (game?.part === 'music' && stuck) || (game?.part === 'set' && time - game.partAt > TIMES.set - 0.7);
    const lift = plays ? down + (stuck ? -0.02 * Math.abs(Math.sin(time * 26)) : 0.0012 * Math.sin(time * 9)) : lies ? -0.03 : LIFTED;
    this.lift = towards(this.lift, lift, dt * (lift < this.lift ? SNAPS : FALLS));
    // It never swings while the needle is on the record.
    if (this.lift < LIFTED * 0.5 || lies) this.swing = towards(this.swing, swing, dt * SWINGS);
    put(this.arm, ARM.x, ARM.y, ARM.z, { yaw: this.swing, tilt: this.lift });

    // The horn swells and nods with every beat, and hangs its head when the music is over.
    const kick = sounds ? Math.sin(beat * Math.PI * 2) : 0;
    this.droop += ((on && out ? 1 : 0) - this.droop) * Math.min(1, dt * 5);
    put(this.horn, HORN.foot.x, HORN.foot.y, HORN.foot.z, { scale: 1 + 0.014 * Math.max(0, kick), tilt: 0.012 * kick + this.droop * 0.03, yaw: sounds ? Math.sin(beat * Math.PI) * 0.03 : 0 });

    // Pearls: a warm glow, a light that runs round with the music, and red once it has stopped.
    const step = Math.floor(beat * 2);
    TIPS.forEach((_, i) => {
      const lit = sounds && (i + step) % 3 === 0, glow = 0.55 + 0.45 * night;
      if (sounds) this.color.set(lit ? [0xffd35c, 0x7be0ff, 0xff8fd0][((i + step) / 3) % 3 | 0] : 0xc9a56a).multiplyScalar(lit ? 1.15 : 0.6 * glow);
      else this.color.set(on && out && game.stage === 'playing' ? 0xff5a3c : 0xffe2a4).multiplyScalar(on && out ? 0.7 + 0.3 * Math.sin(time * 9) : 0.75 + 0.3 * night);
      this.pearls.setColorAt(i, this.color);
    });
    this.pearls.instanceColor!.needsUpdate = true;

    this.seat(game, sounds);
  }

  /** The house fills up as soon as the event is announced, except for the rows that the players will need. */
  private seat(game: GameStatus | null, sounds: boolean) {
    const mood = !game ? 0 : game.stage === 'won' ? 1 : game.stage === 'gathering' ? 0.12 : game.part === 'out' ? 0.9 : game.part === 'scramble' ? 0.75 : game.part === 'rise' ? 0.5 : sounds ? 0.3 : 0.2;
    this.groups.forEach((stand, i) => {
      this.audience.fill(stand, game && !makesRoom(i, game.entered - 1) ? 1 : 0);
      this.audience.cheer(stand, mood);
    });
  }
}
