import * as THREE from 'three';
import { BEAST, type BeastClip } from '../catalogue';
import { fineMaterials } from '../fine/material';
import { Batch, View } from '../kit/batch';
import { DataTable } from '../kit/dataTexture';
import { LOOK_CELLS, PEOPLE_MOVE_CELLS } from '../kit/material';
import { poseOf } from './clips';
import { BeastPose, solve } from './rig';
import { beastShape } from './shape';

const WIDTH = 72;
/** Distance at which the simpler shape is good enough. */
const NEAR = 90;

/** The giant beast that attacks the town. Works like the crowd: update once, then prepare for each camera. */
export class Beast {
  readonly object = new THREE.Group();
  private place = new DataTable(PEOPLE_MOVE_CELLS, 1);
  private look = new DataTable(LOOK_CELLS, 1);
  private bones = new Float32Array(WIDTH * 2 * 4);
  private texture = new THREE.DataTexture(this.bones, WIDTH, 2, THREE.RGBAFormat, THREE.FloatType);
  private uniforms;
  /** Close by, from afar, and the shadow of the first, which is that of the simpler shape. */
  private batches: [Batch, Batch, Batch];
  private view = new View();
  private clip: BeastClip = 'idle';
  private time = 0;
  private speed = 1;
  private old: { clip: BeastClip; time: number; speed: number } | null = null;
  private fade = 0;
  private fadeLeft = 0;
  private flash = 0;
  private pose = new BeastPose();
  private other = new BeastPose();
  private at = new THREE.Vector3();

  constructor() {
    this.object.name = 'beast';
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.place.uniform, tLook: this.look.uniform, tBones: { value: this.texture as THREE.Texture } };
    const materials = fineMaterials('people', this.uniforms);
    const make = (shape: THREE.BufferGeometry, use: 'both' | 'seen' | 'shadow') => { const b = new Batch(shape, materials, use, 1); this.object.add(b.mesh); return b; };
    const far = beastShape(1);
    this.batches = [make(beastShape(0), 'seen'), make(far, 'both'), make(far, 'shadow')];
    this.place.set(0, 1, 0, 0, 0, 1);
    this.place.set(0, 2, 1, 0, 0, 0);
    this.setTransform(0, 0, 0, 0);
    this.update(0);
  }

  setTransform(x: number, y: number, z: number, yaw: number) {
    this.at.set(x, y, z);
    this.place.set(0, 0, x, y, z, yaw);
  }

  /** Plays a clip. Collapse stays down at its end; roar, stomp, swipe, hurt and rise go back to idle by themselves. */
  play(clip: BeastClip, o: { fade?: number; speed?: number } = {}) {
    if (clip === this.clip && !BEAST.clips[clip].once) { this.speed = o.speed ?? 1; return; }
    this.fade = this.fadeLeft = o.fade ?? 0.35;
    this.old = this.fade > 0 ? { clip: this.clip, time: this.time, speed: this.speed } : null;
    this.clip = clip;
    this.time = 0;
    this.speed = o.speed ?? 1;
  }

  /** Flashes white for a moment. Call it when a blow lands. */
  hit(strength = 0.5) {
    this.flash = Math.max(this.flash, strength);
  }

  setNight(night: number) {
    this.uniforms.uNight.value = night;
  }

  update(dt: number) {
    this.uniforms.uTime.value += dt;
    this.time += dt * this.speed;
    this.flash = Math.max(0, this.flash - dt * 4);
    const info = BEAST.clips[this.clip];
    if (info.once && !info.stays && this.time >= info.seconds) this.play('idle', { fade: 0.4 });
    poseOf(this.clip, this.pose, progress(this.clip, this.time), this.time);
    if (this.old && this.fadeLeft > 0) {
      this.fadeLeft = Math.max(0, this.fadeLeft - dt);
      this.old.time += dt * this.old.speed;
      const k = this.fadeLeft / this.fade;
      this.pose.blend(poseOf(this.old.clip, this.other, progress(this.old.clip, this.old.time), this.old.time), k * k * (3 - 2 * k));
    }
    solve(this.pose, this.bones);
    this.texture.needsUpdate = true;
    this.place.set(0, 2, 1, this.flash, 0, 0);
    this.place.flush();
    this.look.flush();
  }

  prepare(camera?: THREE.Camera) {
    if (camera) this.view.set(camera);
    const d = camera ? this.view.distance(this.at.x, this.at.y + 8, this.at.z, 24) : 0;
    this.batches.forEach((b, i) => { b.clear(); if (d >= 0 && (i === 1) === (d >= NEAR)) b.push(0); b.done(); });
  }
}

/** How far through a clip a time is, 0 to 1. */
function progress(clip: BeastClip, time: number) {
  const { seconds, once } = BEAST.clips[clip];
  return once ? Math.min(1, time / seconds) : (time / seconds) % 1;
}
