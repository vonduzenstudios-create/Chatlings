import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createScarecrow, SCARECROW_EYES } from '../../../models';
import type { Vec3 } from '../../../shared';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { COLLAR, headAt, turnAt, type HeadPose, type StatuesFacts, type Visit } from '../../games/statues/gaze';
import { CROW_FLIES } from '../../games/statues/statues';
import { GIANT, pewSeats, POST } from '../../sim/crowField';
import type { Audience } from '../audience';
import { CathedralLight, CROW_SIZE, Flock } from './cathedral';
import { Bits } from './cheese';
import type { GameView } from './index';

/** The scarecrow, which stands in its cathedral all year, its crows, the people in the pews, and the straw that flies about. */

const C = (hex: string) => new THREE.Color(hex);
const STRAW = [C('#e8c65c'), C('#c9a03f'), C('#f3dc8b')], TURF = [C('#cfa851'), C('#9a7048')];
/** Pieces of its neck, for when it stretches. */
const RINGS = 26;
/** How long its eyes stay on somebody it has caught. */
const GLARES = 0.75;
/** How high up the top of somebody's head is. */
const STANDS = 1.55, SNEAKS = 1.4;
/** Where the crows sit when they have nothing to do: along the arms, and one on the hat. */
const PERCHES: [x: number, y: number][] = ([[-4.2, 8.05], [3.1, 8.2], [4.6, 8.12], [-2.5, 8.1]] as const).map(([x, y]) => [x * GIANT, y * GIANT]);

export class StatuesView implements GameView {
  readonly object = new THREE.Group();
  private parts = createScarecrow();
  private head = new THREE.Group();
  private neck = new THREE.InstancedMesh(new THREE.TorusGeometry(0.46, 0.2, 8, 16), new THREE.MeshStandardMaterial({ roughness: 0.95 }), RINGS);
  private eyes = SCARECROW_EYES.map(([x, y, r]) => {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(r * 0.74, 24), new THREE.MeshBasicMaterial({ color: '#ffcf5a', transparent: true }));
    mesh.position.set(x + Math.sin(x * 0.55) * 0.17, y + 0.05 * y, 1.27 + 0.16);
    mesh.rotation.set(-y * 0.3, x * 0.55, 0, 'YXZ');
    return mesh;
  });
  private beams = SCARECROW_EYES.map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.12, 1, 1, 20, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), beamMaterial()));
  private crows = PERCHES.map((_, i) => new Crow(i));
  private light = new CathedralLight();
  private flock = new Flock();
  private stands: number[];
  private bits = new Bits(new THREE.BoxGeometry(0.2, 0.2, 3.2));
  private poses = new Map<number, Person['pose']>();
  private aim = new THREE.Vector3();

  constructor(private audience: Audience) {
    this.stands = ([-1, 1] as const).map((side) => audience.add(pewSeats(side), { full: 0.86, seed: 40 + side }));
    const { body, head, hat } = this.parts;
    body.scale.setScalar(GIANT);
    this.head.scale.setScalar(GIANT);
    // Its back to the field.
    body.position.set(POST.x, 0, POST.z);
    body.rotation.y = Math.PI;
    hat.position.set(0, HAT_Y, -0.1);
    hat.rotation.x = -0.12;
    this.head.add(head, hat, ...this.eyes);
    const tint = [C('#d2ab6c'), C('#b98f55')];
    for (let i = 0; i < RINGS; i++) this.neck.setColorAt(i, tint[i % 2]);
    this.neck.frustumCulled = false;
    this.neck.castShadow = true;
    for (const b of this.beams) b.frustumCulled = false;
    this.object.add(this.light.object, this.flock.object, body, this.head, this.neck, this.bits.mesh, ...this.beams, ...this.crows.map((c) => c.object));
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    const facts = (game?.facts ?? null) as StatuesFacts | null;
    const at = (id: number): Person | undefined => people[id];
    const pose = headAt(facts, time, at);
    this.pose(pose);
    this.shine(pose, facts, time, people, night);
    this.light.update(dt, time, pose.eyes, night);
    this.flock.update(time, facts?.wonAt != null && time > facts.wonAt + 1.2 ? facts.wonAt + 1.2 : facts?.stopsAt ?? null);
    this.watch(game, facts, time);
    this.crows.forEach((crow, i) => crow.update(dt, time, perch(i), i === 0 ? facts?.crow ?? null : null, at));
    this.bits.update(dt);
    if (!game) { this.poses.clear(); return; }
    // Straw flies wherever somebody takes off or lands.
    for (const p of people) {
      if (!p.inEvent) continue;
      const before = this.poses.get(p.id);
      if (before === p.pose) continue;
      this.poses.set(p.id, p.pose);
      if (p.pose === 'tumble') this.bits.throw(p.x, p.y + 0.3, p.z, 9, 5, STRAW);
      else if (before === 'tumble') this.bits.throw(p.x, p.y + 0.2, p.z, 8, 3, TURF);
    }
  }

  /** The people in the pews play along: they don't move either while it looks. */
  private watch(game: GameStatus | null, facts: StatuesFacts | null, time: number) {
    const { audience, stands } = this, won = game?.stage === 'won';
    const looks = !!facts && !won && turnAt(facts.turns, time) > 0.45;
    // The closer they get, the harder it is to sit still.
    const mood = !game ? 0.05 : won ? 1 : !facts ? 0.2 : game.part === 'dash' ? 0.95 : 0.25 + 0.4 * Math.max(0, 1 - facts.toGo / 45);
    for (const stand of stands) {
      audience.fill(stand, game ? 1 : 0);
      audience.cheer(stand, mood);
      audience.freeze(stand, looks);
    }
  }

  private pose(h: HeadPose) {
    const { head, neck, parts: { hat } } = this;
    head.position.set(h.x, h.y, h.z);
    head.rotation.set(h.pitch, h.yaw, h.roll, 'YXZ');
    hat.position.y = HAT_Y + h.hat * 0.95;
    hat.rotation.set(-0.12 - h.hat * 0.35, 0, h.hat * 0.25);
    // From the collar up, over, and into the back of the head.
    const from = NECK[0].set(POST.x, COLLAR - 0.1, POST.z), to = NECK[2].set(h.x - Math.sin(h.yaw) * 0.55 * GIANT * h.out, h.y + (0.45 * h.out - 1.25) * GIANT, h.z - Math.cos(h.yaw) * 1.1 * GIANT * h.out);
    const over = NECK[1].set(h.x * 0.35 + POST.x * 0.65, Math.max(h.y - 0.6 * GIANT, COLLAR + 0.3) + 4.2 * h.out, POST.z + (h.z - POST.z) * 0.38);
    for (let i = 0; i < RINGS; i++) {
      const k = i / (RINGS - 1), a = (1 - k) ** 2, b = 2 * k * (1 - k), c = k * k;
      P.set(a * from.x + b * over.x + c * to.x, a * from.y + b * over.y + c * to.y, a * from.z + b * over.z + c * to.z);
      D.set(2 * (1 - k) * (over.x - from.x) + 2 * k * (to.x - over.x), 2 * (1 - k) * (over.y - from.y) + 2 * k * (to.y - over.y), 2 * (1 - k) * (over.z - from.z) + 2 * k * (to.z - over.z));
      const step = D.length() / (RINGS - 1);
      Q.setFromUnitVectors(Z, D.normalize());
      neck.setMatrixAt(i, M.compose(P, Q, S.set(GIANT, GIANT, Math.max(GIANT, step * 2.9))));
    }
    neck.instanceMatrix.needsUpdate = true;
  }

  /** Its eyes light up when it looks, and go to whoever it has just caught. */
  private shine(h: HeadPose, facts: StatuesFacts | null, time: number, people: readonly Person[], night: number) {
    const lit = h.eyes, caught = facts?.caught, victim = caught && time - caught.at < GLARES && lit > 0.5 && h.out < 0.1 ? people[caught.id] : null;
    this.head.updateMatrixWorld();
    const wanted = victim ? V.set(victim.x, victim.y + 1, victim.z) : V.set(h.x + Math.sin(h.yaw) * 38, 0, h.z + Math.cos(h.yaw) * 38);
    this.aim.lerp(wanted, victim || this.aim.lengthSq() === 0 ? 1 : 0.12);
    this.eyes.forEach((eye, i) => {
      eye.visible = lit > 0.02;
      eye.material.opacity = lit;
      eye.material.color.set(victim ? '#ff6a3d' : '#ffd367');
      const beam = this.beams[i];
      beam.visible = lit > 0.02 && h.out < 0.5;
      if (!beam.visible) return;
      eye.getWorldPosition(beam.position);
      const far = beam.position.distanceTo(this.aim), wide = victim ? 1.5 : 6.5;
      beam.lookAt(this.aim);
      beam.scale.set(wide, wide, far);
      const { uniforms } = beam.material;
      uniforms.strength.value = lit * (1 - h.out * 2) * (victim ? 0.26 : 0.1) * (1 + 1.6 * night);
      uniforms.color.value.set(victim ? '#ffc46a' : '#ffe6a0');
    });
  }
}

const HAT_Y = 1.02;
const NECK = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [P, D, V, S] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const Z = new THREE.Vector3(0, 0, 1), Q = new THREE.Quaternion(), M = new THREE.Matrix4();

const perch = (i: number): Vec3 => ({ x: POST.x + PERCHES[i][0], y: PERCHES[i][1], z: POST.z });
const ease = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

/** One crow. It looks about on its perch, and the first of them visits people. */
class Crow {
  readonly object = new THREE.Group();
  private wings: THREE.Mesh[];
  private folded: THREE.Mesh;
  private neck = new THREE.Group();

  constructor(private i: number) {
    const body = new THREE.Mesh(CROW.body, CROW.black);
    this.neck.add(new THREE.Mesh(CROW.head, CROW.black), new THREE.Mesh(CROW.beak, CROW.horn), new THREE.Mesh(CROW.eyes, CROW.white));
    this.neck.position.set(0, 0.42, 0.2);
    this.wings = [1, -1].map((side) => {
      const w = new THREE.Mesh(CROW.wing, CROW.black);
      w.scale.x = side;
      w.position.set(side * 0.13, 0.33, 0);
      return w;
    });
    this.folded = new THREE.Mesh(CROW.folded, CROW.black);
    this.object.add(body, this.neck, this.folded, ...this.wings);
    this.object.scale.setScalar(CROW_SIZE);
    this.object.traverse((o) => { o.castShadow = true; });
  }

  update(_dt: number, time: number, home: Vec3, visit: Visit | null, at: (id: number) => Person | undefined) {
    const { object, i } = this, who = visit && at(visit.id);
    let { x, y, z } = home, yaw = Math.sin(time * 0.13 + i * 2) * 1.2 + (i % 2 ? 0 : Math.PI), fly = 0;
    if (visit && who) {
      const there = ease((time - visit.from + CROW_FLIES) / CROW_FLIES) * (1 - ease((time - visit.until) / CROW_FLIES));
      if (there > 0) {
        const top = who.y + (who.pose === 'sneak' ? SNEAKS : STANDS), out = time > visit.until;
        x += (who.x - x) * there;
        z += (who.z - z) * there;
        y += (top - y) * there + Math.sin(there * Math.PI) * 1.6;
        fly = there < 1 ? 1 : 0;
        // It turns to look down at whoever it is sitting on.
        yaw = there < 1 ? Math.atan2((who.x - home.x) * (out ? -1 : 1), (who.z - home.z) * (out ? -1 : 1)) : Math.PI + Math.sin(time * 1.1) * 0.7;
      }
    }
    object.position.set(x, y + (fly ? 0 : Math.max(0, Math.sin(time * 2.1 + i * 3) - 0.96) * 1.2), z);
    object.rotation.set(fly * 0.25, yaw, 0, 'YXZ');
    const beat = Math.sin(time * 21);
    this.folded.visible = !fly;
    this.wings.forEach((w, k) => {
      w.visible = !!fly;
      w.rotation.z = (k ? -1 : 1) * (0.15 + beat * 0.85);
    });
    // Small quick looks, and now and then a peck.
    const step = Math.floor(time * 1.3 + i * 0.37), peck = !fly && step % 5 === 0 ? Math.max(0, Math.sin(time * 9)) : 0;
    this.neck.rotation.set(peck * 0.9, fly ? 0 : Math.sin(step * 2.4) * 0.9, 0);
  }
}

const CROW = (() => {
  const plain = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const body = new THREE.SphereGeometry(0.2, 12, 9).scale(0.85, 0.9, 1.5).rotateX(-0.35).translate(0, 0.28, 0), tail = new THREE.BoxGeometry(0.2, 0.04, 0.36).rotateX(0.25).translate(0, 0.17, -0.38);
  const legs = [-0.07, 0.07].map((x) => new THREE.CylinderGeometry(0.014, 0.014, 0.16, 5).translate(x, 0.08, 0.03));
  return {
    black: plain('#262a3a'), horn: plain('#e0a23c'), white: new THREE.MeshBasicMaterial({ color: '#fff7df' }),
    body: mergeGeometries([body, tail, ...legs].map((g) => g.toNonIndexed()))!,
    head: new THREE.SphereGeometry(0.15, 12, 9).translate(0, 0.08, 0.04),
    beak: new THREE.ConeGeometry(0.055, 0.24, 7).rotateX(Math.PI / 2).translate(0, 0.06, 0.26),
    eyes: mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.028, 7, 6).translate(s * 0.1, 0.12, 0.13)))!,
    folded: mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(1, 10, 8).scale(0.06, 0.135, 0.3).rotateX(-0.42).rotateY(s * 0.12).translate(s * 0.15, 0.3, -0.07)))!,
    wing: new THREE.BoxGeometry(0.62, 0.035, 0.34).translate(0.31, 0, -0.04),
  };
})();

function beamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { strength: { value: 0 }, color: { value: new THREE.Color('#ffe6a0') } },
    vertexShader: `varying vec2 at; varying vec3 n, eye; void main() {
      at = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); eye = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float strength; uniform vec3 color; varying vec2 at; varying vec3 n, eye; void main() {
      float core = pow(abs(dot(normalize(n), normalize(eye))), 1.4);
      gl_FragColor = vec4(color * core * strength * mix(.25, 1., at.y), 1.); }`,
  });
}
