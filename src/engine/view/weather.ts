import { CROWN } from '../sim/crown';
import * as THREE from 'three';
import type { Drift } from '../../shared';
import type { Climate } from '../scene';

/**
 * Everything that falls or floats through the air: rain, snow, petals, autumn leaves and fireflies.
 * Each kind is one draw call. The graphics card keeps its pieces in a box in front of whichever camera is drawn,
 * so the cost is the same however large the town or the crowd is. Leaves, petals and fireflies only show near the plants
 * they come from.
 */

/** Which way the wind blows. The trees lean the same way. */
const WIND = new THREE.Vector3(1, 0, 0.35).normalize();
const FALL_LEAVES = ['#e0782f', '#e9a53a', '#c23f35'];
const PETALS = ['#f9cfdb', '#f6b7cb', '#fdeef2'];

const AIR = /* glsl */ `
  attribute vec4 seed;
  uniform vec3 box, middle, drift, light;
  uniform float phase, wind;
  varying vec2 at;
  varying vec4 tint;
  vec3 spot() { return mod( seed.xyz * box + drift - middle, box ) - box * .5 + middle; }
  /** Nothing pops up at the sides of the box, or right in front of the lens. */
  float edges( vec3 p ) {
    vec3 d = abs( p - middle ) / box;
    return smoothstep( .5, .42, max( d.x, d.z ) ) * smoothstep( .5, .46, d.y ) * smoothstep( .8, 2.6, distance( p, cameraPosition ) );
  }`;

const RAIN = /* glsl */ `
  ${AIR}
  uniform vec3 speed;
  void main() {
    vec3 p = spot();
    vec3 way = normalize( speed ), side = normalize( cross( way, cameraPosition - p ) );
    at = uv;
    tint = vec4( light, .34 * edges( p ) );
    p += way * position.y * ( .7 + seed.w * .5 ) + side * position.x * ( .011 + distance( p, cameraPosition ) * .0005 );
    gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. );
  }`;

const SNOW = /* glsl */ `
  ${AIR}
  void main() {
    vec3 p = spot();
    float k = seed.w > .5 ? 1. : 2.;
    p.x += sin( phase * k + seed.y * 40. ) * .35;
    p.z += cos( phase * k + seed.x * 40. ) * .3;
    at = uv;
    tint = vec4( light, .92 * edges( p ) );
    vec4 view = viewMatrix * vec4( p, 1. );
    view.xy += position.xy * ( .045 + seed.w * .05 );
    gl_Position = projectionMatrix * view;
  }`;

/** Which of them are there, by how much the land round here gives of this kind. */
const FROM_PLANTS = /* glsl */ `
  uniform sampler2D plants;
  uniform vec3 area, kind;
  float grown( vec3 p ) {
    float share = dot( texture2D( plants, ( p.xz - area.xy ) / area.z ).rgb, kind );
    return clamp( ( share - fract( seed.x * 7. + seed.z * 13. ) * .85 ) * 7., 0., 1. );
  }`;

const LEAVES = /* glsl */ `
  ${AIR}
  ${FROM_PLANTS}
  uniform vec3 colors[ 3 ];
  uniform float size;
  void main() {
    vec3 p = spot();
    float there = grown( p );
    float k = 1. + floor( seed.w * 3. ), a = phase * k + seed.x * 50., b = phase * ( 4. - k ) + seed.z * 50.;
    p.x += sin( a ) * .3;
    vec3 u = vec3( cos( a ), sin( a ) * .5, sin( a ) ), v = vec3( -sin( b ) * .6, cos( b ), sin( b ) * .5 );
    at = uv;
    // The two sides catch the light differently.
    tint = vec4( colors[ int( seed.w * 2.99 ) ] * light * ( .75 + .3 * sin( a + b ) ), edges( p ) * there );
    p += ( u * position.x + v * position.y ) * size * ( .7 + seed.y * .6 );
    gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. );
  }`;

const FIREFLIES = /* glsl */ `
  ${AIR}
  ${FROM_PLANTS}
  void main() {
    vec3 p = spot();
    float there = grown( p );
    p += vec3( sin( phase + seed.y * 40. ), .35 * sin( phase * 2. + seed.x * 40. ), cos( phase + seed.z * 40. ) );
    at = uv;
    tint = vec4( 1.5, 1.35, .45, there * edges( p ) * smoothstep( .1, .9, sin( phase * 3. + seed.w * 40. ) ) );
    vec4 view = viewMatrix * vec4( p, 1. );
    view.xy += position.xy * .16;
    gl_Position = projectionMatrix * view;
  }`;

/** How solid each piece is across its little square. */
const SHAPES = {
  streak: 'smoothstep( 0., .35, at.y ) * smoothstep( 1., .8, at.y )',
  flake: 'smoothstep( .5, .28, length( at - .5 ) )',
  leaf: 'step( length( ( at - .5 ) * vec2( 1.7, 1. ) ), .5 )',
  glow: 'pow( max( 0., 1. - length( at - .5 ) * 2. ), 2.5 )',
};

/** Pieces of one kind in a box of air. */
class Air {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly uniforms: Record<string, THREE.IUniform>;
  private drift = new THREE.Vector3();

  constructor(private most: number, private box: THREE.Vector3, vertexShader: string, shape: keyof typeof SHAPES, extra: Record<string, THREE.IUniform> = {}, private height: number | null = null) {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('uv', quad.getAttribute('uv'));
    const seeds = Float32Array.from({ length: most * 4 }, () => Math.random());
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.uniforms = {
      box: { value: box }, middle: { value: new THREE.Vector3() }, drift: { value: this.drift }, light: { value: new THREE.Color() },
      phase: { value: 0 }, wind: { value: 0 }, ...extra,
    };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: shape === 'glow' ? THREE.AdditiveBlending : THREE.NormalBlending,
      fragmentShader: /* glsl */ `
        varying vec2 at; varying vec4 tint;
        void main() {
          gl_FragColor = vec4( tint.rgb, tint.a * ${SHAPES[shape]} );
          if ( gl_FragColor.a < .01 ) discard;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** `amount` runs from 0 to 1. Velocity is in metres per second. */
  update(dt: number, amount: number, velocity: THREE.Vector3, light: THREE.Color) {
    const n = Math.round(this.most * Math.min(1, amount));
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (!n) return;
    // Kept small here, because a graphics card loses precision in large numbers.
    const { drift, box, uniforms } = this;
    for (const k of ['x', 'y', 'z'] as const) drift[k] = (((drift[k] + velocity[k] * dt) % box[k]) + box[k]) % box[k];
    uniforms.phase.value = (uniforms.phase.value + dt) % (Math.PI * 2);
    uniforms.light.value.copy(light);
  }

  get amount() { return this.mesh.geometry.instanceCount; }
  /** The middle of its box. */
  get middle() { return this.uniforms.middle.value as THREE.Vector3; }

  /** Another amount for the camera that comes next. */
  only(amount: number) {
    const n = Math.round(this.most * Math.min(1, amount));
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
  }

  /** Before each camera is drawn. */
  follow(eye: THREE.Vector3, ahead: THREE.Vector3) {
    const m = this.middle;
    m.copy(eye).addScaledVector(ahead, Math.min(this.box.x, this.box.z) * 0.4);
    if (this.height !== null) m.y = this.height;
  }
}

const between = (from: number, to: number, soft: number, v: number) => Math.min(1, Math.max(0, Math.min((v - from) / soft, (to - v) / soft)));

/** The share of a snowfall that is always in the air at the Frozen Crown. */
const FLURRIES = 0.09;

export class WeatherView {
  readonly object = new THREE.Group();
  private speed = { value: new THREE.Vector3(0, -1, 0) };
  private rain = new Air(6000, new THREE.Vector3(34, 22, 34), RAIN, 'streak', { speed: this.speed });
  private snow = new Air(6500, new THREE.Vector3(32, 18, 32), SNOW, 'flake');
  private leaves: Air;
  private petals: Air;
  private fireflies: Air;
  private all: Air[];
  private v = new THREE.Vector3();
  private falls = { rain: 0, snow: 0 };

  constructor(private drift: Drift) {
    const off = (kind: THREE.Vector3) => ({ plants: { value: drift.map }, area: { value: drift.area }, kind: { value: kind } });
    const colors = (list: string[]) => ({ value: list.map((c) => new THREE.Color(c)) });
    this.leaves = new Air(420, new THREE.Vector3(40, 10, 40), LEAVES, 'leaf', { colors: colors(FALL_LEAVES), size: { value: 0.2 }, ...off(new THREE.Vector3(1, 0, 0)) }, 5);
    this.petals = new Air(260, new THREE.Vector3(40, 10, 40), LEAVES, 'leaf', { colors: colors(PETALS), size: { value: 0.13 }, ...off(new THREE.Vector3(0, 1, 0)) }, 5);
    this.fireflies = new Air(130, new THREE.Vector3(36, 3, 36), FIREFLIES, 'glow', off(new THREE.Vector3(0, 0, 1)), 1.7);
    this.all = [this.rain, this.snow, this.leaves, this.petals, this.fireflies];
    this.object.add(...this.all.map((a) => a.mesh));
  }

  /** `light` is how bright and what colour something white is in the open air. */
  update(dt: number, { rain, snow, wind, year }: Climate, night: number, light: THREE.Color) {
    const blow = (along: number, down: number) => this.v.copy(WIND).multiplyScalar(along).setY(-down);
    this.speed.value.copy(blow(1 + wind * 9, 21));
    this.rain.update(dt, rain, this.speed.value, light);
    this.falls = { rain, snow };
    // Never quite still, because it also snows up at the Frozen Crown when nothing falls down here.
    this.snow.update(dt, Math.max(snow, FLURRIES), blow(0.3 + wind * wind * 9, 1.3 + wind * 1.2), light);
    const calm = Math.min(1, 0.35 + wind) * (1 - rain * 0.7);
    this.leaves.update(dt, between(2.12, 3.02, 0.12, year) * calm, blow(0.4 + wind * 5, 0.8), light);
    this.petals.update(dt, between(0.16, 0.85, 0.12, year) * calm, blow(0.4 + wind * 5, 0.6), light);
    this.fireflies.update(dt, between(0.9, 2.1, 0.1, year) * Math.max(0, night - 0.6) * 2.5 * (1 - rain), blow(0.1, 0), light);
  }

  follow(camera: THREE.Camera) {
    const ahead = camera.getWorldDirection(this.v), { x, y, z } = camera.position, { rain, snow } = this.falls;
    // High up in the mountains rain falls as snow, and there are always a few flakes in the air.
    const high = y > CROWN.y - 8 && Math.hypot(x - CROWN.x, z - CROWN.z) < 125;
    this.rain.only(high ? 0 : rain);
    this.snow.only(high ? Math.max(rain, snow, FLURRIES) : snow);
    for (const a of this.all) a.follow(camera.position, ahead);
    const plants = [this.leaves, this.petals, this.fireflies];
    if (!plants.some((a) => a.amount)) return;
    const { x: east, z: south } = this.leaves.middle;
    this.drift.look(east, south);
    plants.forEach((a, k) => { a.mesh.visible = a.amount > 0 && this.drift.any[k]; });
  }
}
