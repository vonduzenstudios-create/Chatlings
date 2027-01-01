import * as THREE from 'three';
import { GRADES, ITEMS, type Grade, type ItemId, type Models, type Slot } from '../../shared';
import type { Person } from '../feed';
import type { ShowOff } from '../sim/character';
import type { Celebration } from './celebration';

/** What people have just found, floating over their heads: it rises, turns and glows, then comes down to be worn. */

const GLOW: Record<Grade, THREE.Color> = {
  Common: new THREE.Color('#fff0c4'), Uncommon: new THREE.Color('#6fe07a'), Rare: new THREE.Color('#58b4ff'),
  Epic: new THREE.Color('#c77dff'), Legendary: new THREE.Color('#ffb52e'),
};
/** 0 for Common up to 4 for Legendary. */
export const gradeColor = (grade: number) => GLOW[GRADES[grade]];
const WHITE = new THREE.Color('#ffffff');
/** How far the rays reach, in metres, and how clearly they show. */
const RAYS: Record<Grade, [reach: number, strength: number]> = { Common: [0.85, 0.5], Uncommon: [0.95, 0.65], Rare: [1.1, 0.8], Epic: [1.3, 0.92], Legendary: [1.55, 1] };

/** Height of the middle of the item. Hands reach to about 1.9 m. */
const FLOATS_AT = 2.42;
const RISE = 1.1;
const COME_DOWN = 0.7;
/** Seconds for one turn. */
const TURN = 3.4;
/** The longest side of an item on show. Small things are made bigger, so that people can see what they are. */
const SIZE = 0.78, BIGGEST = 2.2;
/** Nobody can make out a find from further than this. */
const TOO_FAR = 90;
/** On a busy evening only this many float at once, and whoever the main camera is on. */
const MOST = 40;
/** Hats and shoes lean a little as they turn, or a camera at eye level would only see their edge. */
const LEAN: Partial<Record<Slot, number>> = { hat: 0.3, feet: 0.4 };
/** Where on the body each kind of thing ends up. */
const WORN_AT: Record<Slot, number> = { hat: 1.6, top: 0.85, legs: 0.45, feet: 0.12, back: 0.95, held: 0.7 };

export interface Exhibit { item: ItemId; object: THREE.Group; item3d: THREE.Object3D; paints: THREE.MeshStandardMaterial[]; halo: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> }

export class Finds {
  readonly object = new THREE.Group();
  private shown = new Map<number, { exhibit: Exhibit; show: ShowOff; since: number }>();
  /** When the main camera last turned to each find. */
  private revealed = new Map<number, number>();
  /** Making an item's shape takes a moment, so each is kept for the next one who finds it. */
  private spare = new Map<ItemId, Exhibit[]>();

  constructor(private models: Models, private celebration: Celebration) {}

  /** Start from the beginning, because somebody has only just begun to look. */
  reveal(id: number, time: number) {
    this.revealed.set(id, time);
    const s = this.shown.get(id);
    if (s) s.since = time;
  }

  update(time: number, people: readonly Person[], eyes: readonly THREE.Vector3[], taller: (id: number) => number) {
    for (const [id, s] of this.shown) if (people[id].show?.at !== s.show.at || time >= s.show.until || !people[id].visible) this.putAway(id, people[id], time);
    for (const p of people) {
      const { show } = p;
      if (!show || time >= show.until || !p.visible) continue;
      let s = this.shown.get(p.id);
      if (!s) {
        if (this.shown.size >= MOST && !this.revealed.has(p.id)) continue;
        if (!eyes.some((e) => Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z) < TOO_FAR)) continue;
        this.shown.set(p.id, (s = { exhibit: this.take(show.item), show, since: Math.max(show.at, this.revealed.get(p.id) ?? 0) }));
      }
      this.pose(s.exhibit, p, show, time, time - s.since, taller(p.id));
    }
  }

  private pose({ object, item3d, paints, halo, item }: Exhibit, p: Person, show: ShowOff, time: number, age: number, taller: number) {
    const { slot } = ITEMS[item];
    const up = overshoot(Math.min(1, Math.max(0, age / RISE)));
    const down = smooth(1 - (show.until - time) / COME_DOWN);
    const height = THREE.MathUtils.lerp(1.1 + (FLOATS_AT + taller - 1.1) * up + Math.sin(time * 2.1) * 0.045, WORN_AT[slot] * (1 + taller / 1.7), down);
    object.position.set(p.x, p.y + height, p.z);
    item3d.scale.setScalar(Math.max(0.01, Math.min(1, up) * (1 - down * 0.75)));
    // Best side first, with a quick spin on the way up.
    item3d.rotation.y = p.yaw + (age / TURN) * Math.PI * 2 - (1 - smooth(age / RISE)) * 5;
    const shine = Math.min(1, Math.max(0, age / RISE)) * (1 - down);
    for (const m of paints) m.emissiveIntensity = shine * (0.55 + 0.12 * Math.sin(time * 3));
    halo.material.uniforms.shine.value = shine;
    halo.material.uniforms.time.value = time;
  }

  private putAway(id: number, p: Person, time: number) {
    const { exhibit, show } = this.shown.get(id)!;
    this.shown.delete(id);
    this.revealed.delete(id);
    exhibit.object.visible = false;
    const { item } = exhibit;
    this.spare.set(item, [...(this.spare.get(item) ?? []), exhibit]);
    if (show.wears && p.visible && time - show.until < 1 && time >= show.until - 0.3)
      this.celebration.burst({ x: p.x, y: p.y + WORN_AT[ITEMS[item].slot], z: p.z }, time, GLOW[ITEMS[item].grade], 0.12);
  }

  /** Has one ready, so that the first find doesn't have to wait for the shaders. */
  rehearse() {
    const exhibit = this.make('straw-hat');
    exhibit.object.visible = false;
    this.spare.set(exhibit.item, [exhibit]);
  }

  private take(item: ItemId): Exhibit {
    const exhibit = this.spare.get(item)?.pop() ?? this.make(item);
    exhibit.object.visible = true;
    return exhibit;
  }

  private make(item: ItemId): Exhibit {
    const exhibit = exhibitOf(this.models, item);
    this.object.add(exhibit.object);
    return exhibit;
  }
}

/** Something on show: turning inside its halo, as large as it has to be for people to see what it is. */
export function exhibitOf(models: Models, item: ItemId): Exhibit {
  const { grade, slot } = ITEMS[item];
  const shape = models.item(item);
  const box = new THREE.Box3().setFromObject(shape), size = box.getSize(new THREE.Vector3());
  const scale = Math.min(BIGGEST, SIZE / Math.max(size.x, size.y, size.z));
  shape.scale.setScalar(scale);
  shape.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-scale);
  const leaning = new THREE.Group().add(shape);
  leaning.rotation.x = LEAN[slot] ?? 0;
  const paints: THREE.MeshStandardMaterial[] = [];
  shape.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
    // It shines in its own colours, with only a hint of its grade.
    o.material.emissive.copy(GLOW[grade]).lerp(WHITE, 0.7);
    paints.push(o.material);
  });
  const [reach, strength] = RAYS[grade];
  const halo = new THREE.Mesh(CARD, haloMaterial(GLOW[grade], reach, strength));
  halo.frustumCulled = false;
  const item3d = new THREE.Group().add(leaning);
  const object = new THREE.Group().add(item3d, halo);
  return { item, object, item3d, paints, halo };
}

const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** Rises a little too far, then settles. */
const overshoot = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;

const CARD = new THREE.PlaneGeometry(2, 2);

/** Slowly turning rays and a few glints. The card always faces the camera, and stands just behind the item. */
function haloMaterial(color: THREE.Color, reach: number, strength: number) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { color: { value: color }, reach: { value: reach }, strength: { value: strength }, shine: { value: 0 }, time: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float reach, shine;
      varying vec2 at;
      void main() {
        at = position.xy;
        vec4 middle = modelViewMatrix * vec4(0., 0., 0., 1.);
        middle.xyz += normalize(middle.xyz) * .5;
        middle.xy += position.xy * reach * (.4 + .6 * shine);
        gl_Position = projectionMatrix * middle;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float strength, shine, time;
      varying vec2 at;
      float glint(vec2 p, float n) {
        float t = time * .55 + n * .37;
        float turn = floor(t) * 2.4 + n * 2.1;
        vec2 d = abs(p - vec2(cos(turn), sin(turn)) * (.42 + .3 * fract(n * .61 + floor(t) * .38)));
        float k = sin(fract(t) * 3.1416);
        return k * smoothstep(.09, 0., d.x + d.y + 9. * sqrt(d.x * d.y));
      }
      void main() {
        float d = length(at);
        if (d > 1.) discard;
        float a = atan(at.y, at.x);
        float rays = .5 + .5 * sin(a * 9. + time * .7);
        rays = mix(rays, .5 + .5 * sin(a * 14. - time * .45), .4);
        float edge = 1. - smoothstep(.25, 1., d);
        float glow = exp(-d * d * 5.) * .85 + pow(rays, 2.2) * edge * .6;
        float glints = 0.;
        for (float n = 0.; n < 6.; n++) glints += glint(at, n);
        float alpha = clamp(glow * strength + glints * edge * 2., 0., 1.) * shine;
        gl_FragColor = vec4(mix(color, vec3(1.), clamp(exp(-d * d * 14.) * .75 + glints, 0., 1.)), alpha);
        #include <colorspace_fragment>
      }`,
  });
}
