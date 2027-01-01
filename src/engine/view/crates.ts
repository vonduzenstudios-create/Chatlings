import * as THREE from 'three';
import { GRADES, ITEMS, type Field, type ItemId, type Models, type PlaceOptions } from '../../shared';
import { CRATE_FALLS_FOR } from '../arena/battle';
import { treasureOf, type Treasure } from '../arena/weapons';
import type { BattleStatus } from '../feed';
import type { Celebration } from './celebration';
import { exhibitOf, gradeColor, type Exhibit } from './finds';

/**
 * Care packages on screen. What is in one floats over it with its name, in the colour of its grade, and a shaft of light shows
 * from far away where it stands. Its parachute is gone soon after it has landed, and once somebody has been at it, it is an
 * open box with nothing in it.
 */

const SHUT: Record<Treasure, { crate: string; chute: string }> = { Epic: { crate: 'crate_epic', chute: 'chute_epic' }, Legendary: { crate: 'crate_legendary', chute: 'chute_legendary' } };
/** How high up they come into the picture, and the height of their lid. */
const FROM = 42, LID = 1.06;
/** Seconds that the parachute takes to fold up, and that the light takes to go out. */
const FOLDS = 1.5, FADES = 0.45;
/** Over the ground: the middle of what is in it, and its name. */
const FLOATS_AT = 2.2, NAME_AT = 3.3;
/** Larger than a find over somebody's head, because people look at it from further away. */
const LARGE = 1.8;
/** It leans to one side. */
const LEANS = 0.45;
/** It turns this far to either side of whoever looks, in radians, because a blade from the edge is only a line. */
const TURNS = 0.85;
const SHAFT = 46;
const LETTERS = 72;

interface Crate {
  at: PlaceOptions;
  handle: number;
  chute: number | null;
  prize: ItemId | null;
  exhibit: Exhibit | null;
  name: THREE.Sprite | null;
  shaft: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial> | null;
  /** 1 while there is something in it, and then down to 0. */
  shine: number;
}

export class Crates {
  readonly object = new THREE.Group();
  private crates = new Map<number, Crate>();
  private field: Field;
  /** Making one takes a moment, so each is kept for the next crate with the same in it. */
  private spare = new Map<ItemId, Exhibit[]>();
  private names = new Map<ItemId, THREE.SpriteMaterial>();
  private column = new THREE.CylinderGeometry(0.34, 0.5, SHAFT, 12, 1, true).translate(0, SHAFT / 2, 0);

  constructor(private models: Models, private celebration: Celebration) {
    this.field = models.field;
    // Out of sight, but in the scene, so that the first crate doesn't have to wait for the shaders.
    const at = { x: 0, y: -60, z: 0 };
    const first = this.furnish('sun-blade');
    for (const o of [first.exhibit.object, first.name, first.shaft]) o.position.set(at.x, at.y, at.z);
    this.strip({ at: { ...at, yaw: 0 }, handle: -1, chute: null, prize: 'sun-blade', shine: 0, ...first });
    // The letters may not have arrived yet, so names are written again when they are needed.
    this.names.clear();
  }

  update(dt: number, time: number, supplies: BattleStatus['supplies'], heightAt: (x: number, z: number) => number, eye: { x: number; z: number }) {
    const { crates, field } = this;
    const gone = new Set(crates.keys());
    for (const s of supplies) {
      if (s.kind !== 'crate') continue;
      gone.delete(s.id);
      const ground = heightAt(s.x, s.z), left = s.landsAt - time, falling = left > 0;
      let c = crates.get(s.id);
      if (!c) {
        const at = { x: s.x, y: ground, z: s.z, yaw: s.yaw, seed: s.id }, shut = s.prize && SHUT[treasureOf(s.prize)];
        c = {
          at, handle: field.add(shut ? shut.crate : 'crate_empty', at), chute: shut && left > -FOLDS ? field.add(shut.chute, at) : null, prize: s.prize, shine: s.prize ? 1 : 0,
          ...(s.prize ? this.furnish(s.prize) : { exhibit: null, name: null, shaft: null }),
        };
        crates.set(s.id, c);
      }
      if (c.prize && !s.prize) {
        // Somebody has been at it.
        this.celebration.burst({ x: s.x, y: ground + 1.2, z: s.z }, time, gradeColor(GRADES.indexOf(ITEMS[c.prize].grade)), 0.16);
        field.remove(c.handle);
        c.handle = field.add('crate_empty', { ...c.at, y: ground, yaw: s.yaw });
        c.prize = null;
      }
      const { at } = c, was = at.y, turned = at.yaw;
      at.y = ground + (falling ? (FROM * Math.min(left, CRATE_FALLS_FOR)) / CRATE_FALLS_FOR : 0);
      // Swings a little under its parachute, and rattles while somebody tugs at the lid.
      at.yaw = s.yaw + (falling ? Math.sin(time * 1.3) * 0.25 * Math.min(1, left) : s.busy && s.prize ? Math.sin(time * 31) * 0.018 : 0);
      if (at.y !== was || at.yaw !== turned) field.move(c.handle, at);
      if (c.chute !== null) this.fold(c, -left);
      if (c.exhibit) this.pose(c, time, dt, ground, eye);
    }
    for (const id of gone) {
      const c = crates.get(id)!;
      field.remove(c.handle);
      if (c.chute !== null) field.remove(c.chute);
      this.strip(c);
      crates.delete(id);
    }
  }

  /** The parachute, `since` seconds after the landing: it goes soft, drops to one side and is gone. */
  private fold(c: Crate, since: number) {
    const { at } = c, { field } = this;
    if (since >= FOLDS) {
      field.remove(c.chute!);
      c.chute = null;
      return;
    }
    const k = Math.max(0, since / FOLDS), soft = k * k * (3 - 2 * k);
    field.move(c.chute!, { ...at, y: at.y + LID * (1 - soft), tilt: soft * 1.35, tips: 0.8, scale: Math.max(0.02, 1 - soft * soft) });
  }

  private pose(c: Crate, time: number, dt: number, ground: number, eye: { x: number; z: number }) {
    const { exhibit, name, shaft, at } = c;
    if (!c.prize) c.shine = Math.max(0, c.shine - dt / FADES);
    if (c.shine === 0) { this.strip(c); return; }
    const { object, item3d, paints, halo } = exhibit!, k = c.shine;
    object.position.set(at.x, at.y + FLOATS_AT + Math.sin(time * 2.1 + at.seed!) * 0.06 + (1 - k) * 0.5, at.z);
    object.scale.setScalar(LARGE * (0.2 + 0.8 * k));
    item3d.rotation.y = Math.atan2(eye.x - at.x, eye.z - at.z) + Math.sin(time * 1.5 + at.seed!) * TURNS;
    for (const m of paints) m.emissiveIntensity = k * (0.28 + 0.08 * Math.sin(time * 3));
    halo.material.uniforms.shine.value = k;
    halo.material.uniforms.time.value = time;
    name!.position.set(at.x, at.y + NAME_AT, at.z);
    name!.visible = k > 0.6;
    shaft!.position.set(at.x, ground, at.z);
    shaft!.material.uniforms.strength.value = k;
    shaft!.material.uniforms.time.value = time;
  }

  private furnish(item: ItemId) {
    let exhibit = this.spare.get(item)?.pop();
    if (!exhibit) {
      exhibit = exhibitOf(this.models, item);
      exhibit.halo.material.uniforms.reach.value *= LARGE;
      // Not so bright that the thing itself is lost in it.
      exhibit.halo.material.uniforms.strength.value *= 0.7;
      for (const shape of exhibit.item3d.children) shape.rotation.z = LEANS;
    }
    const name = new THREE.Sprite(this.nameOf(item));
    // Over the light, not behind it.
    name.renderOrder = 4;
    const high = 0.46;
    name.scale.set(high * name.material.userData.wide, high, 1);
    const shaft = new THREE.Mesh(this.column, shaftMaterial(gradeColor(GRADES.indexOf(ITEMS[item].grade))));
    shaft.frustumCulled = false;
    shaft.renderOrder = 2;
    this.object.add(exhibit.object, name, shaft);
    return { exhibit, name, shaft };
  }

  private strip(c: Crate) {
    if (!c.exhibit) return;
    const { item } = c.exhibit;
    this.object.remove(c.exhibit.object, c.name!, c.shaft!);
    c.shaft!.material.dispose();
    this.spare.set(item, [...(this.spare.get(item) ?? []), c.exhibit]);
    c.exhibit = c.name = c.shaft = null;
  }

  /** "Sun blade", on a dark plate with a rim in the colour of its grade. */
  private nameOf(item: ItemId): THREE.SpriteMaterial {
    let m = this.names.get(item);
    if (m) return m;
    const { name, grade } = ITEMS[item], words = name[0].toUpperCase() + name.slice(1), font = `700 ${LETTERS * 0.6}px "Barlow Semi Condensed", sans-serif`;
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!;
    g.font = font;
    canvas.width = Math.ceil(g.measureText(words).width + LETTERS * 0.9);
    canvas.height = LETTERS;
    const color = `#${gradeColor(GRADES.indexOf(grade)).getHexString()}`;
    g.beginPath();
    g.roundRect(3, 3, canvas.width - 6, LETTERS - 6, LETTERS * 0.3);
    g.fillStyle = 'rgba(24, 18, 38, .86)';
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = color;
    g.stroke();
    Object.assign(g, { font, textAlign: 'center', textBaseline: 'middle', fillStyle: '#ffffff' });
    g.fillText(words, canvas.width / 2, LETTERS * 0.53);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false });
    m.userData.wide = canvas.width / LETTERS;
    this.names.set(item, m);
    return m;
  }
}

/** Brightest at the foot, and wider from far away, where it would be thinner than a pixel. */
function shaftMaterial(color: THREE.Color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { color: { value: color }, strength: { value: 0 }, time: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 at; varying vec3 n, eye;
      void main() {
        at = uv;
        vec4 base = modelViewMatrix * vec4(0., 0., 0., 1.);
        vec3 p = position; p.xz *= max(1., -base.z / 70.);
        vec4 seen = modelViewMatrix * vec4(p, 1.);
        n = normalize(normalMatrix * normal); eye = normalize(-seen.xyz);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color; uniform float strength, time; varying vec2 at; varying vec3 n, eye;
      void main() {
        float core = pow(abs(dot(normalize(n), normalize(eye))), 1.4);
        float dust = .85 + .15 * sin(at.y * 90. - time * 5.);
        gl_FragColor = vec4(mix(color, vec3(1.), .18 * core), core * dust * strength * .42 * pow(1. - at.y, 1.3));
        #include <colorspace_fragment>
      }`,
  });
}
