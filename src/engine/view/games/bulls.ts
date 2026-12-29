import * as THREE from 'three';
import type { AnimalClip, Models, PlaceOptions } from '../../../shared';
import { ANIMALS } from '../../../models/catalogue';
import type { Person, Pose } from '../../feed';
import type { BullFacts } from '../../games/bulls/bullRun';
import { BULLS, bullAt, FLOWERS, groundAt, onRoute, PEN, ROUTE, STOPS } from '../../games/bulls/herd';
import type { GameStatus } from '../../games/game';
import { STREETS } from '../../sim/streets';
import { grazing } from '../../sim/pasture';
import { groundHeight } from '../terrain';
import type { GameView } from './index';
import { Puffs } from './puffs';

/** The herd at home in its field, and on the day of the bull run its pen, the fences across the side streets, and the dust that they all kick up. */

const DUST = ['#cdbb98', '#bfae8c', '#d8c9a8'].map((c) => new THREE.Color(c));
const DOWN = new Set<Pose>(['tumble', 'out-cold', 'get-up']);
/** Seconds between two clouds of dust from one bull. */
const PUFF = 0.16;

interface Seen { handle: number; yaw: number; hop: number; puffAt: number }

export class BullsView implements GameView {
  readonly object = new THREE.Group();
  private bulls: Seen[];
  private puffs = new Puffs();
  private props: number[] = [];
  private flowers: number[] = [];
  private gate: number[] = [];
  private shown = false;
  private wet = new Set<number>();

  constructor(private models: Models) {
    this.object.add(this.puffs.object);
    this.bulls = BULLS.map((_, i) => {
      const handle = models.animals.add('bull', i);
      return { handle, yaw: 0, hop: 0, puffAt: 0 };
    });
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    if (!!game !== this.shown) this.setUp(!!game);
    this.puffs.update(time, night);
    if (!game) return this.graze(dt, time, night);
    const facts = game.facts as BullFacts | null, { animals, field } = this.models;
    const legs = facts?.legs ?? [], charges = facts?.charges ?? [], count = facts?.bulls ?? 5;
    const down = people.filter((p) => p.visible && p.y < 1 && DOWN.has(p.pose) && p.inEvent);
    // Open wide, in half a second.
    const open = facts ? Math.min(1, Math.max(0, (time - facts.opens) / 0.5)) : 0;
    this.gate.forEach((handle, i) => {
      const side = i ? 1 : -1, turn = side * open * 1.75;
      const post = onRoute(PEN.gate, side * 3.1), yaw = post.heading + turn, x = side * Math.cos(yaw), z = -side * Math.sin(yaw);
      field.move(handle, { x: post.x + x * 1.55, y: 0, z: post.z + z * 1.55, yaw, seed: i });
    });
    if (this.flowers.length && legs[4] && time > legs[4].at) { for (const i of this.flowers) field.remove(i); this.flowers = []; }
    this.bulls.forEach((b, i) => {
      animals.setVisible(b.handle, i < count);
      if (i >= count) return;
      const now = bullAt(legs, charges, i, time), before = bullAt(legs, charges, i, time - 0.12);
      const p = onRoute(now.s, now.u), q = onRoute(before.s, before.u), v = Math.hypot(p.x - q.x, p.z - q.z) / 0.12;
      const goal = v > 1 && now.s >= before.s - 0.02 ? Math.atan2(p.x - q.x, p.z - q.z) : p.heading;
      b.yaw += Math.atan2(Math.sin(goal - b.yaw), Math.cos(goal - b.yaw)) * (1 - Math.exp(-dt * 9));
      // Over whoever is lying there, without touching them.
      let hop = 0;
      const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
      if (v > 2) for (const o of down) {
        const dx = o.x - p.x, dz = o.z - p.z, along = dx * sin + dz * cos, across = Math.abs(dx * cos - dz * sin);
        if (across < 1.1 && Math.abs(along) < 2.6) hop = Math.max(hop, (1 - (along / 2.6) ** 2) * Math.min(1, (v - 2) / 2));
      }
      b.hop += (hop - b.hop) * (1 - Math.exp(-dt * 14));
      animals.setTransform(b.handle, p.x, groundAt(p.z) + b.hop * 1.05, p.z, b.yaw);
      const stays = charges.find((c) => c.bull === i && c.stays), calm = stays && time > stays.at + stays.takes;
      const clip: AnimalClip = v > 2.6 ? 'run' : v > 0.35 ? 'walk'
        : calm ? (time > stays.at + stays.takes + 1.6 ? 'sit' : 'idle')
        : legs[4] && time > legs[3].at && time < legs[4].at - 1.2 ? 'eat'
        : (time * 0.35 + i * 0.37) % 1 < 0.5 ? 'play' : 'idle';
      const pace = clip === 'run' ? Math.max(0.6, v / ANIMALS.bull.run) : clip === 'walk' ? v / ANIMALS.bull.walk : 1;
      animals.play(b.handle, clip, { speed: pace, fade: 0.2 });
      if (clip !== 'run' || time < b.puffAt || b.hop > 0.3) return;
      b.puffAt = time + PUFF * (0.8 + Math.random() * 0.5);
      this.puffs.add({ x: p.x - sin * 0.8 + (Math.random() - 0.5) * 0.8, y: groundAt(p.z) + 0.15, z: p.z - cos * 0.8 + (Math.random() - 0.5) * 0.8 }, { x: -sin * 0.6, y: 0.5 + Math.random() * 0.6, z: -cos * 0.6 }, DUST[i % 3], 0.34, time, 0.9 + Math.random() * 0.6, 0.9 + Math.random() * 0.7);
    });
    // Whoever comes down in the sea.
    for (const p of people) {
      if (p.pose !== 'swim' || !p.inEvent) { if (this.wet.size) this.wet.delete(p.id); continue; }
      if (this.wet.has(p.id)) continue;
      this.wet.add(p.id);
      this.puffs.splash(p.x, p.z, time, 1.5, 34);
    }
  }

  /** An ordinary day in the field. */
  private graze(dt: number, time: number, night: number) {
    const { animals } = this.models;
    this.bulls.forEach((b, i) => {
      const { x, z, yaw, speed, mood } = grazing(i, time);
      b.yaw += Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw)) * (1 - Math.exp(-dt * 2));
      b.hop = 0;
      animals.setTransform(b.handle, x, groundHeight(x, z), z, b.yaw);
      animals.play(b.handle, speed > 0.05 ? 'walk' : night > 0.6 ? 'sleep' : mood < 0.6 ? 'eat' : mood < 0.8 ? 'idle' : 'sit', { speed: speed > 0.05 ? Math.max(0.35, speed / ANIMALS.bull.walk) : 1 });
    });
  }

  private setUp(on: boolean) {
    this.shown = on;
    this.wet.clear();
    const { field, animals } = this.models;
    for (const i of [...this.props, ...this.gate, ...this.flowers]) field.remove(i);
    this.props = [];
    this.gate = [];
    this.flowers = [];
    if (!on) { for (const b of this.bulls) animals.setVisible(b.handle, true); return; }
    const put = (model: string, x: number, z: number, yaw: number, more: Partial<PlaceOptions> = {}) => field.add(model, { x, y: 0, z, yaw, seed: Math.round(Math.abs(x * 7 + z)), ...more });
    const beside = (model: string, s: number, u: number, turn: number, more: Partial<PlaceOptions> = {}) => { const p = onRoute(s, u); this.props.push(put(model, p.x, p.z, p.heading + turn, more)); };
    // The pen: two long sides and a back.
    for (const side of [-1, 1]) for (let s = PEN.from; s < PEN.gate; s += 2.4) beside('fence', s + 1, side * 3.2, Math.PI / 2, { scale: 1.25 });
    for (const u of [-2.2, 0, 2.2]) beside('fence', PEN.from - 0.2, u, 0, { scale: 1.25 });
    for (const [s, u] of [[-3, -2.4], [6.5, 2.5]]) beside('hay', s, u, 0.4, { scale: 0.8 });
    for (const side of [-1, 1]) { const p = onRoute(PEN.gate, side * 1.55); this.gate.push(put('fence', p.x, p.z, p.heading, { scale: 1.5 })); }
    // No way out: a fence across every other street, with a gap on each pavement for people who live here.
    STOPS.forEach((corner, i) => {
      for (const street of STREETS) {
        const other = street.from === corner ? street.to : street.to === corner ? street.from : null;
        if (!other || other === STOPS[i - 1] || other === STOPS[i + 1] || (i === STOPS.length - 1 && other === 'pier') || (!i && other === 'south')) continue;
        const p = street.line.at(street.from === corner ? 6.5 : street.line.length - 6.5);
        for (const u of [-1.7, 0, 1.7]) this.props.push(put('fence', p.x - Math.cos(p.heading) * u, p.z + Math.sin(p.heading) * u, p.heading, { scale: 0.95 }));
      }
    });
    for (let s = 34; s < ROUTE.length - 40; s += 46) if (Math.abs(s - FLOWERS) > 14) beside('bunting', s, 0, 0);
    // What the bulls like best.
    for (let i = 0; i < 16; i++) { const p = onRoute(FLOWERS + 0.6 + ((i * 7) % 5) * 0.5, -2.6 + (i % 8) * 0.75); this.flowers.push(put('flowers', p.x, p.z, i, { scale: 1 + (i % 3) * 0.2, y: 0.02 })); }
  }
}

