import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import type { Climax, GameId, GameSpot, GameStatus } from '../../games/game';
import type { Rig, Surroundings } from '../rigs';
import { BEAST_CAMERA } from './beast';
import { BULLS_CAMERA } from './bulls';
import { CHAIRS_CAMERA } from './chairs';
import { COOKOFF_CAMERA } from './cookoff';
import { GAUNTLET_CAMERA } from './gauntlet';
import { HIDE_CAMERA } from './hide';
import { ICE_CAMERA } from './ice';
import { PAINTBALL_CAMERA } from './paintball';
import { PULL_CAMERA } from './pull';
import { RACE_CAMERA } from './race';
import { cheeseCamera } from './cheese';
import { TRIATHLON_CAMERA } from './triathlon';
import { SKATE_CAMERA } from './skate';
import { TOMATO_CAMERA } from './tomato';
import { STATUES_CAMERA } from './statues';

/**
 * How games are filmed. The director does the cutting: it goes from one spot that the game reports to the next,
 * with a wide shot now and then. A game says how its opening goes, what a wide shot of it looks like,
 * and, if it wants to, how to film each kind of spot.
 */

export interface GameCamera {
  /** Where the camera comes down to during the countdown. */
  meets: { eye: Vec3; at: Vec3; place: string; /** Where it comes from, and what it bends towards on the way, if something tall stands behind it. */ from?: Vec3; by?: Vec3 };
  /** A flight of its own to show off the place during the invitation, instead of a slow half circle. It has to be there after `seconds`. */
  invites?(seconds: number): Rig;
  /** Its own way down to `meets` during the countdown, instead of straight at it from high up. */
  arrives?(seconds: number): Rig;
  /**
   * The part of the opening that belongs on the main camera now, once the game has begun, or null as soon as it is free.
   * Any later part that everybody should see may be shown in the same way.
   */
  opening(g: GameStatus, time: number): string | null;
  /** The shot for a part of the opening, with a large title if it needs one. Ask `s.random()` for chance. */
  part(part: string, g: GameStatus, s: Surroundings): GamePart;
  /** The main camera stays with `wide` from beginning to end, and leaves single people to the other one. */
  holds?: boolean;
  /** The whole game in one picture. With `holds` it is also asked for the shot under the title of some `news`. */
  wide(g: GameStatus, s: Surroundings, news?: GameSpot): GameWide;
  /**
   * The shot for when it is about to be decided, with everybody in it who can still win. It may have to last until after the end.
   * If there is a place where it ends, such as a finish, film that from close by: nobody can say who is going to get there first.
   * Leaving this out, or null, puts all of them in one picture, wherever they are.
   */
  climax?(c: Climax, g: GameStatus, s: Surroundings): GamePart | null;
  /** How steeply the picture of the last ones has to look down on them, in radians, where a fence or the like stands about. */
  lowest?: number;
  /** Whoever is left at the end is too far from the others, or too well hidden, for one picture. So it goes to whoever of them is in most danger. */
  apart?: boolean;
  /** A shot made for this spot. Null, or leaving this out, films it like anybody in town. */
  spot?(spot: GameSpot, g: GameStatus, s: Surroundings): Rig | null;
  /** The shot of the winner, under the large title with their name. Null, or leaving this out, films them face to face. */
  winner?(id: number, s: Surroundings): Rig | null;
}

export interface GamePart {
  rig: Rig;
  /** Who it is about, if anyone. They get their name over their head. */
  subjects?: number[];
  place: string;
  caption(g: GameStatus): string;
  title?(g: GameStatus): { text: string; note: string } | null;
}

export interface GameWide { rig: Rig; seconds: number; place: string; /** How far off people still get a name. */ tagRange: number; caption(g: GameStatus): string }

export const GAME_CAMERAS: Partial<Record<GameId, GameCamera>> = {
  beast: BEAST_CAMERA,
  bulls: BULLS_CAMERA,
  chairs: CHAIRS_CAMERA,
  cookoff: COOKOFF_CAMERA,
  gauntlet: GAUNTLET_CAMERA,
  hide: HIDE_CAMERA,
  ice: ICE_CAMERA,
  pull: PULL_CAMERA,
  race: RACE_CAMERA,
  triathlon: TRIATHLON_CAMERA,
  paintball: PAINTBALL_CAMERA,
  cheese: cheeseCamera,
  skate: SKATE_CAMERA,
  tomato: TOMATO_CAMERA,
  statues: STATUES_CAMERA,
};

/** Seconds that the invitation stays up when a game opens, and that its countdown takes. */
export const CALL = 7;
export const COUNTDOWN = 8;

const vector = (v: Vec3) => new THREE.Vector3(v.x, v.y, v.z);

/** From high up over the town to where people gather. `seconds` is how long it takes. `way` is where it comes from and what it bends towards, if something tall stands behind the place. */
export function comeDown({ eye, at }: GameCamera['meets'], seconds: number, way?: { from: Vec3; by: Vec3 }): Rig {
  const to = vector(eye), out = vector(eye).sub(vector(at)).setY(0).normalize();
  const curve = new THREE.QuadraticBezierCurve3(way ? vector(way.from) : to.clone().addScaledVector(out, 90).setY(at.y + 56), way ? vector(way.by) : to.clone().addScaledVector(out, 40).setY(at.y + 14), to);
  const aim = vector(at);
  return {
    move(t, _dt, pose) {
      const k = Math.min(1, t / seconds), e = k * k * k * (k * (6 * k - 15) + 10);
      curve.getPoint(e, pose.eye);
      pose.at.copy(aim);
      pose.fov = 50 - 6 * e;
    },
  };
}

/** A slow half circle round where people gather, for the invitation. */
export function lookRound({ eye, at }: GameCamera['meets'], seconds: number): Rig {
  const from = vector(eye).sub(vector(at)), radius = Math.hypot(from.x, from.z) * 1.5, start = Math.atan2(from.x, from.z);
  return {
    move(t, _dt, pose) {
      const a = start - 0.25 + (t / seconds) * 0.35;
      pose.eye.set(at.x + Math.sin(a) * radius, at.y + (eye.y - at.y) * 1.8 + 2 + t * 0.4, at.z + Math.cos(a) * radius);
      pose.at.set(at.x, at.y + 1, at.z);
      pose.fov = 48;
    },
  };
}
