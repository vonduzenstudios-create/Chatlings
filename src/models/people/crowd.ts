import * as THREE from 'three';
import { GOODS_IDS, noGear, SLOTS, SLUNG, type Clip, type Crowd, type FigureLook, type ItemId, type Slot } from '../../shared';
import { Batch, View } from '../kit/batch';
import { DataTable } from '../kit/dataTexture';
import { LOOK_CELLS, makeMaterials, PEOPLE_MOVE_CELLS, type MaterialSet, type SharedUniforms } from '../kit/material';
import { Sculpt, type Lod } from '../kit/sculpt';
import { BEARDS, EYES, farBody, GLASSES, head, MOUTHS, tears, type Mood } from './body';
import { CLIPS, type AnyClip } from './clips';
import { buildHair } from './hair';
import { BEARD_STYLES, BODIES, BUILDS, EYE_SHAPES, FACES, GLASSES_STYLES, HAIR_STYLES, HEIGHTS, withFeatures, type HairStyle } from './looks';
import { motion, type Track } from './motion';
import { PACKS } from './packs';
import { HAND_TOOLS, hatRim, PLAIN, PUT_AWAY, SHAPES } from './wardrobe';

/** Distances, through a normal lens, at which people get simpler. */
const CLOSE = 14, STREET = 44;
/** Beyond this, people are a few pixels tall and leave no shadow. */
const SHADOWS = 130;
/** In a packed crowd only the nearest this many get full detail, and the nearest this many get street detail. */
const MOST_CLOSE = 60, MOST_STREET = 420;
/** Anyone this near fills much of the picture and always gets full detail. */
const FACE = 5.5;
/** Distances are counted in quarters of a metre. */
const STEPS = 4;

/** How many can wear the same thing before its list has to grow. */
const ROOM = 256;
/** The first instance is never seen. See Batch.introduce. */
const NOBODY = 0;
/** From here on, the number that otherwise says how much tomato is on somebody says how they are tilted. See PEOPLE_PLACE in kit/material.ts. */
const TILTED = 4096;

type Build = (s: Sculpt) => void;

/** One piece of a person (a hat, a head, a pair of shoes) at each level of detail. */
class Part {
  private batches: (Batch | null)[] = [];
  private shades: (Batch | null)[] = [];
  constructor(readonly name: string, private build: Build, private crowd: PeopleCrowd) {}
  /** The shape that is seen. */
  batch(lod: Lod) { return this.get(this.batches, lod, 'seen'); }
  /** The shape that casts the shadow. */
  shade(lod: Lod) { return this.get(this.shades, lod, 'shadow'); }

  private get(from: (Batch | null)[], lod: Lod, use: 'seen' | 'shadow'): Batch | null {
    let b = from[lod];
    if (b === undefined) {
      const g = buildPart(this.build, lod);
      b = g.index!.count ? new Batch(g, lod === 2 ? this.crowd.farMaterials : this.crowd.materials, use, ROOM) : null;
      from[lod] = b;
      if (b) {
        b.introduce(NOBODY);
        b.mesh.name = `${this.name}_${lod}_${use}`;
        this.crowd.object.add(b.mesh);
        this.crowd.live.push(b);
      }
    }
    return b;
  }
}

export function buildPart(build: Build, lod: Lod): THREE.BufferGeometry {
  const s = new Sculpt(lod, true);
  build(s);
  return s.build();
}

/** What a person is made of, worked out from their look. */
interface Outfit {
  look: FigureLook;
  /** Shown up close and in the street. */
  parts: Part[];
  /** The parts big enough to matter in a shadow. */
  solid: Part[];
  /** Shown from afar on top of the simple body: hats, bags and tools that change the outline. */
  far: Part[];
  held: Part | null;
  heldFor: string | null;
  tool: Part | null;
  /** Inside a cardboard box: only feet show, so the rest is left out. */
  boxed: boolean;
}

interface Person {
  outfit: Outfit;
  visible: boolean;
  clip: AnyClip;
  track: Track;
  time: number;
  speed: number;
  /** The clip being left, and how much of it still shows. */
  oldRow: number;
  old: Track | null;
  oldTime: number;
  oldSpeed: number;
  fade: number;
  fadeLeft: number;
}

const colour = new THREE.Color();

/** Draws every person. Each body part is drawn once for everybody who has it, so crowds stay cheap. */
export class PeopleCrowd implements Crowd {
  readonly object = new THREE.Group();
  readonly materials: MaterialSet;
  readonly farMaterials: MaterialSet;
  /** @internal */ readonly live: Batch[] = [];

  private place = new DataTable(PEOPLE_MOVE_CELLS);
  private look = new DataTable(LOOK_CELLS);
  private uniforms: SharedUniforms;
  private parts = new Map<string, Part>();
  private people: (Person | null)[] = [null];
  private free: number[] = [];
  private away = new Float32Array(64);
  private near = new Uint16Array(STREET * STEPS);
  private view = new View();
  private tracks = motion().tracks;

  constructor() {
    this.object.name = 'crowd';
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.place.uniform, tLook: this.look.uniform, tBones: { value: motion().texture } };
    this.materials = makeMaterials('people', this.uniforms);
    this.farMaterials = makeMaterials('people', this.uniforms, true);
    this.place.set(NOBODY, 0, 0, -5000, 0, 0);
  }

  /** Dresses nobody in everything there is, one thing at a time. */
  *rehearse() {
    const plain = withFeatures({ skin: '#c68a5c', hair: 'short', hairColor: '#4a3020', topColor: '#d9534f', legsColor: '#3f5a7a' });
    const none = noGear();
    const looks: FigureLook[] = [
      ...HAIR_STYLES.map((hair) => ({ hair })), ...FACES.map((face) => ({ face })), ...EYE_SHAPES.map((eyes) => ({ eyes })),
      ...BEARD_STYLES.map((beard) => ({ beard })), ...GLASSES_STYLES.map((glasses) => ({ glasses })),
    ].map((one) => ({ appearance: { ...plain, ...one }, gear: none }));
    for (const slot of SLOTS) for (const id of Object.keys(SHAPES[slot]) as ItemId[]) looks.push({ appearance: plain, gear: { ...none, [slot]: id } });
    for (const tool of ['fishing-rod', 'crate', 'phone', 'cardboard-box', 'medic-bag', 'paint-gun', 'paint-splat', 'skateboard'] as const) looks.push({ appearance: plain, gear: none, tool });
    for (const pack of [...GOODS_IDS, 'blanket'] as const) looks.push({ appearance: plain, gear: none, pack });
    for (const slung of Object.keys(SLUNG) as ItemId[]) looks.push({ appearance: plain, gear: none, slung });
    // Every way that a hat can press on every kind of hair.
    const hats = new Map((Object.keys(SHAPES.hat) as ItemId[]).map((id) => [hatRim(id), id]));
    for (const hat of hats.values()) for (const hair of HAIR_STYLES) looks.push({ appearance: { ...plain, hair }, gear: { ...none, hat } });

    const { far, bare } = { far: this.part('far', farBody), bare: this.dress(NOBODY, looks[0]) };
    yield* make([far], [2], [2]);
    for (const clip of Object.keys(CLIPS) as AnyClip[]) {
      yield* make([this.mouth(CLIPS[clip].mood)], [0, 1], []);
      yield* make([this.inHand(bare, clip)], [0, 1, 2], [1, 2]);
    }
    yield* make([this.part('tears', tears), this.part('tool_line', HAND_TOOLS.line)], [0, 1], []);
    for (const look of looks) {
      const { parts, solid, far, held, tool } = this.dress(NOBODY, look);
      yield* make(parts, [0, 1], []);
      yield* make(solid, [], [1]);
      yield* make(far, [2], [2]);
      yield* make([held, tool], [0, 1, 2], [1, 2]);
    }
  }

  private part(name: string, build: Build): Part {
    let p = this.parts.get(name);
    if (!p) this.parts.set(name, (p = new Part(name, build, this)));
    return p;
  }

  add(look: FigureLook): number {
    const i = this.free.pop() ?? this.people.length;
    this.place.ensure(i + 1);
    this.look.ensure(i + 1);
    this.setStain(i, 0);
    // Everybody starts somewhere else in the animation, so crowds never move in step.
    const start = ((i * 0.618034) % 1) * CLIPS.idle.seconds;
    this.people[i] = { outfit: this.dress(i, look), visible: true, clip: 'idle', track: this.tracks.idle, time: start, speed: 1, oldRow: 0, old: null, oldTime: 0, oldSpeed: 1, fade: 0, fadeLeft: 0 };
    this.place.set(i, 0, 0, 0, 0, 0);
    return i;
  }

  remove(i: number) {
    if (!this.people[i]) return;
    this.people[i] = null;
    this.free.push(i);
  }

  setLook(i: number, look: FigureLook) {
    const p = this.people[i];
    if (p) p.outfit = this.dress(i, look);
  }

  /** Changes how brightly someone flashes white, 0 to 1. For hits and for finding rare loot. */
  setFlash(i: number, flash: number) {
    const o = this.place.offset(i, 2);
    this.place.data[o + 1] = flash;
    this.place.touch(i);
  }

  /** Changes how much tomato is on someone, 0 to 1. */
  setStain(i: number, stain: number) {
    // On a ride this number says how they are tilted, see setTransform.
    const at = this.place.offset(i, 2) + 3;
    if (this.place.data[at] >= TILTED) return;
    this.place.data[at] = stain;
    this.place.touch(i);
  }

  private dress(i: number, look: FigureLook): Outfit {
    const { appearance: a, gear, tool } = look;
    const shape = nth(FACES, a.face), eyes = nth(EYE_SHAPES, a.eyes);
    const beard = nth(BEARD_STYLES, a.beard), glasses = nth(GLASSES_STYLES, a.glasses);

    const style = ((HAIR_STYLES as readonly string[]).includes(a.hair) ? a.hair : 'short') as HairStyle;
    const rim = hatRim(gear.hat);
    const parts: Part[] = [
      this.part(`head_${shape}`, (s) => head(s, shape)),
      this.part(`eyes_${eyes}`, EYES[eyes]),
      rim === null ? this.part(`hair_${style}`, (s) => buildHair(s, style)) : this.part(`hair_${style}_${rim}`, (s) => buildHair(s, style, rim)),
    ];
    if (beard) parts.push(this.part(`beard_${beard}`, BEARDS[beard]));
    if (glasses) parts.push(this.part(`glasses_${glasses}`, GLASSES[glasses]));

    const boxed = tool === 'cardboard-box';
    if (boxed) parts.length = 0;
    const far: Part[] = [];
    const worn = (slot: Slot) => {
      const id = gear[slot];
      const build = id ? SHAPES[slot][id] : undefined;
      return id && build ? this.part(id, build) : null;
    };
    for (const slot of SLOTS) {
      if (slot === 'held' || (boxed && slot !== 'feet' && slot !== 'legs')) continue;
      // A trade pack goes where their own bag or cape would be.
      const item = slot === 'back' && look.pack ? this.part(`pack_${look.pack}`, PACKS[look.pack]) : worn(slot);
      const plain = PLAIN[slot];
      if (item) parts.push(item);
      else if (plain) parts.push(this.part(`plain_${slot}`, plain));
      if (item && (slot === 'hat' || slot === 'back')) far.push(item);
    }

    const slung = look.slung && PUT_AWAY[look.slung];
    // The medic's bag hangs on the same hip.
    if (slung && !boxed && !(tool === 'medic-bag' && SLUNG[look.slung!] === 'hip')) {
      const part = this.part(`slung_${look.slung}`, slung);
      parts.push(part);
      far.push(part);
    }

    const paint = (cell: number, hex: string | number) => { colour.set(hex); this.look.set(i, cell, colour.r, colour.g, colour.b, 0); };
    paint(0, a.skin);
    paint(1, a.hairColor);
    paint(2, a.topColor);
    paint(3, a.legsColor);
    paint(4, look.paint ?? 0xf2bd3e);
    // Slots for the far-away body: the main colour of each garment.
    paint(5, gear.top ? mainColour('top', gear.top) : a.topColor);
    paint(6, gear.legs ? mainColour('legs', gear.legs) : a.legsColor);
    paint(7, style === 'bald' ? a.skin : a.hairColor);
    const o = this.place.offset(i, 1);
    this.place.data[o + 3] = size(HEIGHTS, a.height, 1);
    // A cardboard box is the same whoever is in it.
    this.place.set(i, 2, boxed ? 1 : size(BUILDS, a.build, 1), 0, boxed ? 0 : size(BODIES, a.body, 0), this.place.data[o + 7]);

    const held = worn('held');
    return { look, parts, solid: parts.filter((q) => !/^(eyes|glasses)_/.test(q.name)), far, held, heldFor: gear.held, tool: tool ? this.part(`tool_${tool}`, HAND_TOOLS[tool]) : null, boxed };
  }

  setTransform(i: number, x: number, y: number, z: number, yaw: number, tilt = 0, tips = 0) {
    this.place.set(i, 0, x, y, z, yaw);
    // Nobody is tilted and covered in tomato at the same time, so the two share a number.
    const over = Math.round((Math.min(Math.PI, tilt) / Math.PI) * 4095), at = this.place.offset(i, 2) + 3;
    if (over) this.place.data[at] = over * TILTED + (Math.round((tips / (Math.PI * 2)) * 4096) & 4095);
    else if (this.place.data[at] >= TILTED) this.place.data[at] = 0;
  }

  setVisible(i: number, visible: boolean) {
    const p = this.people[i];
    if (p) p.visible = visible;
  }

  play(i: number, clip: AnyClip, o: { fade?: number; speed?: number; from?: number } = {}) {
    const p = this.people[i];
    if (!p) return;
    const before = p.speed;
    p.speed = o.speed ?? 1;
    if (p.clip === clip) return;
    const fade = o.fade ?? 0.22;
    p.old = fade > 0 ? p.track : null;
    p.oldTime = p.time;
    p.oldSpeed = p.track.once ? 0 : before;
    p.fade = p.fadeLeft = fade;
    p.clip = clip;
    p.track = this.tracks[clip];
    p.time = o.from ?? (p.track.once ? 0 : ((i * 0.618034) % 1) * p.track.seconds);
  }

  playing(i: number): { clip: Clip; time: number } | null {
    const p = this.people[i];
    return p ? { clip: p.clip === 'doze' ? 'sleep' : p.clip, time: p.time } : null;
  }

  /** Freezes someone at a moment of a clip, 0 to 1. For portraits and thumbnails. */
  pose(i: number, clip: AnyClip, u: number) {
    this.play(i, clip, { fade: 0, speed: 0 });
    const p = this.people[i];
    if (p) p.time = u * p.track.seconds;
  }

  setNight(night: number) {
    this.uniforms.uNight.value = night;
  }

  update(dt: number) {
    this.uniforms.uTime.value += dt;
    const d = this.place.data;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (!p) continue;
      p.time += dt * p.speed;
      const o = this.place.offset(i, 1);
      d[o] = row(p.track, p.time);
      if (p.fadeLeft > 0 && p.old) {
        p.fadeLeft = Math.max(0, p.fadeLeft - dt);
        p.oldTime += dt * p.oldSpeed;
        d[o + 1] = row(p.old, p.oldTime);
        const k = p.fadeLeft / p.fade;
        d[o + 2] = k * k * (3 - 2 * k);
      } else d[o + 2] = 0;
      this.place.touch(i);
    }
    this.place.flush();
    this.look.flush();
  }

  /** Sets where someone is in their current clip, in seconds. */
  setTime(i: number, seconds: number) {
    const p = this.people[i];
    if (p) p.time = seconds;
  }

  /** With no camera, everyone is drawn close up. */
  /** `pixels` is how tall the picture is on screen: a small picture needs less detail. */
  prepare(camera?: THREE.Camera, pixels?: number) {
    if (camera) this.view.set(camera, pixels);
    for (const b of this.live) b.clear();
    const d = this.place.data;
    const far = this.part('far', farBody);
    if (this.away.length < this.people.length) this.away = new Float32Array(this.people.length * 2);
    this.near.fill(0);
    for (let i = 0; i < this.people.length; i++) {
      this.away[i] = -1;
      if (!this.people[i]?.visible) continue;
      const o = this.place.offset(i, 0);
      const dist = camera ? this.view.distance(d[o], d[o + 1] + 0.9, d[o + 2], 2.2, 'middle') : 0;
      this.away[i] = dist;
      if (dist >= 0 && dist < STREET) this.near[Math.floor(dist * STEPS)]++;
    }
    const close = camera ? Math.max(FACE, this.reach(CLOSE, MOST_CLOSE)) : CLOSE, street = camera ? this.reach(STREET, MOST_STREET) : STREET;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i], dist = this.away[i];
      if (!p || dist < 0) continue;
      const lod: Lod = dist < close ? 0 : dist < street ? 1 : 2;
      const { outfit } = p, clip = CLIPS[p.clip];
      const inHand = this.inHand(outfit, p.clip);
      inHand?.batch(lod)?.push(i);
      // Shadows come from the next simpler shape. Nobody can tell, and it halves the work.
      if (lod === 0) {
        for (const q of outfit.solid) q.shade(1)?.push(i);
        inHand?.shade(1)?.push(i);
      } else if (dist < SHADOWS) {
        if (!outfit.boxed) far.shade(2)?.push(i);
        for (const q of outfit.far) q.shade(2)?.push(i);
        inHand?.shade(2)?.push(i);
      }
      if (lod === 2) {
        if (!outfit.boxed) far.batch(2)?.push(i);
        for (const q of outfit.far) q.batch(2)?.push(i);
      } else {
        for (const q of outfit.parts) q.batch(lod)?.push(i);
        if (!outfit.boxed) this.mouth(clip.mood).batch(lod)?.push(i);
      }
      if (p.clip === 'sob' && lod < 2 && !outfit.boxed) this.part('tears', tears).batch(lod)?.push(i);
      if (p.clip === 'fish' && lod < 2) this.part('tool_line', HAND_TOOLS.line).batch(lod)?.push(i);
    }
    for (const b of this.live) b.done();
  }

  /** How far out a level of detail goes: up to `limit`, or less when more than `most` people stand within it. */
  private reach(limit: number, most: number): number {
    let sum = 0;
    for (let k = 0; k < limit * STEPS; k++) if ((sum += this.near[k]) > most) return k / STEPS;
    return limit;
  }

  private mouth(mood: Mood) {
    return this.part(`mouth_${mood}`, MOUTHS[mood]);
  }

  /** What the hands hold: the activity's tool first, then a tool the clip needs, then their own item. */
  private inHand(outfit: Outfit, clip: AnyClip): Part | null {
    const c = CLIPS[clip];
    // A phone goes in the pocket when the hands are needed. Other tools stay.
    if (outfit.tool) return c.empty && outfit.look.tool === 'phone' ? null : outfit.tool;
    if (clip === 'fish') return outfit.heldFor?.includes('rod') ? outfit.held : this.part('tool_fishing-rod', HAND_TOOLS['fishing-rod']);
    if (c.tool) return HAND_TOOLS[c.tool] ? this.part(`tool_${c.tool}`, HAND_TOOLS[c.tool]) : null;
    return c.empty ? null : outfit.held;
  }
}

/** Makes shapes that aren't there yet, one at each step: at these levels to be seen, and at those for the shadow. */
function* make(parts: (Part | null)[], seen: Lod[], shadow: Lod[]) {
  for (const q of parts) if (q) {
    for (const lod of seen) yield void q.batch(lod);
    for (const lod of shadow) yield void q.shade(lod);
  }
}

/** Where an option is in its list. Anything unknown counts as the first one. */
const nth = (list: readonly string[], id: string) => Math.max(0, list.indexOf(id));
const size = (sizes: Record<string, number>, id: string, otherwise: number) => sizes[id] ?? otherwise;

/** Row of the animation texture for a clip at a time. */
function row(k: Track, time: number): number {
  const f = (time / k.seconds) * k.frames;
  return k.first + (k.once ? Math.min(k.frames, f) : ((f % k.frames) + k.frames) % k.frames);
}

const mains = new Map<string, number>();
/** The colour that covers most of a garment, for drawing it from afar. */
function mainColour(slot: Slot, id: string): number {
  let hex = mains.get(id);
  if (hex === undefined) {
    const build = SHAPES[slot][id];
    hex = build ? averageColour(buildPart(build, 1)) : 0x888888;
    mains.set(id, hex);
  }
  return hex;
}

function averageColour(g: THREE.BufferGeometry): number {
  const pos = g.getAttribute('position'), col = g.getAttribute('aColor'), idx = g.index!;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const sum = new THREE.Color(0, 0, 0);
  let total = 0;
  for (let i = 0; i < idx.count; i += 3) {
    const q = idx.getX(i);
    a.fromBufferAttribute(pos, q);
    b.fromBufferAttribute(pos, idx.getX(i + 1)).sub(a);
    c.fromBufferAttribute(pos, idx.getX(i + 2)).sub(a);
    const area = b.cross(c).length();
    sum.r += col.getX(q) * area;
    sum.g += col.getY(q) * area;
    sum.b += col.getZ(q) * area;
    total += area;
  }
  return sum.multiplyScalar(1 / Math.max(1e-6, total)).getHex();
}
