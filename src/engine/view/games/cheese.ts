import * as THREE from 'three';
import { createCheese } from '../../../models';
import type { Models, PlaceOptions } from '../../../shared';
import type { Person } from '../../feed';
import type { CheeseFacts } from '../../games/cheese/cheeseRoll';
import { wheelAt, wheelInWorld } from '../../games/cheese/wheel';
import type { GameStatus } from '../../games/game';
import { HILL, onHill } from '../../sim/cheeseHill';
import type { Celebration } from '../celebration';
import type { GameView } from './index';

/** The cheese, the finish, the flags along the hill, and whatever flies about when somebody goes down. */

const C = (hex: string) => new THREE.Color(hex);
const CRUMBS = [C('#ffd34d'), C('#fff0a8')], GRASS = [C('#6fa53f'), C('#b7935a')];
/** Puffs of grass for this many falls a second at most, since each of them costs a little. */
const PUFFS = 14;
/** Metres between the flags along the edges. */
const FLAGS = 14;

export class CheeseView implements GameView {
  readonly object = new THREE.Group();
  private wheel = createCheese();
  private props: number[] = [];
  private shown = false;
  private down = new Set<number>();
  private hits = new Set<string>();
  private spare = 0;
  private air = 0;

  constructor(private models: Models, private celebration: Celebration) {
    this.object.add(this.wheel);
    this.object.visible = false;
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[]) {
    if (!!game !== this.shown) this.setUp(!!game);
    if (!game) return;
    const facts = game.facts as CheeseFacts | null;
    const w = wheelAt(facts?.legs ?? [{ kind: 'wait', at: time, takes: 1, s: 0.5, u: 0 }], time), p = wheelInWorld(w);
    this.wheel.position.set(p.x, p.y, p.z);
    this.wheel.rotation.set(w.roll, p.yaw, -w.lean, 'YZX');
    // Turf flies when it comes down after a hump.
    if (this.air > 0.2 && w.air < 0.05) this.celebration.burst({ x: p.x, y: p.y - 0.8, z: p.z }, time, GRASS[1], 0.4, GRASS[0]);
    this.air = w.air;
    if (!facts) return;
    for (const { id, at } of facts.hits) {
      const key = `${id}/${at}`, who = people[id];
      if (this.hits.has(key) || !who) continue;
      this.hits.add(key);
      if (time - at < 1.5) this.celebration.burst({ x: who.x, y: who.y + 1, z: who.z }, time, CRUMBS[0], 0.42, CRUMBS[1]);
    }
    this.spare = Math.min(PUFFS / 2, this.spare + dt * PUFFS);
    for (const who of people) {
      const falls = who.pose === 'tumble' || who.pose === 'slide';
      if (!falls) { if (this.down.size) this.down.delete(who.id); continue; }
      if (this.down.has(who.id)) continue;
      this.down.add(who.id);
      if (this.spare < 1) continue;
      this.spare--;
      this.celebration.burst({ x: who.x, y: who.y + 0.3, z: who.z }, time, GRASS[1], 0.26, GRASS[0]);
    }
  }

  private setUp(on: boolean) {
    this.shown = this.object.visible = on;
    this.hits.clear();
    this.down.clear();
    const { field } = this.models;
    for (const i of this.props) field.remove(i);
    this.props = [];
    if (!on) return;
    /** `turn` is away from facing down the hill, to the left. */
    const put = (model: string, s: number, u: number, turn = 0, more: Partial<PlaceOptions> = {}) => {
      const p = onHill(s, u);
      this.props.push(field.add(model, { x: p.x, y: p.y, z: p.z, yaw: p.heading + turn, seed: Math.round(s * 7 + u), ...more }));
    };
    for (const side of [-1, 1]) {
      for (let s = 4; s < HILL.finish - 4; s += FLAGS) put('banner', s, side * (HILL.half + 0.9), Math.PI);
      for (const u of [HILL.half - 0.4, HILL.half - 3, HILL.half - 5.6]) put('hay', HILL.end - 4, side * u, side * u);
      // The finish.
      put('barrel', HILL.finish + 2.5, side * 13.6);
      put('table', HILL.finish + 7, side * 15);
      put('bench', HILL.finish + 11, side * 14.6, side * Math.PI / 2);
    }
    put('cheese_arch', HILL.finish + 0.4, 0, Math.PI);
    // Something soft for the cheese.
    for (let i = -4; i <= 4; i++) put('hay', HILL.finish + 17.5 + Math.abs(i) * -0.35, i * 1.3, i);
    for (let i = -3; i <= 3; i++) { const p = onHill(HILL.finish + 18, i * 1.3 + 0.2); put('hay', HILL.finish + 18, i * 1.3 + 0.2, i * 2, { y: p.y + 1.12 }); }
  }
}
