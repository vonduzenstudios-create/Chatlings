import * as THREE from 'three';
import type { V3 } from '../kit/sculpt';

/**
 * Skeletons for animals: one for everything on four legs, one for birds.
 * Joints are where they sit in the resting shape, in metres. Animals face +z, so their left is +x.
 */
export const Q = {
  root: 0, body: 1, chest: 2, neck: 3, head: 4, earL: 5, earR: 6, tail: 7, tip: 8, eyes: 9, jaw: 10,
  /** Four legs of three bones each: front left, front right, back left, back right. */
  legs: [11, 14, 17, 20],
} as const;
export const F = {
  root: 0, body: 1, neck: 2, head: 3, wingL: 4, tipL: 5, wingR: 6, tipR: 7, tail: 8, eyes: 9,
  legs: [10, 13],
  /** Wings folded against the body. They swap with the spread ones for flying. */
  foldL: 16, foldR: 17,
} as const;

export interface Rig {
  joints: { at: V3; parent: number }[];
  /** First bone of each leg, and which way its middle joint points. */
  legs: { bone: number; bend: V3 }[];
}

export interface FourLegs {
  /** Height and half width of the leg tops, and how far they are to the front and back. */
  top: number; side: number; front: number; back: number; knee: number; ankle: number;
  neck: V3; head: V3; ear: V3; tail: V3; tip: V3; eyes: V3; jaw: V3;
}
const flip = ([x, y, z]: V3): V3 => [-x, y, z];

export function fourLegs(d: FourLegs): Rig {
  const joints: Rig['joints'] = [
    { at: [0, 0, 0], parent: -1 }, { at: [0, d.top, d.back], parent: Q.root }, { at: [0, d.top, (d.front + d.back) / 2], parent: Q.body },
    { at: d.neck, parent: Q.chest }, { at: d.head, parent: Q.neck }, { at: d.ear, parent: Q.head }, { at: flip(d.ear), parent: Q.head },
    { at: d.tail, parent: Q.body }, { at: d.tip, parent: Q.tail }, { at: d.eyes, parent: Q.head }, { at: d.jaw, parent: Q.head },
  ];
  const legs: Rig['legs'] = [];
  for (const [z, parent, bend] of [[d.front, Q.chest, 1], [d.back, Q.body, -1]] as const) for (const x of [d.side, -d.side]) {
    const bone = joints.length;
    joints.push({ at: [x, d.top, z], parent }, { at: [x, d.knee, z], parent: bone }, { at: [x, d.ankle, z], parent: bone + 1 });
    legs.push({ bone, bend: [0, 0, bend] });
  }
  return { joints, legs };
}

export interface Bird { body: V3; neck: V3; head: V3; wing: V3; tip: V3; tail: V3; eyes: V3; hip: V3; knee: number; ankle: number; fold: V3 }

export function bird(d: Bird): Rig {
  const [x, y, z] = d.hip;
  const leg = (s: number, bone: number) => [{ at: [s * x, y, z] as V3, parent: F.body }, { at: [s * x, d.knee, z] as V3, parent: bone }, { at: [s * x, d.ankle, z] as V3, parent: bone + 1 }];
  return {
    joints: [
      { at: [0, 0, 0], parent: -1 }, { at: d.body, parent: F.root }, { at: d.neck, parent: F.body }, { at: d.head, parent: F.neck },
      { at: d.wing, parent: F.body }, { at: d.tip, parent: F.wingL }, { at: flip(d.wing), parent: F.body }, { at: flip(d.tip), parent: F.wingR },
      { at: d.tail, parent: F.body }, { at: d.eyes, parent: F.head }, ...leg(1, F.legs[0]), ...leg(-1, F.legs[1]),
      { at: d.fold, parent: F.body }, { at: flip(d.fold), parent: F.body },
    ],
    legs: F.legs.map((bone) => ({ bone, bend: [0, 0, -1] })),
  };
}

export class Turn {
  x = 0; y = 0; z = 0; dx = 0; dy = 0; dz = 0; sx = 1; sy = 1; sz = 1;
  set(x: number, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; return this; }
  size(k: number) { this.sx = this.sy = this.sz = k; return this; }
}

/** Where a foot stands compared to its resting place, and the pitch of the foot. */
export interface Step { x?: number; y: number; z: number; pitch?: number }

export class AnimalPose {
  t: Turn[];
  feet: (Step | null)[];
  constructor(readonly rig: Rig) { this.t = rig.joints.map(() => new Turn()); this.feet = rig.legs.map(() => ({ y: 0, z: 0 })); }
}

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const basis = new THREE.Matrix4(), euler = new THREE.Euler(), spin = new THREE.Quaternion(), shift = new THREE.Vector3();

/** Writes a pose as three cells per bone, the way the shader reads them. */
export function solve(pose: AnimalPose, out: Float32Array, offset: number) {
  const { joints, legs } = pose.rig;
  const pos = joints.map(() => new THREE.Vector3()), rot = joints.map(() => new THREE.Quaternion());
  const lower = new Map<number, THREE.Quaternion>();
  joints.forEach((j, b) => {
    const t = pose.t[b];
    spin.setFromEuler(euler.set(t.x, t.y, t.z, 'YXZ'));
    if (j.parent < 0) {
      pos[b].set(t.dx, t.dy, t.dz);
      rot[b].copy(spin);
    } else {
      const p = joints[j.parent].at;
      shift.set(j.at[0] - p[0] + t.dx, j.at[1] - p[1] + t.dy, j.at[2] - p[2] + t.dz).applyQuaternion(rot[j.parent]);
      pos[b].copy(pos[j.parent]).add(shift);
      rot[b].copy(rot[j.parent]).multiply(spin);
    }
    const k = legs.findIndex((l) => b >= l.bone && b < l.bone + 3), step = pose.feet[k];
    if (k < 0 || !step) return;
    const { bone, bend } = legs[k];
    if (b === bone) {
      const rest = joints[bone + 2].at;
      const goal = new THREE.Vector3(rest[0] + (step.x ?? 0) * Math.sign(rest[0]), rest[1] + step.y, rest[2] + step.z);
      const a = joints[bone].at[1] - joints[bone + 1].at[1], c = joints[bone + 1].at[1] - rest[1];
      const dir = goal.sub(pos[b]), d = Math.min(Math.max(dir.length(), Math.abs(a - c) + 0.005), (a + c) * 0.999);
      dir.normalize();
      const pole = new THREE.Vector3(...bend);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const along = (a * a - c * c + d * d) / (2 * d);
      const u = dir.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
      const f = dir.multiplyScalar(d).sub(u).normalize();
      // The leg bends in one plane, so its sideways axis stays the same from hip to foot.
      X.crossVectors(pole, u).multiplyScalar(-Math.sign(bend[2]) || 1).normalize();
      if (X.x < 0) X.negate();
      const aim = (along_: THREE.Vector3) => { Y.copy(along_).normalize().negate(); Z.crossVectors(X, Y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(X, Y, Z)); };
      rot[b].copy(aim(u));
      lower.set(bone + 1, aim(f));
    } else if (b === bone + 1) rot[b].copy(lower.get(b)!);
    else rot[b].setFromEuler(euler.set(step.pitch ?? 0, 0, 0));
  });
  joints.forEach((j, b) => {
    const t = pose.t[b], m = basis.makeRotationFromQuaternion(rot[b]).elements, a = j.at;
    for (let r = 0; r < 3; r++) {
      const c0 = m[r] * t.sx, c1 = m[4 + r] * t.sy, c2 = m[8 + r] * t.sz, o = offset + (b * 3 + r) * 4;
      out[o] = c0; out[o + 1] = c1; out[o + 2] = c2;
      out[o + 3] = pos[b].getComponent(r) - (c0 * a[0] + c1 * a[1] + c2 * a[2]);
    }
  });
}
