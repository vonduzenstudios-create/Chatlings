import * as THREE from 'three';
import { onIsland, type Island } from '../arena/island';
import type { BattleStatus } from '../feed';
import type { Terrain } from './terrain';

/** One day of light: sky, sun, moon, stars, fog and shadows. */

/** Real seconds of game time in one day. */
export const DAY_LENGTH = 16 * 60;
const START = 0.36;

/** Time of day at a moment of game time: 0 is midnight, 0.5 is noon. Nights pass quicker than days. */
export function dayTimeAt(time: number): number {
  const u = (START + time / DAY_LENGTH) % 1;
  // Daylight (6:00 to 20:00) gets 72% of the cycle.
  const day = 0.72, from = 0.25, to = 20 / 24;
  return u < day ? from + (u / day) * (to - from) : (to + ((u - day) / (1 - day)) * (1 - to + from)) % 1;
}

interface Light { at: number; top: string; low: string; sun: string; power: number; fill: string; ground: string; fillPower: number; night: number }

const HOURS: Light[] = [
  { at: 0, top: '#101a38', low: '#263a62', sun: '#9db8ff', power: 1.15, fill: '#a3b4e2', ground: '#4b5270', fillPower: 1.65, night: 1 },
  { at: 4.8, top: '#18244a', low: '#41507e', sun: '#9db8ff', power: 1, fill: '#a6b5de', ground: '#4e5670', fillPower: 1.6, night: 1 },
  { at: 6.2, top: '#6d8fc4', low: '#ffc79c', sun: '#ffb27a', power: 1.7, fill: '#b9c4e6', ground: '#6d6656', fillPower: 1.2, night: 0.35 },
  { at: 7.8, top: '#77b6e0', low: '#e4efe8', sun: '#ffe2b8', power: 2.8, fill: '#d6ebff', ground: '#8a7f62', fillPower: 1.4, night: 0 },
  { at: 12, top: '#5fb0e2', low: '#d3ecf2', sun: '#fff4dc', power: 3.2, fill: '#dff1ff', ground: '#8f8565', fillPower: 1.5, night: 0 },
  { at: 16.5, top: '#6cb0da', low: '#f1e9d2', sun: '#ffe6b4', power: 3, fill: '#d9eaf7', ground: '#8f8060', fillPower: 1.35, night: 0 },
  { at: 18.6, top: '#6a78b4', low: '#ffb27c', sun: '#ff9f5e', power: 2.4, fill: '#b3add6', ground: '#7d6656', fillPower: 1.15, night: 0.35 },
  { at: 19.8, top: '#2d3568', low: '#c0708a', sun: '#ff8f70', power: 0.9, fill: '#7f86c0', ground: '#453f58', fillPower: 1, night: 0.85 },
  { at: 20.8, top: '#131d40', low: '#33466f', sun: '#9db8ff', power: 1.1, fill: '#a3b4e2', ground: '#4b5270', fillPower: 1.65, night: 1 },
  { at: 24, top: '#101a38', low: '#263a62', sun: '#9db8ff', power: 1.15, fill: '#a3b4e2', ground: '#4b5270', fillPower: 1.65, night: 1 },
];

/** What the sky turns into while the gods are calling for blood. */
const OMEN = { top: '#2b2458', low: '#8a5f8c', sun: '#ffd9a0', fill: '#a398d6', ground: '#4d4468' };
/** How deep the omen is in each part of a battle. It fills in slowly once entries open. */
const OMENS: Record<BattleStatus['phase'], number> = { entries: 0.6, 'lift-off': 1, drop: 0.55, fight: 0.4, won: 0 };
export const omenOf = (phase: BattleStatus['phase'], startsIn: number) => (phase === 'entries' && startsIn < 11 ? 1 : OMENS[phase]);
const OMEN_SPEED = 0.2;

const SHADOW_REACH = 92;

export class Sky {
  readonly object = new THREE.Group();
  /** 0 by day, 1 at night. */
  night = 0;
  readonly sunDirection = new THREE.Vector3();
  private omen = 0;
  private sun = new THREE.DirectionalLight();
  private fill = new THREE.HemisphereLight();
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private look = new THREE.Vector3();
  private a = new THREE.Color();
  private b = new THREE.Color();

  constructor(private scene: THREE.Scene) {
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    Object.assign(this.sun.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 420 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.06;
    this.sun.target.position.set(0, 0, 2);
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(560, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: {
          top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Color() },
          sunDirection: { value: this.sunDirection }, night: { value: 0 }, time: { value: 0 },
        },
        vertexShader: `varying vec3 way; void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top, low, sun, sunDirection; uniform float night, time; varying vec3 way;
          float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          float soft(vec2 p) { return sin(p.x) * cos(p.y * 1.3) + .5 * sin(p.x * 2.3 + p.y) + .3 * cos(p.y * 3.1 - p.x * 1.7); }
          void main() {
            vec3 w = normalize(way);
            vec3 color = mix(low, top, pow(clamp(w.y * 1.25, 0., 1.), .6));
            float near = max(dot(w, sunDirection), 0.);
            color += sun * (smoothstep(.9994, .9997, near) * 1.2 + pow(near, 60.) * .22 + pow(near, 8.) * .1) * (1. - night * .4);
            vec2 flow = w.xz / max(w.y + .12, .05) * 1.5 + time * .004;
            float cloud = smoothstep(.55, 1.25, soft(flow) + .4 * soft(flow * 2.7 + 4.)) * smoothstep(.04, .25, w.y);
            color = mix(color, mix(vec3(1.), sun, .35) * mix(1., .28, night), cloud * .55);
            vec3 cell = floor(w * 170.);
            color += vec3(step(.9975, hash(cell))) * night * smoothstep(.05, .35, w.y) * (1. - cloud) * (.45 + .4 * hash(cell + 3.));
            gl_FragColor = vec4(color, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    scene.fog = new THREE.Fog('#ffffff', 130, 430);
    this.object.add(this.sun, this.sun.target, this.fill, this.dome);
  }

  /** Before drawing each camera: shadows and the dome belong wherever it is. */
  follow(camera: THREE.Camera, island: Island) {
    const eye = camera.position, { target } = this.sun;
    if (!onIsland(eye.z)) target.position.set(0, 0, 2);
    else {
      target.position.set(island.x, 0, island.z);
      if (island.r > SHADOW_REACH) {
        // Too large to have shadows everywhere, so they go where the camera looks. In steps, or their edges would crawl.
        const look = camera.getWorldDirection(this.look);
        const ahead = Math.min(70, look.y < -0.05 ? eye.y / -look.y : 70);
        const step = (v: number, middle: number) => middle + Math.max(-island.r + 50, Math.min(island.r - 50, Math.round((v - middle) / 6) * 6));
        target.position.set(step(eye.x + look.x * ahead, island.x), 0, step(eye.z + look.z * ahead, island.z));
      }
    }
    this.sun.position.copy(target.position).addScaledVector(this.sunDirection, 210);
    const k = Math.min(1, Math.max(0, (eye.z - 90) / 130));
    this.dome.position.set(eye.x * k, 0, eye.z * k);
    // Clearer air over a large island, or the far side of it would never be seen.
    const clear = 1 + (Math.min(2, Math.max(1, island.r / 110, eye.y / 160)) - 1) * k;
    this.dome.scale.setScalar(Math.min(1.5, 1 + (clear - 1) * 1.2));
    Object.assign(this.scene.fog as THREE.Fog, { near: 130 * clear, far: 430 * clear });
  }

  update(dayTime: number, time: number, terrain: Terrain, dt: number, omenGoal: number | null) {
    const goal = omenGoal ?? 0;
    this.omen += Math.max(-dt * OMEN_SPEED, Math.min(dt * OMEN_SPEED, goal - this.omen));
    const { omen } = this;
    const hour = dayTime * 24;
    const next = HOURS.findIndex((h) => h.at >= hour && h.at > 0);
    const from = HOURS[next - 1], to = HOURS[next];
    const t = (hour - from.at) / (to.at - from.at);
    const mix = (into: THREE.Color, key: 'top' | 'low' | 'sun' | 'fill' | 'ground') => into.set(from[key]).lerp(this.b.set(to[key]), t).lerp(this.b.set(OMEN[key]), omen * (key === 'sun' ? 0.5 : 0.85));
    const num = (key: 'power' | 'fillPower' | 'night') => from[key] + (to[key] - from[key]) * t;

    this.night = Math.max(num('night'), omen * 0.8);
    // The sun crosses the southern sky, over the sea. After dark the moon takes the same road.
    const sunUp = hour > 5.6 && hour < 20.2;
    const along = sunUp ? (hour - 5.6) / 14.6 : ((hour + 3.8) % 24) / 9.4;
    const angle = Math.PI * (0.07 + 0.86 * along);
    this.sunDirection.set(-Math.cos(angle) * 0.95, Math.sin(angle) * 0.85 + 0.12, 0.42).normalize();
    // Fade out around the hand-over so the shadows don't jump.
    const handover = Math.min(1, Math.abs(hour - 5.6) / 0.5, Math.abs(hour - 20.2) / 0.5);
    this.sun.intensity = num('power') * handover * (1 - omen * 0.6);
    mix(this.sun.color, 'sun');
    mix(this.fill.color, 'fill');
    mix(this.fill.groundColor, 'ground');
    this.fill.intensity = num('fillPower') * (1 - omen * 0.12);

    const u = this.dome.material.uniforms;
    mix(u.top.value, 'top');
    mix(u.low.value, 'low');
    u.sun.value.copy(this.sun.color);
    u.night.value = this.night;
    u.time.value = time;
    (this.scene.fog as THREE.Fog).color.copy(u.low.value);

    const s = terrain.sea.uniforms;
    s.time.value = time;
    s.light.value.setScalar(1).lerp(this.a.copy(u.low.value).lerp(this.fill.color, 0.4), this.night * 0.85);
    s.sky.value.copy(this.a.copy(u.low.value).lerp(u.top.value, 0.4));
    s.sunColor.value.copy(this.sun.color);
    s.sunDirection.value.copy(this.sunDirection);
  }
}
