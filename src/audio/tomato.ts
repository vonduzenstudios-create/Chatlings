import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import type { FightKind } from '../engine/games/tomato/kinds';
import { fromMiddle, FOUNT, giantAt, heapOf, POURS, YARD, type TomatoFacts } from '../engine/games/tomato/yard';
import type { Desk } from './desk';
import type { OneShot } from './effects/library';
import type { TownSounds } from './town';

/** The tomato fight, or the water balloon or snowball fight that it is in summer and winter: lorries, and a great many things that land. What people say about it is in town.ts, with everybody else. */

/** Splats that may be heard each second, the nearest ones. In a large crowd a hundred may land. */
const SPLATS = 9;
/** Seconds ahead that single big moments are handed to the audio clock. */
const AHEAD = 0.3;

/** One that lands, a lorry load of them, and the giant one bursting. `roll` is how much is heard of that on its way. */
const SOUNDS = {
  tomato: { lands: 'splat', pour: 'pour', giant: 'giantSplat', roll: 0.8 },
  balloon: { lands: 'balloonPop', pour: 'balloonPour', giant: 'giantPop', roll: 0.45 },
  snowball: { lands: 'snowHit', pour: 'snowPour', giant: 'giantSnow', roll: 0.8 },
} as const satisfies Record<FightKind, { lands: OneShot; pour: OneShot; giant: OneShot; roll: number }>;

export class TomatoSounds {
  private budget = SPLATS;
  private before = 0;
  private told = new Set<string>();

  constructor(private desk: Desk, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, people, eye } = scene, { town, before } = this, passed = Math.min(1, Math.max(0, time - before));
    this.before = time;
    const game = status.game?.id === 'tomato' ? (status.game as GameStatus<TomatoFacts>) : null, facts = game?.facts;
    if (!facts) {
      if (this.told.size) town.loop('wheel', 0);
      this.told.clear();
      return;
    }
    const own = SOUNDS[facts.kind];
    for (const l of facts.lorries) {
      const heap = { ...heapOf(l.side), y: YARD.y };
      this.once(`skid${l.at}`, l.at - 2.3, time, (wait) => town.at(scene, 'skid', heap, 0.5, 26, wait));
      this.once(`back${l.at}`, l.at - 1.5, time, (wait) => town.at(scene, 'backsUp', heap, 0.3, 24, wait, 0));
      if (l.load === 'tomatoes') this.once(`pour${l.at}`, l.at + POURS[0], time, (wait) => town.at(scene, own.pour, heap, 0.75, 24, wait));
    }
    this.giant(scene, facts);
    if (facts.washAt !== null) this.once('wash', facts.washAt, time, (wait) => town.announce('geyser', 0.45, wait));

    this.budget = Math.min(SPLATS / 3, this.budget + passed * SPLATS);
    if (!passed || this.budget < 1) return;
    const landed = people.flatMap(({ shot }) => {
      if (shot?.missile !== 'tomato' || shot.lands <= before || shot.lands > time) return [];
      const p = shot.hits === null ? null : people[shot.hits], at = p ? { x: p.x, y: p.y + 1, z: p.z } : shot;
      return [{ at, hits: !!p, wet: !p && fromMiddle(at) < FOUNT.wall, far: Math.hypot(at.x - eye.x, at.z - eye.z) * (p ? 1 : 1.5) }];
    }).sort((a, b) => a.far - b.far);
    for (const { at, hits, wet } of landed) {
      if (this.budget < 1) break;
      this.budget--;
      town.at(scene, wet ? 'dip' : own.lands, at, hits ? 0.6 : 0.36, 12, Math.random() * 0.05, 0.3);
    }
  }

  private giant(scene: Scene, { giant, kind }: TomatoFacts) {
    const { time } = scene, { town } = this, at = giant && giantAt(giant, time);
    if (!at) town.loop('wheel', 0);
    else {
      const { level, pan } = town.heard(scene, at, 22);
      town.loop('wheel', SOUNDS[kind].roll * level, pan, 0.45 + 0.03 * at.speed);
    }
    if (!giant) return;
    this.once(`burst${giant.at}`, giant.burstsAt, time, (wait) => {
      this.desk.duck(0.3, 1.4 + wait);
      town.announce(SOUNDS[kind].giant, 0.62, wait);
    });
  }

  /** Something that happens at one moment, unless it is long gone. */
  private once(key: string, at: number, time: number, sound: (wait: number) => void) {
    if (this.told.has(key) || at - time > AHEAD) return;
    this.told.add(key);
    if (time - at < 0.6) sound(Math.max(0, at - time));
  }
}
