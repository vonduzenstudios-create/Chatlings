import type { Scene } from '../engine';
import type { GameStatus } from '../engine/games/game';
import { DECK, FROM, HEAP, SWIM, TAIL, tailAt, type TriathlonFacts } from '../engine/games/triathlon/course';
import type { Jukebox } from './jukebox';
import type { TownSounds } from './town';

/** The triathlon: the whale's tail, which never rests, and during a round splashes, wheels, bells and the heap of bikes. Feet, strokes and falls are in town.ts. */

/** Splashes and clatters that may be heard each second. In a big field there are far more. */
const MOST = 5;
/** How much faster the band plays by the time that somebody wins, over the last metres. */
const HURRY = 0.2, LAST = 46;
/** Metres round the camera in which wheels are heard. */
const NEAR = 16;

export class TriathlonSounds {
  private before = 0;
  private budget = MOST;
  private heap = 0;
  private ashore = false;
  private dry = new Set<number>();
  private down = new Set<number>();

  constructor(private jukebox: Jukebox, private town: TownSounds) {}

  update(scene: Scene) {
    const { status, time, people, eye } = scene, { before, town } = this, fresh = time > before && time - before < 1;
    this.before = time;
    if (fresh && tailAt(time).blow !== tailAt(before).blow) town.at(scene, 'tailSlap', { ...TAIL, y: 0 }, 0.7, 20);
    const facts = status.game?.id === 'triathlon' ? (status.game as GameStatus<TriathlonFacts>).facts : null;
    if (!facts?.front) {
      if (this.heap || this.dry.size || this.down.size || this.ashore) {
        this.dry.clear();
        this.down.clear();
        this.heap = 0;
        this.ashore = false;
      }
      return town.loop('freewheel', 0);
    }
    const passed = (moment: number) => moment > before && moment <= time && fresh;
    for (const s of [3, 2, 1]) if (passed(facts.goAt - s)) this.jukebox.drum('blockHigh', 0.45);
    if (passed(facts.goAt)) {
      this.jukebox.drum('crash', 0.35);
      town.announce('cheer', 0.3);
    }
    if (facts.lead >= FROM.fetch && !this.ashore) {
      this.ashore = true;
      if (facts.lead < FROM.ride) town.announce('smallCheer', 0.3);
    }
    if (facts.wonAt !== null && passed(facts.wonAt)) town.announce('cheer', 0.4);

    this.budget = Math.min(MOST, this.budget + Math.min(1, Math.max(0, time - before)) * MOST);
    let wheel = NEAR, rider: Scene['people'][number] | null = null;
    for (const p of people) {
      if (!p.visible || !p.inEvent) continue;
      // Everybody who comes down on the water, from the deck or from the tail.
      const flies = p.z > DECK.z1 && p.z < SWIM.at(SWIM.length / 2).z + 24 && p.y > -0.7 && (p.pose === 'dive' || p.pose === 'tumble');
      if (flies) this.dry.add(p.id);
      else if (this.dry.delete(p.id) && p.y < -0.5) this.sound(scene, 'plunge', p, 0.45, 13);
      if (!p.bike) continue;
      if (p.bike.how === 'ride') {
        const far = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
        if (far < wheel) [wheel, rider] = [far, p];
      }
      if (p.bike.how !== 'down') this.down.delete(p.id);
      else if (!this.down.has(p.id)) {
        this.down.add(p.id);
        this.sound(scene, 'clatter', p, 0.5, 12);
      }
    }
    if (facts.heap > this.heap) this.sound(scene, 'clatter', { x: HEAP.x, y: 1.5, z: HEAP.z }, 0.42, 14);
    this.heap = facts.heap;
    town.loop('freewheel', rider ? 0.16 * (1 - wheel / NEAR) : 0, 0, rider ? 0.6 + Math.min(1, rider.speed / 9) * 0.6 : 1);
    if (rider && rider.id % 2 && town.rested('bikeBell', 3.4)) town.at(scene, 'bikeBell', rider, 0.2, 9);
    this.jukebox.hurry(1 + HURRY * Math.min(1, Math.max(0, 1 - (FROM.finish - facts.lead) / LAST)));
  }

  private sound(scene: Scene, name: 'plunge' | 'clatter', place: { x: number; y: number; z: number }, level: number, reference: number) {
    if (this.budget < 1) return;
    this.budget--;
    this.town.at(scene, name, place, level, reference);
  }
}
