import * as THREE from 'three';
import type { Clearing } from '../../shared';

/**
 * Keeps the view of a fight clear, and the air right before the lens in every shot of somebody on foot. Whoever is in the way fades out for that camera alone:
 * they are still there, for everybody else and in the other picture, and their shadow still falls.
 * The same sums are here twice, for the shader and for whoever needs to know which people can be seen.
 */

export const NO_CLEARING: Clearing = { x: 0, y: 0, rx: 0, ry: 0, to: 0 };

/** Room to leave round the people it is about, in metres: beside them, over their heads, and before them. */
const BESIDE = 0.7, OVER = 0.25, BEFORE = 0.9;
const TALL = 1.8, CHEST = 0.9;
/** Half as wide as somebody is, with their arms. */
const HALF = 0.36;
/** Over how many metres, or how much of the picture, somebody fades out. */
const FADE = { depth: 0.35, beside: 0.1, over: 0.08 };
/** Closer than this counts as this close. */
const NEAREST = 0.3;

const point = new THREE.Vector3();

/** What has to stay clear for all of these people to be seen, and at least this far to either side of the middle. */
export function clearingRound(camera: THREE.Camera, people: readonly { x: number; y: number; z: number }[], least = 0): Clearing {
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity, near = Infinity;
  for (const p of people) for (const up of [0, TALL + OVER]) {
    point.set(p.x, p.y + up, p.z).applyMatrix4(camera.matrixWorldInverse);
    const d = -point.z;
    // One of them is beside the camera or behind it.
    if (d < 1) return NO_CLEARING;
    left = Math.min(left, (point.x - BESIDE) / d);
    right = Math.max(right, (point.x + BESIDE) / d);
    low = Math.min(low, point.y / d);
    high = Math.max(high, point.y / d);
    near = Math.min(near, d);
  }
  if (!people.length || near <= BEFORE) return NO_CLEARING;
  return { x: (left + right) / 2, y: (low + high) / 2, rx: Math.max(least, (right - left) / 2), ry: (high - low) / 2, to: near - BEFORE };
}

/** Nobody may be closer to the lens than this many metres, because with wings on they would cover a third of the picture. */
const LENS = 3.2;

/** What has to stay clear in every other shot: the air right before the lens, as far as the people it is about. */
export function clearingAtLens(camera: THREE.Camera, people: readonly { x: number; y: number; z: number }[]): Clearing {
  const to = Math.min(LENS, ...people.map((p) => -point.set(p.x, p.y + CHEST, p.z).applyMatrix4(camera.matrixWorldInverse).z - BEFORE));
  return to < NEAREST ? NO_CLEARING : { x: 0, y: 0, rx: 99, ry: 99, to };
}

const { smoothstep } = THREE.MathUtils;

/** How far somebody has faded out, from 0 to 1. */
export function fadedBy(c: Clearing, camera: THREE.Camera, p: { x: number; y: number; z: number }): number {
  if (!c.to) return 0;
  point.set(p.x, p.y + CHEST, p.z).applyMatrix4(camera.matrixWorldInverse);
  const depth = -point.z, d = Math.max(depth, NEAREST), beside = c.rx + HALF / d - Math.abs(point.x / d - c.x);
  point.set(p.x, p.y + TALL, p.z).applyMatrix4(camera.matrixWorldInverse);
  const over = point.y / Math.max(-point.z, NEAREST) - (c.y - c.ry);
  return (1 - smoothstep(depth, c.to - FADE.depth, c.to)) * smoothstep(beside, 0, FADE.beside) * smoothstep(over, 0, FADE.over);
}

/** The shader's side of it. `uClear` holds x, y, rx and ry, and `uClearTo` is `to`. */
export const CLEARING_VERTEX = /* glsl */ `
vFaded = 0.;
if ( uClearTo > 0. ) {
  vec3 mid = ( viewMatrix * vec4( iPlace.xyz + vec3( 0., ${CHEST.toFixed(2)}, 0. ), 1. ) ).xyz, top = ( viewMatrix * vec4( iPlace.xyz + vec3( 0., ${TALL.toFixed(2)}, 0. ), 1. ) ).xyz;
  float d = max( - mid.z, ${NEAREST} );
  float beside = uClear.z + ${HALF} / d - abs( mid.x / d - uClear.x ), over = top.y / max( - top.z, ${NEAREST} ) - uClear.y + uClear.w;
  vFaded = ( 1. - smoothstep( uClearTo - ${FADE.depth}, uClearTo, - mid.z ) ) * smoothstep( 0., ${FADE.beside}, beside ) * smoothstep( 0., ${FADE.over}, over );
}
`;
/** Leaves out more and more dots, so that nothing has to be sorted or drawn see-through. */
export const CLEARING_FRAGMENT = /* glsl */ `
if ( vFaded > 0. && ( vFaded > .98 || vFaded > fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) ) ) discard;
`;
