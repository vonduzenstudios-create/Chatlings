import * as THREE from 'three';
import { BRAWL_TIMING } from '../brawl/brawls';
import type { Ground } from '../brawl/ground';
import { WIDTH } from '../brawl/site';
import type { BrawlStatus } from '../feed';
import { clearView } from '../sim/world';
import { groundHeight } from '../view/terrain';
import { openAir, type Pose, type Rig, type Surroundings } from './rigs';

/**
 * How a street fight is filmed: always from the open side of the ring, so that nobody blocks the view and
 * whoever is on the left stays on the left, as in a fighting game. The ring of people is the backdrop.
 */

export type BrawlPart = 'brawl-intro' | 'brawl-side' | 'brawl-close' | 'brawl-low' | 'brawl-ring' | 'brawl-over';

/** After the last blow, stay on the fall for a moment before moving in on the winner. */
export const LAST_BLOW = 1.5;
/** The health bars cover the top of the picture, so the fight sits a little below the middle. */
const UNDER_THE_BARS = 0.32;
const FALLEN = 0.75;

interface Look {
  /** Degrees to the right of straight on, at the start and the end. */
  turn: [number, number];
  away: [number, number];
  /** Height of the camera above the ground. */
  up: [number, number];
  /** Height that it looks at. */
  at: number;
  fov: number;
  seconds: number;
}

const LOOKS: Record<BrawlPart, Look[]> = {
  // Down from above the ring to eye level, as the two square up.
  'brawl-intro': [-34, 34, 0].map((turn) => ({ turn: [turn, 0], away: [9.5, 5], up: [6, 1.35], at: 1.05, fov: 42, seconds: BRAWL_TIMING.faceOff - 0.6 })),
  'brawl-side': [
    { turn: [-7, 7], away: [4.9, 4.5], up: [1.35, 1.3], at: 1.05, fov: 40, seconds: 9 },
    { turn: [8, -6], away: [4.7, 4.9], up: [1.3, 1.4], at: 1.05, fov: 40, seconds: 9 },
  ],
  'brawl-close': [
    { turn: [30, 20], away: [3.6, 3.2], up: [1.5, 1.45], at: 1.15, fov: 38, seconds: 6 },
    { turn: [-30, -20], away: [3.6, 3.2], up: [1.5, 1.45], at: 1.15, fov: 38, seconds: 6 },
  ],
  'brawl-low': [
    { turn: [-22, -8], away: [4.2, 3.9], up: [0.55, 0.5], at: 1.2, fov: 44, seconds: 6 },
    { turn: [22, 8], away: [4.2, 3.9], up: [0.55, 0.5], at: 1.2, fov: 44, seconds: 6 },
  ],
  'brawl-ring': [
    { turn: [-40, 0], away: [8.6, 7.6], up: [5, 3.8], at: 0.7, fov: 42, seconds: 7 },
    { turn: [40, 5], away: [8.6, 7.6], up: [5, 3.8], at: 0.7, fov: 42, seconds: 7 },
  ],
  'brawl-over': [[12, -8], [-12, 8], [0, 0]].map(([from, to]) => ({ turn: [from, to], away: [5.4, 4.5], up: [0.9, 1.3], at: 0.9, fov: 40, seconds: BRAWL_TIMING.over })),
};

/** The order in which a fight is shown. It keeps coming back to the side view. */
const RUNNING_ORDER: BrawlPart[] = ['brawl-side', 'brawl-ring', 'brawl-side', 'brawl-close', 'brawl-side', 'brawl-low'];

/** What to show next, after this many shots of the fight itself. */
export function brawlPart(b: BrawlStatus, shown: number): BrawlPart {
  if (b.phase === 'face-off') return 'brawl-intro';
  if (b.phase === 'over') return 'brawl-over';
  return RUNNING_ORDER[shown % RUNNING_ORDER.length];
}

const ease = (k: number) => k * k * (3 - 2 * k);

export function brawlRig(part: BrawlPart, s: Surroundings, ground: Ground, b: BrawlStatus): { rig: Rig; seconds: number } {
  const [left, right] = b.ids.map((id) => s.people[id]);
  // Whoever is down lies stretched out behind where they stood, so make room for them on that side.
  const lean = b.winner === null ? 0 : b.winner ? -FALLEN : FALLEN;
  const middle = (out: THREE.Vector3, l: Look) => out.set((left.x + right.x) / 2 + Math.cos(b.front) * lean, b.y + l.at, (left.z + right.z) / 2 - Math.sin(b.front) * lean);
  const at = new THREE.Vector3(), goal = new THREE.Vector3();
  const centre = (l: Look) => (part === 'brawl-intro' ? goal.set(b.x, b.y + l.at, b.z) : middle(goal, l));
  const looks = LOOKS[part].filter((l) => isClear(s, ground, b, l, centre(l)));
  // The site was picked for its view from straight ahead, so the side view always works.
  const look = looks.length ? looks[Math.floor(s.random() * looks.length)] : LOOKS['brawl-side'][0];
  const home = new THREE.Vector3(b.x, b.y + look.at, b.z);
  middle(at, look);
  return {
    seconds: look.seconds,
    rig: {
      move(t, dt, out) {
        // A fight drifts, and the camera slides along with it.
        middle(goal, look);
        if (goal.distanceTo(at) < 6) at.lerp(goal, 1 - Math.exp(-dt / 0.35));
        // At first they may still be on their way here, so wait for them where they will fight.
        place(b, look, Math.min(1, t / look.seconds), part === 'brawl-intro' ? home : at, out);
      },
    },
  };
}

function place(b: BrawlStatus, l: Look, t: number, at: THREE.Vector3, out: Pose) {
  const k = ease(t);
  const mix = ([from, to]: [number, number]) => from + (to - from) * k;
  const a = b.front + (mix(l.turn) * Math.PI) / 180, away = mix(l.away);
  out.eye.set(at.x + Math.sin(a) * away, b.y + mix(l.up), at.z + Math.cos(a) * away);
  out.eye.y = Math.max(out.eye.y, groundHeight(out.eye.x, out.eye.z) + 0.35);
  out.at.copy(at);
  out.at.y += UNDER_THE_BARS;
  out.fov = l.fov;
}

/** Is there a clear view of all of a fight around `at` for the whole of a shot? */
function isClear(s: Surroundings, ground: Ground, b: BrawlStatus, l: Look, at: THREE.Vector3): boolean {
  const out: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 };
  return [0, 0.5, 1].every((t) => {
    place(b, l, t, at, out);
    // Lamps and benches don't stop a camera elsewhere, but here one would hide half the fight.
    return [-WIDTH, 0, WIDTH].every((side) => ground.inView({ x: at.x + Math.cos(b.front) * side, z: at.z - Math.sin(b.front) * side }, out.eye))
      && openAir(s.blockers, out.eye, 0.3) && clearView(s.blockers, out.eye, at);
  });
}
