import * as THREE from 'three';
import { Beast } from '../../../models/beast';
import { BEAST } from '../../../models/catalogue';
import type { Person } from '../../feed';
import { actAt, beastAt, blowOf, FALLEN_HEAD, LIMBS, START_Z, toWorld, type Act, type BeastFacts } from '../../games/beast/moves';
import type { GameStatus } from '../../games/game';
import { SHORE_Z } from '../../sim/world';
import type { GameView } from './index';
import { Puffs } from './puffs';

/** The beast on screen, and everything it throws into the air: spray, dust, and a ring through the ground when it stamps. */

const RING_FOR = 0.9;
/** How long it takes to be lifted into the sky, or to go under. */
const LIFT = 2.6, SINK = 1.4;

export class BeastView implements GameView {
  readonly object = new THREE.Group();
  /** Made when it is first needed: it has a lot of teeth. */
  private beast: Beast | null = null;
  private puffs = new Puffs();
  private ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3d6', transparent: true, depthWrite: false }));
  private beam = new THREE.Mesh(new THREE.CylinderGeometry(11, 15, 130, 40, 1, true).translate(0, 65, 0), beamMaterial());
  private ringAt = -Infinity;
  private playing: Act | null = null;
  private struck: Act | null = null;
  private steps = 0;
  private bubbles = 0;
  private health = 0;
  private poses = new Map<number, Person['pose']>();

  constructor() {
    this.object.add(this.puffs.object, this.ring, this.beam);
    this.ring.visible = this.beam.visible = false;
    this.beam.frustumCulled = false;
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    this.puffs.update(time, night);
    const facts = game?.facts as BeastFacts | null | undefined;
    if (!game || !facts) {
      if (this.beast) this.beast.object.visible = false;
      this.ring.visible = this.beam.visible = false;
      this.playing = this.struck = null;
      if (game) this.brew(dt, time, time - game.partAt);
      return;
    }
    const beast = (this.beast ??= this.make());
    beast.setNight(night);
    this.act(time, facts, beast);
    const at = beastAt(facts.acts, time);
    const leaving = facts.leaves === null ? 0 : time - facts.leaves;
    // Up into the sky, slowly at first. Or down into the sea.
    const y = leaving <= 0 ? 0 : facts.lost ? -18 * Math.min(1, leaving / SINK) ** 1.5 : 62 * (leaving / LIFT) ** 2.2;
    beast.setTransform(at.x, at.y + y, at.z, at.yaw);
    beast.object.visible = facts.lost ? leaving < SINK : leaving < LIFT;
    beast.update(dt);
    this.stir(dt, time, facts, at);
    this.shine(time, facts, at, leaving);
    this.follow(time, people);
    const age = time - this.ringAt;
    this.ring.visible = age < RING_FOR;
    if (this.ring.visible) {
      const u = age / RING_FOR;
      this.ring.scale.setScalar(4 + 13 * (1 - (1 - u) ** 2));
      this.ring.material.opacity = 0.55 * (1 - u) ** 1.5;
    }
  }

  prepare(camera: THREE.PerspectiveCamera) { if (this.beast?.object.visible) this.beast.prepare(camera); }

  private make() {
    const beast = new Beast();
    this.object.add(beast.object);
    return beast;
  }

  /** Before it shows itself, the sea begins to boil. */
  private brew(dt: number, time: number, age: number) {
    const k = Math.min(1, age / 55);
    this.bubbles += dt * (2 + 26 * k * k);
    for (; this.bubbles > 1; this.bubbles--) {
      const a = Math.random() * 7, r = Math.sqrt(Math.random()) * (3 + 6 * k);
      const x = Math.sin(a) * r, z = START_Z + Math.cos(a) * r;
      if (Math.random() < 0.25 * k) this.puffs.splash(x, z, time, 0.5 + k * 0.6, 8);
      else this.puffs.foam(x, z, time, 1 + k, 2);
    }
  }

  private act(time: number, { acts, health }: BeastFacts, beast: Beast) {
    const act = actAt(acts, time);
    const same = this.playing && this.playing.at === act.at && this.playing.clip === act.clip;
    if (!same) {
      beast.play(act.clip, { fade: act.clip === 'rise' ? 0 : act.clip === 'hurt' ? 0.1 : 0.35, speed: act.pace });
      if (act.clip === 'hurt') beast.hit(0.7);
      this.playing = act;
      this.steps = 0;
    }
    // A flicker for every few blows, so that hitting it shows.
    if (health < this.health && Math.random() < 0.12) beast.hit(0.12);
    this.health = health;
  }

  private stir(dt: number, time: number, { acts }: BeastFacts, at: ReturnType<typeof beastAt>) {
    const { puffs } = this;
    const act = actAt(acts, time), age = time - act.at;
    const down = (x: number, z: number, size: number, count: number) => (z > SHORE_Z + 0.5 ? puffs.splash(x, z, time, size, count) : puffs.dust(x, at.y, z, time, size, Math.ceil(count * 0.6)));
    if (act.clip === 'rise' && age < 5.2) {
      this.bubbles += dt * 34;
      for (; this.bubbles > 1; this.bubbles--) {
        const a = Math.random() * 7, r = 4 + Math.random() * 7;
        puffs.splash(at.x + Math.sin(a) * r * 0.8, at.z + Math.cos(a) * r * 1.2, time, 1.2 + Math.random() * 1.6, 12);
      }
    }
    const blow = blowOf(act);
    if (blow && time >= blow.time && this.struck?.at !== act.at) {
      this.struck = act;
      if (time - blow.time < 0.6) {
        const p = toWorld(at, blow.x, blow.z);
        if (act.clip === 'stomp') {
          for (const l of LIMBS.slice(0, 2)) { const f = toWorld(at, l.x, l.z + 2.4); down(f.x, f.z, 4.5, 46); }
          this.ring.position.set(p.x, Math.max(-0.4, at.y + 0.25), p.z);
          this.ringAt = time;
        } else down(p.x, p.z, 3.2, 40);
      }
    }
    // Each fist comes down once in a stride.
    if (act.clip === 'walk') {
      const step = Math.floor((age * act.pace) / (BEAST.clips.walk.seconds / 2));
      if (step !== this.steps) {
        this.steps = step;
        const l = toWorld(at, LIMBS[step % 2 ? 1 : 0].x, LIMBS[0].z + 1.6);
        down(l.x, l.z, 2.2, 20);
      }
    }
    if (act.clip === 'collapse' && age > 3.05 && this.struck?.at !== act.at) {
      this.struck = act;
      if (age < 3.8) for (let i = 0; i < 8; i++) { const p = toWorld(at, (i % 2 ? 1 : -1) * 6, 11 - i * 3.4); down(p.x, p.z, 5, 34); }
      this.ring.position.set(at.x, at.y + 0.3, at.z);
      this.ringAt = time;
    }
    // Water breaks round its arms and legs.
    if (at.z > SHORE_Z - 4) {
      this.bubbles += dt * 7;
      for (; this.bubbles > 1; this.bubbles--) {
        const l = LIMBS[Math.floor(Math.random() * 4)], p = toWorld(at, l.x, l.z);
        if (p.z > SHORE_Z + 0.5) puffs.foam(p.x, p.z, time, 2.6, 3);
      }
    }
  }

  /** The gods take it away. */
  private shine(time: number, { leaves, lost }: BeastFacts, at: ReturnType<typeof beastAt>, leaving: number) {
    this.beam.visible = leaves !== null && !lost && leaving > -1.5 && leaving < LIFT;
    if (!this.beam.visible) return;
    this.beam.position.set(at.x, at.y, at.z - FALLEN_HEAD.z * 0.3);
    const { uniforms } = this.beam.material;
    uniforms.time.value = time;
    uniforms.strength.value = Math.min(1, (leaving + 1.5) / 1) * Math.min(1, (LIFT - leaving) / 0.8);
  }

  /** Whoever comes down in the sea makes a splash, and on the ground a puff of dust. */
  private follow(time: number, people: readonly Person[]) {
    for (const p of people) {
      if (!p.inEvent) continue;
      const before = this.poses.get(p.id);
      if (before === p.pose) continue;
      this.poses.set(p.id, p.pose);
      if (before !== 'panic' || p.pose !== 'floored') continue;
      if (p.z > SHORE_Z + 1) this.puffs.splash(p.x, p.z, time, 1.3, 26);
      else this.puffs.dust(p.x, p.y, p.z, time, 1, 7);
    }
  }
}

function beamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { strength: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying vec2 at; varying vec3 n, eye; void main() {
      at = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); eye = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float strength, time; varying vec2 at; varying vec3 n, eye; void main() {
      float core = pow(abs(dot(normalize(n), normalize(eye))), 1.6);
      float dust = .8 + .2 * sin(at.y * 120. - time * 9. + sin(at.x * 40.) * 2.);
      gl_FragColor = vec4(vec3(1., .88, .6) * core * dust * strength * .34 * smoothstep(1., .25, at.y), 1.); }`,
  });
}
