import * as THREE from 'three';
import type { V3 } from '../kit/sculpt';

/**
 * The skeleton every person shares. A person stands about 1.7 m tall and faces +z, so their left is +x.
 * Bone numbers matter: the shader in kit/material.ts knows which ones are arms and legs.
 */
export const B = {
  root: 0, hips: 1, chest: 2, head: 3,
  armL: 4, foreL: 5, handL: 6, armR: 7, foreR: 8, handR: 9,
  thighL: 10, shinL: 11, footL: 12, thighR: 13, shinR: 14, footR: 15,
  eyes: 16, brows: 17, mouth: 18,
  /** What the right hand holds. */
  held: 19,
  /** Capes and backpacks. */
  back: 20,
  /** What the left hand holds. */
  off: 21,
  /** Same grip as `held`, but upright while they stand or walk. For staffs, spears, lanterns and umbrellas. */
  staff: 22,
  /** What they ride on, such as a skateboard. Drawn standing on the ground under them. A clip that rides it sets `Pose.ride`; in every other clip it is carried under the left arm. */
  ride: 23,
} as const;
export const BONES = 24;

export const HIP_Y = 0.6;
/** Height of the top of a skateboard. */
export const DECK_Y = 0.15;
export const HEAD_Y = 1.36;

/** Where each joint sits when standing with the arms down, and what it hangs from. */
const JOINTS: Record<number, { at: V3; parent: number }> = {
  [B.root]: { at: [0, 0, 0], parent: -1 },
  [B.hips]: { at: [0, HIP_Y, 0], parent: B.root },
  [B.chest]: { at: [0, 0.72, 0], parent: B.hips },
  [B.head]: { at: [0, 1.08, 0], parent: B.chest },
  [B.armL]: { at: [0.215, 0.99, 0], parent: B.chest },
  [B.foreL]: { at: [0.235, 0.79, 0], parent: B.armL },
  [B.handL]: { at: [0.245, 0.605, 0], parent: B.foreL },
  [B.armR]: { at: [-0.215, 0.99, 0], parent: B.chest },
  [B.foreR]: { at: [-0.235, 0.79, 0], parent: B.armR },
  [B.handR]: { at: [-0.245, 0.605, 0], parent: B.foreR },
  [B.thighL]: { at: [0.1, 0.58, 0], parent: B.hips },
  [B.shinL]: { at: [0.105, 0.335, 0], parent: B.thighL },
  [B.footL]: { at: [0.105, 0.1, 0], parent: B.shinL },
  [B.thighR]: { at: [-0.1, 0.58, 0], parent: B.hips },
  [B.shinR]: { at: [-0.105, 0.335, 0], parent: B.thighR },
  [B.footR]: { at: [-0.105, 0.1, 0], parent: B.shinR },
  [B.eyes]: { at: [0, 1.37, 0.24], parent: B.head },
  [B.brows]: { at: [0, 1.46, 0.24], parent: B.head },
  [B.mouth]: { at: [0, 1.235, 0.24], parent: B.head },
  [B.held]: { at: [-0.245, 0.54, 0.015], parent: B.handR },
  [B.back]: { at: [0, 1.02, -0.17], parent: B.chest },
  [B.off]: { at: [0.245, 0.54, 0.015], parent: B.handL },
  [B.staff]: { at: [-0.245, 0.54, 0.015], parent: B.handR },
  [B.ride]: { at: [0, 0, 0], parent: B.root },
};
/** Under the left arm: on its edge along the body, wheels out. */
const CARRIED = { at: new THREE.Vector3(0.36, 0.66, 0.04), turn: new THREE.Euler(-0.12, 0, -Math.PI / 2, 'YXZ') };
export const joint = (b: number): V3 => JOINTS[b].at;

/** Order in which bones are worked out: right arm and its tool first, so the left hand can reach for it. */
const ORDER = [B.root, B.hips, B.chest, B.head, B.eyes, B.brows, B.mouth, B.back, B.ride, B.armR, B.foreR, B.handR, B.held, B.staff, B.armL, B.foreL, B.handL, B.off, B.thighL, B.shinL, B.footL, B.thighR, B.shinR, B.footR];

/** One joint's turn. All angles are in radians. */
class Turn {
  x = 0; y = 0; z = 0;
  /** Extra shift and size, used by the root, the face and squashy parts. */
  dx = 0; dy = 0; dz = 0;
  sx = 1; sy = 1; sz = 1;
  reset() {
    this.x = this.y = this.z = this.dx = this.dy = this.dz = 0;
    this.sx = this.sy = this.sz = 1;
  }
  set(x: number, y = 0, z = 0) {
    this.x = x; this.y = y; this.z = z;
  }
}

export interface Reach {
  /** Where the wrist or ankle goes, measured from the person's feet. */
  x: number; y: number; z: number;
  /** Which way the elbow or knee points. */
  bend?: V3;
}

/** A body position. Clips fill one in for every frame. */
export class Pose {
  readonly t: Turn[] = Array.from({ length: BONES }, () => new Turn());
  /** Hands and feet can be sent to a point instead of being turned joint by joint. */
  handL: Reach | null = null;
  handR: Reach | null = null;
  footL: Reach | null = null;
  footR: Reach | null = null;
  /** Left hand grips the held tool this far along its handle. */
  grip: number | null = null;
  /** Points the held item this way, whatever the arm is doing. */
  aim: { tilt: number; turn: number } | null = null;
  /** Feet stay flat on the ground (plus this pitch) however the leg is bent. */
  flatL: number | null = null;
  flatR: number | null = null;
  /** How far a flat foot lets go of the ground and points along with the shin instead, from 0 to 1. For kicks. */
  looseL = 0;
  looseR = 0;
  /** Where whatever they ride on is, and how it is turned, measured from the person's feet and turning with `root`. */
  ride: { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number } | null = null;

  reset() {
    for (const t of this.t) t.reset();
    this.handL = this.handR = this.footL = this.footR = null;
    this.aim = this.ride = null;
    this.grip = this.flatL = this.flatR = null;
    this.looseL = this.looseR = 0;
    // Swords and rods are carried pointing up a little.
    this.held.x = -0.65;
    return this;
  }
  get root() { return this.t[B.root]; }
  get hips() { return this.t[B.hips]; }
  get chest() { return this.t[B.chest]; }
  get head() { return this.t[B.head]; }
  get eyes() { return this.t[B.eyes]; }
  get brows() { return this.t[B.brows]; }
  get mouth() { return this.t[B.mouth]; }
  get held() { return this.t[B.held]; }
  get back() { return this.t[B.back]; }

  /** Swings an arm: forward, out to the side, twist inwards, bend at the elbow. */
  arm(side: 'L' | 'R', forward: number, out: number, bend: number, twist = 0) {
    const s = side === 'L' ? 1 : -1;
    this.t[side === 'L' ? B.armL : B.armR].set(-forward, -s * twist, s * out);
    this.t[side === 'L' ? B.foreL : B.foreR].set(-bend);
  }
  /** Swings a leg: forward, out to the side, bend at the knee, toes up. */
  leg(side: 'L' | 'R', forward: number, out: number, bend: number, toes = 0) {
    const s = side === 'L' ? 1 : -1;
    this.t[side === 'L' ? B.thighL : B.thighR].set(-forward, 0, s * out);
    this.t[side === 'L' ? B.shinL : B.shinR].set(bend);
    this.t[side === 'L' ? B.footL : B.footR].set(-toes);
  }
  /** Plants both feet, so bending the hips bends the knees. */
  stand(width = 0.105, l: Partial<Reach> = {}, r: Partial<Reach> = {}) {
    this.footL = { x: width, y: 0.1, z: 0, ...l };
    this.footR = { x: -width, y: 0.1, z: 0, ...r };
    this.flatL ??= 0;
    this.flatR ??= 0;
  }
}

const CHEST = new THREE.Vector3(...JOINTS[B.chest].at);
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const basis = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);

/** Turns a pose into the matrices that move the body from its resting shape. */
export class Solver {
  readonly pos = Array.from({ length: BONES }, () => new THREE.Vector3());
  readonly rot = Array.from({ length: BONES }, () => new THREE.Quaternion());
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private back = new THREE.Quaternion();

  solve(pose: Pose, out: Float32Array, offset: number) {
    for (const b of ORDER) {
      const j = JOINTS[b], t = pose.t[b];
      if (j.parent < 0) {
        this.pos[b].set(t.dx, t.dy, t.dz);
        this.rot[b].setFromEuler(this.e.set(t.x, t.y, t.z, 'YXZ'));
      } else {
        const p = JOINTS[j.parent].at;
        this.v.set(j.at[0] - p[0] + t.dx, j.at[1] - p[1] + t.dy, j.at[2] - p[2] + t.dz).applyQuaternion(this.rot[j.parent]);
        this.pos[b].copy(this.pos[j.parent]).add(this.v);
        this.rot[b].copy(this.rot[j.parent]).multiply(this.q.setFromEuler(this.e.set(t.x, t.y, t.z, 'YXZ')));
      }
      if (b === B.ride) {
        const { ride } = pose, from = ride ? B.root : B.chest;
        if (ride) this.v.set(ride.x ?? 0, ride.y ?? 0, ride.z ?? 0);
        else this.v.copy(CARRIED.at).sub(CHEST);
        this.pos[b].copy(this.v.applyQuaternion(this.rot[from])).add(this.pos[from]);
        this.rot[b].copy(this.rot[from]).multiply(this.q.setFromEuler(ride ? this.e.set(ride.rx ?? 0, ride.ry ?? 0, ride.rz ?? 0, 'YXZ') : CARRIED.turn));
      }
      if (b === B.held && pose.aim) this.rot[b].setFromEuler(this.e.set(-pose.aim.tilt, pose.aim.turn, 0, 'YXZ'));
      if (b === B.staff) {
        // Lying down it goes along with the hand; in a fight it points where a sword would.
        const lying = Math.abs(pose.root.x) > 0.6;
        if (pose.aim || lying) this.rot[b].copy(this.rot[B.held]);
        else this.rot[b].setFromEuler(this.e.set(-Math.PI / 2 + 0.07 + pose.t[b].x, pose.root.y + pose.hips.y * 0.5, 0, 'YXZ'));
      }
      if (b === B.armR && pose.handR) this.reach(B.armR, B.foreR, B.handR, pose.handR, -1);
      if (b === B.armL) {
        let goal = pose.handL;
        if (pose.grip !== null) {
          // The hand's grip is a little past the wrist, so aim the wrist short of the handle.
          const at = new THREE.Vector3(0, 0, pose.grip).applyQuaternion(this.rot[B.held]).add(this.pos[B.held]);
          const back = this.pos[B.armL].clone().sub(at).setLength(0.06);
          goal = { x: at.x + back.x, y: at.y + back.y, z: at.z + back.z, bend: pose.handL?.bend };
        }
        if (goal) this.reach(B.armL, B.foreL, B.handL, goal, -1);
      }
      if (b === B.thighL && pose.footL) this.reach(B.thighL, B.shinL, B.footL, pose.footL, 1);
      if (b === B.thighR && pose.footR) this.reach(B.thighR, B.shinR, B.footR, pose.footR, 1);
      if (b === B.foreR && pose.handR) this.rot[b].copy(this.bent[B.foreR]);
      if (b === B.foreL && (pose.handL || pose.grip !== null)) this.rot[b].copy(this.bent[B.foreL]);
      if (b === B.shinL && pose.footL) this.rot[b].copy(this.bent[B.shinL]);
      if (b === B.shinR && pose.footR) this.rot[b].copy(this.bent[B.shinR]);
      if (b === B.footL && pose.flatL !== null) this.flat(b, pose.flatL, t, pose.looseL);
      if (b === B.footR && pose.flatR !== null) this.flat(b, pose.flatR, t, pose.looseR);
    }
    for (let b = 0; b < BONES; b++) {
      const t = pose.t[b], q = this.rot[b], p = this.pos[b], a = JOINTS[b].at;
      basis.makeRotationFromQuaternion(q);
      const m = basis.elements;
      const s = [t.sx, t.sy, t.sz];
      for (let row = 0; row < 3; row++) {
        const c0 = m[row] * s[0], c1 = m[4 + row] * s[1], c2 = m[8 + row] * s[2];
        const o = offset + (b * 3 + row) * 4;
        out[o] = c0;
        out[o + 1] = c1;
        out[o + 2] = c2;
        out[o + 3] = p.getComponent(row) - (c0 * a[0] + c1 * a[1] + c2 * a[2]);
      }
    }
  }

  private bent: Record<number, THREE.Quaternion> = { [B.foreL]: new THREE.Quaternion(), [B.foreR]: new THREE.Quaternion(), [B.shinL]: new THREE.Quaternion(), [B.shinR]: new THREE.Quaternion() };

  private flat(b: number, pitch: number, t: Turn, loose: number) {
    if (loose >= 1) return;
    // Keep the foot pointing where the hips face, level with the ground.
    this.v.set(0, 0, 1).applyQuaternion(this.rot[B.hips]);
    this.q.setFromEuler(this.e.set(pitch, Math.atan2(this.v.x, this.v.z) + t.y, 0, 'YXZ'));
    if (loose > 0) this.rot[b].slerp(this.q, 1 - loose);
    else this.rot[b].copy(this.q);
  }

  /** Two-joint reach: works out the bend so that the end lands on the goal. */
  private reach(upper: number, lower: number, end: number, goal: Reach, hinge: 1 | -1) {
    const dist = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const a = dist(JOINTS[upper].at, JOINTS[lower].at), b = dist(JOINTS[lower].at, JOINTS[end].at);
    const from = this.pos[upper];
    const to = new THREE.Vector3(goal.x, goal.y, goal.z);
    const dir = to.clone().sub(from);
    const d = Math.min(Math.max(dir.length(), 0.05), (a + b) * 0.999);
    dir.normalize();
    // Knees point forwards; elbows point down, back and a little out.
    const side = JOINTS[upper].at[0] > 0 ? 1 : -1;
    const pole = new THREE.Vector3(...(goal.bend ?? (hinge === 1 ? [side * 0.15, 0, 1] : [side * 0.6, -0.7, -0.5])));
    // The front of the thigh goes along as the leg swings up. A knee that always pointed ahead would bend backwards in a high kick.
    if (hinge === 1 && !goal.bend) pole.applyQuaternion(this.q.setFromUnitVectors(DOWN, this.v.copy(dir).applyQuaternion(this.back.copy(this.rot[B.hips]).invert()))).applyQuaternion(this.rot[B.hips]);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    const up = Math.sqrt(Math.max(0, a * a - along * along));
    const mid = from.clone().addScaledVector(dir, along).addScaledVector(pole, up);
    const u = mid.clone().sub(from).normalize();
    const f = from.clone().addScaledVector(dir, d).sub(mid).normalize();
    X.crossVectors(u, f).multiplyScalar(hinge);
    if (X.lengthSq() < 1e-6) X.crossVectors(pole, u).multiplyScalar(hinge);
    X.normalize();
    const aim = (q: THREE.Quaternion, along_: THREE.Vector3) => {
      Y.copy(along_).negate();
      Z.crossVectors(X, Y).normalize();
      q.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
    };
    aim(this.rot[upper], u);
    aim(this.bent[lower], f);
  }
}
