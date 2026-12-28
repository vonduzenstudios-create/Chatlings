import * as THREE from 'three';

/** Sky, sun and ground for looking at models outside the game. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  readonly sun = new THREE.DirectionalLight(0xfff0d6, 3);
  readonly sky = new THREE.HemisphereLight(0xdcefff, 0x9a8c6a, 1.5);
  readonly ground: THREE.Mesh;

  constructor(canvas?: HTMLCanvasElement, alpha = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.03;
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(4000, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8fbb6b, roughness: 1 }));
    this.ground.receiveShadow = true;
    this.scene.add(this.sun, this.sun.target, this.sky, this.ground);
    this.night(0);
  }

  night(n: number) {
    const c = new THREE.Color(0xc4e5ee).lerp(new THREE.Color(0x2a2c4d), n);
    this.scene.background = c;
    this.sun.color.set(0xfff0d6).lerp(new THREE.Color(0x8fa5ff), n);
    this.sun.intensity = 3 - n * 2.4;
    this.sky.intensity = 1.5 - n * 0.85;
  }

  /** Points the sun's shadows at a spot. */
  lightAt(at: THREE.Vector3, size: number) {
    this.sun.target.position.copy(at);
    this.sun.position.copy(at).add(new THREE.Vector3(-0.55, 1.1, 0.8).multiplyScalar(size * 3));
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -size * 1.5;
    c.right = c.top = size * 1.5;
    c.near = 0.1;
    c.far = size * 8;
    c.updateProjectionMatrix();
  }

  /** A camera that looks at a spot from an angle, far enough to fit something of this size. */
  frame(camera: THREE.PerspectiveCamera, at: THREE.Vector3, size: number, turn: number, tilt: number) {
    const dist = size / Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)).multiplyScalar(dist).add(at);
    camera.lookAt(at);
    camera.near = Math.max(0.05, dist * 0.02);
    camera.far = dist * 40;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
