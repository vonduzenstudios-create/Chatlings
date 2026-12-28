import * as THREE from 'three';
import { MODELS, type ModelId } from '../../models/catalogue';
import type { Crowd, Field, FigureLook, Models, PlaceOptions } from '../../shared';

/** Plain blocks standing in for the real models, so the engine can run without them. */

const matte = () => new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
const TINTS = ['#f3e3c3', '#e9b98a', '#d9785b', '#f7f1e3', '#9fc3c9', '#e8cf77', '#c9d3b0'];

class BlockField implements Field {
  readonly object = new THREE.Group();
  private items = new Map<number, THREE.Mesh>();
  private next = 0;

  add(model: string, at: PlaceOptions) {
    const { w, d, h } = MODELS[model as ModelId];
    const tree = model.startsWith('tree');
    const g = tree ? new THREE.ConeGeometry(w * 0.55, h, 7) : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(g.translate(0, h / 2, 0), matte());
    mesh.material.color.set(tree ? '#4b8c58' : TINTS[(at.seed ?? 0) % TINTS.length]);
    mesh.castShadow = mesh.receiveShadow = true;
    this.object.add(mesh);
    this.items.set(++this.next, mesh);
    this.move(this.next, at);
    return this.next;
  }
  move(handle: number, at: PlaceOptions) {
    const m = this.items.get(handle)!;
    m.position.set(at.x, at.y, at.z);
    m.rotation.y = at.yaw;
    m.scale.setScalar(at.scale ?? 1);
  }
  remove(handle: number) {
    const m = this.items.get(handle);
    if (m) this.object.remove(m);
    this.items.delete(handle);
  }
  setNight() {}
  update() {}
  prepare() {}
}

class BlockCrowd implements Crowd {
  readonly object = new THREE.Group();
  private room = 0;
  private count = 0;
  private body!: THREE.InstancedMesh;
  private head!: THREE.InstancedMesh;
  private hidden = new Set<number>();
  private matrix = new THREE.Matrix4();
  private at: THREE.Matrix4[] = [];
  private looks: FigureLook[] = [];

  constructor() { this.grow(128); }

  private grow(room: number) {
    this.object.clear();
    this.room = room;
    this.body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.3, 0.85, 3, 8).translate(0, 0.75, 0), matte(), room);
    this.head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 10, 8).translate(0, 1.65, 0), matte(), room);
    for (const m of [this.body, this.head]) {
      m.castShadow = true;
      m.frustumCulled = false;
      m.count = this.count;
      this.object.add(m);
    }
    for (let i = 0; i < this.count; i++) { this.setLook(i, this.looks[i]); this.write(i); }
  }
  private write(i: number) {
    const m = this.hidden.has(i) ? this.matrix.makeScale(0, 0, 0) : this.at[i];
    for (const mesh of [this.body, this.head]) { mesh.setMatrixAt(i, m); mesh.instanceMatrix.needsUpdate = true; }
  }
  add(look: FigureLook) {
    if (this.count === this.room) this.grow(this.room * 2);
    const i = this.count++;
    this.at[i] = new THREE.Matrix4();
    this.body.count = this.head.count = this.count;
    this.setLook(i, look);
    this.write(i);
    return i;
  }
  remove(i: number) { this.setVisible(i, false); }
  setLook(i: number, look: FigureLook) {
    this.looks[i] = look;
    this.body.setColorAt(i, new THREE.Color(look.appearance.topColor));
    this.head.setColorAt(i, new THREE.Color(look.appearance.skin));
    this.body.instanceColor!.needsUpdate = this.head.instanceColor!.needsUpdate = true;
  }
  setTransform(i: number, x: number, y: number, z: number, yaw: number) {
    this.at[i].makeRotationY(yaw).setPosition(x, y, z);
    this.write(i);
  }
  setVisible(i: number, visible: boolean) {
    if (visible) this.hidden.delete(i);
    else this.hidden.add(i);
    this.write(i);
  }
  play() {}
  update() {}
  prepare() {}
}

export const createPlaceholderModels = async (): Promise<Models> => ({ field: new BlockField(), crowd: new BlockCrowd() });
