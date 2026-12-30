import * as THREE from 'three';
import { TITAN_EYES } from '../../models/world/titans';
import { PIT, PIT_TURN, pitToWorld, ropeOver } from '../sim/titansPit';
import { ribbon } from './games/pull';

/**
 * The Titans' Pit, where nothing is held any more since the tug of war went to So Long Canyon: the mud between the two of them, the mark on
 * their own rope that sways in the wind, and their eyes, which glow a little after dark.
 */

const C = (hex: string) => new THREE.Color(hex);
const MUD = [C('#5a3a20'), C('#6b4526'), C('#4a2e18')];
/** Light in their eyes: next to none by day, embers at night. */
const EMBERS = [0.06, 0.4];

export class Titans {
  readonly object = new THREE.Group();
  private sign = new THREE.Mesh(ribbon(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
  private eyes = ([0, 1] as const).map((side) => new Eyes(side));

  constructor() {
    const field = new THREE.Group(), mud = new THREE.Mesh(wallow(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true }));
    field.position.set(PIT.x, 0, PIT.z);
    field.rotation.y = PIT_TURN;
    mud.scale.set(4.4, 1, 5.6);
    mud.receiveShadow = true;
    this.sign.scale.setScalar(6.6);
    this.sign.position.y = ropeOver(0);
    field.add(mud, this.sign);
    this.object.add(field, ...this.eyes.map((e) => e.object));
  }

  update(time: number, night: number) {
    this.sign.rotation.x = 0.07 * Math.sin(time * 1.3);
    for (const eye of this.eyes) eye.update(time, EMBERS[0] + (EMBERS[1] - EMBERS[0]) * night);
  }
}

/** The two eyes of a titan, with a glow round them. */
class Eyes {
  readonly object = new THREE.Group();
  private light: THREE.MeshBasicMaterial;
  private glow: THREE.SpriteMaterial;
  private color: THREE.Color;

  constructor(side: 0 | 1) {
    this.color = C(side ? '#8ec2ff' : '#ffb45e');
    this.light = new THREE.MeshBasicMaterial({ fog: false });
    this.glow = new THREE.SpriteMaterial({ map: halo(), color: C(side ? '#1f6bff' : '#ff7a1a'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    const { x, z } = pitToWorld((side ? 1 : -1) * PIT.titan, 0);
    this.object.position.set(x, 0, z);
    this.object.rotation.y = side ? Math.PI : 0;
    for (const [ex, ey, ez] of TITAN_EYES) {
      const eye = new THREE.Mesh(EYE, this.light), glow = new THREE.Sprite(this.glow);
      eye.position.set(ex, ey, ez);
      glow.position.set(ex, ey, ez + 0.9);
      glow.scale.setScalar(7);
      this.object.add(eye, glow);
    }
  }

  update(time: number, strength: number) {
    const s = strength * (1 + 0.08 * Math.sin(time * 5.3));
    this.light.color.set('#20292b').lerp(this.color, Math.min(1, s * 1.8));
    this.glow.opacity = Math.min(1, Math.max(0, s - 0.1) * 0.95);
  }
}
const EYE = new THREE.SphereGeometry(1, 12, 8).scale(0.72, 0.4, 0.3);

/** A soft round spot of light. */
function halo(): THREE.DataTexture {
  const S = 64, data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = Math.max(0, 1 - Math.hypot(x - S / 2 + 0.5, y - S / 2 + 0.5) / (S / 2));
    data.set([255, 255, 255, 255 * k ** 2.6], (y * S + x) * 4);
  }
  const map = new THREE.DataTexture(data, S, S);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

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
