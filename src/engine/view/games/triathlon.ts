import * as THREE from 'three';
import type { Field, Models } from '../../../shared';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { DECK, FROM, inHeap, rackAt, RACK_ROOM, STAND, TAIL, tailAt, WHALE, type TriathlonFacts } from '../../games/triathlon/course';
import { rowSeats } from '../../sim/seats';
import type { Audience } from '../audience';
import { hostInStadium, type StadiumEvent } from '../stadium';
import type { GameView } from './index';
import { Puffs } from './puffs';

/**
 * What moves in the triathlon: the tail of the giant whale and its fountain, which never stop, everybody's bike, in the racks,
 * under its owner, on the ground and on the heap, and all the water that people throw up.
 */

/** Where the tail grows out of the body, and how far it leans when it is up. It comes down a little below the water. */
const ROOT = { x: WHALE.x - WHALE.long + 0.6, y: -0.6 }, UPRIGHT = 0.12, DOWN = Math.PI / 2 + 0.04;
/** Out of the pipe on its back. */
const SPOUT = { x: WHALE.x + 5.3, y: 7.6, z: WHALE.z, every: 13, lasts: 2.6 };
/** Seconds that a bike flies to the heap, and rolls on after a fall. */
const TO_HEAP = 1.15, ROLLS = 1.3;
const SPRAY = new THREE.Color('#eef9ff');

interface Bike {
  handle: number;
  x: number; y: number; z: number; yaw: number;
  climb: number; tilt: number; tips: number;
  /** Metres per second, along its nose and up. */
  speed: number; up: number;
  how: string; at: number;
  /** Where it was when that began. */
  from: { x: number; y: number; z: number; yaw: number; speed: number } | null;
}

const turnBy = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

/** The stadium follows the race on its board, and gets to its feet once the first of them come round the town. */
function atTheFinish(time: number, game: GameStatus, people: readonly Person[]): StadiumEvent {
  const facts = game.facts as TriathlonFacts | null | undefined;
  if (!facts || time < facts.goAt) return { mood: 0.18, lines: ['TRIATHLON', `${game.entered.toLocaleString('en')} at Whale Bay`] };
  const { lead, wonAt, front } = facts, left = FROM.finish - lead;
  if (left > FROM.finish - FROM.track) return { mood: 0.2, lines: ['TRIATHLON', lead < FROM.fetch ? 'In the water' : lead < FROM.ride ? 'At the bikes' : 'On the road'] };
  return {
    mood: wonAt !== null ? (time < wonAt + 14 ? 1 : 0.5) : Math.max(0.25, left < 130 ? 1 - left / 260 : 0),
    lines: [wonAt !== null ? 'FINISH' : `${Math.ceil(left / 10) * 10} m`, ...front.map((id, i) => `${i + 1}  ${people[id]?.name ?? ''}`)],
    racing: true,
  };
}

export class TriathlonView implements GameView {
  readonly object = new THREE.Group();
  private puffs = new Puffs();
  private field: Field;
  private tail: number;
  private blow = -1;
  private bikes = new Map<number, Bike>();
  /** Who was in the air, and who was in the water. */
  private were = new Map<number, string>();
  private stand: number;

  constructor(models: Models, private audience: Audience) {
    this.field = models.field;
    this.tail = this.field.add('whale_tail', { x: ROOT.x, y: ROOT.y, z: WHALE.z, yaw: -Math.PI / 2, tilt: UPRIGHT });
    this.object.add(this.puffs.object);
    this.stand = audience.add(rowSeats({ x: STAND.x, z: STAND.z, yaw: -Math.PI / 2, wide: STAND.wide - 0.6, y: STAND.y, rows: STAND.rows, rise: STAND.rise, deep: STAND.deep }), { full: 0.92, seed: 77 });
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    this.whale(time);
    this.puffs.update(time, night);
    const facts = game?.facts as TriathlonFacts | null | undefined;
    this.audience.fill(this.stand, game && game.stage !== 'won' ? 1 : 0.05);
    let mood = game ? 0.2 : 0.04;
    if (facts) mood = time < facts.goAt ? 0.4 : facts.blow && time - facts.blow.at < 3 ? 1 : Math.max(0.2, 0.9 - (time - facts.goAt) / 60);
    this.audience.cheer(this.stand, mood);
    hostInStadium(game && atTheFinish(time, game, people));
    if (!game) {
      for (const b of this.bikes.values()) this.field.remove(b.handle);
      this.bikes.clear();
      this.were.clear();
      return;
    }
    // Everybody who enters gets a bike in the racks at once.
    if (!facts) for (let i = 0; i < Math.min(game.entered, RACK_ROOM * 2); i++) this.bikeOf(i);
    for (const p of people) {
      if (p.bike) this.ride(p, p.bike, time, dt);
      this.water(p, time, dt);
    }
  }

  // --- The whale --------------------------------------------------------------

  private whale(time: number) {
    const { up, blow } = tailAt(time), { field, puffs } = this;
    field.move(this.tail, { x: ROOT.x, y: ROOT.y, z: WHALE.z, yaw: -Math.PI / 2, tilt: DOWN + (UPRIGHT - DOWN) * up });
    if (blow !== this.blow) {
      const now = this.blow >= 0 && blow === this.blow + 1;
      this.blow = blow;
      if (now) {
        puffs.splash(TAIL.x, TAIL.z, time, 3.4, 110);
        for (const [dx, dz] of [[1, -5], [1, 5], [-3, -3], [-3, 3], [5, 0]]) puffs.splash(TAIL.x + dx, TAIL.z + dz, time, 1.8, 26);
        for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; puffs.add({ x: TAIL.x + Math.sin(a) * 4, y: -0.3, z: TAIL.z + Math.cos(a) * 4 }, { x: Math.sin(a) * 7, y: 0.2, z: Math.cos(a) * 7 }, SPRAY, 0.55, time, 2.2, 2.2); }
      }
    }
    const spouting = time % SPOUT.every;
    if (spouting < SPOUT.lasts) for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2, out = Math.random() * 1.7, k = Math.min(1, spouting * 2, (SPOUT.lasts - spouting) * 1.5);
      puffs.add({ x: SPOUT.x, y: SPOUT.y, z: SPOUT.z }, { x: Math.sin(a) * out, y: (13.5 + Math.random() * 2.5) * k, z: Math.cos(a) * out }, SPRAY, 0.8, time, 2.5, 0.5 + Math.random() * 0.8, 9);
    }
  }

  private water(p: Person, time: number, dt: number) {
    if (p.z < DECK.z1 - 1 || p.x > DECK.x1 + 34 || p.x < DECK.x0 - 12) return;
    const was = this.were.get(p.id), wet = p.pose === 'swim' || p.pose === 'crawl';
    if (p.pose === was) {
      if (p.pose === 'crawl' && Math.random() < dt * 1.6) this.puffs.foam(p.x - Math.sin(p.yaw) * 0.9, p.z - Math.cos(p.yaw) * 0.9, time, 0.35, 1);
      return;
    }
    this.were.set(p.id, p.pose);
    if (wet && (was === 'dive' || was === 'tumble')) this.puffs.splash(p.x, p.z, time, was === 'dive' ? 0.75 : 1.15, was === 'dive' ? 10 : 18);
  }

  // --- The bikes --------------------------------------------------------------

  private bikeOf(rack: number): Bike {
    const found = this.bikes.get(rack);
    if (found) return found;
    const { x, z, yaw } = rackAt(rack), b: Bike = { handle: 0, x, y: DECK.y, z, yaw, climb: 0, tilt: 0, tips: 0, speed: 0, up: 0, how: 'rack', at: 0, from: null };
    b.handle = this.field.add('bicycle', { x, y: b.y, z, yaw, climb: 0, seed: rack * 7 + 3 });
    this.bikes.set(rack, b);
    return b;
  }

  private ride(p: Person, { rack, how, at, heap = 0 }: NonNullable<Person['bike']>, time: number, dt: number) {
    const b = this.bikeOf(rack);
    if (how !== b.how || at !== b.at) {
      b.from = b.how === 'rack' && how !== 'push' ? null : { x: b.x, y: b.y, z: b.z, yaw: b.yaw, speed: b.speed };
      b.how = how;
      b.at = at;
    }
    const since = Math.max(0, time - at), was = { x: b.x, y: b.y, z: b.z, yaw: b.yaw };
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), join = b.from ? 1 - Math.exp(-dt / 0.09) : 1;
    switch (how) {
      case 'rack': return;
      case 'heap': {
        if (b.from === null && since < TO_HEAP) b.from = { ...was, speed: 0 };
        if (since > TO_HEAP + 0.2 && b.tilt > 0.5 && b.from === null) return;
        const to = inHeap(heap), k = Math.min(1, since / TO_HEAP), f = b.from ?? to, left = 1 - k;
        b.x = f.x * left + to.x * k;
        b.z = f.z * left + to.z * k;
        b.y = f.y * left + to.y * k + Math.sin(Math.PI * k) * (3.4 + (heap % 4) * 0.5);
        b.yaw = f.yaw + (to.yaw + (heap % 2 ? 4 : -4) - f.yaw) * k;
        b.tilt = k * (Math.PI * 2 + to.tilt) % (Math.PI * 2);
        b.tips = 0.6 + (heap % 5);
        b.climb = 0;
        if (k >= 1) {
          if (b.from) this.puffs.dust(b.x, b.y, b.z, time, 0.6, 5);
          Object.assign(b, { tilt: to.tilt, from: null });
        }
        break;
      }
      case 'down': {
        // On without its rider for a bit, over on its side, and there it stays.
        const f = b.from ?? { x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: 4 }, k = Math.min(1, since / ROLLS), on = Math.min(9, f.speed) * ROLLS * (k - k * k / 2) * 0.62, side = rack % 2 ? 1 : -1;
        b.yaw = f.yaw + side * 1.5 * k;
        b.x = f.x + Math.sin(f.yaw) * on + Math.cos(f.yaw) * side * k * 0.7;
        b.z = f.z + Math.cos(f.yaw) * on - Math.sin(f.yaw) * side * k * 0.7;
        const ground = Math.min(f.y, 0.02);
        b.y = ground + (f.y - ground) * Math.max(0, 1 - since * 1.8) + Math.abs(Math.sin(since * 6)) * 0.7 * (1 - k);
        b.tilt = 1.45 * Math.min(1, since / 0.35);
        b.tips = (side * Math.PI) / 2;
        b.climb = 0;
        if (since < 0.8 && Math.random() < dt * 14) this.puffs.dust(b.x, b.y, b.z, time, 0.5, 2);
        break;
      }
      case 'push': case 'mend': {
        const beside = how === 'push' ? 0.46 : 0.62;
        b.x += (p.x + cos * beside + sin * 0.05 - b.x) * join;
        b.z += (p.z - sin * beside + cos * 0.05 - b.z) * join;
        b.y += (p.y - b.y) * join;
        b.yaw = turnBy(b.yaw, p.yaw, join);
        b.tilt *= 1 - join;
        b.climb *= 1 - join;
        break;
      }
      default: {
        // Under its rider, leaning into the bends, with its nose the way that it goes.
        const near = Math.hypot(p.x - b.x, p.z - b.z) > 3 ? 1 : since > 0.6 ? 1 : join;
        b.x += (p.x - b.x) * near;
        b.z += (p.z - b.z) * near;
        b.y += (p.y - b.y) * near;
        b.yaw = turnBy(b.yaw, p.yaw, near);
        const soft = 1 - Math.exp(-dt / 0.12), turning = dt > 0 ? Math.atan2(Math.sin(b.yaw - was.yaw), Math.cos(b.yaw - was.yaw)) / dt : 0;
        const run = Math.hypot(b.x - was.x, b.z - was.z);
        if (run > 0.01) b.climb += (Math.max(-0.7, Math.min(0.7, (b.y - was.y) / run)) - b.climb) * soft;
        b.tilt += (Math.min(0.32, Math.abs(turning) * 0.35) - b.tilt) * soft;
        b.tips = turning > 0 ? Math.PI / 2 : -Math.PI / 2;
        if (was.y > 0.5 && b.y < 0.35 && b.speed > 3) this.puffs.dust(b.x, 0, b.z, time, 0.8, 8);
      }
    }
    if (dt > 0) b.speed += (Math.hypot(b.x - was.x, b.z - was.z) / dt - b.speed) * Math.min(1, dt * 8);
    this.field.move(b.handle, { x: b.x, y: b.y, z: b.z, yaw: b.yaw, climb: b.climb, tilt: b.tilt, tips: b.tips });
  }
}
