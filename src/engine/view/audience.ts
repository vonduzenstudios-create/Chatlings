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
/** Nearer than this they have arms with hands, and faces. */
const NEAR = 55;

const shared = { time: { value: 0 }, moods: { value: new Float32Array(MOODS) } };

const enum Part { skin, shirt, hair, legs, dark }

/** One spectator, 1.75 m tall, facing +z. `limb` is -1 or 1 for a left or right arm. */
function figure(near: boolean): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, part: Part, limb = 0) => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.deleteAttribute('uv');
    const n = flat.getAttribute('position').count, facts = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) facts.set([part, limb], i * 2);
    flat.setAttribute('part', new THREE.BufferAttribute(facts, 2));
    pieces.push(flat);
  };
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
        uniform float time, moods[${MOODS}];
        attribute vec2 part;
        /** A number of their own from 0 to 1, how far along the stand they sit, and which stand. */
        attribute vec3 facts;
        attribute vec3 skin, shirt, hair;
        varying vec3 paint;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `#include <beginnormal_vertex>
        paint = part.x < .5 ? skin * 1.15 : part.x < 1.5 ? mix(shirt, vec3(.6), .1) * 1.25 : part.x < 2.5 ? hair * 1.2 : part.x < 3.5 ? vec3(.1, .12, .18) : vec3(.02);
        float mood = moods[int(facts.z + .5)], own = facts.x;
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
        transformed.y += joy * .3 * abs(sin(beat * .5));`);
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
  private near = figure(true);
  private far = figure(false);
  private skin = material();
  private parts: { at: THREE.Vector3; r: number; near: THREE.InstancedMesh; far: THREE.InstancedMesh }[] = [];
  private wanted: number[] = [];
  private view = new THREE.Vector3();

  /** Fills a stand. Do this once, when the view is made. Returns its number, for `cheer`. */
  add(seats: readonly Seat[], { full = 0.8, colors, seed = 1 }: StandOptions = {}): number {
    const stand = this.wanted.push(0.1) - 1;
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
      const near = new THREE.InstancedMesh(alike(this.near), this.skin, n), far = new THREE.InstancedMesh(alike(this.far), this.skin, n);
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
      far.instanceMatrix = near.instanceMatrix;
      for (const [name, list] of Object.entries(data)) {
        const attribute = new THREE.InstancedBufferAttribute(list, 3);
        near.geometry.setAttribute(name, attribute);
        far.geometry.setAttribute(name, attribute);
      }
      near.computeBoundingSphere();
      far.boundingSphere = near.boundingSphere!.clone();
      for (const mesh of [near, far]) mesh.receiveShadow = true;
      this.parts.push({ at: near.boundingSphere!.center, r: near.boundingSphere!.radius, near, far });
      this.object.add(near, far);
    }
    return stand;
  }

  /** How excited a stand is: 0 sits and looks, 1 goes wild. It gets there within a second or so. */
  cheer(stand: number, mood: number) { this.wanted[stand] = Math.min(1, Math.max(0, mood)); }

  update(dt: number, time: number) {
    shared.time.value = time % 3600;
    const { value } = shared.moods;
    // Quick to jump up, slow to settle.
    this.wanted.forEach((to, i) => { value[i] += (to - value[i]) * (1 - Math.exp(-dt / (to > value[i] ? 0.35 : 1.6))); });
  }

  /** Before each camera's picture. */
  prepare(camera: THREE.Camera) {
    this.view.setFromMatrixPosition(camera.matrixWorld);
    for (const p of this.parts) {
      p.near.visible = p.at.distanceTo(this.view) - p.r < NEAR;
      p.far.visible = !p.near.visible;
    }
  }
}
