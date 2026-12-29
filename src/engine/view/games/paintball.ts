import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { baseOf, blocksNear, PARK, TEAMS } from '../../games/paintball/field';
import type { PaintballFacts } from '../../games/paintball/paintball';
import type { GameView } from './index';
import { Puffs } from './puffs';

/** The paint: balls in the air, splats on the ground and on everything people hide behind, the bases, and the line round the field. */

const COLORS = TEAMS.map((t) => new THREE.Color(t.color));
/** Balls in the air at once, and splats that stay until the end. Then the oldest go first. */
const BALLS = 400, SPLATS = 1400;
const UP = new THREE.Vector3(0, 1, 0), FRONT = new THREE.Vector3(0, 0, 1);

interface Ball { from: THREE.Vector3; to: THREE.Vector3; at: number; lands: number; team: number; hits: boolean }

export class PaintballView implements GameView {
  readonly object = new THREE.Group();
  private balls: THREE.InstancedMesh;
  private splats: THREE.InstancedMesh;
  private puffs = new Puffs();
  private line: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private bases: THREE.Group[];
  private flying: Ball[] = [];
  /** When each person last fired, and the paint that they had on, as far as we know. */
  private fired = new Map<number, number>();
  private worn = new Map<number, string>();
  /** Splats that are still spreading. */
  private fresh: { i: number; at: number; place: THREE.Vector3; turn: THREE.Quaternion; size: number }[] = [];
  private next = 0;
  private shown = false;
  private matrix = new THREE.Matrix4();
  private turn = new THREE.Quaternion();
  private size = new THREE.Vector3();
  private way = new THREE.Vector3();

  constructor() {
    const many = (g: THREE.BufferGeometry, m: THREE.Material, room: number) => {
      const mesh = new THREE.InstancedMesh(g, m, room);
      mesh.setColorAt(0, COLORS[0]);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.object.add(mesh);
      return mesh;
    };
    // They give off a little light of their own, so that a round at night can be followed too.
    this.balls = many(new THREE.IcosahedronGeometry(0.085, 1), new THREE.MeshBasicMaterial(), BALLS);
    this.splats = many(blot(), new THREE.MeshStandardMaterial({ roughness: 0.38, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), SPLATS);
    this.splats.receiveShadow = true;
    this.line = new THREE.Mesh(new THREE.RingGeometry(0.994, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#fbf7ea', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    this.line.position.set(PARK.x, 0.012, PARK.z);
    this.bases = COLORS.map((color) => base(color));
    this.object.add(this.line, this.puffs.object, ...this.bases);
    this.object.visible = false;
  }

  update(_dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    if (!!game !== this.shown) this.setUp(!!game);
    if (!game) return;
    const facts = game.facts as PaintballFacts | null;
    this.line.visible = !!facts;
    if (facts) this.line.scale.setScalar(facts.r + 0.6);
    this.bases.forEach((b, i) => {
      b.visible = !!facts && i < facts.coloured;
      if (!b.visible) return;
      const { x, z, angle } = baseOf(i, facts!.teams.length, facts!.r);
      b.position.set(x, 0, z);
      b.rotation.y = angle + Math.PI;
      const flag = b.children[1];
      flag.rotation.y = Math.sin(time * 1.7 + i) * 0.25;
      // It comes down when the last one of the team is out.
      flag.position.y += ((facts!.teams[i] ? 3.6 : 0.9) - flag.position.y) * 0.04;
    });
    for (const p of people) {
      if (!p.paint) continue;
      this.dress(p, time);
      if (p.shot?.missile === 'paint' && this.fired.get(p.id) !== p.shot.at && time >= p.shot.at) this.launch(p, time);
    }
    this.fly(time);
    this.spread(time);
    this.puffs.update(time, night * 0.6);
  }

  /** Someone gets a shirt in a cloud of paint, or somebody else's paint all over it. */
  private dress({ id, paint, x, y, z, visible }: Person, time: number) {
    const key = `${paint!.team}/${paint!.by}`, before = this.worn.get(id);
    if (before === key) return;
    this.worn.set(id, key);
    if (!visible) return;
    if (before === undefined) this.burst({ x, y: y + 0.9, z }, COLORS[paint!.team], time, 5, 1.3, 1);
    else if (paint!.by !== null) {
      const color = COLORS[paint!.by];
      this.burst({ x, y: y + 1, z }, color, time, 22, 3.4, 9.8);
      this.burst({ x, y: y + 1, z }, color, time, 5, 1, 0.5);
      for (let i = 0; i < 4; i++) { const a = Math.random() * 6.3, d = 0.4 + Math.random() * 0.8; this.stain(new THREE.Vector3(x + Math.sin(a) * d, 0, z + Math.cos(a) * d), UP, color, time + 0.25, 0.12 + Math.random() * 0.2); }
    }
  }

  private launch({ id, shot, x, y, z, yaw, paint }: Person, time: number) {
    this.fired.set(id, shot!.at);
    if (time > shot!.lands + 0.3 || this.flying.length >= BALLS) return;
    const from = new THREE.Vector3(x + Math.sin(yaw) * 0.85 - Math.cos(yaw) * 0.1, y + 1.12, z + Math.cos(yaw) * 0.85 + Math.sin(yaw) * 0.1);
    this.flying.push({ from, to: new THREE.Vector3(shot!.x, shot!.y, shot!.z), at: shot!.at, lands: shot!.lands, team: paint!.team, hits: shot!.hits !== null });
  }

  private fly(time: number) {
    let n = 0;
    this.flying = this.flying.filter((b) => {
      const u = (time - b.at) / (b.lands - b.at);
      if (u >= 1) {
        if (!b.hits) this.miss(b, time);
        return false;
      }
      const { from, to } = b, far = from.distanceTo(to), rise = far * 0.035;
      this.way.subVectors(to, from);
      this.way.y += rise * 4 * (1 - 2 * u);
      this.turn.setFromUnitVectors(FRONT, this.way.normalize());
      const at = this.way.lerpVectors(from, to, u);
      at.y += rise * 4 * u * (1 - u);
      // Drawn out along the way, like anything that is faster than a camera.
      this.matrix.compose(at, this.turn, this.size.set(1, 1, 4.5));
      this.balls.setMatrixAt(n, this.matrix);
      this.balls.setColorAt(n++, COLORS[b.team]);
      return true;
    });
    this.balls.count = n;
    if (!n) return;
    this.balls.instanceMatrix.needsUpdate = true;
    this.balls.instanceColor!.needsUpdate = true;
  }

  /** It hit the ground, or something that stands on it. */
  private miss({ from, to, team }: Ball, time: number) {
    const color = COLORS[team];
    this.burst(to, color, time, 7, 1.8, 9.8);
    if (to.y < 0.05) return this.stain(to, UP, color, time, 0.24 + Math.random() * 0.22);
    // Flat against whatever is there, facing out from the middle of it.
    const block = blocksNear(to.x, to.z).reduce<{ x: number; z: number; r: number } | null>((a, b) => (!a || Math.hypot(b.x - to.x, b.z - to.z) - b.r < Math.hypot(a.x - to.x, a.z - to.z) - a.r ? b : a), null);
    const out = block ? new THREE.Vector3(to.x - block.x, 0, to.z - block.z) : new THREE.Vector3(from.x - to.x, 0, from.z - to.z);
    this.stain(to, out.normalize(), color, time, 0.15 + Math.random() * 0.12);
  }

  private stain(at: THREE.Vector3, facing: THREE.Vector3, color: THREE.Color, start: number, size: number) {
    const i = this.next, turn = new THREE.Quaternion().setFromUnitVectors(FRONT, facing).multiply(new THREE.Quaternion().setFromAxisAngle(FRONT, Math.random() * 6.3));
    this.next = (i + 1) % SPLATS;
    // Each a hair higher than the one before, so that they don't flicker where they meet.
    const place = at.clone().addScaledVector(facing, 0.012 + (i % 40) * 0.0004);
    this.splats.count = Math.max(this.splats.count, i + 1);
    this.splats.setColorAt(i, color);
    this.splats.instanceColor!.needsUpdate = true;
    this.fresh = this.fresh.filter((f) => f.i !== i);
    this.fresh.push({ i, at: start, place, turn, size });
  }

  private spread(time: number) {
    if (!this.fresh.length) return;
    this.fresh = this.fresh.filter(({ i, at, place, turn, size }) => {
      const k = Math.min(1, Math.max(0, (time - at) / 0.14)), s = size * (1 - (1 - k) ** 3);
      this.matrix.compose(place, turn, this.size.set(s, s, s));
      this.splats.setMatrixAt(i, this.matrix);
      return k < 1;
    });
    this.splats.instanceMatrix.needsUpdate = true;
  }

  private burst(at: Vec3, color: THREE.Color, time: number, count: number, speed: number, falls: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, out = speed * (0.3 + Math.random() * 0.7);
      this.puffs.add(at, { x: Math.sin(a) * out, y: speed * (0.15 + Math.random() * 0.8), z: Math.cos(a) * out }, color, falls > 4 ? 0.95 : 0.55, time, falls > 4 ? 0.7 : 0.9, falls > 4 ? 0.12 + Math.random() * 0.14 : 0.8, falls);
    }
  }

  private setUp(on: boolean) {
    this.shown = this.object.visible = on;
    // Washed away for the next round.
    this.balls.count = this.splats.count = this.next = 0;
    this.flying = [];
    this.fresh = [];
    this.fired.clear();
    this.worn.clear();
    for (const b of this.bases) { b.visible = false; b.children[1].position.y = 0.9; }
  }
}

/** A splat with a ragged edge and a few drops round it, one metre from the middle to its longest finger, facing +z. */
function blot(): THREE.BufferGeometry {
  const points: number[] = [], n = 26;
  const edge = (i: number) => { const a = (i / n) * Math.PI * 2, r = 0.62 + 0.2 * Math.sin(i * 2.7) + 0.16 * Math.sin(i * 5.1 + 1); return [Math.sin(a) * r, Math.cos(a) * r, 0]; };
  for (let i = 0; i < n; i++) points.push(0, 0, 0.0, ...edge(i + 1), ...edge(i));
  for (const [x, y, r] of [[0.95, 0.35, 0.11], [-0.8, 0.7, 0.14], [0.2, -1.05, 0.1], [-1, -0.35, 0.08], [0.72, -0.78, 0.13]])
    for (let i = 0; i < 6; i++) { const p = (k: number) => [x + Math.sin((k / 6) * 6.2832) * r, y + Math.cos((k / 6) * 6.2832) * r, 0]; points.push(x, y, 0, ...p(i + 1), ...p(i)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  return g;
}

/** Where a team starts: a disc of its colour on the ground, and a flag. */
function base(color: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 4.6, 8).translate(0, 2.3, 0), new THREE.MeshStandardMaterial({ color: '#f3ecdc', roughness: 0.8 }));
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.35, 8, 1).translate(1.08, 0, 0), new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.18 }));
  const at = cloth.geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 3.4) * 0.12);
  cloth.geometry.computeVertexNormals();
  cloth.position.y = 0.9;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.1, 36).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  disc.position.y = 0.014;
  disc.receiveShadow = true;
  pole.castShadow = cloth.castShadow = true;
  g.add(pole, cloth, disc);
  return g;
}
