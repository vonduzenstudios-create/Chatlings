import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sheet } from '../../sim/atlas';
import { AISLE, BAY, bayAt, BAYS, crowPerches, CROW_FIELD, FRONT, GIANT, onField, POST, ROSE, STOREY } from '../../sim/crowField';
import { makeRng } from '../../sim/rng';

const FIELD = sheet('cathedral');

/** What lives and shines in the Harvest Cathedral: the glass of the round window, the light on the walls at night, and a hundred crows. */

const TAU = Math.PI * 2;

/** The window as somebody sees it who looks at the scarecrow: the sun and the day on the left, the moon and the night on the right. */
function glass(): THREE.CanvasTexture {
  const size = 1024, mid = size / 2, m = mid / ROSE.r, canvas = document.createElement('canvas'), r = makeRng(12);
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const DAY = ['#ffd34d', '#ffb02e', '#ff8a3a', '#f2643d', '#ffe58a'], SKY = ['#8fd6f0', '#5fb8e8', '#bfe9ee'], NIGHT = ['#2c3f9e', '#3a2f86', '#1f5aa8', '#5a3a9c', '#27307a'];
  /** Polar: angle from the top, clockwise, and metres from the middle. */
  const piece = (a0: number, a1: number, r0: number, r1: number, color: string) => {
    g.beginPath();
    g.arc(mid, mid, r1 * m, a0 - Math.PI / 2, a1 - Math.PI / 2);
    g.arc(mid, mid, Math.max(0.01, r0 * m), a1 - Math.PI / 2, a0 - Math.PI / 2, true);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.stroke();
  };
  g.strokeStyle = '#241d2b';
  g.lineWidth = 0.09 * m;
  const pick = (list: string[]) => list[Math.floor(r() * list.length)];
  for (const [ring, [r0, r1]] of ([[0, 3.6], [3.6, 5], [5, 6.6], [6.6, 8.2], [8.2, 9.7], [9.7, 11.2], [11.2, 13]] as const).entries()) {
    const n = ring ? 24 * (ring > 3 ? 2 : 1) : 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, east = a + 0.01 < Math.PI, outer = ring > 4;
      piece(a, a + TAU / n, r0, r1, ring === 0 ? (i % 2 ? '#ffe9a6' : '#ffd766') : east ? pick(outer && i % 4 === 0 ? ['#7fa3f0', '#c7b6ff'] : NIGHT) : pick(outer ? DAY : i % 3 ? SKY : DAY));
    }
  }
  const disc = (x: number, y: number, rr: number, color: string, stroke = true) => { g.beginPath(); g.arc(mid + x * m, mid - y * m, rr * m, 0, TAU); g.fillStyle = color; g.fill(); if (stroke) g.stroke(); };
  // The sun, with a face that has seen it all.
  const [sx, sy] = [-7, 1.6];
  g.save();
  g.translate(mid + sx * m, mid - sy * m);
  for (let i = 0; i < 16; i++) { g.rotate(TAU / 16); g.beginPath(); g.moveTo(-0.5 * m, -2.3 * m); g.lineTo(0, (i % 2 ? -3.5 : -4.2) * m); g.lineTo(0.5 * m, -2.3 * m); g.closePath(); g.fillStyle = i % 2 ? '#ff7a2e' : '#ffc52e'; g.fill(); g.stroke(); }
  g.restore();
  disc(sx, sy, 2.45, '#ffdf57');
  // The moon turns towards it, with stars all round.
  const [nx, ny] = [7, 1.6];
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI, d = 4.6 + r() * 7.6, k = 0.22 + r() * 0.3; g.save(); g.translate(mid + Math.sin(a) * d * m, mid - Math.cos(a) * d * m); g.beginPath(); for (let q = 0; q < 10; q++) { const w = (q / 10) * TAU, l = q % 2 ? k * 0.45 : k; g.lineTo(Math.sin(w) * l * m, -Math.cos(w) * l * m); } g.closePath(); g.fillStyle = '#fff3c4'; g.fill(); g.restore(); }
  disc(nx, ny, 3.5, '#28357f');
  g.beginPath();
  g.arc(mid + nx * m, mid - ny * m, 2.9 * m, -Math.PI * 0.62, Math.PI * 0.62);
  g.arc(mid + (nx - 1.55) * m, mid - ny * m, 2.72 * m, Math.PI * 0.42, -Math.PI * 0.42, true);
  g.closePath();
  g.fillStyle = '#f4f1dc';
  g.fill();
  g.stroke();
  g.fillStyle = '#5b3a24';
  for (const [x, y, w, h] of [[sx - 0.8, sy + 0.45, 0.22, 0.34], [sx + 0.8, sy + 0.45, 0.22, 0.34], [nx + 1.75, ny + 0.6, 0.17, 0.27]] as const) { g.beginPath(); g.ellipse(mid + x * m, mid - y * m, w * m, h * m, 0, 0, TAU); g.fill(); }
  g.strokeStyle = '#5b3a24';
  g.lineWidth = 0.2 * m;
  g.beginPath();
  g.arc(mid + sx * m, mid - (sy + 0.1) * m, 1.15 * m, 0.18 * Math.PI, 0.82 * Math.PI);
  g.stroke();
  // Boys with slingshots have been here.
  g.globalCompositeOperation = 'destination-out';
  for (const [a, d, k] of [[0.62, 8.9, 0.8], [2.5, 10.4, 1], [3.9, 8.9, 0.9], [5.6, 10.5, 0.7], [2.9, 5.8, 0.7]] as const) { g.beginPath(); for (let q = 0; q < 7; q++) { const w = (q / 7) * TAU + a, l = k * (q % 2 ? 0.75 : 1.15); g.lineTo(mid + (Math.sin(a) * d + Math.sin(w) * l) * m, mid - (Math.cos(a) * d + Math.cos(w) * l) * m); } g.closePath(); g.fill(); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Light that shines up the walls from below, and round the pumpkins on the floor. `strong` fades out along each piece. */
function washes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  /** `up` says how much light there is at each point. */
  const add = (g: THREE.BufferGeometry, up: (x: number, y: number, z: number) => number) => {
    const flat = g.index ? g.toNonIndexed() : g, p = flat.getAttribute('position'), strong = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) strong[i] = up(p.getX(i), p.getY(i), p.getZ(i));
    for (const name of ['uv', 'normal']) flat.deleteAttribute(name);
    flat.setAttribute('strong', new THREE.BufferAttribute(strong, 1));
    parts.push(flat);
  };
  const fade = (top: number, most: number, low = 0) => (_x: number, y: number) => most * Math.max(0, 1 - Math.max(0, y - low) / (top - low)) ** 1.6;
  for (const side of [-1, 1]) for (let i = 0; i <= BAY.count; i++) {
    const { x, z } = onField(bayAt(i), side * AISLE.pillars);
    add(new THREE.CylinderGeometry(1.17, 1.17, 7.1, 14, 6, true).translate(x, 4.45, z), fade(8.6, 0.62));
    if (i > 1 && i < BAY.count) { const l = onField(bayAt(i), side * (AISLE.pillars - 2.4)); add(new THREE.CircleGeometry(3.6, 24).rotateX(-Math.PI / 2).translate(l.x, 0.07, l.z), () => 0); radial(parts.at(-1)!, l.x, l.z, 3.6, 0.55); }
  }
  // The walls over the arches, brightest right above the pillars, and the outside of the aisles.
  for (const side of [-1, 1] as const) {
    BAYS[side].forEach(({ arch }, i) => {
      if (arch !== 'whole') return;
      const a = 3.95, over = new THREE.Shape([[-4.5, 0], [-a, 0], ...Array.from({ length: 9 }, (_, k): [number, number] => { const t = Math.PI - ((k + 1) / 9) * (Math.PI / 3); return [a + 2 * a * Math.cos(t), 2 * a * Math.sin(t)]; }), ...Array.from({ length: 9 }, (_, k): [number, number] => { const t = Math.PI - ((8 - k) / 9) * (Math.PI / 3); return [-a - 2 * a * Math.cos(t), 2 * a * Math.sin(t)]; }), [4.5, 0], [4.5, 8], [-4.5, 8]].map(([x, y]) => new THREE.Vector2(x, y)));
      for (const face of [1, -1]) { const at = onField(bayAt(i) + BAY.long / 2, side * AISLE.pillars + face * 0.93); add(new THREE.ShapeGeometry(over).rotateY(Math.PI / 2).translate(at.x, STOREY.springs, at.z), (_x, y, z) => 0.42 * Math.max(0, 1 - (y - STOREY.springs) / 9) * (0.35 + 0.65 * Math.abs((z - at.z) / 4.5))); }
    });
    for (const face of [1, -1]) { const at = onField(bayAt(BAY.count / 2), side * AISLE.wall + face * 0.5); add(new THREE.PlaneGeometry(BAY.long * BAY.count, 2.8, 1, 3).rotateY(Math.PI / 2).translate(at.x, 1.4, at.z), fade(2.8, 0.4)); }
  }
  // The towers and the wall behind the scarecrow, on every side.
  for (const side of [-1, 1]) { const { x, z } = onField(FRONT.s, side * FRONT.towers); add(new THREE.CylinderGeometry(6.9, 6.9, 26.4, 4, 12, true).rotateY(Math.PI / 4).translate(x, 13.2, z), fade(26.4, 0.55)); }
  for (const face of [1, -1]) {
    const front = onField(FRONT.s, 0).z + face * 1.55;
    for (const side of [-1, 1]) add(new THREE.PlaneGeometry(9.8, 26, 1, 10).translate(CROW_FIELD.x + side * 18, 13, front), fade(26, 0.4));
    const wall = new THREE.Shape([[-22.6, 1], [22.6, 1], [22.6, 26.4], [17, 30], [0, 44], [-22.6, 28]].map(([a, b]) => new THREE.Vector2(a, b)));
    wall.holes.push(new THREE.Path().absarc(0, ROSE.y, ROSE.r + 0.9, 0, TAU, true));
    const z = onField(ROSE.s, 0).z + face * 1.45;
    // Around the window it is the glass that lights the stone.
    add(new THREE.ShapeGeometry(wall, 20).translate(CROW_FIELD.x, 0, z), (x, y) => 0.5 * Math.max(0, 1 - (Math.hypot(x - CROW_FIELD.x, y - ROSE.y) - ROSE.r) / 15) + 0.1);
  }
  for (const z of [22.8, 25.8, 28.8, 31.8]) for (const side of [-1, 1]) { add(new THREE.CircleGeometry(2.6, 20).rotateX(-Math.PI / 2).translate(POST.x + side * 5, 0.09, FIELD.z(z)), () => 0); radial(parts.at(-1)!, POST.x + side * 5, FIELD.z(z), 2.6, 0.5); }
  return mergeGeometries(parts)!;

  function radial(g: THREE.BufferGeometry, x: number, z: number, r: number, most: number) {
    const p = g.getAttribute('position'), strong = g.getAttribute('strong');
    for (let i = 0; i < p.count; i++) strong.setX(i, Math.hypot(p.getX(i) - x, p.getZ(i) - z) < r * 0.5 ? most : 0);
  }
}

export class CathedralLight {
  readonly object = new THREE.Group();
  private pane: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private wash: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private flare = 0;

  constructor() {
    const map = glass(), { x, z } = onField(ROSE.s, 0);
    this.pane = new THREE.Mesh(new THREE.CircleGeometry(ROSE.r, 72).translate(x, ROSE.y, z - 0.12), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide }));
    // The same picture again on the floor, drawn out, with the lower edge of the window nearest to the wall.
    const pool = new THREE.CircleGeometry(1, 72), at = pool.getAttribute('position'), light: number[] = [];
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i), v = at.getY(i), s = CROW_FIELD.length - 14 - v * 21;
      at.setXYZ(i, x + u * (15 + (1 + v) * 3.2), 0.085, CROW_FIELD.z - s);
      const dim = i ? 0.05 : 0.62;
      light.push(dim, dim, dim);
    }
    pool.setAttribute('color', new THREE.Float32BufferAttribute(light, 3));
    this.pool = new THREE.Mesh(pool, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, side: THREE.DoubleSide, fog: false }));
    this.wash = new THREE.Mesh(washes(), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { night: { value: 0 }, time: { value: 0 } },
      vertexShader: 'attribute float strong; varying float s; varying vec3 at; void main() { s = strong; vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      // Fire is never quite still.
      fragmentShader: 'uniform float night, time; varying float s; varying vec3 at; void main() { float f = .92 + .08 * sin(time * 5.1 + at.x * .7) * sin(time * 3.3 + at.z * .9); gl_FragColor = vec4(vec3(1., .56, .2) * s * f * night, 1.); }',
    }));
    for (const m of [this.pane, this.pool, this.wash]) { m.frustumCulled = false; this.object.add(m); }
  }

  /** `eyes` is 1 while the scarecrow is looking: then the window blazes up behind it. */
  update(dt: number, time: number, eyes: number, night: number) {
    this.flare += (eyes - this.flare) * (1 - Math.exp(-dt / 0.18));
    const glow = 0.95 + 0.15 * night + this.flare * 0.55 + 0.03 * Math.sin(time * 2.3) * night;
    this.pane.material.color.setScalar(glow);
    this.pool.visible = night > 0.02;
    this.pool.material.color.setScalar(night * (0.4 + this.flare * 0.3));
    this.wash.visible = night > 0.02;
    this.wash.material.uniforms.night.value = night * 0.9;
    this.wash.material.uniforms.time.value = time % 1000;
  }
}

// --- Crows ------------------------------------------------------------------

interface Bird {
  x: number; y: number; z: number; yaw: number; size: number;
  /** When it took off last, for how long, how soon it gets a fright, and what its round looks like. */
  went: number; takes: number; slow: number; turn: number; wide: number; high: number; spin: number;
}

/** They sit on every arch. As soon as the scarecrow moves its head they are all up in the air, and after a while they come back. */
export class Flock {
  readonly object = new THREE.Group();
  private birds: Bird[];
  private sitting: THREE.InstancedMesh;
  private flying: THREE.InstancedMesh;
  private wings: THREE.InstancedMesh[];
  /** The last fright that they have all had. */
  private fright = -Infinity;
  private began = false;

  constructor() {
    const r = makeRng(77), spots = crowPerches();
    // Two or three together here and there.
    this.birds = spots.flatMap((p) => Array.from({ length: r() < 0.3 ? 2 : 1 }, (_, k) => ({
      x: p.x + (r() - 0.5) * 0.5, y: p.y, z: p.z + (r() - 0.5) * 0.6 + k * 0.75, yaw: (p.x > CROW_FIELD.x ? -1 : 1) * (Math.PI / 2) + (r() - 0.5) * 2, size: 1.7 + r() * 0.5,
      went: -Infinity, takes: 4.5 + r() * 2.5, slow: 0, turn: r() * TAU, wide: 5 + r() * 9, high: 5 + r() * 9, spin: (r() < 0.75 ? 1 : -1) * (1 + r() * 0.5),
    })));
    for (const b of this.birds) b.slow = Math.hypot(b.x - POST.x, b.z - POST.z) * 0.011 + r() * 0.35;
    const n = this.birds.length, coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), shape = crow();
    const mesh = (g: THREE.BufferGeometry) => { const m = new THREE.InstancedMesh(g, coat, n); m.frustumCulled = false; m.castShadow = true; this.object.add(m); return m; };
    this.sitting = mesh(shape.sitting);
    this.flying = mesh(shape.flying);
    this.wings = shape.wings.map(mesh);
    this.birds.forEach((_, i) => this.sit(i));
    this.settle();
  }

  private sit(i: number) {
    const b = this.birds[i];
    this.sitting.setMatrixAt(i, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(0, b.yaw, 0)), S.setScalar(b.size)));
    for (const m of [this.flying, ...this.wings]) m.setMatrixAt(i, NONE);
  }
  private settle() { for (const m of [this.sitting, this.flying, ...this.wings]) m.instanceMatrix.needsUpdate = true; }

  /** Where a bird is after a share of its round. */
  private along(b: Bird, k: number, out: THREE.Vector3) {
    const up = Math.sin(Math.PI * k), env = up ** 0.75, a = b.turn + k * TAU * b.spin;
    // Round the middle of the building, more or less.
    out.set(b.x + (CROW_FIELD.x - b.x) * 0.45 * env + (Math.cos(a) - 0) * b.wide * env, b.y + b.high * env, b.z + Math.sin(a) * b.wide * 1.3 * env);
    return out;
  }

  /** `fright` is when something scared them last. */
  update(time: number, fright: number | null) {
    if (fright !== null && time >= fright && time - fright < 2) this.fright = fright;
    let moved = false;
    this.birds.forEach((b, i) => {
      const since = time - b.went;
      if (since < 0 || since >= b.takes) {
        // Now and then one of them has somewhere to be.
        const bored = Math.floor((time + i * 7.7) / 47) !== Math.floor((time - 0.05 + i * 7.7) / 47);
        const scared = time - this.fright > b.slow && time - this.fright < 2 + b.slow && b.went < this.fright;
        if (scared || (bored && this.began)) { b.went = time; b.turn += 1.3; }
        else { if (b.went > -Infinity) { b.went = -Infinity; this.sit(i); moved = true; } return; }
      }
      moved = true;
      const k = Math.min(1, (time - b.went) / b.takes), at = this.along(b, k, P), next = this.along(b, Math.min(1, k + 0.012), D).sub(at);
      const yaw = next.lengthSq() > 1e-6 ? Math.atan2(next.x, next.z) : b.yaw, dive = -Math.atan2(next.y, Math.hypot(next.x, next.z) + 0.05) * 0.6;
      // Hard work on the way up, and gliding down.
      const beat = Math.sin(time * 15 + i * 2.1) * (k < 0.55 ? 0.95 : 0.35) + (k < 0.55 ? 0.1 : 0.25);
      Q.setFromEuler(E.set(dive, yaw, -0.35 * Math.sin(Math.PI * k) * Math.sign(b.spin)));
      S.setScalar(b.size);
      this.flying.setMatrixAt(i, M.compose(at, Q, S));
      this.sitting.setMatrixAt(i, NONE);
      this.wings.forEach((w, q) => { W.compose(V.set((q ? -1 : 1) * 0.12, 0.33, 0), R.setFromEuler(E.set(0, 0, (q ? -1 : 1) * beat)), ONE); w.setMatrixAt(i, W.premultiply(M)); });
    });
    this.began = true;
    if (moved) this.settle();
  }
}

const NONE = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), W = new THREE.Matrix4();
const [P, D, S, V, ONE] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
const Q = new THREE.Quaternion(), R = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');

/** A crow in as few pieces as a hundred of them allow, 0.55 m tall. */
function crow() {
  const paint = (g: THREE.BufferGeometry, hex: string) => { const f = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = f.getAttribute('position').count; f.deleteAttribute('uv'); f.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); return f; };
  const BLACK = '#262a3a', all = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs)!;
  const bird = () => [
    paint(new THREE.SphereGeometry(0.2, 9, 6).scale(0.85, 0.9, 1.5).rotateX(-0.35).translate(0, 0.28, 0), BLACK), paint(new THREE.BoxGeometry(0.2, 0.04, 0.36).rotateX(0.25).translate(0, 0.17, -0.38), BLACK),
    paint(new THREE.SphereGeometry(0.15, 8, 6).translate(0, 0.5, 0.24), BLACK), paint(new THREE.ConeGeometry(0.055, 0.24, 5).rotateX(Math.PI / 2).translate(0, 0.48, 0.46), '#e0a23c'),
    ...[-1, 1].map((k) => paint(new THREE.OctahedronGeometry(0.032).translate(k * 0.1, 0.54, 0.33), '#fff7df')),
  ];
  const wing = (k: number) => paint(new THREE.BoxGeometry(0.74, 0.035, 0.36).translate(k * 0.37, 0, -0.04), BLACK);
  return {
    sitting: all([...bird(), ...[-1, 1].map((k) => paint(new THREE.SphereGeometry(1, 7, 5).scale(0.06, 0.135, 0.3).rotateX(-0.42).translate(k * 0.15, 0.3, -0.07), BLACK)), ...[-0.07, 0.07].map((x) => paint(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 3).translate(x, 0.08, 0.03), BLACK))]),
    flying: all(bird()), wings: [wing(1), wing(-1)],
  };
}

/** How large the crows on the scarecrow itself are. */
export const CROW_SIZE = 1.15 * Math.sqrt(GIANT);
