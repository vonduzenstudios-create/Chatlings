import * as THREE from 'three';
import type { Person } from '../feed';

/** Small health bars over the heads of everyone who has a health to show. All of them are drawn in one go, for both cameras. */

const MOST = 4000;
const HEIGHT = 2.2;
/** Over people who are close to the ground. */
const LOW_HEIGHT = 1.45;
const LOW = new Set<Person['pose']>(['hide', 'floored', 'down']);
/** Seconds before the part that was just lost starts to go, and how much of the bar goes per second. */
const LINGERS = 0.35;
const DRAINS = 0.9;

interface Bar { health: number; lost: number; since: number; y: number; shows: number; seen: boolean }

export class HealthBars {
  readonly object: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private bars = new Map<number, Bar>();
  private places = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  private facts = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('uv', quad.getAttribute('uv'));
    g.setAttribute('place', this.places);
    g.setAttribute('facts', this.facts);
    g.instanceCount = 0;
    this.object = new THREE.Mesh(g, material());
    this.object.frustumCulled = false;
    this.object.renderOrder = 3;
  }

  update(dt: number, time: number, people: readonly Person[], taller: (id: number) => number) {
    const { bars, places, facts } = this;
    for (const b of bars.values()) b.seen = false;
    let n = 0;
    for (const p of people) {
      if (p.health === null || !p.visible) continue;
      let b = bars.get(p.id);
      if (!b) bars.set(p.id, (b = { health: p.health, lost: p.health, since: 0, y: HEIGHT, shows: 0, seen: true }));
      b.seen = true;
      if (p.health < b.health) b.since = time;
      b.health = p.health;
      if (time - b.since > LINGERS) b.lost = Math.max(b.health, b.lost - DRAINS * dt);
      // Gone soon after its owner is out.
      b.shows = Math.min(1, Math.max(0, b.shows + (p.pose === 'down' ? -dt : dt * 2)));
      b.y += ((LOW.has(p.pose) ? LOW_HEIGHT : HEIGHT) - b.y) * Math.min(1, dt * 6);
      if (n === MOST || b.shows === 0) continue;
      places.setXYZ(n, p.x, p.y + b.y + taller(p.id), p.z);
      facts.setXYZ(n++, b.health, b.lost, b.shows);
    }
    for (const [id, b] of bars) if (!b.seen) bars.delete(id);
    this.object.geometry.instanceCount = n;
    this.object.visible = n > 0;
    if (n) places.needsUpdate = facts.needsUpdate = true;
  }
}

function material() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    // Metres, for someone a few steps away.
    defines: { SIZE: 'vec2(.66, .105)' },
    vertexShader: /* glsl */ `
      attribute vec3 place, facts;
      varying vec2 at; varying vec3 fact;
      void main() {
        vec4 seen = viewMatrix * vec4(place, 1.);
        // Never large in a close-up, and far away they shrink more slowly than people do. Further still they would only be in the way.
        float far = -seen.z * 1.44 / projectionMatrix[1][1] * .5;
        float size = min(1., .45 + far / 14.) * max(1., far / 20.);
        seen.xy += position.xy * SIZE * size;
        seen.z += .3;
        at = uv; fact = vec3(facts.xy, facts.z * smoothstep(85., 55., far));
        gl_Position = projectionMatrix * seen;
        if (fact.z <= 0.) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 at; varying vec3 fact;
      void main() {
        // Metres from the edges, so that the frame is as thick all round.
        vec2 size = SIZE, p = at * size, edge = min(p, size - p);
        float frame = step(min(edge.x, edge.y), .019);
        float x = (p.x - .019) / (size.x - .038);
        vec3 full = fact.x > .6 ? vec3(.36, .82, .34) : fact.x > .3 ? vec3(.98, .74, .16) : vec3(.93, .22, .17);
        full *= .86 + .28 * smoothstep(.35, .75, at.y);
        vec3 color = x < fact.x ? full : x < fact.y ? vec3(1., .95, .86) : vec3(.2, .17, .2);
        gl_FragColor = vec4(mix(color, vec3(.07, .06, .09), frame), fact.z * mix(.95, .8, frame));
      }`,
  });
}
