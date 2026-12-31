import * as THREE from 'three';
import type { MaterialSet } from './material';

/** Draws one shape many times. The list of who to draw is filled again for every camera. */
export class Batch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private list: Float32Array<ArrayBuffer>;
  private attr: THREE.InstancedBufferAttribute;
  count = 0;
  /** Somebody out of sight to draw once, so that the shape is on the graphics card before it is needed. */
  private nobody: number | null = null;
  /** Whether the shadow of any of them falls where shadows are drawn. */
  private shades = false;

  /** 'both' is seen and casts a shadow. 'shadow' is never seen: a simpler shape stands in for a detailed one's shadow. More than `room` of them at once is possible, but costs a moment. */
  constructor(shape: THREE.BufferGeometry, materials: MaterialSet, private use: 'both' | 'seen' | 'shadow' = 'both', room = 16) {
    this.list = new Float32Array(room);
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(shape.index);
    for (const name of Object.keys(shape.attributes)) g.setAttribute(name, shape.getAttribute(name));
    this.attr = this.makeList();
    g.setAttribute('aInst', this.attr);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, materials.main);
    this.mesh.customDepthMaterial = materials.depth;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = use !== 'seen';
    this.mesh.receiveShadow = use !== 'shadow';
    if (use === 'shadow') {
      // Nobody is in the list except while shadows are drawn.
      this.mesh.onBeforeShadow = () => { g.instanceCount = this.count; };
      this.mesh.onAfterShadow = () => { g.instanceCount = 0; };
    }
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  private makeList() {
    return new THREE.InstancedBufferAttribute(this.list, 1).setUsage(THREE.DynamicDrawUsage);
  }

  /** Draws this shape once for an instance that nobody can see, unless it is needed first. */
  introduce(nobody: number) { this.nobody = nobody; }

  clear() {
    this.count = 0;
    this.shades = false;
  }
  /** Without `shades`, its shadow falls where no shadows are drawn. When that goes for all of them, this shape is left out of the shadows. */
  push(i: number, shades = true) {
    this.shades ||= shades;
    if (this.count === this.list.length) {
      const bigger = new Float32Array(this.list.length * 2);
      bigger.set(this.list);
      this.list = bigger;
      // Three.js remembers how long the list was when it first drew this, and would leave out everyone past that.
      this.mesh.geometry.dispose();
      this.attr = this.makeList();
      this.mesh.geometry.setAttribute('aInst', this.attr);
    }
    this.list[this.count++] = i;
  }
  done() {
    if (!this.count && this.nobody !== null) this.push(this.nobody);
    this.nobody = null;
    this.mesh.visible = this.count > 0;
    this.mesh.castShadow = this.use !== 'seen' && this.shades;
    this.mesh.geometry.instanceCount = this.use === 'shadow' ? 0 : this.count;
    if (!this.count) return;
    this.attr.clearUpdateRanges();
    this.attr.addUpdateRange(0, this.count);
    this.attr.needsUpdate = true;
  }
}

/** The sun's shadows are drawn this far around a middle, seen from the sun, which is `towards`. Beyond `haze` everything has the colour of the haze. */
export interface Daylight { middle: THREE.Vector3; towards: THREE.Vector3; reach: number; haze: number }

const frustum = new THREE.Frustum();
const pv = new THREE.Matrix4();
const sphere = new THREE.Sphere();

/** What a camera can see, with distances corrected for how far it is zoomed in. */
export class View {
  private eye = new THREE.Vector3();
  private zoom = 1;
  private ahead = new THREE.Vector3();
  /** Without it, everything has a shadow and nothing is lost in the haze. */
  daylight: Daylight | null = null;

  /** `pixels` is how tall the picture is on screen: a small picture needs less detail. */
  set(camera: THREE.Camera, pixels = 1080) {
    camera.updateMatrixWorld();
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(this.ahead);
    // projectionMatrix[5] is 1 / tan(half the field of view); 2.14 is a 50 degree lens.
    this.zoom = (2.14 / Math.max(0.1, Math.abs(camera.projectionMatrix.elements[5]))) * (1080 / Math.max(100, pixels));
  }
  /** How many times further away things look than through a normal lens. */
  get lens() { return this.zoom; }
  /** Whether the haze has swallowed something this large. What towers over the horizon still stands out against the sky. */
  lost(x: number, y: number, z: number, radius: number): boolean {
    if (!this.daylight) return false;
    const { eye, ahead } = this, away = (x - eye.x) * ahead.x + (y - eye.y) * ahead.y + (z - eye.z) * ahead.z - radius;
    return away > this.daylight.haze && radius < away * 0.02;
  }
  /** Whether something this large could have its shadow in the picture. */
  shades(x: number, y: number, z: number, radius: number): boolean {
    if (!this.daylight) return true;
    // The square that shadows are drawn in stands upright when seen from the sun.
    const { middle, towards: t, reach } = this.daylight, room = reach + radius, level = Math.hypot(t.x, t.z);
    const dx = x - middle.x, dy = y - middle.y, dz = z - middle.z;
    return Math.abs(dx * t.z - dz * t.x) < room * level && Math.abs(dy * level * level - t.y * (dx * t.x + dz * t.z)) < room * level;
  }
  /** Distance as it looks through a normal lens, or -1 when out of view. */
  distance(x: number, y: number, z: number, radius: number, from: 'edge' | 'middle' = 'edge'): number {
    sphere.center.set(x, y, z);
    sphere.radius = radius;
    if (!frustum.intersectsSphere(sphere)) return -1;
    return Math.max(0, this.eye.distanceTo(sphere.center) - (from === 'edge' ? radius : 0)) * this.zoom;
  }
}
