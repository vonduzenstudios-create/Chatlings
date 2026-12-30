import * as THREE from 'three';
import type { GuardDog as GuardDogApi, GuardDogClip } from '../../shared';
import { Q, solve } from '../animals/rig';
import { Batch, View } from '../kit/batch';
import { DataTable } from '../kit/dataTexture';
import { fineMaterials } from '../fine/material';
import { LOOK_CELLS, PEOPLE_MOVE_CELLS } from '../kit/material';
import { Pelt } from '../animals/pelt';
import { TILE } from '../fine/tiles';
import type { Lod } from '../kit/sculpt';
import { blend, dogPose } from './clips';
import { guardDog, RING } from './shape';

const WIDTH = 72;
/** Distance at which the simpler shape is good enough. */
const NEAR = 45;
const LINK = 0.17;
/** The head never turns farther than this, to either side. */
const REACH = 1.35;

/** The guard dog and its chain. Works like the beast: update once, then prepare for each camera. */
export class GuardDog implements GuardDogApi {
  readonly object = new THREE.Group();
  private place = new DataTable(PEOPLE_MOVE_CELLS, 1);
  private table = new DataTable(LOOK_CELLS, 1);
  private bones = new Float32Array(WIDTH * 2 * 4);
  private texture = new THREE.DataTexture(this.bones, WIDTH, 2, THREE.RGBAFormat, THREE.FloatType);
  private uniforms;
  private batches: [Batch, Batch];
  private view = new View();
  private clip: GuardDogClip = 'asleep';
  private time = 0;
  private old: { clip: GuardDogClip; time: number } | null = null;
  private fade = 0;
  private fadeLeft = 0;
  private turn = 0;
  private goal = 0;
  private at = new THREE.Vector3();
  private yaw = 0;
  private stake = new THREE.Vector3();
  private links: THREE.InstancedMesh;
  private length = 1;
  private side = 1;

  constructor() {
    this.object.name = 'guard dog';
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.place.uniform, tLook: this.table.uniform, tBones: { value: this.texture as THREE.Texture } };
    const materials = fineMaterials('people', this.uniforms);
    const make = (lod: Lod) => { const s = new Pelt(lod, TILE.fur, 3.6); guardDog(s); const b = new Batch(s.build(), materials); this.object.add(b.mesh); return b; };
    this.batches = [make(0), make(1)];
    this.place.set(0, 1, 0, 0, 0, 1);
    this.place.set(0, 2, 1, 0, 0, 0);
    // One link is a flattened ring, longer than it is wide.
    const ring = new THREE.TorusGeometry(0.062, 0.02, 6, 12);
    ring.scale(1.6, 1, 1);
    this.links = new THREE.InstancedMesh(ring, new THREE.MeshStandardMaterial({ color: 0x8d949f, roughness: 0.5, metalness: 0.35 }), 48);
    this.links.castShadow = this.links.receiveShadow = true;
    this.links.frustumCulled = false;
    this.object.add(this.links);
    this.setTransform(0, 0, 0, 0);
    this.update(0);
  }

  setTransform(x: number, y: number, z: number, yaw: number, stake = { x: x + 1.3 * Math.cos(yaw) - 1.6 * Math.sin(yaw), y: y + 0.35, z: z - 1.3 * Math.sin(yaw) - 1.6 * Math.cos(yaw) }) {
    this.at.set(x, y, z);
    this.yaw = yaw;
    this.stake.set(stake.x, stake.y, stake.z);
    this.place.set(0, 0, x, y, z, yaw);
    // The chain hangs on whichever side of the collar the stake is.
    this.side = (stake.x - x) * Math.cos(yaw) - (stake.z - z) * Math.sin(yaw) < 0 ? -1 : 1;
    // As long as it takes to stop the dog at the end of its leap.
    solve(dogPose('barking', 0.3, 0), this.bones, 0);
    this.length = this.ring().distanceTo(this.stake);
  }

  play(clip: GuardDogClip) {
    if (clip === this.clip) return;
    // Waking is quick, and lying down again takes its time.
    this.fade = this.fadeLeft = clip === 'asleep' ? 1.4 : clip === 'stirring' ? (this.clip === 'asleep' ? 0.15 : 0.9) : clip === 'awake' ? 0.55 : 0.25;
    this.old = { clip: this.clip, time: this.time };
    this.clip = clip;
    this.time = 0;
  }

  look(angle: number) {
    this.goal = Math.min(REACH, Math.max(-REACH, Math.atan2(Math.sin(angle), Math.cos(angle))));
  }

  setNight(night: number) {
    this.uniforms.uNight.value = night;
  }

  update(dt: number) {
    this.uniforms.uTime.value += dt;
    this.time += dt;
    this.turn += (this.goal - this.turn) * (1 - Math.exp(-dt * 5));
    const pose = dogPose(this.clip, this.time, this.turn);
    if (this.old && this.fadeLeft > 0) {
      this.fadeLeft = Math.max(0, this.fadeLeft - dt);
      this.old.time += dt;
      const k = this.fadeLeft / this.fade;
      blend(pose, dogPose(this.old.clip, this.old.time, this.turn), k * k * (3 - 2 * k));
    }
    solve(pose, this.bones, 0);
    this.texture.needsUpdate = true;
    this.hang();
    this.place.flush();
    this.table.flush();
  }

  prepare(camera?: THREE.Camera) {
    if (camera) this.view.set(camera);
    const d = camera ? this.view.distance(this.at.x, this.at.y + 1.2, this.at.z, 4) : 0;
    this.batches.forEach((b, i) => { b.clear(); if (d >= 0 && (d < NEAR ? 0 : 1) === i) b.push(0); b.done(); });
    this.links.visible = d >= 0 && d < NEAR * 3;
  }

  /** Where the ring of the collar is now. */
  private ring() {
    const o = Q.neck * 12, m = this.bones, x = RING[0] * this.side, [, y, z] = RING;
    const [a, b, c] = [0, 4, 8].map((r) => m[o + r] * x + m[o + r + 1] * y + m[o + r + 2] * z + m[o + r + 3]);
    return new THREE.Vector3(a * Math.cos(this.yaw) + c * Math.sin(this.yaw), b, c * Math.cos(this.yaw) - a * Math.sin(this.yaw)).add(this.at);
  }

  /** Hangs the chain from the collar to its stake. What it has to spare lies on the ground in bends. */
  private hang() {
    const a = this.ring(), b = this.stake, d = a.distanceTo(b), spare = Math.max(0, this.length - d), side = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize(), out = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(this.side);
    const at = (t: number) => {
      const p = a.clone().lerp(b, t), sag = 4 * t * (1 - t);
      p.y -= sag * Math.min(2.2, Math.sqrt(spare * d) * 0.75);
      const floor = this.at.y + 0.035, low = Math.max(0, Math.min(1, (floor + 0.3 - p.y) / 0.3));
      // It bends round the dog, not through it.
      p.addScaledVector(out, sag * Math.min(0.55, spare * 0.6));
      p.addScaledVector(side, Math.sin(t * Math.PI * 3) * sag * Math.min(0.5, spare * 0.3) * low);
      p.y = Math.max(p.y, floor);
      return p;
    };
    // Even steps along the curve, or the links would bunch up.
    const steps = 60, pts = Array.from({ length: steps + 1 }, (_, i) => at(i / steps)), far = [0];
    for (let i = 1; i <= steps; i++) far.push(far[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const n = Math.min(48, Math.max(2, Math.ceil(far[steps] / LINK))), p = new THREE.Vector3(), way = new THREE.Vector3(), turn = new THREE.Quaternion(), twist = new THREE.Quaternion(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), x = new THREE.Vector3(1, 0, 0);
    for (let i = 0, j = 1; i < n; i++) {
      const want = ((i + 0.5) / n) * far[steps];
      while (far[j] < want) j++;
      p.copy(pts[j - 1]).lerp(pts[j], (want - far[j - 1]) / Math.max(1e-6, far[j] - far[j - 1]));
      way.copy(pts[j]).sub(pts[j - 1]).normalize();
      turn.setFromUnitVectors(x, way).multiply(twist.setFromAxisAngle(x, i % 2 ? Math.PI / 2 - 0.5 : -0.5));
      this.links.setMatrixAt(i, m.compose(p, turn, one));
    }
    this.links.count = n;
    this.links.instanceMatrix.needsUpdate = true;
  }
}

export const createGuardDog = (): GuardDogApi => new GuardDog();
