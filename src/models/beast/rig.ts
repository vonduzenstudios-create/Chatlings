import * as THREE from 'three';
import type { V3 } from '../kit/sculpt';

/** The beast's skeleton, in metres. It walks on its knuckles, faces +z and stands on y = 0. */
export const J = {
  root: 0, hips: 1, chest: 2, neck: 3, head: 4, jaw: 5,
  armL: 6, foreL: 7, handL: 8, armR: 9, foreR: 10, handR: 11,
  thighL: 12, shinL: 13, footL: 14, thighR: 15, shinR: 16, footR: 17,
  tail1: 18, tail2: 19, tail3: 20,
} as const;
export const BEAST_BONES = 21;

const REST: { at: V3; parent: number }[] = [];
const put = (b: number, at: V3, parent: number) => { REST[b] = { at, parent }; };
put(J.root, [0, 0, 0], -1);
put(J.hips, [0, 7.4, -4.6], J.root);
put(J.chest, [0, 8.6, -1], J.hips);
put(J.neck, [0, 10.4, 4], J.chest);
put(J.head, [0, 10.6, 6.2], J.neck);
put(J.jaw, [0, 9.6, 6.6], J.head);
for (const [k, a, f, h, t, s, o] of [[1, J.armL, J.foreL, J.handL, J.thighL, J.shinL, J.footL], [-1, J.armR, J.foreR, J.handR, J.thighR, J.shinR, J.footR]] as const) {
  put(a, [k * 4.3, 10.2, 2.6], J.chest);
  put(f, [k * 5.3, 5.7, 1.9], a);
  put(h, [k * 5, 1.5, 3.4], f);
  put(t, [k * 2.6, 6.6, -5], J.hips);
  put(s, [k * 3.1, 3.7, -3.9], t);
  put(o, [k * 3, 1, -5.3], s);
}
put(J.tail1, [0, 7.2, -8], J.hips);
put(J.tail2, [0, 6, -11.5], J.tail1);
put(J.tail3, [0, 5, -14.8], J.tail2);
export const rest = (b: number): V3 => REST[b].at;

const ORDER = [J.root, J.hips, J.chest, J.neck, J.head, J.jaw, J.armL, J.foreL, J.handL, J.armR, J.foreR, J.handR, J.thighL, J.shinL, J.footL, J.thighR, J.shinR, J.footR, J.tail1, J.tail2, J.tail3];

export type Goal = { x: number; y: number; z: number; pitch: number };

/** A body position: a turn for each bone, a shift for the root and hips, and where fists and feet go. */
export class BeastPose {
  readonly turn = Array.from({ length: BEAST_BONES }, () => new THREE.Vector3());
  readonly shift = new THREE.Vector3();
  readonly limb: Record<number, Goal> = {};

  reset() {
    for (const t of this.turn) t.set(0, 0, 0);
    this.shift.set(0, 0, 0);
    for (const b of [J.handL, J.handR, J.footL, J.footR]) { const [x, y, z] = REST[b].at; this.limb[b] = { x, y, z, pitch: 0 }; }
    return this;
  }
  /** Moves a fist or foot from its resting place. */
  move(b: number, x: number, y: number, z: number, pitch = 0) {
    const g = this.limb[b], [rx, ry, rz] = REST[b].at;
    g.x = rx + x * Math.sign(rx); g.y = ry + y; g.z = rz + z; g.pitch = pitch;
  }
  /** Mixes another pose in, for cross-fades. */
  blend(o: BeastPose, k: number) {
    this.turn.forEach((t, i) => t.lerp(o.turn[i], k));
    this.shift.lerp(o.shift, k);
    for (const b of [J.handL, J.handR, J.footL, J.footR]) { const g = this.limb[b], q = o.limb[b]; g.x += (q.x - g.x) * k; g.y += (q.y - g.y) * k; g.z += (q.z - g.z) * k; g.pitch += (q.pitch - g.pitch) * k; }
  }
}

const LIMBS = new Map<number, { mid: number; end: number }>([
  [J.armL, { mid: J.foreL, end: J.handL }], [J.armR, { mid: J.foreR, end: J.handR }],
  [J.thighL, { mid: J.shinL, end: J.footL }], [J.thighR, { mid: J.shinR, end: J.footR }],
]);

const v3 = (p: V3) => new THREE.Vector3(...p);
/** Turns a direction and a hinge into a frame. */
const frame = (along: THREE.Vector3, hinge: THREE.Vector3) => new THREE.Matrix4().makeBasis(hinge, along, new THREE.Vector3().crossVectors(hinge, along));

const pos = REST.map(() => new THREE.Vector3());
const rot = REST.map(() => new THREE.Quaternion());
const q = new THREE.Quaternion(), e = new THREE.Euler();

/** Turns a pose into three rows of four numbers per bone. */
export function solve(pose: BeastPose, out: Float32Array) {
  const done = new Set<number>();
  for (const b of ORDER) {
    const { at, parent } = REST[b], t = pose.turn[b];
    if (done.has(b)) {
      // Fists and feet lie flat on the ground, whatever the limb does.
      const g = pose.limb[b];
      if (g) rot[b].setFromEuler(e.set(g.pitch, t.y, t.z, 'YXZ'));
      continue;
    }
    if (parent < 0) { pos[b].copy(pose.shift); rot[b].setFromEuler(e.set(t.x, t.y, t.z, 'YXZ')); continue; }
    pos[b].copy(v3(at).sub(v3(REST[parent].at)).applyQuaternion(rot[parent])).add(pos[parent]);
    rot[b].copy(rot[parent]).multiply(q.setFromEuler(e.set(t.x, t.y, t.z, 'YXZ')));
    const l = LIMBS.get(b);
    if (l) { reach(b, l.mid, l.end, pose.limb[l.end]); done.add(l.mid); done.add(l.end); }
  }
  const m = new THREE.Matrix4();
  for (let b = 0; b < BEAST_BONES; b++) {
    const k = m.makeRotationFromQuaternion(rot[b]).elements, a = REST[b].at;
    for (let row = 0; row < 3; row++) {
      const o = (b * 3 + row) * 4;
      out[o] = k[row]; out[o + 1] = k[4 + row]; out[o + 2] = k[8 + row];
      out[o + 3] = pos[b].getComponent(row) - (k[row] * a[0] + k[4 + row] * a[1] + k[8 + row] * a[2]);
    }
  }
}

function reach(upper: number, mid: number, end: number, goal: Goal) {
  const A0 = v3(REST[upper].at), B0 = v3(REST[mid].at), C0 = v3(REST[end].at);
  const a = A0.distanceTo(B0), b = B0.distanceTo(C0);
  const from = pos[upper], dir = new THREE.Vector3(goal.x, goal.y, goal.z).sub(from);
  const d = Math.min(Math.max(dir.length(), Math.abs(a - b) + 0.3), (a + b) * 0.998);
  dir.normalize();
  // Bend the same way as at rest, turned along with the body.
  const chord = C0.clone().sub(A0).normalize();
  const pole = B0.clone().sub(A0);
  pole.addScaledVector(chord, -pole.dot(chord)).applyQuaternion(rot[REST[upper].parent]);
  pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  const along = (a * a - b * b + d * d) / (2 * d), up = Math.sqrt(Math.max(0, a * a - along * along));
  const joint = from.clone().addScaledVector(dir, along).addScaledVector(pole, up);
  const tip = from.clone().addScaledVector(dir, d);
  const u0 = B0.clone().sub(A0).normalize(), f0 = C0.clone().sub(B0).normalize(), h0 = new THREE.Vector3().crossVectors(u0, f0).normalize();
  const u1 = joint.clone().sub(from).normalize(), f1 = tip.clone().sub(joint).normalize(), h1 = new THREE.Vector3().crossVectors(u1, f1).normalize();
  rot[upper].setFromRotationMatrix(frame(u1, h1).multiply(frame(u0, h0).transpose()));
  rot[mid].setFromRotationMatrix(frame(f1, h1).multiply(frame(f0, h0).transpose()));
  pos[mid].copy(joint);
  pos[end].copy(tip);
}
