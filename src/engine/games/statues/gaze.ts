import type { Vec3 } from '../../../shared';
import { GIANT, POST } from '../../sim/crowField';

/**
 * Where the scarecrow is looking. The game plans every turn of its head ahead of time as a list of moments, so that the
 * simulation, the cameras, the sound and the drawing all work out the same head from the same few numbers.
 */

/** Game time, and how far round the head is by then: 0 has its back to the field, 1 faces it. */
export type Turn = [at: number, turn: number];

/** Something that happens to one person between two moments: a crow on their head, or a very large face in front of theirs. */
export interface Visit { id: number; from: number; until: number }

export interface StatuesFacts {
  turns: Turn[];
  /** What kind of look this is, or the next one will be. */
  look: Look | null;
  /** How many times it has looked, with this one. */
  count: number;
  /** When the music stops. Null in the last dash, when it doesn't. */
  stopsAt: number | null;
  crow: Visit | null;
  close: Visit | null;
  /** Whom it has just caught, and when. */
  caught: { id: number; at: number } | null;
  /** The one to watch in this look, and when something happens to them. */
  star: { id: number; at: number } | null;
  /** Whoever is nearest to the scarecrow, best first. */
  front: number[];
  /** Metres that the first of them still has to go. */
  toGo: number;
  winner: number | null;
  wonAt: number | null;
}

/** `feint` is a twitch and nothing more. `double` turns away and comes straight back. `close` stretches its neck. */
export type Look = 'plain' | 'slow' | 'feint' | 'double' | 'crow' | 'close';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const soft = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** From here on it can see people. */
export const SEES = 0.9;

export function turnAt(turns: readonly Turn[], time: number): number {
  if (!turns.length || time <= turns[0][0]) return turns[0]?.[1] ?? 0;
  for (let i = 1; i < turns.length; i++) {
    const [b, vb] = turns[i], [a, va] = turns[i - 1];
    if (time > b) continue;
    const k = (time - a) / (b - a);
    // A dry old neck: it goes in small jerks.
    return mix(va, vb, clamp(soft(k) + (va === vb ? 0 : 0.022 * Math.sin(k * Math.PI * 5) * Math.sin(k * Math.PI))));
  }
  return turns[turns.length - 1][1];
}

/** When it sees them in the look that begins at `from`: the moment that its head has come all the way round. */
export const seesAt = (turns: readonly Turn[], from: number) => turns.find(([at, turn]) => at > from && turn === 1)?.[0] ?? null;

/** Where the middle of its head is when it isn't after anybody, and how big the head is. */
export const HEAD = { y: 10.1 * GIANT, r: 1.55 * GIANT };
/** Where the neck comes out of the collar. */
export const COLLAR = 8.3 * GIANT;
/** Seconds to stretch its neck all the way down to somebody, and to pull it back in. */
export const STRETCH = 1.5, RETRACT = 0.9;
/** From the middle of its head to the face in front of it. */
const NOSE_TO_NOSE = 3.6;

export interface HeadPose extends Vec3 { yaw: number; pitch: number; roll: number; /** 0 to 1: how far the neck is out. */ out: number; /** 0 to 1: how brightly its eyes shine. */ eyes: number; /** 0 to 1: how far it lifts its hat. */ hat: number }

/** `at` finds somebody on the field. */
export function headAt(f: Pick<StatuesFacts, 'turns' | 'close' | 'winner' | 'wonAt'> | null, time: number, at: (id: number) => Vec3 | undefined): HeadPose {
  const turn = f ? turnAt(f.turns, time) : 0, eyes = soft((turn - 0.8) / 0.2);
  const pose: HeadPose = { x: POST.x, y: HEAD.y, z: POST.z, yaw: Math.PI * (1 - turn), pitch: 0.16 * eyes, roll: 0, out: 0, eyes, hat: 0 };
  // It lets its eyes wander over the field.
  pose.yaw += 0.34 * Math.sin(time * 0.8) * eyes;
  const near = f?.close && at(f.close.id);
  if (near) {
    const { from, until } = f.close!, k = (pose.out = soft((time - from) / STRETCH) * (1 - soft((time - until) / RETRACT)));
    pose.x = mix(pose.x, near.x, k);
    pose.z = mix(pose.z, near.z - NOSE_TO_NOSE, k);
    pose.y = mix(pose.y, 2.75, k) + Math.sin(k * Math.PI) * 1.2;
    pose.yaw = mix(pose.yaw, 0, k);
    pose.pitch = mix(pose.pitch, 0.06, k);
    // Now from this side, then from the other.
    pose.roll = 0.22 * k * Math.sin((time - from) * 1.5);
  }
  const winner = f?.winner != null && f.wonAt !== null ? at(f.winner) : undefined;
  if (winner) {
    const age = time - f!.wonAt!, k = soft((age - 0.4) / 0.9);
    pose.yaw = mix(pose.yaw, Math.atan2(winner.x - POST.x, winner.z - POST.z), k);
    const down = Math.atan2(pose.y - 0.4 - winner.y - 1, Math.hypot(winner.x - POST.x, winner.z - POST.z));
    pose.pitch = mix(pose.pitch, Math.min(0.62, Math.max(0, down)), k);
    pose.eyes *= 1 - 0.7 * k;
    // Fair is fair.
    pose.hat = soft((age - 1.9) / 0.6) * (1 - soft((age - 6.2) / 0.8));
  }
  return pose;
}
