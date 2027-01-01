import type { Vec3 } from '../../shared';
import type { ClinicSite } from './clinics';
import type { Character } from '../sim/character';
import { between, type Rng } from '../sim/rng';

/**
 * Whoever dies in an event lies there for a moment, comes apart into little lights and is gone. When the event is over, all
 * of them come back in front of the clinics, in one piece and none the worse for it. The event itself looks after the first part:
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

/** The first at each clinic are back this long after the end, one after another, and the last of a large crowd this long after them. */
const FIRST = 1, APART = 0.45, ALL_WITHIN = 26;
/** Then they look at their hands for a moment. */
const LOOKS = [0.7, 2.2] as const;
/** Metres between two people who come back at the same time, where a clinic is so full that there is no more room than that. */
const TIGHT = 0.7;
/** Everybody goes to the clinic nearest to their home, until this many times its share are there. But never fewer than this, so that a small crowd isn't torn apart. */
const SPILL = 1.25, FEW = 6;
/** Whoever finds no room for this many seconds makes do with less, and after as many again with none. */
const PATIENCE = 8;
/** How many are tried for somebody at a time, so that a packed yard costs little. */
const TRIES = 24;

/** On their way back. While this exists nothing else moves them. */
export interface Fallen {
  c: Character;
  visible: boolean;
  /** The number of the clinic they come back at. */
  clinic: number;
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
  readonly clinics: readonly Pick<ClinicSite, 'middle' | 'reach' | 'apart' | 'share'>[];
  /** Where somebody lives, or will live: newcomers have a house waiting for them. */
  homeOf(c: Character): { x: number; z: number };
  /** Height of the ground where somebody can come back, or null where they had better not. */
  floor(x: number, z: number): number | null;
  /** Metres to the nearest person. */
  roomAt(x: number, z: number, enough: number): number;
  put(c: Character, at: Vec3, heading: number): void;
  /** On with their own life, from where they are. */
  resume(c: Character): void;
  /** They are about to come back. So many of them at each clinic. */
  began(all: Character[], at: number[]): void;
}

/** In front of one clinic. */
interface Yard {
  waiting: Fallen[];
  /** Nearest to the middle first. Worked out when somebody first needs them. */
  places: Place[] | null;
  next: number;
}

export class Afterlife {
  private yards: Yard[];
  private back: Fallen[] = [];

  constructor(private host: Host) { this.yards = host.clinics.map(() => ({ waiting: [], places: null, next: 0 })); }

  /** How many are still to come. */
  get left() { return this.yards.reduce((n, y) => n + y.waiting.length, this.back.length); }

  /** The event is over, and these people have died in it. The first of them come back first. */
  bring(dead: Character[]) {
    const { host } = this, { time, random } = host;
    if (!dead.length) return;
    const groups = this.share(dead);
    groups.forEach((group, clinic) => {
      const { x, z } = host.clinics[clinic].middle, y = host.floor(x, z) ?? 0, yard = this.yards[clinic];
      const apart = Math.min(APART, ALL_WITHIN / group.length);
      group.forEach((c, i) => {
        host.put(c, { x, y, z }, 0);
        Object.assign(c, { inside: false, moving: false });
        yard.waiting.push((c.fallen = { c, clinic, visible: false, at: time + FIRST + (i + random() * 0.8) * apart, until: Infinity }));
      });
      yard.waiting.sort((a, b) => a.at - b.at);
      yard.next = 0;
    });
    host.began(dead, groups.map((g) => g.length));
  }

  /** Who comes back where: each of them at the nearest clinic to their home that has room left. */
  private share(dead: Character[]): Character[][] {
    const { host } = this, { clinics } = host, all = clinics.reduce((n, c) => n + c.share, 0);
    const groups: Character[][] = clinics.map(() => []), most = clinics.map((c) => Math.max(FEW, Math.ceil(((dead.length * c.share) / all) * SPILL)));
    for (const c of dead) {
      const home = host.homeOf(c), open = clinics.map((_, i) => i).filter((i) => groups[i].length < most[i]);
      const cost = (i: number) => Math.hypot(clinics[i].middle.x - home.x, clinics[i].middle.z - home.z);
      groups[open.reduce((a, b) => (cost(b) < cost(a) ? b : a))].push(c);
    }
    return groups;
  }

  step() {
    if (!this.left) return;
    const { host } = this, { time, random } = host;
    this.yards.forEach((yard, clinic) => {
      const { middle, apart } = host.clinics[clinic];
      let full = false;
      yard.waiting = yard.waiting.filter((f) => {
        if (f.c.fallen !== f) return false;
        if (full || f.at > time) return true;
        const place = this.roomFor(yard, clinic, time - f.at, apart);
        if (!place) return (full = true);
        place.by = f.c;
        const away = Math.atan2(place.x - middle.x, place.z - middle.z);
        host.put(f.c, place, away + between(random, -0.9, 0.9));
        Object.assign(f, { visible: true, at: time, until: time + FADE.forms + between(random, ...LOOKS) });
        this.back.push(f);
        return false;
      });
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

  /** Somewhere that nobody stands. They try places further and further away, and then begin again in the middle. */
  private roomFor(yard: Yard, clinic: number, waited: number, apart: number): Place | null {
    const { host } = this, places = (yard.places ??= this.lookAround(clinic)), { middle } = host.clinics[clinic];
    if (!places.length || waited > PATIENCE * 2) return { ...middle, y: host.floor(middle.x, middle.z) ?? 0, by: null };
    const room = waited > PATIENCE ? TIGHT : apart * 0.9;
    for (let k = 0; k < TRIES; k++) {
      const p = places[yard.next++ % places.length];
      // Whoever came back here may not have been counted in the crowd yet.
      if (p.by && Math.hypot(p.by.x - p.x, p.by.z - p.z) < room) continue;
      p.by = null;
      if (host.roomAt(p.x, p.z, room) > room) return p;
    }
    return null;
  }

  private lookAround(clinic: number): Place[] {
    const { host } = this, { random } = host, { middle, reach, apart } = host.clinics[clinic], places: (Place & { d: number })[] = [];
    for (let j = -Math.ceil(reach / apart / 0.87); j * apart * 0.87 <= reach; j++) for (let i = -Math.ceil(reach / apart); i * apart <= reach; i++) {
      const x = middle.x + (i + (j & 1) * 0.5) * apart + between(random, -0.08, 0.08), z = middle.z + j * apart * 0.87 + between(random, -0.08, 0.08);
      const d = Math.hypot(x - middle.x, z - middle.z), y = d < reach ? host.floor(x, z) : null;
      // Not in perfect circles.
      if (y !== null) places.push({ x, y, z, by: null, d: d + random() * 5 });
    }
    return places.sort((a, b) => a.d - b.d);
  }
}
