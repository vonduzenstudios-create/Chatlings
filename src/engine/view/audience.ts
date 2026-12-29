import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HAIR_COLORS, SKIN_COLORS } from '../../models/people/looks';
import { makeRng, pick } from '../sim/rng';
import type { Seat } from '../sim/seats';

/**
 * Thousands of spectators in the stands of the event venues. They are scenery, not people of the town: simple figures that
 * sit, jump and throw their arms up on the graphics card, so a full house costs next to nothing.
 */

const SHIRTS = ['#d9483b', '#e8a33d', '#f1d15c', '#5fa35a', '#2f8f93', '#3f77c4', '#7a5bb0', '#d977a0', '#f3ead6', '#56606b'];
/** So many stands can have a mood of their own. */
const MOODS = 48;
/** People this close together are drawn together, or not at all. Metres. */
const PART = 24;
/** Nearer than the first they have hands and faces, and past the second they are little more than spots of colour. */
const NEAR = 55, FAR = 130;
/** The share of a full house that is there when nothing is on, and the seconds that an empty stand takes to fill up. */
const STRAY = 0.03, FILLS_IN = 25;

/** For each stand: how excited it is, and how many of its people are there. */
const shared = { clocks: { value: new Float32Array(MOODS) }, moods: { value: new Float32Array(MOODS) }, there: { value: new Float32Array(MOODS) } };

const enum Part { skin, shirt, hair, legs, dark }

/** One spectator, 1.75 m tall, facing +z. `limb` is -1 or 1 for a left or right arm. */
function figure(detail: 0 | 1 | 2): THREE.BufferGeometry {
  const near = detail === 0;
  const pieces: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, part: Part, limb = 0) => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.deleteAttribute('uv');
    const n = flat.getAttribute('position').count, facts = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) facts.set([part, limb], i * 2);
    flat.setAttribute('part', new THREE.BufferAttribute(facts, 2));
    pieces.push(flat);
  };
  if (detail === 2) {
    add(new THREE.CylinderGeometry(0.17, 0.27, 1.1, 4, 1, true).translate(0, 0.56, 0), Part.shirt);
    add(new THREE.OctahedronGeometry(0.36).translate(0, 1.36, 0), Part.skin);
    add(new THREE.ConeGeometry(0.4, 0.3, 4, 1, true).translate(0, 1.62, 0), Part.hair);
    for (const k of [-1, 1]) add(new THREE.PlaneGeometry(0.13, 0.5).translate(k * 0.27, 0.8, 0), Part.shirt, k);
    return mergeGeometries(pieces)!;
  }
  const around = near ? 8 : 5;
  add(new THREE.CylinderGeometry(0.17, 0.15, 0.55, around, 1, true).translate(0, 0.28, 0), Part.legs);
  add(new THREE.CylinderGeometry(0.17, 0.25, 0.58, around, 1, !near).translate(0, 0.82, 0), Part.shirt);
  add(new THREE.SphereGeometry(0.31, near ? 10 : 6, near ? 7 : 4).translate(0, 1.38, 0), Part.skin);
  add(new THREE.SphereGeometry(0.345, near ? 10 : 6, near ? 5 : 2, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.35).translate(0, 1.42, -0.03), Part.hair);
  for (const k of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.05, 0.075, 0.5, near ? 6 : 3, 1, true).rotateX(Math.PI).translate(k * 0.27, 0.8, 0), Part.shirt, k);
    if (!near) continue;
    add(new THREE.SphereGeometry(0.07, 6, 4).translate(k * 0.27, 0.53, 0), Part.skin, k);
    add(new THREE.SphereGeometry(0.04, 5, 4).scale(1, 1.5, 0.5).translate(k * 0.11, 1.38, 0.3), Part.dark);
  }
  return mergeGeometries(pieces)!;
}

function material(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float clocks[${MOODS}], moods[${MOODS}], there[${MOODS}];
        attribute vec2 part;
        /** A number of their own from 0 to 1, how far along the stand they sit, and which stand. */
        attribute vec3 facts;
        attribute vec3 skin, shirt, hair;
        varying vec3 paint;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `#include <beginnormal_vertex>
        paint = part.x < .5 ? skin * 1.15 : part.x < 1.5 ? mix(shirt, vec3(.6), .1) * 1.25 : part.x < 2.5 ? hair * 1.2 : part.x < 3.5 ? vec3(.1, .12, .18) : vec3(.02);
        float mood = moods[int(facts.z + .5)], time = clocks[int(facts.z + .5)], own = facts.x;
        // Some are hard to please. Now and then a wave goes round, once they are warm.
        float wave = smoothstep(.93, 1., sin(facts.y * 6.2832 * 2. - time * 1.5)) * smoothstep(.25, .5, mood);
        float joy = max(wave, smoothstep(own - .12, own + .12, mood * 1.12 - .06) * step(.001, mood));
        float beat = time * (5.2 + own * 2.6) + own * 40.;
        float up = joy * (2.5 + .45 * sin(beat * 1.3)) + (1. - joy) * (.12 + .1 * sin(time * .7 + own * 30.));
        // One arm only for a few of them.
        if (part.y > 0. && fract(own * 7.) < .3 && wave < .5) up *= .35;
        float s = sin(-up), c = cos(-up);
        mat3 swing = part.y == 0. ? mat3(1.) : mat3(1., 0., 0., 0., c, s, 0., -s, c);
        float look = (sin(time * .31 + own * 50.) + sin(time * .17 + own * 90.)) * .22 * (1. - joy);
        mat3 turn = mat3(cos(look), 0., -sin(look), 0., 1., 0., sin(look), 0., cos(look));
        objectNormal = turn * swing * objectNormal;`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 joint = vec3(0., 1.03, 0.);
        vec3 transformed = turn * (part.y == 0. ? position : swing * (position - joint) + joint);
        // Out past their large heads, once they are up.
        if (part.y != 0.) transformed += turn * vec3(part.y * .5, .12, .06) * smoothstep(1.1, 1.65, transformed.y);
        transformed.x += transformed.y * sin(beat * .5) * .05 * joy;
        transformed.y += joy * .3 * abs(sin(beat * .5));
        // Whoever isn't there has no size at all.
        transformed *= step(fract(own * 41.), there[int(facts.z + .5)] - .001);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 paint;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= paint;');
  };
  return m;
}

/** The same shape without a copy of it, so that it can have people of its own. */
function alike(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
  return g;
}

export interface StandOptions {
  /** The share of seats that is taken, from 0 to 1. */
  full?: number;
  /** Shirts, for a stand that supports somebody. Most of them wear these. */
  colors?: readonly string[];
  seed?: number;
}

export class Audience {
  readonly object = new THREE.Group();
  private shapes = [figure(0), figure(1), figure(2)];
  private skin = material();
  private parts: { at: THREE.Vector3; r: number; meshes: THREE.InstancedMesh[] }[] = [];
  private wanted: number[] = [];
  private coming: number[] = [];
  private frozen: boolean[] = [];
  private view = new THREE.Vector3();

  /** Fills a stand. Do this once, when the view is made. Returns its number, for `cheer`. */
  add(seats: readonly Seat[], { full = 0.8, colors, seed = 1 }: StandOptions = {}): number {
    const stand = this.wanted.push(0.1) - 1;
    this.coming.push(STRAY);
    shared.there.value[stand] = STRAY;
    if (stand >= MOODS) throw new Error('Too many stands for one audience. Give neighbours the same one, or raise MOODS.');
    const r = makeRng(seed * 7919 + stand);
    const parts = new Map<string, { seat: Seat; along: number }[]>();
    seats.forEach((seat) => {
      if (r() > full) return;
      const key = `${Math.floor(seat.x / PART)}/${Math.floor(seat.z / PART)}`;
      (parts.get(key) ?? parts.set(key, []).get(key)!).push({ seat, along: seat.along ?? 0 });
    });
    const color = new THREE.Color(), place = new THREE.Object3D();
    for (const people of parts.values()) {
      const n = people.length;
      const data = { facts: new Float32Array(n * 3), skin: new Float32Array(n * 3), shirt: new Float32Array(n * 3), hair: new Float32Array(n * 3) };
      const meshes = this.shapes.map((shape) => new THREE.InstancedMesh(alike(shape), this.skin, n)), [near] = meshes;
      people.forEach(({ seat, along }, i) => {
        place.position.set(seat.x + (r() - 0.5) * 0.12, seat.y, seat.z + (r() - 0.5) * 0.12);
        place.rotation.y = seat.yaw + (r() - 0.5) * 0.3;
        place.scale.setScalar(0.9 + r() * 0.18);
        place.updateMatrix();
        near.setMatrixAt(i, place.matrix);
        data.facts.set([0.04 + r() * 0.96, along, stand], i * 3);
        color.set(pick(r, SKIN_COLORS)).toArray(data.skin, i * 3);
        color.set(colors && r() < 0.8 ? pick(r, colors) : pick(r, SHIRTS)).toArray(data.shirt, i * 3);
        color.set(pick(r, HAIR_COLORS)).toArray(data.hair, i * 3);
      });
      near.computeBoundingSphere();
      for (const mesh of meshes) {
        mesh.instanceMatrix = near.instanceMatrix;
        mesh.boundingSphere = near.boundingSphere;
        mesh.receiveShadow = true;
        for (const [name, list] of Object.entries(data)) mesh.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(list, 3));
        this.object.add(mesh);
      }
      this.parts.push({ at: near.boundingSphere!.center, r: near.boundingSphere!.radius, meshes });
    }
    return stand;
  }

  /** How excited a stand is: 0 sits and looks, 1 goes wild. It gets there within a second or so. */
  cheer(stand: number, mood: number) { this.wanted[stand] = Math.min(1, Math.max(0, mood)); }

  /**
   * How much of the house is there, from 0 to 1. People come and go one by one, so say it as soon as an event takes entries.
   * Until somebody says so, a stand has only a few strays in it.
   */
  fill(stand: number, share: number) { this.coming[stand] = Math.min(1, Math.max(STRAY, share)); }

  /** Stops a stand dead in the middle of whatever it is doing, for as long as this is true. */
  freeze(stand: number, still: boolean) { this.frozen[stand] = still; }

  update(dt: number) {
    const { value } = shared.moods;
    // Quick to jump up, slow to settle.
    this.wanted.forEach((to, i) => {
      if (this.frozen[i]) return;
      shared.clocks.value[i] = (shared.clocks.value[i] + dt) % 3600;
      value[i] += (to - value[i]) * (1 - Math.exp(-dt / (to > value[i] ? 0.35 : 1.6)));
    });
    const { value: there } = shared.there;
    this.coming.forEach((to, i) => { there[i] += Math.max(-dt / FILLS_IN, Math.min(dt / FILLS_IN, to - there[i])); });
  }

  /** Before each camera's picture. */
  prepare(camera: THREE.Camera) {
    this.view.setFromMatrixPosition(camera.matrixWorld);
    for (const { at, r, meshes } of this.parts) {
      const d = at.distanceTo(this.view) - r, detail = d < NEAR ? 0 : d < FAR ? 1 : 2;
      meshes.forEach((mesh, i) => { mesh.visible = i === detail; });
    }
  }
}
