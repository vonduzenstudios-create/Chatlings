import type { Vec3 } from '../../shared';
import type { Character } from '../sim/character';
import { between, type Rng } from '../sim/rng';

/**
 * Whoever dies in an event lies there for a moment, comes apart into little lights and is gone. When the event is over, all
 * of them come back in front of the clinic, in one piece and none the worse for it. The event itself looks after the first part:
 * see `die` in games/game.ts for games, and `knockOut` in arena/battle.ts. From the end of the event on, this does.
 */

/** Seconds: how long somebody lies there, or falls over and lies there, and then how long they take to come apart, and later to come together again. */
export const FADE = { lies: 0.9, falls: 1.9, takes: 2, forms: 1.5 };
/** When somebody comes apart, or together, in game time. */
export interface Fade { at: number; back: boolean }

/** How much of somebody is gone, from 0 to 1. */
export function goneAt({ at, back }: Fade, time: number): number {
  const u = Math.min(1, Math.max(0, (time - at) / (back ? FADE.forms : FADE.takes)));
  return back ? 1 - u : u;
}

/** The first are back this long after the end, one after another, and the last of a large crowd this long after them. */
const FIRST = 1, APART = 0.3, ALL_WITHIN = 26;
/** Then they look at their hands for a moment. */
const LOOKS = [0.7, 2.2] as const;
/** Metres between two people who come back at the same time, and how far away from the clinic they may be. */
const ROOM = 1.05, TIGHT = 0.7, REACH = 34;
/** Whoever finds no room for this many seconds makes do with less, and after as many again with none. */
const PATIENCE = 8;
/** How many are tried for somebody at a time, so that a packed yard costs little. */
const TRIES = 24;

/** On their way back. While this exists nothing else moves them. */
export interface Fallen {
  c: Character;
  visible: boolean;
  /** When it is their turn, or when they began to come together. */
  at: number;
  /** When they walk off. */
  until: number;
}

interface Place { x: number; y: number; z: number; by: Character | null }

/** What this needs from the town. */
export interface Host {
  readonly time: number;
  random: Rng;
  /** In front of the clinic, where the crowd gathers. */
  readonly gate: { x: number; z: number };
  /** Height of the ground where somebody can come back, or null where they had better not. */
  floor(x: number, z: number): number | null;
  /** Metres to the nearest person. */
  roomAt(x: number, z: number, enough: number): number;
  put(c: Character, at: Vec3, heading: number): void;
  /** On with their own life, from where they are. */
  resume(c: Character): void;
  /** They are about to come back. */
  began(all: Character[]): void;
}

export class Afterlife {
  private waiting: Fallen[] = [];
  private back: Fallen[] = [];
  /** Nearest to the clinic first. Worked out when somebody first needs them. */
  private places: Place[] | null = null;
  private next = 0;

  constructor(private host: Host) {}

  /** How many are still to come. */
  get left() { return this.waiting.length + this.back.length; }

  /** The event is over, and these people have died in it. The first of them come back first. */
  bring(dead: Character[]) {
    const { host } = this, { time, random, gate } = host;
    if (!dead.length) return;
    const apart = Math.min(APART, ALL_WITHIN / dead.length);
    dead.forEach((c, i) => {
      host.put(c, { x: gate.x, y: host.floor(gate.x, gate.z) ?? 0, z: gate.z }, 0);
      Object.assign(c, { inside: false, moving: false });
      this.waiting.push((c.fallen = { c, visible: false, at: time + FIRST + (i + random() * 0.8) * apart, until: Infinity }));
    });
    this.waiting.sort((a, b) => a.at - b.at);
    this.next = 0;
    host.began(dead);
  }

  step() {
    if (!this.left) return;
    const { host } = this, { time, random } = host;
    let full = false;
    this.waiting = this.waiting.filter((f) => {
      if (f.c.fallen !== f) return false;
      if (full || f.at > time) return true;
      const place = this.roomFor(time - f.at);
      if (!place) return (full = true);
      place.by = f.c;
      const { gate } = host, away = Math.atan2(place.x - gate.x, place.z - gate.z);
      host.put(f.c, place, away + between(random, -0.9, 0.9));
      Object.assign(f, { visible: true, at: time, until: time + FADE.forms + between(random, ...LOOKS) });
      this.back.push(f);
      return false;
    });
    this.back = this.back.filter((f) => {
      if (f.c.fallen !== f) return false;
      if (time < f.until) return true;
      this.leave(f.c);
      host.resume(f.c);
      return false;
    });
  }

  /** Something bigger has come for them, or they are back. */
  leave(c: Character) { c.fallen = null; }

  /** Somewhere that nobody stands. They try places further and further away, and then begin again beside the clinic. */
  private roomFor(waited: number): Place | null {
    const { host } = this, places = (this.places ??= this.lookAround());
    if (!places.length || waited > PATIENCE * 2) return { ...host.gate, y: host.floor(host.gate.x, host.gate.z) ?? 0, by: null };
    const room = waited > PATIENCE ? TIGHT : ROOM * 0.9;
    for (let k = 0; k < TRIES; k++) {
      const p = places[this.next++ % places.length];
      // Whoever came back here may not have been counted in the crowd yet.
      if (p.by && Math.hypot(p.by.x - p.x, p.by.z - p.z) < room) continue;
      p.by = null;
      if (host.roomAt(p.x, p.z, room) > room) return p;
    }
    return null;
  }

  private lookAround(): Place[] {
    const { host } = this, { gate, random } = host, places: (Place & { d: number })[] = [];
    for (let j = -Math.ceil(REACH / ROOM / 0.87); j * ROOM * 0.87 <= REACH; j++) for (let i = -Math.ceil(REACH / ROOM); i * ROOM <= REACH; i++) {
      const x = gate.x + (i + (j & 1) * 0.5) * ROOM + between(random, -0.08, 0.08), z = gate.z + j * ROOM * 0.87 + between(random, -0.08, 0.08);
      const d = Math.hypot(x - gate.x, z - gate.z), y = d < REACH ? host.floor(x, z) : null;
      // Not in perfect circles.
      if (y !== null) places.push({ x, y, z, by: null, d: d + random() * 5 });
    }
    return places.sort((a, b) => a.d - b.d);
  }
}
