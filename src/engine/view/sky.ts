import * as THREE from 'three';
import { groundsAt } from '../arena/venues';
import { SEA_LEVEL } from '../sea/charts';
import type { BattleStatus } from '../feed';
import type { Climate } from '../scene';
import { CROWN } from '../sim/crown';
import { groundHeight } from '../sim/land';
import type { Terrain } from './terrain';

/** One day of light: sky, sun, moon, stars, fog and shadows, in any weather. */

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
const NOWHERE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** A sky full of cloud, by day and by night. */
const OVERCAST = { top: ['#8b99a6', '#121829'], low: ['#c2ccd2', '#29344c'], sun: ['#e9eef2', '#9db8ff'] } as const;
/** How far one can see, in metres: where the haze begins and where it hides everything. */
const CLEAR_VIEW: readonly [number, number] = [130, 430], RAIN_VIEW = [60, 330], SNOW_VIEW = [14, 140], FOG_VIEW = [8, 120];
/** The same in this weather. */
export const viewIn = ({ rain, snow, fog }: { rain: number; snow: number; fog: number }): [near: number, far: number] => {
  const reach = (i: 0 | 1) => [[RAIN_VIEW, rain], [SNOW_VIEW, snow], [FOG_VIEW, fog]].reduce((far, [view, k]) => far + ((view as number[])[i] - far) * (k as number), CLEAR_VIEW[i]);
  return [reach(0), reach(1)];
};
/** Higher up the air is clearer, so that the whole world can be seen from above it: up to twice as far, from 40 m to 150 m. */
export const highAir = (height: number) => 1 + Math.min(1, Math.max(0, (height - 40) / 110));

export class Sky {
  private light = new THREE.Matrix4();
  private turn = new THREE.Quaternion();
  private back = new THREE.Quaternion();
  readonly object = new THREE.Group();
  /** 0 by day, 1 at night. */
  night = 0;
  /** How something white looks in the open air. */
  readonly air = new THREE.Color();
  private flash = 0;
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
          sunDirection: { value: this.sunDirection }, night: { value: 0 }, time: { value: 0 }, cover: { value: 0 }, haze: { value: 0 }, rainbow: { value: 0 }, edge: { value: new THREE.Vector3() },
        },
        // Always just within the farthest the camera draws, or a large dome would have a black hole where it goes beyond that.
        vertexShader: `varying vec3 way; void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top, low, sun, sunDirection; uniform float night, time, cover, haze, rainbow; varying vec3 way;
          /** The haze as it is drawn over everything far away, so already in the colours of the screen. */
          uniform vec3 edge;
          float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          float soft(vec2 p) { return sin(p.x) * cos(p.y * 1.3) + .5 * sin(p.x * 2.3 + p.y) + .3 * cos(p.y * 3.1 - p.x * 1.7); }
          void main() {
            vec3 w = normalize(way);
            vec3 color = mix(low, top, pow(clamp(w.y * 1.25, 0., 1.), .6));
            float near = max(dot(w, sunDirection), 0.);
            color += sun * (smoothstep(.9994, .9997, near) * 1.2 + pow(near, 60.) * .22 + pow(near, 8.) * .1) * (1. - night * .4) * (1. - cover * .95);
            vec2 flow = w.xz / max(w.y + .12, .05) * 1.5 + time * .004;
            float lumps = soft(flow) + .4 * soft(flow * 2.7 + 4.);
            float cloud = smoothstep(.55 - cover * 1.5, 1.25 - cover * .6, lumps) * smoothstep(.04, .25, w.y);
            // Fair-weather clouds are white. Under a full sky of them, only their lumps still show.
            vec3 white = mix(vec3(1.), sun, .35) * mix(1., .28, night);
            color = mix(color, mix(white, color * (1.12 - .16 * lumps), min(1., cover * 1.3)), cloud * mix(.55, .8, cover));
            float bow = (acos(clamp(dot(w, -sunDirection), -1., 1.)) - .68) / .07;
            if (rainbow > 0. && bow > 0. && bow < 1.) color += clamp(1.5 - abs(4. * vec3(bow) - vec3(3.2, 2., .8)), 0., 1.) * sin(bow * 3.14) * .3 * rainbow * smoothstep(0., .12, w.y);
            vec3 cell = floor(w * 170.);
            color += vec3(step(.9975, hash(cell))) * night * smoothstep(.05, .35, w.y) * (1. - cloud) * (1. - cover) * (.45 + .4 * hash(cell + 3.));
            color = mix(color, low, haze * (1. - .6 * smoothstep(.1, .8, w.y)));
            gl_FragColor = vec4(color, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            // The sky begins in the very colour in which the sea ends.
            gl_FragColor.rgb = mix(edge, gl_FragColor.rgb, smoothstep(0., .22, w.y));
          }`,
      }),
    );
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    scene.fog = new THREE.Fog('#ffffff', 130, 430);
    this.object.add(this.sun, this.sun.target, this.fill, this.dome);
  }

  /** How close the camera is to the Frozen Crown, 0 to 1. The ice there gives light at night. */
  private crown = 0;
  /** How far one sees in this weather: where the haze starts, and where it hides everything. */
  private reach: readonly [near: number, far: number] = CLEAR_VIEW;

  /** Where shadows are drawn now, and how far one can see. */
  get daylight() { return { middle: this.sun.target.position, towards: this.sunDirection, reach: SHADOW_REACH, haze: (this.scene.fog as THREE.Fog).far }; }

  /** Before drawing each camera: shadows and the dome belong wherever it is. */
  follow(camera: THREE.Camera) {
    const eye = camera.position, { target } = this.sun;
    const look = camera.getWorldDirection(this.look);
    // Not from much further away: ships sail past, and want their own shadows.
    const island = groundsAt(eye.x, eye.z);
    if (island) {
      target.position.set(island.x, 0, island.z);
      if (island.r > SHADOW_REACH) {
        // Too large to have shadows everywhere, so they go where the camera looks. In steps, or their edges would crawl.
        const ahead = Math.min(70, look.y < -0.05 ? eye.y / -look.y : 70);
        const most = (island.shore?.most ?? island.r) - 50;
        const step = (v: number, middle: number) => middle + Math.max(-most, Math.min(most, Math.round((v - middle) / 6) * 6));
        target.position.set(step(eye.x + look.x * ahead, island.x), 0, step(eye.z + look.z * ahead, island.z));
      }
    } else {
      // The middle of what it looks at.
      const ahead = Math.min(SHADOW_REACH * 0.7, look.y < 0 ? (eye.y - ground(eye.x, eye.z)) / -look.y : Infinity);
      target.position.copy(eye).addScaledVector(look, ahead);
      target.position.y = ground(target.position.x, target.position.z);
      // In whole pixels of the shadow map, or their edges would crawl.
      const turn = this.turn.setFromRotationMatrix(this.light.lookAt(this.sunDirection, NOWHERE, UP));
      const p = target.position.applyQuaternion(this.back.copy(turn).invert());
      const pixel = (2 * SHADOW_REACH) / this.sun.shadow.mapSize.x;
      p.set(Math.round(p.x / pixel) * pixel, Math.round(p.y / pixel) * pixel, p.z).applyQuaternion(turn);
    }
    this.sun.position.copy(target.position).addScaledVector(this.sunDirection, 210);
    // Out at sea, overseas, in the far west and up at the crown it has to come along, or its other side would be too far away to be drawn.
    const k = Math.min(1, Math.max(0, (eye.z - 90) / 130, (eye.x - 170) / 130, (-eye.x - 170) / 130, (-eye.z - 170) / 130));
    // It is always level with the camera, or from high up its haze would lie below the horizon, with a hard edge above the sea.
    this.dome.position.set(eye.x * k, eye.y, eye.z * k);
    // Clearer air out there, or the far side of an island would never be seen.
    // The same up at the crown, where it's all about what stands round the lake.
    const crown = this.crown = Math.max(0, Math.min(1, 2.2 - Math.hypot(eye.x - CROWN.x, eye.z - CROWN.z) / 100));
    const clear = 1 + Math.max(k, 1.6 * crown);
    // Never so large that its far side is out of sight, which leaves a black hole in the sky.
    this.dome.scale.setScalar(Math.min(1.5, 1 + (clear - 1) * 1.2, (870 - Math.hypot(eye.x, eye.z) * (1 - k)) / 560));
    const seen = Math.max(clear, highAir(eye.y));
    Object.assign(this.scene.fog as THREE.Fog, { near: this.reach[0] * seen, far: this.reach[1] * seen });
  }

  update(dayTime: number, time: number, terrain: Terrain, dt: number, omenGoal: number | null, climate: Climate) {
    const goal = omenGoal ?? 0;
    this.omen += Math.max(-dt * OMEN_SPEED, Math.min(dt * OMEN_SPEED, goal - this.omen));
    const { omen } = this;
    const hour = dayTime * 24;
    const next = HOURS.findIndex((h) => h.at >= hour && h.at > 0);
    const from = HOURS[next - 1], to = HOURS[next];
    const t = (hour - from.at) / (to.at - from.at);
    const { cloud, rain, snow, fog, year } = climate;
    const dark = from.night + (to.night - from.night) * t;
    const grey = (into: THREE.Color, key: 'top' | 'low' | 'sun') => into.lerp(this.b.set(OVERCAST[key][0]).lerp(this.a.set(OVERCAST[key][1]), dark), cloud * 0.85);
    const plain = (into: THREE.Color, key: 'top' | 'low' | 'sun' | 'fill' | 'ground') => into.set(from[key]).lerp(this.b.set(to[key]), t);
    const mix = (into: THREE.Color, key: 'top' | 'low' | 'sun' | 'fill' | 'ground') => (key === 'fill' || key === 'ground' ? plain(into, key) : grey(plain(into, key), key)).lerp(this.b.set(OMEN[key]), omen * (key === 'sun' ? 0.5 : 0.85));
    const num = (key: 'power' | 'fillPower' | 'night') => from[key] + (to[key] - from[key]) * t;

    if (climate.lightning.length) this.flash = 1;
    else this.flash *= Math.exp(-dt / 0.22);
    const { flash } = this;
    // Lamps come on under a black sky.
    this.night = Math.max(num('night'), omen * 0.8, climate.storm * 0.42);
    // The sun crosses the southern sky, over the sea. After dark the moon takes the same road.
    const sunUp = hour > 5.6 && hour < 20.2;
    const along = sunUp ? (hour - 5.6) / 14.6 : ((hour + 3.8) % 24) / 9.4;
    // It stays low in winter.
    const cold = (1 - Math.cos(((year - 1.5) / 2) * Math.PI)) / 2;
    const angle = Math.PI * (0.07 + 0.86 * along);
    this.sunDirection.set(-Math.cos(angle) * 0.95, Math.sin(angle) * (0.85 - 0.3 * cold) + 0.12, 0.42).normalize();
    // Fade out around the hand-over so the shadows don't jump.
    const handover = Math.min(1, Math.abs(hour - 5.6) / 0.5, Math.abs(hour - 20.2) / 0.5);
    this.sun.intensity = num('power') * handover * (1 - omen * 0.6) * (1 - cloud * 0.72 - rain * 0.12);
    mix(this.sun.color, 'sun');
    mix(this.fill.color, 'fill');
    mix(this.fill.groundColor, 'ground');
    this.fill.intensity = num('fillPower') * (1 - omen * 0.12) * (1 + cloud * 0.12 - rain * 0.3) * (1 + 0.35 * this.crown * this.night) + flash * 2.2;

    const u = this.dome.material.uniforms;
    mix(u.top.value, 'top');
    mix(u.low.value, 'low');
    if (flash > 0.01) for (const c of [u.top.value, u.low.value]) c.lerp(this.a.set('#dfe6ff'), flash * 0.5);
    u.cover.value = cloud;
    u.haze.value = Math.min(1, fog + snow * 0.6 + rain * 0.35);
    u.rainbow.value = Math.max(0, climate.wetness - rain * 2) * (1 - cloud) * (1 - this.night);
    u.sun.value.copy(this.sun.color);
    u.night.value = this.night;
    u.time.value = time;
    const haze = this.scene.fog as THREE.Fog;
    haze.color.copy(u.low.value);
    const { r, g, b } = haze.color.getRGB(this.b, THREE.SRGBColorSpace);
    u.edge.value.set(r, g, b);
    this.reach = viewIn(climate);
    this.air.copy(this.fill.color).lerp(this.a.set('#ffffff'), 0.5).multiplyScalar(0.92 - this.night * 0.5 + flash * 0.4);

    const s = terrain.sea.uniforms;
    s.time.value = time;
    s.swell.value = climate.wind;
    s.grey.value = Math.max(cloud, cold * 0.5);
    s.light.value.setScalar(1).lerp(this.a.copy(u.low.value).lerp(this.fill.color, 0.4), this.night * 0.85);
    s.sky.value.copy(this.a.copy(u.low.value).lerp(u.top.value, 0.4));
    s.zenith.value.copy(u.top.value);
    s.sunColor.value.copy(this.sun.color);
    s.sunDirection.value.copy(this.sunDirection);
  }
}

/** The ground, or the water over it. */
const ground = (x: number, z: number) => Math.max(SEA_LEVEL, groundHeight(x, z));
