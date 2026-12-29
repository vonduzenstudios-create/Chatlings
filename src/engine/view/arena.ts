import * as THREE from 'three';
import type { Field, PlaceOptions } from '../../shared';
import { CRATE_FALLS_FOR } from '../arena/battle';
import { FIRST_ISLAND, islandOf, type Island } from '../arena/island';
import { circleAt } from '../arena/storm';
import type { BattleStatus, Person } from '../feed';
import type { Celebration } from './celebration';
import { HealthBars } from './healthBars';
import { Missiles } from './missiles';
import { groundHeight, type Terrain } from './terrain';

/** The arena on screen: the island's scenery, the weapons on it, the beams that carry people, and the storm. */

const MODEL = { pile: 'weapon_pile', rack: 'weapon_rack', crate: 'supply_crate' } as const;
const MOST_BEAMS = 260;
/** Light adds up, so with more beams than this each one gets dimmer. */
const BRIGHT_BEAMS = 24;
const BEAM_HEIGHT = 120;
const CRATE_FROM = 42;
const STORM_HEIGHT = 34;

interface Beam { x: number; y: number; z: number; strength: number; phase: number; on: boolean }

export class ArenaView {
  readonly object = new THREE.Group();
  private supplies = new Map<number, { handle: number; at: PlaceOptions; landsAt: number }>();
  private beams = new Map<number, Beam>();
  private beamFacts = new THREE.InstancedBufferAttribute(new Float32Array(MOST_BEAMS * 2), 2);
  private beamPlaces = new THREE.InstancedBufferAttribute(new Float32Array(MOST_BEAMS * 3), 3);
  private beamMesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private storm: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private missiles: Missiles;
  private health = new HealthBars();
  private scenery: number[] = [];
  island: Island = islandOf(FIRST_ISLAND);
  private down = new Set<number>();
  private stormShows = 0;

  constructor(private field: Field, private celebration: Celebration, private terrain: Terrain) {
    this.settle(this.island);
    this.missiles = new Missiles(celebration);

    const g = new THREE.InstancedBufferGeometry();
    const shape = new THREE.CylinderGeometry(0.7, 1.15, BEAM_HEIGHT, 14, 1, true).translate(0, BEAM_HEIGHT / 2, 0);
    g.index = shape.index;
    for (const name of ['position', 'normal', 'uv']) g.setAttribute(name, shape.getAttribute(name));
    g.setAttribute('place', this.beamPlaces);
    g.setAttribute('facts', this.beamFacts);
    g.instanceCount = 0;
    this.beamMesh = new THREE.Mesh(g, beamMaterial());

    this.storm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, STORM_HEIGHT, 128, 1, true).translate(0, STORM_HEIGHT / 2 - 3, 0), stormMaterial());
    this.storm.visible = false;
    for (const m of [this.beamMesh, this.storm]) {
      m.frustumCulled = false;
      this.object.add(m);
    }
    this.object.add(this.missiles.object, this.health.object);
    this.storm.renderOrder = 1;
    this.beamMesh.renderOrder = 2;
  }

  /** Clears away the old island and builds another. */
  private settle(island: Island) {
    this.island = island;
    for (const handle of this.scenery) this.field.remove(handle);
    this.scenery = island.placements.map((p) => this.field.add(p.model, p));
    this.terrain.settle(island);
  }

  update(dt: number, time: number, battle: BattleStatus | null, people: readonly Person[], others: readonly Person[] = []) {
    // This happens as the beams come down over the town, when nobody can see the island.
    if (battle && (battle.island.r !== this.island.r || battle.island.seed !== this.island.seed)) this.settle(islandOf(battle.island));
    this.missiles.update(time, people);
    // Also for street games and fights at sea, against people who don't live here.
    this.health.update(dt, time, others.some((p) => p.visible) ? [...people, ...others] : people);
    this.layOut(time, battle?.supplies ?? []);
    this.shine(dt, time, people, battle?.star ?? null);
    this.knock(time, people);

    const { storm } = this;
    const s = battle?.storm;
    this.stormShows = Math.min(1, Math.max(0, this.stormShows + (s && battle?.phase !== 'won' ? dt : -dt) / 1.5));
    storm.visible = this.stormShows > 0;
    if (s) {
      const c = circleAt(s, time);
      storm.position.set(c.x, this.island.heightAt(this.island.x, this.island.z), c.z);
      storm.scale.set(Math.max(0.1, c.r), 1, Math.max(0.1, c.r));
      storm.material.uniforms.radius.value = c.r;
      storm.material.uniforms.closing.value = time > s.closesAt ? 1 : 0;
    }
    storm.material.uniforms.time.value = time;
    storm.material.uniforms.strength.value = this.stormShows;
  }

  private layOut(time: number, supplies: BattleStatus['supplies']) {
    const gone = new Set(this.supplies.keys());
    for (const s of supplies) {
      gone.delete(s.id);
      const known = this.supplies.get(s.id);
      const y = this.island.heightAt(s.x, s.z), u = (time - (s.landsAt - CRATE_FALLS_FOR)) / CRATE_FALLS_FOR;
      if (!known) {
        const at = { x: s.x, y: s.landsAt > time ? y + CRATE_FROM * (1 - u) : y, z: s.z, yaw: s.yaw, seed: s.id };
        this.supplies.set(s.id, { handle: this.field.add(MODEL[s.kind], at), at, landsAt: s.landsAt });
      } else if (known.at.y !== y) {
        known.at.y = u >= 1 ? y : y + CRATE_FROM * (1 - u);
        // Swings a little under its parachute.
        known.at.yaw = s.yaw + (u < 1 ? Math.sin(time * 1.3) * 0.25 : 0);
        this.field.move(known.handle, known.at);
      }
    }
    for (const id of gone) {
      this.field.remove(this.supplies.get(id)!.handle);
      this.supplies.delete(id);
    }
  }

  /** A beam of light around everyone who is being carried. */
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
