import * as THREE from 'three';
import type { Person } from '../../feed';
import {
  AT_REST, BALL, ballAt, BOUNCERS, bridgeRoll, clockAt, DECK, fishAngle, FISH, gapAt, inWorld, LANES, laneAt, malletAngle, MALLETS, nearestLane, openFor, SLOPE, TOP, type Clock, type GauntletFacts,
} from '../../games/gauntlet/course';
import { ducklings, seatsIn, SIDES, STANDS, WHEEL, wheelAngle } from '../../games/gauntlet/fortress';
import { BELL } from '../../games/gauntlet/gauntlet';
import type { GameStatus } from '../../games/game';
import type { Celebration } from '../celebration';
import type { Audience } from '../audience';
import type { GameView } from '.';
import { ballShape, barrierShape, bellShape, bouncerShape, bridgeShape, butterShape, courseShape, FLAGS, fishShape, flagShape, gateShape, malletShape, wheelShape } from './gauntletProps';
import { Octopus } from './octopus';
import { Puffs } from './puffs';

/** The obstacle course at Wallop Bay, with the octopus and the full stands of the Sea Fortress round it. All of it is there all the time, and only runs during the event. The castle itself is part of the town plan: sim/places/gauntlet.ts. */

const BALLS = 16;
/** Metres from which the smaller parts can be seen. */
const DETAILS = 380;
/** Seconds that everything takes to come to rest after the event. */
const STOPS_IN = 3;
/** Splashes a second at most, so that a thousand people falling in don't use up all the drops. */
const SPLASHES = 26;
const BUTTER = ['#ffe27a', '#ffd23f'].map((c) => new THREE.Color(c)), POW = ['#ffffff', '#ffd23f'].map((c) => new THREE.Color(c));
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };

export class GauntletView implements GameView {
  readonly object = new THREE.Group();
  private light = { value: 0 };
  private material = paint(this.light);
  private course = new THREE.Group();
  private mallets = this.many(malletShape(), MALLETS.rows.length * LANES);
  private fish = this.many(fishShape(), FISH.floats.length * LANES);
  private bridges = this.many(bridgeShape(), LANES);
  private bouncers = this.many(bouncerShape(), BOUNCERS.at.length * LANES);
  /** How far each of them is pressed down, and how fast that changes. */
  private pressed = Array.from({ length: BOUNCERS.at.length * LANES }, () => ({ by: 0, v: 0, load: 0 }));
  private balls = this.many(ballShape(), BALLS);
  private flags = this.many(flagShape(), FLAGS.length);
  private barriers = this.many(barrierShape(), LANES);
  private gates = this.many(gateShape(), LANES);
  /** How far the gates at the start are up, from 0 to 1. */
  private closed = 0;
  private wheels = this.many(wheelShape(), 2);
  private octopus = new Octopus();
  private stands: number[];
  /** How much there has been to see lately, from 0 to 1. */
  private thrill = 0;
  private leader = new THREE.Vector3();
  private bell = new THREE.Mesh(bellShape(), this.material);
  private butter = { left: { value: 1 }, poured: { value: 0 }, light: this.light };
  private spread: THREE.Mesh;
  private puffs = new Puffs();
  private facts: GauntletFacts | null = null;
  /** Game time that the last event ended, while things are still coming to rest. */
  private endsAt: number | null = null;
  private still = false;
  /** Radians that the big wheels have turned. */
  private turned = 0;
  private budget = 0;
  private poses = new Map<number, string>();
  private hitAt = -Infinity;
  private put = new THREE.Object3D();

  constructor(private celebration: Celebration, private audience: Audience) {
    const solid = new THREE.Mesh(courseShape(), this.material);
    this.spread = new THREE.Mesh(butterShape(), butterMaterial(this.butter));
    this.spread.receiveShadow = true;
    this.bell.position.set(0, TOP + 5.8, BELL.s);
    for (const mesh of [solid, this.bell]) mesh.castShadow = mesh.receiveShadow = true;
    this.course.add(solid, this.bell, this.spread, this.mallets, this.fish, this.bridges, this.bouncers, this.balls, this.flags, this.barriers, this.gates, this.wheels, this.octopus.object);
    const { x, z } = inWorld(0, 0);
    this.course.position.set(x, 0, z);
    // Splashes are in world coordinates.
    this.object.add(this.course, this.puffs.object);
    FLAGS.forEach(({ color }, i) => this.flags.setColorAt(i, new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.08)));
    const ducks = ducklings();
    this.stands = SIDES.map((side) => audience.add([...STANDS.filter((q) => q.side === side).flatMap(seatsIn), ...ducks.filter((q) => (q.x - x) * side > 0)], { full: 0.86, seed: 5 + side }));
    this.machinery(AT_REST, 0, null);
    this.hold(0);
    this.squash(0, []);
  }

  private many(geometry: THREE.BufferGeometry, count: number) {
    const mesh = new THREE.InstancedMesh(geometry, this.material, count);
    mesh.castShadow = mesh.receiveShadow = true;
    // Always counts as all of the course, whatever moves on it.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 47), 72);
    return mesh;
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    this.light.value = night * (game ? 0.5 : 0.16);
    const facts = game && game.stage !== 'gathering' ? (game.facts as GauntletFacts | null) : null;
    this.wave(time);
    this.puffs.update(time, night);
    this.watch(dt, time, game, facts, people, night);
    if (facts?.players !== undefined) {
      this.facts = facts;
      this.endsAt = null;
      this.still = false;
    } else if (this.facts && this.endsAt === null) this.endsAt = time;
    if (this.still || !this.facts) { this.still = true; return; }
    const { facts: f, endsAt } = this, over = endsAt === null ? 0 : clamp((time - endsAt) / STOPS_IN);
    // It runs down slowly rather than stop dead.
    const since = (endsAt === null ? time : endsAt + STOPS_IN * (over - (over * over) / 2)) - f.wakesAt, c = clockAt(since);
    this.machinery({ turn: c.turn, power: c.power * (1 - ease(over)) }, time, over < 1 ? f : null);
    this.butter.left.value = f.butter;
    this.butter.poured.value = clamp((time - f.wakesAt - 0.3) / 3.6) * (1 - over);
    if (over === 1) {
      this.facts = this.endsAt = null;
      this.still = true;
      this.poses.clear();
      return;
    }
    this.happens(dt, time, f, people);
    this.squash(dt, people);
  }

  /** Everybody who only looks on: the people in the stands, and the octopus. */
  private watch(dt: number, time: number, game: GameStatus | null, f: GauntletFacts | null, people: readonly Person[], night: number) {
    const { audience, stands, leader } = this, won = f?.wonAt ?? null, first = f && people[f.front[0]], { x, z } = this.course.position;
    this.thrill = Math.max(0, this.thrill - dt / 3.5);
    if (f) for (const h of f.hits) if (h.at > this.hitAt && time - h.at < 1) this.thrill = Math.min(0.75, this.thrill + 0.12);
    const mood = !game ? 0.05 : !f ? 0.18 : won !== null ? 1 : Math.max(time < f.goAt ? 0.45 : f.lead > 83 ? 0.55 : 0.3, this.thrill, time - f.goAt < 4 && time > f.goAt ? 0.85 : 0);
    for (const stand of stands) {
      audience.fill(stand, game ? 1 : 0);
      audience.cheer(stand, mood);
    }
    const up = !!f && f.players !== undefined && time > f.wakesAt;
    // Before the start it looks at all of them.
    if (first && time > f!.goAt) leader.set(first.x - x, first.y + 1, first.z - z);
    else leader.set(0, 1, -7);
    this.octopus.update(dt, time, night, { at: up ? leader : null, up, joy: won === null ? 0 : clamp((time - won) * 2) * clamp((won + 9 - time) / 3), wheel: this.turned });
    const shut = !!game && (!f || f.goAt === undefined || time < f.goAt), before = this.closed;
    this.closed = clamp(this.closed + (shut ? dt / 1.5 : -dt / 0.35));
    if (this.closed !== before) this.hold(this.closed);
  }

  /** The gates in front of the first lanes. */
  private hold(up: number) { for (let lane = 0; lane < LANES; lane++) this.set(this.gates, lane, laneAt(lane), DECK - 1.75 * (1 - ease(up)), -0.32); }

  /** From the other side of the world only the floats themselves are drawn. */
  prepare(camera: THREE.PerspectiveCamera) {
    const { x, z } = this.course.position, near = Math.hypot(camera.position.x - x, camera.position.z - z - 47) < DETAILS;
    for (const mesh of [this.fish, this.bridges, this.bouncers, this.balls, this.flags, this.barriers, this.gates, this.wheels, this.bell]) mesh.visible = near;
  }

  private set(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, scale = 1) {
    const { put } = this;
    put.position.set(x, y, z);
    put.rotation.set(rx, ry, rz);
    put.scale.setScalar(scale);
    put.updateMatrix();
    mesh.setMatrixAt(i, put.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  private wave(time: number) {
    FLAGS.forEach(({ u, y, s }, i) => this.set(this.flags, i, u, y, s, 0, 0.5 + 0.3 * Math.sin(time * 1.3 + i * 0.7) + 0.08 * Math.sin(time * 6 + i), 0));
  }

  /** `f` is null when nothing is going on. */
  private machinery(c: Clock, time: number, f: GauntletFacts | null) {
    const open = f && openFor(f.players), shut = (lane: number) => !!open && (lane < open.first || lane > open.last);
    for (let lane = 0; lane < LANES; lane++) {
      const x = laneAt(lane), own = shut(lane) ? AT_REST : c;
      MALLETS.rows.forEach((z, row) => this.set(this.mallets, row * LANES + lane, x, MALLETS.pivot, z, 0, 0, malletAngle(row, lane, own)));
      FISH.floats.forEach((z, i) => this.set(this.fish, i * LANES + lane, x, DECK, z, 0, fishAngle(i, lane, own), 0));
      this.set(this.bridges, lane, x, DECK, 0, 0, 0, f && !shut(lane) ? bridgeRoll(lane, time, f.sway[lane] ?? 0, f.flips[lane] ?? null) : 0);
      this.set(this.barriers, lane, x, DECK, 0.35, 0, 0, 0, shut(lane) ? 1 : 0.0001);
    }
    this.turned = wheelAngle(c);
    SIDES.forEach((side, i) => this.set(this.wheels, i, side * WHEEL.u, WHEEL.y, WHEEL.s, 0, (-side * Math.PI) / 2, -this.turned));
    for (let i = 0; i < BALLS; i++) {
      const b = f?.balls[i], at = b && ballAt(b, time);
      if (at) this.set(this.balls, i, at.u, at.y, at.s, -at.rolled, 0, 0.5);
      else this.set(this.balls, i, 0, -20, 0, 0, 0, 0, 0.0001);
    }
    // The bell swings for a while after somebody has rung it.
    const rung = f && f.wonAt !== null ? time - f.wonAt - 0.8 : -1;
    this.bell.rotation.x = rung > 0 ? 0.62 * Math.exp(-rung / 6) * Math.sin(rung * 4.6) : 0;
  }

  /** Whoever stands on a bouncer presses it flat, and it springs back when they leave. */
  private squash(dt: number, people: readonly Person[]) {
    const { pressed, put, bouncers } = this, { x: x0, z: z0 } = inWorld(0, 0), first = BOUNCERS.at[0], apart = BOUNCERS.at[1] - first;
    for (const b of pressed) b.load = 0;
    for (const p of people) {
      const i = Math.round((p.z - z0 - first) / apart);
      if (i < 0 || i >= BOUNCERS.at.length || p.y < BOUNCERS.top - 0.3 || p.y > BOUNCERS.top + 0.25) continue;
      const lane = nearestLane(p.x - x0);
      if (Math.hypot(p.x - x0 - laneAt(lane), p.z - z0 - BOUNCERS.at[i]) < 1) pressed[i * LANES + lane].load = 0.16;
    }
    const step = Math.min(dt, 0.05);
    pressed.forEach((b, i) => {
      b.v += ((b.load - b.by) * 190 - b.v * 5) * step;
      b.by = Math.max(-0.14, Math.min(0.3, b.by + b.v * step));
      const wide = 1 + b.by * 0.45;
      put.position.set(laneAt(i % LANES), BOUNCERS.top - BOUNCERS.round, BOUNCERS.at[Math.floor(i / LANES)]);
      put.rotation.set(0, 0, 0);
      put.scale.set(wide, 1 - b.by * 0.7, wide);
      put.updateMatrix();
      bouncers.setMatrixAt(i, put.matrix);
    });
    bouncers.instanceMatrix.needsUpdate = true;
  }

  /** Splashes, blows, butter and foam, from what people are doing. */
  private happens(dt: number, time: number, f: GauntletFacts, people: readonly Person[]) {
    this.budget = Math.min(8, this.budget + dt * SPLASHES);
    const { x: x0, z: z0 } = inWorld(0, 0);
    for (const h of f.hits) {
      if (h.at <= this.hitAt || time - h.at > 1) continue;
      const p = people[h.id];
      if (p) this.celebration.burst({ x: p.x, y: p.y + 0.9, z: p.z }, time, POW[1], 0.2, POW[0]);
    }
    if (f.hits.length) this.hitAt = Math.max(this.hitAt, f.hits[0].at);
    for (const p of people) {
      if (Math.abs(p.x - x0) > 30 || p.z < z0 - 20) continue;
      const was = this.poses.get(p.id);
      if (p.pose !== was) {
        this.poses.set(p.id, p.pose);
        if (p.pose === 'swim' && was !== undefined && this.budget >= 1) {
          this.budget--;
          this.puffs.splash(p.x, p.z, time, 1.05, 16);
        }
      }
      if (p.pose === 'swim' && Math.random() < dt * 1.1) this.puffs.foam(p.x, p.z, time, 0.5, 1);
      else if (p.pose === 'slide' && Math.random() < dt * 9) {
        this.puffs.add({ x: p.x, y: p.y + 0.15, z: p.z }, { x: (Math.random() - 0.5) * 2.4, y: 1.6 + Math.random() * 1.6, z: -1 }, BUTTER[Math.random() < 0.5 ? 0 : 1], 0.95, time, 0.75, 0.24, 9);
      }
    }
    // The beach balls go in with a splash of their own.
    for (const b of f.balls) {
      const at = ballAt(b, time), before = ballAt(b, time - dt);
      if (at?.wet && before && !before.wet) this.puffs.splash(x0 + gapAt(b.gap), z0 + at.s, time, BALL.round * 1.5, 26);
    }
  }
}

/** One material for all of it, so that it is ready from the start. The colours come from the shapes. After dark it is lit up. */
function paint(light: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.02 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.lit = light;
    sh.fragmentShader = `uniform float lit;\n${sh.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * lit;');
  };
  return m;
}

/** Thick and shiny while it is fresh, and in streaks once many people have come down it. It runs down from the top when it is poured. */
function butterMaterial(state: { left: { value: number }; poured: { value: number }; light: { value: number } }) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffd84a', roughness: 0.16, metalness: 0 });
  const long = (SLOPE.to - SLOPE.from).toFixed(1);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { left: state.left, poured: state.poured, lit: state.light });
    sh.vertexShader = `varying vec2 vOn;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOn = uv;');
    sh.fragmentShader = /* glsl */ `
      uniform float left, poured, lit; varying vec2 vOn;
      float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y); }
      ${sh.fragmentShader}`.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float streaks = soft(vec2(vOn.x * 1.5, vOn.y * .22)) * .62 + soft(vOn * vec2(3.1, .9) + 7.) * .38;
        float edge = ${long} * (1.1 - poured * 1.25) + soft(vec2(vOn.x * .7, 3.)) * 3. - 1.;
        if (vOn.y < edge || streaks > left * 1.05 + .02) discard;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .93, .55), smoothstep(.3, .75, soft(vOn * vec2(1.1, .5))) * .6);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (lit + .05);');
  };
  return m;
}
