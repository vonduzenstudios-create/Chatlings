import * as THREE from 'three';
import type { Field, Models, PlaceOptions, Vec3 } from '../../shared';
import { airshipAt, MAST, ropeOf, type Berth, type Leg } from '../arena/airship';
import { ISLAND } from '../arena/island';
import { ringAt } from '../arena/bouts';
import { circleAt, type Circle } from '../arena/storm';
import { GROUNDS, venueOf, type Grounds } from '../arena/venues';
import type { BattleStatus, Person } from '../feed';
import type { Audience } from './audience';
import type { Celebration } from './celebration';
import { Crates } from './crates';
import { HealthBars } from './healthBars';
import { Missiles } from './missiles';
import { groundHeight } from './terrain';

/** The arena on screen: the colosseum and its audience, the weapons on the floor, the airship and whatever carries people, and the storm. */

const MODEL = { pile: 'weapon_pile', rack: 'weapon_rack', armoury: 'armoury', crate: null } as const;
const MOST_BEAMS = 260;
/** Light adds up, so with more beams than this each one gets dimmer. */
const BRIGHT_BEAMS = 24;
const BEAM_HEIGHT = 120;
const MOST_ROPES = 1500, MOST_RINGS = 1024;
/** Seconds that a rope takes to come down. */
const ROPE_TAKES = 0.35;
const DIRECTION = new THREE.Vector3(), UPWARDS = new THREE.Vector3(0, 1, 0), AT = new THREE.Vector3(), SIZE = new THREE.Vector3(), TURN = new THREE.Quaternion(), PLACE = new THREE.Matrix4();
const STORM_HEIGHT = 34, STORM_SIDES = 192;

interface Beam { x: number; y: number; z: number; strength: number; phase: number; on: boolean }

export class ArenaView {
  readonly object = new THREE.Group();
  private supplies = new Map<number, { handle: number; at: PlaceOptions }>();
  private crates: Crates;
  private beams = new Map<number, Beam>();
  private beamFacts = new THREE.InstancedBufferAttribute(new Float32Array(MOST_BEAMS * 2), 2);
  private beamPlaces = new THREE.InstancedBufferAttribute(new Float32Array(MOST_BEAMS * 3), 3);
  private beamMesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private storm: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private missiles: Missiles;
  private health = new HealthBars();
  private airship: number;
  /** What people hang on: a parachute or a bunch of balloons each, and all the ropes. */
  private carriers = new Map<number, { handle: number; pose: string; on: boolean }>();
  private ropes: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshLambertMaterial>;
  private rings: THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshLambertMaterial>;
  private drawn = '';
  private hung = new Map<number, number>();
  private down = new Set<number>();
  private stormShows = 0;
  private feet = new Float32Array(STORM_SIDES + 1);
  /** Where the battle is that goes on, or where the last one was. */
  private ground: Grounds = ISLAND;

  /** How the stand in each quarter of the ring feels. */
  private mood = [0, 0, 0, 0];
  private lastKnock = -1;

  private field: Field;

  constructor(models: Models, private celebration: Celebration, private audience: Audience) {
    const field = (this.field = models.field);
    this.crates = new Crates(models, celebration);
    for (const g of GROUNDS) for (const p of g.placements) field.add(p.model, p);
    field.add('mooring_mast', { ...MAST, y: ISLAND.heightAt(MAST.x, MAST.z) - 0.2, yaw: 0 });
    this.airship = field.add('airship', { x: 0, y: -80, z: 0, yaw: 0 });
    this.ropes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 5, 1, true).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xd8c08a }), MOST_ROPES);
    this.ropes.frustumCulled = false;
    this.ropes.count = 0;
    this.object.add(this.ropes);
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.945, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial(), MOST_RINGS);
    this.rings.frustumCulled = false;
    this.rings.count = 0;
    this.object.add(this.rings);
    this.missiles = new Missiles(celebration);

    const g = new THREE.InstancedBufferGeometry();
    const shape = new THREE.CylinderGeometry(0.7, 1.15, BEAM_HEIGHT, 14, 1, true).translate(0, BEAM_HEIGHT / 2, 0);
    g.index = shape.index;
    for (const name of ['position', 'normal', 'uv']) g.setAttribute(name, shape.getAttribute(name));
    g.setAttribute('place', this.beamPlaces);
    g.setAttribute('facts', this.beamFacts);
    g.instanceCount = 0;
    this.beamMesh = new THREE.Mesh(g, beamMaterial());

    this.storm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, STORM_HEIGHT, STORM_SIDES, 1, true), stormMaterial());
    this.storm.visible = false;
    for (const m of [this.beamMesh, this.storm]) {
      m.frustumCulled = false;
      this.object.add(m);
    }
    this.object.add(this.crates.object, this.missiles.object, this.health.object);
    this.storm.renderOrder = 1;
    this.beamMesh.renderOrder = 2;
  }

  update(dt: number, time: number, battle: BattleStatus | null, people: readonly Person[], others: readonly Person[], airship: Leg, eye: { x: number; z: number }, taller: (id: number) => number) {
    if (battle) this.ground = venueOf(battle.venue).grounds;
    const ship = airshipAt(airship, time);
    // A gentle rise and fall, and a slow roll of its nose.
    this.field.move(this.airship, { ...ship, y: ship.y + Math.sin(time * 0.7) * 0.25, yaw: ship.yaw + Math.sin(time * 0.31) * 0.02 });
    this.carry(dt, time, people, ship);
    this.missiles.update(time, people);
    // Also for street games and fights at sea, against people who don't live here.
    this.health.update(dt, time, others.some((p) => p.visible) ? [...people, ...others] : people, taller);
    this.layOut(battle?.supplies ?? []);
    this.crates.update(dt, time, battle?.supplies ?? [], (x, z) => this.ground.heightAt(x, z), eye);
    this.shine(dt, time, people, battle?.star ?? null);
    this.draw(time, battle);
    this.cheer(dt, time, battle, people);
    this.knock(time, people);

    const { storm } = this;
    const s = battle?.storm;
    this.stormShows = Math.min(1, Math.max(0, this.stormShows + (s && battle?.phase !== 'won' ? dt : -dt) / 1.5));
    storm.visible = this.stormShows > 0;
    if (s) {
      const c = circleAt(s, time);
      storm.position.set(c.x, 0, c.z);
      this.drape(c);
      storm.scale.set(Math.max(0.1, c.r), 1, Math.max(0.1, c.r));
      storm.material.uniforms.radius.value = c.r;
      storm.material.uniforms.closing.value = time > s.closesAt ? 1 : 0;
    }
    storm.material.uniforms.time.value = time;
    storm.material.uniforms.strength.value = this.stormShows;
  }

  /** The foot of the storm follows the ground, up and down the mountain. */
  private drape({ x, z, r }: Circle) {
    const at = this.storm.geometry.getAttribute('position') as THREE.BufferAttribute, side = STORM_SIDES + 1, feet = this.feet;
    for (let k = 0; k < side; k++) feet[k] = Math.max(0, this.ground.heightAt(x + at.getX(k) * r, z + at.getZ(k) * r));
    for (let k = 0; k < side; k++) {
      // As deep as the lower one of its neighbours, so that there is never a gap below it.
      const foot = Math.min(feet[k], feet[k ? k - 1 : side - 2], feet[k < side - 1 ? k + 1 : 1]) - 3;
      at.setY(k, foot + STORM_HEIGHT);
      at.setY(k + side, foot);
    }
    at.needsUpdate = true;
  }

  /** The house goes quiet for the storm, and jumps up when somebody goes down in front of it. */
  private cheer(dt: number, time: number, any: BattleStatus | null, people: readonly Person[]) {
    const { audience, mood } = this;
    // They only come for what goes on in here.
    const battle = this.ground === ISLAND ? any : null;
    const calm = !battle || battle.phase === 'entries' ? 0.12 : battle.phase === 'won' ? 1 : battle.phase === 'fight' ? 0.3 : 0.75;
    const thrill = (x: number, z: number, much: number) => mood.forEach((_, i) => {
      // The middle of that quarter of the ring.
      const a = (i + 0.5) * (Math.PI / 2), d = Math.hypot(ISLAND.x + Math.sin(a) * 110 - x, ISLAND.z + Math.cos(a) * 110 - z);
      mood[i] = Math.min(1, mood[i] + much * Math.max(0.25, 1.5 - d / 110));
    });
    if (battle?.phase === 'fight' && time !== this.lastKnock) for (const p of people) if (p.pose === 'down' && !this.down.has(p.id) && p.z > 200) thrill(p.x, p.z, battle.left < 6 ? 0.8 : 0.35);
    this.lastKnock = time;
    mood.forEach((was, i) => {
      mood[i] = Math.max(calm, was - dt * 0.16);
      audience.cheer('colosseum', mood[i], i);
    });
  }

  /** The rings of a cup, in chalk. The one for the final is gold. */
  private draw(time: number, battle: BattleStatus | null) {
    const { rings, ground } = this, cup = battle?.cup;
    // The first round is drawn before people land in it.
    const count = cup?.rings ?? (battle && battle.phase === 'drop' && venueOf(battle.venue).duels ? Math.ceil(battle.entered / 2) : 0);
    rings.count = Math.min(MOST_RINGS, count);
    rings.visible = count > 0;
    if (!count) { this.drawn = ''; return; }
    const grown = !cup || cup.part !== 'call' ? 1 : Math.min(1, (time - cup.partAt) / 1.2), key = `${count} ${grown}`;
    if (key === this.drawn) return;
    this.drawn = key;
    rings.material.color.set(cup && cup.rings === 1 ? '#ffc93c' : '#f7efdc');
    for (let i = 0; i < rings.count; i++) {
      const { x, z, r } = ringAt(i, count), size = Math.max(0.01, r * grown);
      rings.setMatrixAt(i, PLACE.compose(AT.set(ground.x + x, ground.heightAt(ground.x + x, ground.z + z) + 0.05, ground.z + z), TURN.identity(), SIZE.set(size, 1, size)));
    }
    rings.instanceMatrix.needsUpdate = true;
  }

  private layOut(supplies: BattleStatus['supplies']) {
    const gone = new Set(this.supplies.keys());
    for (const s of supplies) {
      const model = MODEL[s.kind];
      if (!model) continue;
      gone.delete(s.id);
      const known = this.supplies.get(s.id), y = this.ground.heightAt(s.x, s.z);
      if (!known) {
        const at = { x: s.x, y, z: s.z, yaw: s.yaw, seed: s.id };
        this.supplies.set(s.id, { handle: this.field.add(model, at), at });
      } else if (known.at.y !== y) {
        known.at.y = y;
        this.field.move(known.handle, known.at);
      }
    }
    for (const id of gone) {
      this.field.remove(this.supplies.get(id)!.handle);
      this.supplies.delete(id);
    }
  }

  /** Parachutes, balloons and ropes for everybody who hangs on one. */
  private carry(dt: number, time: number, people: readonly Person[], ship: Berth) {
    const { carriers, ropes, hung } = this;
    for (const c of carriers.values()) c.on = false;
    let n = 0;
    for (const p of people) {
      if (!p.visible || (p.pose !== 'glide' && p.pose !== 'balloon' && p.pose !== 'hoist')) { if (hung.size) hung.delete(p.id); continue; }
      if (p.pose === 'hoist') {
        if (n >= MOST_ROPES) continue;
        // It comes down first, and then goes up with them.
        const down = Math.min(1, (hung.get(p.id) ?? 0) + dt / ROPE_TAKES), { top, foot } = ropeOf(ship, p, groundHeight(p.x, p.z));
        hung.set(p.id, down);
        this.hold(n++, top, { x: p.x + (top.x - p.x) * (1 - down), y: p.y + 1.95 + (top.y - p.y - 1.95) * (1 - down), z: p.z + (top.z - p.z) * (1 - down) }, foot);
        continue;
      }
      let c = carriers.get(p.id);
      if (c && c.pose !== p.pose) { this.field.remove(c.handle); c = undefined; }
      const at = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, seed: p.id, tilt: Math.sin(time * 1.7 + p.id) * 0.06 };
      if (!c) carriers.set(p.id, { handle: this.field.add(p.pose === 'glide' ? 'parachute' : 'balloons', at), pose: p.pose, on: true });
      else {
        c.on = true;
        this.field.move(c.handle, at);
      }
    }
    for (const [id, c] of carriers) if (!c.on) {
      this.field.remove(c.handle);
      carriers.delete(id);
    }
    ropes.count = n;
    ropes.visible = n > 0;
    if (n) ropes.instanceMatrix.needsUpdate = true;
  }

  private hold(i: number, top: Vec3, end: Vec3, foot: Vec3) {
    // A little further down than their hands, where it dangles.
    const d = DIRECTION.set(top.x - end.x, top.y - end.y, top.z - end.z), long = d.length();
    const spare = Math.min(0.9, Math.max(0, end.y - foot.y - 0.2));
    d.divideScalar(long || 1);
    TURN.setFromUnitVectors(UPWARDS, d);
    this.ropes.setMatrixAt(i, PLACE.compose(AT.set(end.x - d.x * spare, end.y - d.y * spare, end.z - d.z * spare), TURN, SIZE.set(1, long + spare, 1)));
  }

  /** A beam of light around everyone who is being carried by one. */
  private shine(dt: number, time: number, people: readonly Person[], star: number | null) {
    for (const b of this.beams.values()) b.on = false;
    for (const p of people) {
      if (p.pose !== 'float' || !p.visible) continue;
      const b = this.beams.get(p.id);
      if (b && Math.hypot(b.x - p.x, b.z - p.z) < 3) b.on = true;
      else if (b || this.beams.size < MOST_BEAMS - 1 || p.id === star) this.beams.set(p.id, { x: p.x, y: Math.min(p.y, groundHeight(p.x, p.z) + 1.5), z: p.z, strength: 0, phase: p.id * 1.7, on: true });
    }
    const dim = Math.min(1, (BRIGHT_BEAMS / this.beams.size) ** 0.8);
    let n = 0;
    for (const [id, b] of this.beams) {
      b.strength = b.on ? Math.min(1, b.strength + dt * 2.2) : b.strength - dt * 1.4;
      if (b.strength <= 0) { this.beams.delete(id); continue; }
      this.beamPlaces.setXYZ(n, b.x, b.y, b.z);
      this.beamFacts.setXY(n++, b.strength * (id === star ? Math.max(0.6, dim) : dim), b.phase);
    }
    this.beamMesh.geometry.instanceCount = n;
    this.beamMesh.visible = n > 0;
    this.beamPlaces.needsUpdate = this.beamFacts.needsUpdate = true;
    this.beamMesh.material.uniforms.time.value = time;
  }

  /** Sparks as someone goes down. */
  private knock(time: number, people: readonly Person[]) {
    for (const p of people) {
      if (p.pose !== 'down') this.down.delete(p.id);
      else if (!this.down.has(p.id)) {
        this.down.add(p.id);
        this.celebration.burst({ x: p.x, y: p.y + 1.1, z: p.z }, time);
      }
    }
  }
}

function beamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 place; attribute vec2 facts;
      varying vec2 at, fact; varying vec3 n, eye;
      void main() {
        at = uv; fact = facts;
        // From far away a beam is thinner than a pixel, so it widens with distance.
        vec4 base = viewMatrix * vec4(place, 1.);
        vec3 p = position; p.xz *= max(1., -base.z / 110.) * (.6 + .4 * min(1., facts.x * 4.));
        vec4 seen = viewMatrix * vec4(p + place, 1.);
        n = normalize(mat3(viewMatrix) * normal); eye = normalize(-seen.xyz);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; varying vec2 at, fact; varying vec3 n, eye;
      void main() {
        float core = pow(abs(dot(normalize(n), normalize(eye))), 1.5);
        float dust = .82 + .18 * sin(at.y * 190. - time * 9. + fact.y + sin(at.x * 25.) * 2.);
        gl_FragColor = vec4(vec3(1., .88, .55) * core * dust * fact.x * .23 * smoothstep(1., .35, at.y), 1.);
      }`,
  });
}

function stormMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, strength: { value: 0 }, radius: { value: 1 }, closing: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 at;
      void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `
      uniform float time, strength, radius, closing; varying vec2 at;
      void main() {
        float round = at.x * 6.2832, up = at.y * ${STORM_HEIGHT.toFixed(1)};
        // Whole numbers of waves, so that the ends of the sheet meet.
        float swirl = sin(round * 9. + up * .35 - time * 1.4) + .6 * sin(round * 23. - up * .8 + time * 2.1) + .4 * sin(round * 51. + up * 1.7 - time * 3.);
        float veil = .38 + .13 * swirl;
        float foot = smoothstep(6.5, 2.6, up);
        float flash = step(.992, fract(sin(floor(time * 9.) * 12.9 + floor(at.x * 18.) * 78.2) * 43758.5)) * closing;
        vec3 color = mix(vec3(.13, .05, .34), vec3(.46, .24, .85), clamp(foot * .7 + swirl * .16 + flash, 0., 1.));
        // From outside, the near side must not hide the fighting.
        float a = (gl_FrontFacing ? .45 : 1.) * (veil + foot * .35 + flash * .25) * smoothstep(1., .25, at.y) * strength;
        gl_FragColor = vec4(color, clamp(a, 0., .85));
        #include <colorspace_fragment>
      }`,
  });
}
