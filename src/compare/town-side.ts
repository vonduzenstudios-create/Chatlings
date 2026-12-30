import * as THREE from 'three';
import type { Climate } from '../engine/scene';
import { Sky } from '../engine/view/sky';
import type { Terrain } from '../engine/view/terrain';
import { withFeatures } from '../models';
import { PeopleCrowd } from '../models/people/crowd';
import type { AnyClip } from '../models/people/clips';
import { WorldField } from '../models/world/field';
import { BUILDS } from '../models/people/looks';
import { noGear, type ItemId } from '../shared';
import { FinePeople, FineThings, type Spot } from './crew';
import { hatFor } from './hats';
import { cutFor } from './heads';
import { baked, fitOf } from './load';
import { FOUNTAIN, PLAZA } from './town';

/** The same bit of town twice: once with today's models, once with the better ones. Both under the game's own sky. */

export interface Who { x: number; z: number; yaw: number; clip: AnyClip; from: number; look: number; loop?: number }
/** The heads to choose from, and the nearest that today's game has. */
export const HEADS = [
  { id: 'quiff', name: 'Big jaw and quiff', like: { hair: 'swept', beard: 'none', face: 'wide', build: 'medium' }, colours: ['#efb48c', '#7a4522', '#2f7d6b', '#3c4a63'] },
  { id: 'bun', name: 'Long nose and bun', like: { hair: 'bun', beard: 'none', face: 'slim', build: 'slim' }, colours: ['#a9714a', '#d5d0c8', '#8a4f8f', '#57503f'] },
  { id: 'beard', name: 'Bald with a big beard', like: { hair: 'bald', beard: 'full', face: 'wide', build: 'round' }, colours: ['#f0b592', '#b5562a', '#3f6fa8', '#5a4a42'] },
  { id: 'curls', name: 'Big curls and gap teeth', like: { hair: 'afro', beard: 'none', face: 'oval', build: 'medium' }, colours: ['#80502f', '#2b201e', '#e0a83a', '#39404d'] },
  { id: 'tail', name: 'Long face and ponytail', like: { hair: 'ponytail', beard: 'none', face: 'slim', build: 'medium' }, colours: ['#f3cfae', '#a5442a', '#c8553d', '#57503f'] },
  { id: 'moustache', name: 'Big ears and moustache', like: { hair: 'bald', beard: 'moustache', face: 'slim', build: 'slim' }, colours: ['#f0c4a2', '#cfcac0', '#54873f', '#40475c'] },
  { id: 'bob', name: 'Round cheeks and bob', like: { hair: 'bob', beard: 'none', face: 'oval', build: 'sturdy' }, colours: ['#dca679', '#2b2024', '#6a7a4a', '#6b4b57'] },
  { id: 'flat', name: 'Flat top and goatee', like: { hair: 'crop', beard: 'goatee', face: 'wide', build: 'sturdy' }, colours: ['#5d3823', '#1d1716', '#5b6fae', '#4d5459'] },
] as const;
const N = HEADS.length;
/** Passers-by have the same heads in other colours. */
const OTHERS = [['#8d5a3b', '#231a18'], ['#f3cfae', '#96602f'], ['#a56b43', '#3a2620'], ['#f0c4a2', '#c9682c'], ['#5f3b29', '#1d1716'], ['#efbf98', '#4a2f22'], ['#c78d62', '#3a2620'], ['#f6d3b3', '#e2bd72']] as const;
/** The eight people in the line-up first, whose colours can be changed. */
export const looks = Array.from({ length: N * 2 }, (_, i) => {
  const h = HEADS[i % N], [skin, hairColor, topColor, legsColor] = i < N ? h.colours : [...OTHERS[i % N], h.colours[2], h.colours[3]];
  return { ...withFeatures({ skin, hair: h.like.hair, hairColor, topColor, legsColor }), ...h.like, eyes: 'bright', glasses: 'none', body: 'straight', height: 'average' } as ReturnType<typeof withFeatures>;
});

const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const SPACE = 0.76;
/** Where somebody in the line-up stands. */
export const standsAt = (i: number) => (i - (N - 1) / 2) * SPACE;
/** All the heads in a row, two who talk, a few passers-by, and as many more as asked for. */
export function crowd(extra: number): Who[] {
  const r = random(77), out: Who[] = [
    ...HEADS.map((_, i): Who => ({ x: standsAt(i), z: 2, yaw: 0, clip: 'idle', from: i * 0.7, look: i })),
    { x: 3.4, z: 0.3, yaw: -2.6, clip: 'talk', from: 0.4, look: N + 3 }, { x: 4.3, z: 0.05, yaw: -1.2, clip: 'idle', from: 1.1, look: N + 2 },
    { x: -5.5, z: 5, yaw: 1.57, clip: 'walk', from: 0, look: N + 1, loop: 0.1 }, { x: 5.6, z: -0.9, yaw: -1.57, clip: 'walk', from: 0.5, look: N, loop: 0.55 }, { x: -2.7, z: 0, yaw: 0.6, clip: 'wave', from: 0.2, look: N + 6 },
  ];
  for (let i = 0; i < extra; i++) out.push({ x: -10 + r() * 20, z: -2 + r() * 13, yaw: r() * 6.28, clip: (['idle', 'talk', 'walk', 'wave', 'idle'] as const)[i % 5], from: r() * 3, look: i % (N * 2) });
  return out.filter((w, i) => i < N + 5 || Math.abs(w.x) > 3.4 || Math.abs(w.z - 2) > 1.2);
}
const at = (w: Who, time: number) => {
  if (w.loop === undefined) return w;
  // Round the square.
  const L = 4.8, W = 4.2, whole = 2 * (L + W), s = (((w.loop * whole + time * 1.25) % whole) + whole) % whole;
  if (s < L) return { x: -8.8 + s, z: 4.4, yaw: Math.PI / 2 };
  if (s < L + W) return { x: -4, z: 4.4 - (s - L), yaw: Math.PI };
  if (s < 2 * L + W) return { x: -4 - (s - L - W), z: 0.2, yaw: -Math.PI / 2 };
  return { x: -8.8, z: 0.2 + (s - 2 * L - W), yaw: 0 };
};

const HOUSES: Spot[] = [{ x: -3.6, z: -7.2 }, { x: 5.2, z: -8.1, yaw: -0.08 }, { x: -13.2, z: -7.6, yaw: 0.16 }, { x: 14.2, z: -7.2, yaw: -0.2 }, { x: -16.6, z: 3.6, yaw: 1.45 }];
/** A whole district of them, for the timing. */
const MORE: Spot[] = Array.from({ length: 28 }, (_, i) => ({ x: -44 + (i % 7) * 14.5 + (i % 3), z: -22 - Math.floor(i / 7) * 13, yaw: ((i * 7) % 5) * 0.06 - 0.12 }));
const TREES: Spot[] = [{ x: 1.1, z: -4.1 }, { x: -8.6, z: -4.4 }, { x: 9.6, z: -4.2 }, { x: -12, z: 1.2 }, { x: 12.2, z: 2.6 }, { x: 19, z: -3 }];
const LAMPS: Spot[] = [{ x: -1.9, z: -1.4 }, { x: 7.6, z: -1.5 }, { x: -8.2, z: 5.2 }], BENCHES: Spot[] = [{ x: -5.2, z: -1.5 }, { x: -7.9, z: 2.6, yaw: Math.PI / 2 }];
const STALLS: Spot[] = [{ x: 3.6, z: -1.1 }];
const TERRAIN = { sea: { uniforms: { time: { value: 0 }, swell: { value: 0 }, grey: { value: 0 }, light: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() }, sunDirection: { value: new THREE.Vector3() } } } } as unknown as Terrain;
const FAIR = { season: 'summer', year: 1.5, cloud: 0.12, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.15, snowCover: 0, wetness: 0, lightning: [] } as unknown as Climate;

// Both sides wear the same colours.
const WALLS = [0xf3e3c4, 0xa9b5cf, 0xd99a78, 0xdfb0a6, 0xbfd6cc], ROOFS = [0xb84a36, 0xc9703c, 0x7d4e3e, 0x4f7a58, 0x5d7486], TRIMS = [0xfaf5e8, 0x70482f, 0xf6ecd8, 0x5f3d2b, 0xfaf5e8];
const paint = (s: Spot, i: number): Spot => ({ ...s, tints: [WALLS[i % 5], ROOFS[i % 5], TRIMS[i % 5]] });
const GREEN = [0x5a9f4e, 0x6bae52, 0x4c9050], AWNING = 0xd9552f;

const GEAR = { ...noGear(), top: 'knit-sweater', feet: 'work-boots' } as ReturnType<typeof noGear>;

abstract class Side {
  readonly scene = new THREE.Scene();
  readonly sky = new Sky(this.scene);
  readonly sun = this.sky.object.children.find((c) => c instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
  readonly fill = this.sky.object.children.find((c) => c instanceof THREE.HemisphereLight) as THREE.HemisphereLight;
  constructor() {
    const g = new THREE.PlaneGeometry(900, 900, 90, 90).rotateX(-Math.PI / 2), n = g.attributes.position.count, c = new Float32Array(n * 3), a = new THREE.Color('#93cc67'), b = new THREE.Color('#74b04f'), m = new THREE.Color(), r = random(5);
    for (let i = 0; i < n; i++) m.copy(a).lerp(b, r()).toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const grass = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    grass.position.y = -0.035;
    grass.receiveShadow = true;
    this.scene.add(this.sky.object, grass);
  }
  abstract people(who: Who[]): void;
  abstract district(on: boolean): void;
  abstract move(time: number, dt: number): void;
  abstract prepare(camera: THREE.Camera, pixels: number): void;
  light(hour: number, time: number, camera: THREE.Camera) {
    this.sky.update(hour / 24, time, TERRAIN, 0, null, FAIR);
    this.sky.follow(camera);
  }
}

export class Today extends Side {
  private field = new WorldField();
  private crowd = new PeopleCrowd();
  private who: Who[] = [];
  private more: number[] = [];
  constructor() {
    super();
    const put = (model: string, spots: Spot[]) => spots.forEach((s, i) => { const h = this.field.add(model, { x: s.x, y: 0, z: s.z, yaw: s.yaw ?? 0, seed: i + 1 }), [primary, secondary, accent] = s.tints ?? []; if (s.tints) this.field.tint(h, { primary, secondary, accent }); });
    put('house_2', HOUSES.map(paint)); put('tree_street', TREES.map((s, i) => ({ ...s, tints: [GREEN[i % 3]] }))); put('street_lamp', LAMPS); put('bench', BENCHES); put('market_stall', STALLS.map((s) => ({ ...s, tints: [AWNING] })));
    this.scene.add(this.field.object, this.crowd.object, square());
  }
  people(who: Who[]) {
    this.who.forEach((_, i) => this.crowd.remove(i));
    this.who = who;
    this.ids = who.map((w) => { const i = this.crowd.add({ appearance: looks[w.look], gear: GEAR }); this.crowd.play(i, w.clip, { fade: 0, from: w.from }); return i; });
  }
  private ids: number[] = [];
  /** Gives everybody in the line-up a hat, and the colours they have now. */
  hat(hat: string | null) { for (let i = 0; i < N; i++) this.crowd.setLook(this.ids[i], { appearance: looks[i], gear: { ...GEAR, hat: hat as ItemId | null } }); }
  district(on: boolean) {
    this.more.forEach((h) => this.field.remove(h));
    this.more = on ? MORE.map((s, i) => { const h = this.field.add('house_2', { x: s.x, y: 0, z: s.z, yaw: s.yaw ?? 0, seed: i + 9 }), [primary, secondary, accent] = paint(s, i + 2).tints!; this.field.tint(h, { primary, secondary, accent }); return h; }) : [];
  }
  move(time: number, dt: number) {
    this.who.forEach((w, i) => { const p = at(w, time); this.crowd.setTransform(this.ids[i], p.x, 0, p.z, p.yaw); });
    this.crowd.update(dt); this.field.update(dt);
  }
  prepare(camera: THREE.Camera, pixels: number) {
    this.crowd.setNight(this.sky.night); this.field.setNight(this.sky.night);
    this.crowd.prepare(camera, pixels); this.field.prepare(camera, pixels);
  }
}

/** The middle of today's square, drawn as terrain.ts does it, but only as much of it as was rebuilt. */
function square() {
  const g = new THREE.Group(), { x0, x1, z0, z1 } = PLAZA;
  const clippingPlanes = [new THREE.Plane(new THREE.Vector3(1, 0, 0), -x0), new THREE.Plane(new THREE.Vector3(-1, 0, 0), x1), new THREE.Plane(new THREE.Vector3(0, 0, 1), -z0), new THREE.Plane(new THREE.Vector3(0, 0, -1), z1)];
  const add = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 1, clippingPlanes })); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); };
  add(new THREE.PlaneGeometry(x1 - x0, z1 - z0), '#a8946c', (x0 + x1) / 2, -0.028, (z0 + z1) / 2);
  const tw = 1.905, td = 1.892;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 9; j++) add(new THREE.PlaneGeometry(tw - 0.04, td - 0.04), (i + j) % 2 ? '#cdb98f' : '#d6c59d', x0 + (i + 0.4) * tw, -0.021, z0 + (j + 0.4) * td);
  const flat = (geo: THREE.BufferGeometry, y: number, c: string) => add(geo, c, FOUNTAIN.x, y, FOUNTAIN.z);
  flat(new THREE.CircleGeometry(11.8, 64), -0.012, '#3d8a8c');
  flat(new THREE.CircleGeometry(11.1, 64), -0.003, '#f6efdb');
  for (let i = 0; i < 24; i += 2) flat(new THREE.RingGeometry(8.6, 10.6, 4, 1, (i / 24) * Math.PI * 2, Math.PI / 12), 0.005, '#eadcb6');
  flat(new THREE.RingGeometry(7.9, 8.3, 64), 0.005, '#e08a6a');
  return g;
}


/** Up to where houses have all their detail, and up to where they have most of it, in metres. */
const HOUSE_REACH = [22, 160];

export class Better extends Side {
  private things = new FineThings();
  private far = new FineThings();
  private folk: FinePeople;
  private shapes = { body: baked('body'), house: baked('house') };
  private who: Who[] = [];
  private env: THREE.Texture | null = null;
  private envHour = -1;
  better = true;
  constructor() {
    super();
    const { things } = this, r = random(41);
    things.add(this.shapes.house, HOUSES.map(paint), true, HOUSE_REACH);
    things.add(baked('tree'), TREES.map((s, i) => ({ ...s, yaw: i * 1.3, tints: [GREEN[i % 3], 0, 0] })));
    things.add(baked('lamp'), LAMPS);
    things.add(baked('bench'), BENCHES);
    things.add(baked('stall'), STALLS.map((s) => ({ ...s, tints: [AWNING, 0xffffff, 0xffffff] })));
    things.add(baked('paving'), [{ x: 0, z: 0 }], true, [60, 140]);
    const lawn: Spot[] = [];
    for (let i = 0; i < 520; i++) {
      const x = -19 + r() * 38, z = -6 + r() * 20;
      if (x > PLAZA.x0 - 0.35 && x < PLAZA.x1 + 0.35 && z > PLAZA.z0 - 0.35 && z < PLAZA.z1 + 0.35) continue;
      if (HOUSES.some((h) => Math.abs(x - h.x) < 3.4 && Math.abs(z - h.z) < 3.4)) continue;
      lawn.push({ x, z, y: -0.03, yaw: r() * 6.28 });
    }
    things.add(baked('meadow'), lawn, false, [7, 26]);
    this.far.add(this.shapes.house, MORE.map((s, i) => paint(s, i + 2)), true, HOUSE_REACH);
    this.folk = new FinePeople(this.shapes.body);
    this.scene.add(things.object, this.far.object, this.folk.object);
    this.far.object.visible = false;
  }
  people(who: Who[]) {
    this.scene.remove(this.folk.object);
    this.folk = new FinePeople(this.shapes.body);
    this.who = who;
    for (const w of who) this.folk.add(looks[w.look], w.x, 0, w.z, w.yaw, w.clip, w.from, BUILDS[looks[w.look].build as keyof typeof BUILDS]);
    who.forEach((w, i) => this.head(i, w.look % N, null));
    this.scene.add(this.folk.object);
  }
  private head(i: number, head: number, hat: string | null) {
    const { id } = HEADS[head], fit = fitOf(id), cut = cutFor(hat, fit);
    this.folk.wear(i, [[`face_${id}`, () => baked(`face_${id}`)], ...(cut ? [[`hair_${id}_${cut}`, () => baked(`hair_${id}_${cut}`)] as const] : []), ...(hat ? [[`${hat}_${id}`, () => hatFor(hat, fit)] as const] : [])]);
  }
  hat(hat: string | null) { for (let i = 0; i < N; i++) { this.head(i, i, hat); this.folk.paint(i, looks[i]); } }
  district(on: boolean) { this.far.object.visible = on; }
  move(time: number, dt: number) {
    this.who.forEach((w, i) => { const p = at(w, time); this.folk.move(i, p.x, p.z, p.yaw); });
    this.folk.update(dt); this.things.update(dt); this.far.update(dt);
  }
  prepare(camera: THREE.Camera, pixels: number) {
    for (const t of [this.folk, this.things, this.far]) t.uniforms.uNight.value = this.sky.night;
    this.folk.prepare(camera, pixels); this.things.prepare(camera, pixels);
    if (this.far.object.visible) this.far.prepare(camera, pixels);
  }
  /** Better light: the sky itself lights and mirrors, and the shadows are drawn over a smaller area, so they are sharper. */
  shine(renderer: THREE.WebGLRenderer, hour: number, focus: THREE.Vector3, size: number) {
    const cam = this.sun.shadow.camera, wide = this.better ? Math.min(92, Math.max(16, size)) : 92;
    if (cam.right !== wide) { cam.left = cam.bottom = -wide; cam.right = cam.top = wide; cam.updateProjectionMatrix(); }
    // The coarser the shadows, the further they have to stay off what throws them.
    this.sun.shadow.normalBias = this.better ? 0.03 + wide * 0.0009 : 0.06;
    this.sun.shadow.bias = this.better ? -0.0008 - wide * 0.000006 : -0.0004;
    if (!this.better) { this.scene.environment = null; return; }
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sky.sunDirection, 210);
    if (this.envHour !== hour) {
      this.envHour = hour;
      const s = new THREE.Scene(), dome = this.sky.object.children.find((c) => c instanceof THREE.Mesh)!, home = dome.parent!;
      const floor = new THREE.Mesh(new THREE.CircleGeometry(500, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#8f8a5c').multiplyScalar(1 - 0.8 * this.sky.night) }));
      floor.position.y = -6;
      s.add(dome, floor);
      const p = new THREE.PMREMGenerator(renderer);
      this.env?.dispose();
      this.env = p.fromScene(s, 0.02, 0.1, 900).texture;
      p.dispose();
      home.add(dome);
    }
    this.scene.environment = this.env;
    const n = this.sky.night;
    this.scene.environmentIntensity = 0.62 + n * 0.8;
    this.fill.intensity *= 0.2 + n * 0.3;
    this.sun.intensity *= 1.12;
  }
}
