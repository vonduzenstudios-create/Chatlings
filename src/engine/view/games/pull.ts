import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { BEAT, FIELD, hauled, inWorld, lineup, out, ROPE_Y, SIDES, sway, type Lineup, type PullFacts, type SideId } from '../../games/pull/field';
import type { GameView } from './index';
import { Puffs } from './puffs';

/** The mud pit, which is there all year, the rope with its strands, the flags of the two sides, and all the mud that flies about. */

const C = (hex: string) => new THREE.Color(hex);
const MUD = [C('#5a3a20'), C('#6b4526'), C('#4a2e18')], SPLASH = [C('#8f6238'), C('#6b4526'), C('#a5784a')], DUST = [C('#a89066'), C('#8e9a5a')];
const HEMP = [C('#ecd3a0'), C('#b98f56')];
/** The wallow when nobody is using it, and before the first people have come. */
const AT_REST = { half: 4.4, wide: 5.6 }, FEW = 12;
/** How far below the hands the rope lies on the ground. */
const DOWN = ROPE_Y - 0.12;
/** Flags for each team. They stand along the north side, because the cameras are mostly to the south. */
const FLAGS = 7;
/** Splashes a second at the most, and for each person who is dragged. */
const MOST = 480, EACH = 12, CLODS = 260;

const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);

export class PullView implements GameView {
  readonly object = new THREE.Group();
  private mud = new THREE.Mesh(wallow(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true }));
  private rope = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: twist(), roughness: 0.9 }));
  private marker = new THREE.Mesh(ribbon(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
  private poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.055, 3.2, 6).translate(0, 1.6, 0), new THREE.MeshStandardMaterial({ color: '#f0e6d0', roughness: 0.8 }), FLAGS * 2);
  private cloths = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 0.75, 6, 1).translate(0.6, 2.75, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), FLAGS * 2);
  private puffs = new Puffs();
  private clods = new Clods();
  private size = { ...AT_REST };
  private plan: Lineup | null = null;
  private planned = -1;
  private along = 0;
  private height = -DOWN;
  private owed = 0;
  private dusty = 0;
  private inside = new Set<number>();

  constructor() {
    this.object.add(this.mud, this.rope, this.marker, this.poles, this.cloths, this.puffs.object, this.clods.object);
    this.mud.position.set(FIELD.x, 0, FIELD.z);
    this.mud.receiveShadow = this.poles.castShadow = this.cloths.castShadow = this.rope.castShadow = this.rope.receiveShadow = this.marker.castShadow = true;
    this.cloths.frustumCulled = this.poles.frustumCulled = false;
    for (let i = 0; i < FLAGS * 2; i++) this.cloths.setColorAt(i, C(SIDES[(i % 2) as SideId].color));
    this.build(FEW);
    this.show(false);
  }

  private show(on: boolean) { for (const o of [this.rope, this.marker, this.poles, this.cloths]) o.visible = on; }

  private build(most: number) {
    if (this.planned === most) return;
    this.planned = most;
    this.plan = lineup(most);
    this.rope.geometry.dispose();
    this.rope.geometry = strands(this.plan);
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    const facts = game?.facts as PullFacts | null | undefined;
    if (!!game !== this.rope.visible) {
      this.show(!!game);
      this.along = 0;
      this.height = -DOWN;
      this.inside.clear();
    }
    // While people are still coming, it grows in steps.
    if (game) this.build(facts?.most ?? Math.max(FEW, 2 ** Math.ceil(Math.log2(Math.max(1, game.entered / 2)))));
    const goal = game ? this.plan!.mud : AT_REST, k = softly(dt, 0.9);
    this.size.half += (goal.half - this.size.half) * k;
    this.size.wide += (goal.wide - this.size.wide) * k;
    this.mud.scale.set(this.size.half, 1, this.size.wide);
    this.puffs.update(time, night);
    this.clods.update(dt);
    if (!game) return;
    this.pull(dt, time, game, facts ?? null);
    this.fly(time);
    if (facts) this.spray(dt, time, game, people);
  }

  /** Puts the rope where people's hands are. On the stream's page news comes twice a second, so it is worked out in between. */
  private pull(dt: number, time: number, { part, partAt, stage }: GameStatus, facts: PullFacts | null) {
    const { need, haul } = this.plan!;
    if (facts?.drag && (part === 'drag' || part === 'mud')) this.along = hauled(facts.drag, haul, time);
    else {
      const { along, speed, at } = facts?.rope ?? { along: 0, speed: 0, at: time };
      const goal = Math.min(need, Math.max(-need, along + speed * Math.min(1, time - at))) + (part === 'pull' ? sway(time, partAt) : 0);
      this.along += (goal - this.along) * softly(dt, part === 'pull' ? 0.1 : 0.6);
    }
    const held = stage === 'playing' && (part === 'ready' || part === 'pull' || part === 'drag');
    this.height += ((held ? 0 : -DOWN) - this.height) * softly(dt, held ? 0.25 : 0.18);
    // It hums when both sides are on it.
    const hum = part === 'pull' ? 0.012 * Math.sin(time * 47) : 0;
    this.rope.position.set(FIELD.x + this.along, this.height + hum, FIELD.z);
    this.marker.position.set(FIELD.x + this.along, ROPE_Y + this.height + hum, FIELD.z);
    this.marker.scale.setScalar(1 + this.plan!.lanes * 0.05);
    this.marker.rotation.x = 0.12 * Math.sin(time * 3.1) + 0.1 * Math.sin((time / BEAT) * Math.PI * 2);
  }

  private fly(time: number) {
    const { front, deep, mud } = this.plan!;
    for (let i = 0; i < FLAGS * 2; i++) {
      const side = (i % 2) as SideId, n = i >> 1;
      const { x, z } = inWorld(out(side) * (front + ((n + 0.5) / FLAGS) * Math.max(8, deep + 2)), -(mud.wide + 1.2));
      this.poles.setMatrixAt(i, PLACE.makeTranslation(x, -0.05, z));
      this.cloths.setMatrixAt(i, PLACE.makeRotationY(0.35 * Math.sin(time * 2.3 + i * 1.9) + 0.15 * Math.sin(time * 5.7 + i)).setPosition(x, -0.05, z));
    }
    this.poles.instanceMatrix.needsUpdate = this.cloths.instanceMatrix.needsUpdate = true;
  }

  /** Mud where people go in or are pulled through it, and dust under the heels of the others. */
  private spray(dt: number, time: number, { part }: GameStatus, people: readonly Person[]) {
    const { half, wide } = this.plan!.mud, going: Person[] = [], digging: Person[] = [];
    for (const p of people) {
      if (!p.inEvent || !p.visible) continue;
      const a = Math.abs(p.x - FIELD.x), inMud = a < half - 0.2 && Math.abs(p.z - FIELD.z) < wide;
      const falls = p.pose === 'slide' || p.pose === 'tumble';
      if (inMud && falls && p.speed > 0.8) going.push(p);
      if (inMud && falls && !this.inside.has(p.id)) {
        this.inside.add(p.id);
        this.splash(p, time, people.length > 300 ? 7 : 16, 1);
      } else if (!inMud && this.inside.size) this.inside.delete(p.id);
      if (!inMud && (p.pose.startsWith('skid') || (falls && part === 'drag') || p.pose.startsWith('heave'))) digging.push(p);
    }
    this.owed = Math.min(60, this.owed + dt * Math.min(MOST, going.length * EACH));
    for (; going.length && this.owed >= 1; this.owed--) this.splash(going[Math.floor(Math.random() * going.length)], time, 1, 0.75);
    this.dusty = Math.min(20, this.dusty + dt * Math.min(90, digging.length * (part === 'drag' ? 3 : 0.7)));
    for (; digging.length && this.dusty >= 1; this.dusty--) {
      const p = digging[Math.floor(Math.random() * digging.length)], way = p.yaw > 0 ? 1 : -1;
      this.puffs.add({ x: p.x + way * 0.3, y: 0.1, z: p.z }, { x: way * (0.4 + Math.random()), y: 0.5 + Math.random() * 0.6, z: Math.random() - 0.5 }, DUST[Math.floor(Math.random() * 2)], 0.4, time, 0.7 + Math.random() * 0.5, 0.5 + Math.random() * 0.4);
    }
  }

  private splash(p: Person, time: number, count: number, size: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, wide = Math.random() * 2.6 * size, on = p.speed * 0.5;
      const go = { x: Math.sin(a) * wide + Math.sin(p.yaw) * on, y: (2.2 + Math.random() * 4) * size, z: Math.cos(a) * wide + Math.cos(p.yaw) * on };
      const at = { x: p.x + Math.sin(a) * 0.4, y: 0.15, z: p.z + Math.cos(a) * 0.4 };
      if (i % 2) this.puffs.add(at, go, SPLASH[i % SPLASH.length], 0.9, time + Math.random() * 0.1, 0.7 + Math.random() * 0.6, 0.3 + Math.random() * 0.5 * size, 9.8);
      else this.clods.throw(at, go, 0.05 + Math.random() * 0.1 * size);
    }
  }
}

/** Lumps of mud that fly up and come down again. */
class Clods {
  readonly object = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.4, flatShading: true }), CLODS);
  private all = Array.from({ length: CLODS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, turn: 0 }));
  private next = 0;
  private flying = 0;

  constructor() {
    this.object.frustumCulled = false;
    for (let i = 0; i < CLODS; i++) { this.object.setColorAt(i, SPLASH[i % SPLASH.length]); this.object.setMatrixAt(i, PLACE.makeScale(0, 0, 0)); }
  }

  throw(at: Vec3, go: Vec3, size: number) {
    Object.assign(this.all[this.next], { ...at, vx: go.x, vy: go.y, vz: go.z, size, turn: Math.random() * 6 });
    this.next = (this.next + 1) % CLODS;
    this.flying = 2;
  }

  update(dt: number) {
    if ((this.flying -= dt) < -0.5) return;
    this.all.forEach((c, i) => {
      if (!c.size) return;
      c.vy -= 9.8 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.turn += dt * 7;
      if (c.y < -0.1) c.size = 0;
      this.object.setMatrixAt(i, PLACE.makeRotationX(c.turn).scale(SIZE.setScalar(c.size)).setPosition(c.x, c.y, c.z));
    });
    this.object.instanceMatrix.needsUpdate = true;
  }
}

const SIZE = new THREE.Vector3();
const PLACE = new THREE.Matrix4();

/** A round-cornered puddle of mud, one metre from the middle to each edge, with a rim that is pushed up and lumps all over. */
function wallow(): THREE.BufferGeometry {
  const N = 30, positions: number[] = [], colors: number[] = [];
  const luck = (i: number, j: number) => { const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return n - Math.floor(n); };
  const point = (i: number, j: number) => {
    let u = (i / N) * 2 - 1, v = (j / N) * 2 - 1;
    const rim = Math.max(Math.abs(u), Math.abs(v));
    if (rim < 0.99) { u += (luck(i, j) - 0.5) * 0.045; v += (luck(j, i + 7) - 0.5) * 0.045; }
    // A square that is bent into round corners.
    const x = u * Math.sqrt(1 - (v * v) / 3.4), z = v * Math.sqrt(1 - (u * u) / 3.4), a = Math.atan2(z, x);
    const edge = 1 + rim ** 6 * (0.02 * Math.sin(a * 7 + 1) + 0.012 * Math.sin(a * 13));
    return [x * edge, rim > 0.99 ? -0.08 : rim > 0.9 ? 0.05 + luck(i, j) * 0.05 : luck(i, j) * 0.05, z * edge];
  };
  const triangle = (...corners: number[][]) => {
    const [x, z] = [0, 2].map((k) => (corners[0][k] + corners[1][k] + corners[2][k]) / 3);
    // Lighter where it dries at the rim, darker where the water stands.
    const wet = Math.sin(x * 5.3 + z * 2.1) + Math.sin(z * 6.7 - x * 3.2 + 1), color = MUD[Math.max(Math.abs(x), Math.abs(z)) > 0.9 ? 1 : wet > 0.6 ? 2 : 0];
    const shade = 0.94 + 0.12 * luck(Math.round(x * 97), Math.round(z * 89));
    for (const c of corners) { positions.push(...c); colors.push(color.r * shade, color.g * shade, color.b * shade); }
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const [a, b, c, d] = [point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j)];
    triangle(a, b, c);
    triangle(a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** Three strands laid round each other, as a small picture that repeats along the rope. */
function twist(): THREE.DataTexture {
  const S = 32, data = new Uint8Array(S * S * 4), c = new THREE.Color();
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const t = (((x + y) / S) * 2) % 1, groove = Math.abs(t - 0.5) * 2;
    c.lerpColors(HEMP[0], HEMP[1], groove ** 3).convertLinearToSRGB();
    data.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * S + x) * 4);
  }
  const map = new THREE.DataTexture(data, S, S);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** One enormous rope over the mud. At both ends it has frayed into strands, one for each line of people. */
function strands({ lanes, across, front, deep, frays }: Lineup): THREE.BufferGeometry {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], index: number[] = [];
  const tube = (points: THREE.Vector3[], radius: number, pieces: number) => {
    const line = new THREE.CatmullRomCurve3(points, false, 'centripetal'), round = 7;
    const g = new THREE.TubeGeometry(line, pieces, radius, round, false), from = positions.length / 3;
    positions.push(...g.getAttribute('position').array);
    normals.push(...g.getAttribute('normal').array);
    const uv = g.getAttribute('uv'), turns = Math.round(line.getLength() / (radius * 5));
    for (let i = 0; i < uv.count; i++) uvs.push(uv.getX(i) * turns, uv.getY(i));
    for (const i of g.index!.array) index.push(from + i);
    g.dispose();
  };
  const V = (x: number, z: number, y = ROPE_Y) => new THREE.Vector3(x, y, z);
  const thick = lanes === 1 ? 0.075 : 0.1 + lanes * 0.011, thin = lanes === 1 ? 0.075 : 0.05, end = front + deep + 0.9;
  tube([V(-frays - 0.4, 0), V(0, 0), V(frays + 0.4, 0)], thick, Math.ceil((frays * 2) / 0.22));
  for (const side of [-1, 1]) for (let lane = 0; lane < lanes; lane++) {
    const z = across(lane), a = lanes === 1 ? 0 : (lane / (lanes - 1) - 0.5) * thick * 1.4;
    tube([V(side * frays, a), V(side * (frays + (front - frays) * 0.35), z * 0.42), V(side * (front - 0.9), z), V(side * (front - 0.4), z), V(side * (front + 0.4), z), V(side * (front + deep * 0.5), z), V(side * end, z), V(side * (end + 0.7), z + 0.15, 0.15)], thin, Math.ceil((end - frays) / 0.2));
  }
  // A knot where it comes apart.
  if (lanes > 1) for (const side of [-1, 1]) tube([V(side * (frays - 0.25), 0), V(side * (frays + 0.25), 0)], thick * 1.5, 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

/** The mark in the middle of the rope: a red and white band, with two tails that hang down over the mud. */
function ribbon(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, string][] = [[new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10).rotateZ(Math.PI / 2), '#f7f3ea'], [new THREE.CylinderGeometry(0.215, 0.215, 0.18, 10).rotateZ(Math.PI / 2), '#e0322b']];
  for (const [x, turn] of [[-0.09, 0.16], [0.09, -0.16]]) parts.push([new THREE.PlaneGeometry(0.2, 0.75).translate(0, -0.42, 0).rotateZ(turn).translate(x, 0, 0.12), '#e0322b']);
  const positions: number[] = [], normals: number[] = [], colors: number[] = [];
  for (const [g, hex] of parts) {
    const flat = g.toNonIndexed(), c = C(hex);
    positions.push(...flat.getAttribute('position').array);
    normals.push(...flat.getAttribute('normal').array);
    for (let i = 0; i < flat.getAttribute('position').count; i++) colors.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}
