import * as THREE from 'three';
import { GOODS_IDS, noGear, SLOTS, SLUNG, type Clip, type Crowd, type FigureLook, type ItemId, type Slot } from '../../shared';
import { garment } from '../fine/cloth';
import { fineMaterials } from '../fine/material';
import { fitOf, shape } from '../fine/shelf';
import { Batch, View } from '../kit/batch';
import { DataTable } from '../kit/dataTexture';
import { HAT, LINE, LOAD, LOOK_CELLS, makeMaterials, PEOPLE_MOVE_CELLS, STEP, type MaterialSet, type SharedUniforms } from '../kit/material';
import { C } from '../kit/paint';
import type { Lod, Sculpt } from '../kit/sculpt';
import { farBody, type Mood } from './body';
import { CLIPS, type AnyClip } from './clips';
import { CREW } from './crew';
import { NO_CLEARING } from './clearing';
import { cutFor, seat } from './fit';
import { HEADS, withFeatures, type HeadId } from './looks';
import { motion, type Track } from './motion';
import { heightOn, ORDINARY, physiqueOf, taller, type Physique } from './physique';
import { PACKS } from './packs';
import { B } from './rig';
import { HAND_TOOLS, PLAIN, PUT_AWAY, SHAPES } from './wardrobe';

/**
 * How detailed somebody is drawn: 0 fills much of the picture, 1 is close by, 2 is across the street, 3 is far away.
 * Clothes and tools are the same for 0 and 1. Heads, hands and plain clothes have a shape of their own for each.
 */
type Level = 0 | 1 | 2 | 3;
const LOD: Record<Level, Lod> = { 0: 0, 1: 0, 2: 1, 3: 2 };

/** Distances, through a normal lens, at which people get simpler. */
const FACES = 5, CLOSE = 14, STREET = 44;
/** Beyond this, people are a few pixels tall and leave no shadow. */
const SHADOWS = 130;
/** In a packed crowd only the nearest this many get each of those. */
const MOST_FACES = 16, MOST_CLOSE = 60, MOST_STREET = 420;
/** Anyone this near is always drawn close up. */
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
  private batches: (Batch | null | undefined)[] = [];
  private shades: (Batch | null | undefined)[] = [];
  /** `make` gives the shape for a level, or null when there is none. A shape that is still being fetched is asked for again. */
  constructor(readonly name: string, private make: (level: Level) => THREE.BufferGeometry | null, private crowd: PeopleCrowd, private fetched: boolean) {}
  /** The shape that is seen. */
  batch(level: Level) { return this.get(this.batches, level, 'seen'); }
  /** The shape that casts the shadow. */
  shade(level: Level) { return this.get(this.shades, level, 'shadow'); }

  private get(from: (Batch | null | undefined)[], level: Level, use: 'seen' | 'shadow'): Batch | null {
    // Clothes look the same at the first two levels.
    const at = this.fetched ? level : LOD[level];
    let b = from[at];
    if (b === undefined) {
      const g = this.make(level);
      if (!g && this.fetched) return level === 0 ? this.get(from, 1, use) : null;
      b = g?.index!.count ? new Batch(g, level === 3 ? this.crowd.farMaterials : this.crowd.materials, use, ROOM) : null;
      from[at] = b;
      if (b) {
        b.introduce(NOBODY);
        b.mesh.name = `${this.name}_${at}_${use}`;
        this.crowd.object.add(b.mesh);
        this.crowd.live.push(b);
      }
    }
    return b;
  }
}

/** Marks a hat, so that the graphics card resizes it for the head that it is on. */
function asHat(g: THREE.BufferGeometry) {
  const mat = g.getAttribute('aMat');
  for (let i = 0; i < mat.count; i++) mat.setZ(i, HAT);
  return g;
}
/** Marks a fishing line: the last number says how near the float each point is. */
function asLine(g: THREE.BufferGeometry) {
  const mat = g.getAttribute('aMat'), pos = g.getAttribute('position'), box = g.boundingBox!;
  for (let i = 0; i < mat.count; i++) mat.setZ(i, LINE).setW(i, 255 * Math.min(1, Math.max(0, (pos.getZ(i) - box.min.z) / (box.max.z - box.min.z - 0.08))));
  return g;
}
/** Marks the box that short people stand on at a worktop. It is a metre tall here, and as tall as they need when it is drawn. */
function asStep(g: THREE.BufferGeometry) {
  const mat = g.getAttribute('aMat');
  for (let i = 0; i < mat.count; i++) mat.setZ(i, STEP);
  return g;
}
/** Marks what people hold in front of them with both hands, so that it keeps its shape and is further out on a large belly. */
const LOADS = new Set(['tool_crate', 'tool_bowl']);
function asLoad(g: THREE.BufferGeometry) {
  const mat = g.getAttribute('aMat'), bone = g.getAttribute('aBone');
  for (let i = 0; i < mat.count; i++) if (bone.getX(i) === B.chest) mat.setZ(i, LOAD);
  return g;
}
/** The shape of an item, or of the plain clothes when `id` is null. Null when there is none, or it hasn't been fetched yet. */
export function clothes(slot: Slot, id: ItemId | null, level: Level): THREE.BufferGeometry | null {
  const name = id ?? `plain_${slot}`, build = id ? SHAPES[slot][id] : PLAIN[slot];
  if (level < 3 && DETAILED.has(name)) return shape(name, level) ?? shape(name, 1);
  return build ? garment(name, build, LOD[level], slot) : null;
}
/** What goes round the waist, over the plain shirt. */
const WAISTS = new Set<string>(['kilt', 'pirate-breeches', 'tutu', 'leather-chaps']);
/** What goes round the shins, over the plain trousers. */
const SHINS = new Set<string>(['rubber-boots', 'roller-skates', 'pirate-boots', 'bunny-slippers', 'winged-boots', 'sabatons', 'moon-boots']);
/** Clothes that were worked out beforehand, as the heads and hands were. */
const DETAILED = new Set(['plain_top', 'plain_legs', 'plain_feet', 'knit-sweater', 'work-boots']);

/** What a person is made of, worked out from their look. */
interface Outfit {
  look: FigureLook;
  /** Shown up close and in the street. */
  parts: Part[];
  head: HeadId;
  /** The parts big enough to matter in a shadow. */
  solid: Part[];
  /** Shown from afar on top of the simple body: hats, bags and tools that change the outline. */
  far: Part[];
  held: Part | null;
  heldFor: string | null;
  tool: Part | null;
  /** Inside a cardboard box: only feet show, so the rest is left out. */
  boxed: boolean;
  size: Physique;
}

interface Person {
  outfit: Outfit;
  /** How far they are off the ground just now, for the box under them. */
  raised: number;
  /** How much higher than usual the top of their head is just now. */
  taller: number;
  visible: boolean;
  clip: AnyClip;
  track: Track;
  time: number;
  speed: number;
  /** The clip being left, and how much of it still shows. */
  oldRow: number;
  old: Track | null;
  oldClip: AnyClip;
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

  /** `finest` is the most detail that anybody is drawn with. */
  constructor(private finest: Level = 0) {
    this.object.name = 'crowd';
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, tMove: this.place.uniform, tLook: this.look.uniform, tBones: { value: motion().texture }, uClear: { value: new THREE.Vector4() }, uClearTo: { value: 0 }, uSplat: { value: 0 } };
    this.materials = fineMaterials('people', this.uniforms);
    this.farMaterials = makeMaterials('people', this.uniforms, true);
    this.place.set(NOBODY, 0, 0, -5000, 0, 0);
  }

  /** Dresses nobody in everything there is, one thing at a time. */
  *rehearse() {
    const plain = withFeatures({ skin: '#c68a5c', head: 'quiff', hairColor: '#4a3020', topColor: '#d9534f', legsColor: '#3f5a7a' });
    const none = noGear();
    const looks: FigureLook[] = HEADS.map((head) => ({ appearance: { ...plain, head }, gear: none }));
    for (const slot of SLOTS) for (const id of Object.keys(SHAPES[slot]) as ItemId[]) looks.push({ appearance: plain, gear: { ...none, [slot]: id } });
    for (const tool of ['fishing-rod', 'crate', 'phone', 'cardboard-box', 'medic-bag', 'paint-gun', 'paint-splat', 'skateboard'] as const) looks.push({ appearance: plain, gear: none, tool });
    looks.push({ appearance: plain, gear: none, crew: true });
    for (const pack of [...GOODS_IDS, 'blanket'] as const) looks.push({ appearance: plain, gear: none, pack });
    for (const slung of Object.keys(SLUNG) as ItemId[]) looks.push({ appearance: plain, gear: none, slung });
    // Every way that a hat can press on everybody's hair.
    for (const head of HEADS) for (const hat of ['wool-cap', 'headband', 'party-hat', 'beast-skull', 'frog-hood'] as const) looks.push({ appearance: { ...plain, head }, gear: { ...none, hat } });

    const bare = this.dress(NOBODY, looks[0]), far = this.made('far', farBody);
    yield* make([far], [3], [3]);
    for (const head of HEADS) for (const mood of new Set(Object.values(CLIPS).map((c) => c.mood))) yield* make([this.mouth(head, mood)], [0, 1], []);
    for (const clip of Object.keys(CLIPS) as AnyClip[]) yield* make([this.inHand(bare, clip)], [0, 2, 3], [2, 3]);
    yield* make([this.line(), this.step()], [0, 2], []);
    for (const look of looks) {
      const { parts, solid, far, held, tool, head } = this.dress(NOBODY, look);
      yield* make([...parts, this.tears(head)], [0, 1, 2], []);
      yield* make(solid, [], [2]);
      yield* make(far, [3], [3]);
      yield* make([held, tool], [0, 2, 3], [2, 3]);
    }
  }

  /** A part made on the spot from simple shapes. */
  private made(name: string, build: Build, slot?: Slot): Part {
    return this.part(name, (level) => { const g = garment(name, build, LOD[level], slot); return slot === 'hat' ? asHat(g) : LOADS.has(name) ? asLoad(g) : g; }, false);
  }
  /** A part that was worked out beforehand, see fine/shelf.ts. */
  private fetched(name: string): Part {
    return this.part(name, (level) => shape(name, level), true);
  }
  private line(): Part { return this.part('tool_line', (level) => asLine(garment('tool_line', HAND_TOOLS.line, LOD[level])), false); }
  private step(): Part { return this.part('step', (level) => asStep(garment('crate', stepBox, LOD[level])), false); }
  private part(name: string, make: (level: Level) => THREE.BufferGeometry | null, fetched: boolean): Part {
    let p = this.parts.get(name);
    if (!p) this.parts.set(name, (p = new Part(name, make, this, fetched)));
    return p;
  }

  add(look: FigureLook): number {
    const i = this.free.pop() ?? this.people.length;
    this.place.ensure(i + 1);
    this.look.ensure(i + 1);
    this.setStain(i, 0);
    // Everybody starts somewhere else in the animation, so crowds never move in step.
    const start = ((i * 0.618034) % 1) * CLIPS.idle.seconds;
    this.people[i] = { outfit: this.dress(i, look), raised: 0, taller: 0, visible: true, clip: 'idle', track: this.tracks.idle, time: start, speed: 1, oldRow: 0, old: null, oldClip: 'idle', oldTime: 0, oldSpeed: 1, fade: 0, fadeLeft: 0 };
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

  /** Changes how much of someone has come apart, 0 to 1. It shares a number with the flash, which stops at 1. */
  setGone(i: number, share: number) { this.setFlash(i, share > 0 ? GONE + Math.min(1, share) : 0); }

  /** What everybody's stains are made of: 0 is tomato, 1 water and 2 snow. */
  setSplat(kind: number) { this.uniforms.uSplat!.value = kind; }

  /** Changes how much tomato, water or snow is on someone, 0 to 1. */
  setStain(i: number, stain: number) {
    // On a ride this number says how they are tilted, see setTransform.
    const at = this.place.offset(i, 2) + 3;
    if (this.place.data[at] >= TILTED) return;
    this.place.data[at] = stain;
    this.place.touch(i);
  }

  /** Changes how much of someone is stone, 0 to 1, from the feet up. Nobody is in tomato at the same time, so the two share a number. */
  setStone(i: number, stone: number) { this.setStain(i, stone > 0 ? 1 + Math.max(0.01, Math.min(1, stone)) : 0); }

  private dress(i: number, look: FigureLook): Outfit {
    const { appearance: a, gear, tool } = look;
    const head = (HEADS as readonly string[]).includes(a.head) ? (a.head as HeadId) : HEADS[0];
    const crew = look.crew && tool !== 'cardboard-box', topping = crew ? 'chef-hat' : gear.hat;
    const fit = fitOf(head), cut = cutFor(topping, fit);
    const parts: Part[] = [this.fetched(`face_${head}`), this.fetched('hands')];
    if (cut) parts.push(this.fetched(`hair_${head}_${cut}`));

    const boxed = tool === 'cardboard-box';
    if (boxed) parts.length = 0;
    const far: Part[] = boxed ? [] : [this.fetched(`far_${head}_${cut === 'full' ? 'full' : 'hat'}`)];
    const worn = (slot: Slot) => {
      const id = gear[slot];
      if (id && DETAILED.has(id)) return this.fetched(id);
      const build = id ? SHAPES[slot][id] : undefined;
      return id && build ? this.made(id, build, slot) : null;
    };
    for (const slot of SLOTS) {
      if (slot === 'held' || (boxed && slot !== 'feet' && slot !== 'legs')) continue;
      // A trade pack goes where their own bag or cape would be.
      if (slot === 'hat' && crew) { const toque = this.made('crew_hat', CREW.hat, 'hat'); parts.push(toque, this.made('crew_apron', CREW.apron)); far.push(toque); continue; }
      const item = slot === 'back' && look.pack ? this.made(`pack_${look.pack}`, PACKS[look.pack]) : worn(slot);
      if (item) parts.push(item);
      else if (slot === 'top' && gear.legs && WAISTS.has(gear.legs)) parts.push(this.fetched('tucked_top'));
      else if (slot === 'legs' && gear.feet && SHINS.has(gear.feet)) parts.push(this.fetched('narrow_legs'));
      else if (PLAIN[slot]) parts.push(this.fetched(`plain_${slot}`));
      if (item && (slot === 'hat' || slot === 'back')) far.push(item);
    }

    const slung = look.slung && PUT_AWAY[look.slung];
    // The medic's bag hangs on the same hip.
    if (slung && !boxed && !(tool === 'medic-bag' && SLUNG[look.slung!] === 'hip')) {
      const part = this.made(`slung_${look.slung}`, slung);
      parts.push(part);
      far.push(part);
    }

    // Beside each colour lies a number that says how their hat sits.
    const hat = topping ? seat(topping, fit) : [];
    const paint = (cell: number, hex: string | number) => { colour.set(hex); this.look.set(i, cell, colour.r, colour.g, colour.b, hat[cell] ?? 0); };
    paint(0, a.skin);
    paint(1, a.hairColor);
    paint(2, a.topColor);
    paint(3, a.legsColor);
    paint(4, look.paint ?? 0xf2bd3e);
    // Slots for the far-away body: the main colour of each garment.
    paint(5, gear.top ? mainColour('top', gear.top) : a.topColor);
    paint(6, gear.legs ? mainColour('legs', gear.legs) : a.legsColor);
    // A cardboard box is the same whoever is in it.
    const size = boxed ? ORDINARY : physiqueOf(a);
    this.place.set(i, 2, size.leg, 0, size.arm, this.place.data[this.place.offset(i, 2) + 3]);
    this.place.set(i, 3, size.upper, size.head, size.foot, 0);
    this.place.data[this.place.offset(i, 1) + 3] = size.legs;
    this.look.data[this.look.offset(i, 6) + 3] = size.rear;
    this.look.set(i, 7, size.shoulder, size.waist, size.hip, size.belly);

    const held = worn('held');
    return { look, head, parts, solid: parts, far, held, heldFor: gear.held, tool: tool ? this.made(`tool_${tool}`, HAND_TOOLS[tool]) : null, boxed, size };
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
    p.oldClip = p.clip;
    p.oldTime = p.time;
    p.oldSpeed = p.track.once ? 0 : before;
    p.fade = p.fadeLeft = fade;
    p.clip = clip;
    p.track = this.tracks[clip];
    p.time = o.from ?? (p.track.once ? 0 : ((i * 0.618034) % 1) * p.track.seconds);
  }

  taller(i: number): number { return this.people[i]?.taller ?? 0; }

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
      let { hips } = p.track;
      const { size } = p.outfit, now = settle(size, p.clip, p.track, p.time), hurry = CLIPS[p.clip].strides ? size.legs ** -0.6 : 1;
      p.time += dt * p.speed * hurry;
      const o = this.place.offset(i, 1);
      d[o] = row(p.track, p.time);
      if (p.fadeLeft > 0 && p.old) {
        p.fadeLeft = Math.max(0, p.fadeLeft - dt);
        p.oldTime += dt * p.oldSpeed;
        d[o + 1] = row(p.old, p.oldTime);
        const k = p.fadeLeft / p.fade;
        d[o + 2] = k * k * (3 - 2 * k);
        const before = settle(size, p.oldClip, p.old, p.oldTime);
        now.legs += (before.legs - now.legs) * d[o + 2];
        now.up += (before.up - now.up) * d[o + 2];
        hips += (p.old.hips - hips) * d[o + 2];
      } else d[o + 2] = 0;
      p.taller = taller({ legs: now.legs, upper: size.upper, head: size.head }, { hips, up: now.up });
      d[o + 3] = now.legs;
      d[this.place.offset(i, 3) + 3] = p.raised = now.up;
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

  /**
   * With no camera, everyone is drawn close up. `pixels` is how tall the picture is on screen: a small picture needs less detail.
   * Whoever stands in the clearing isn't drawn in this picture.
   */
  prepare(camera?: THREE.Camera, pixels?: number, { x, y, rx, ry, to } = NO_CLEARING) {
    this.uniforms.uClear!.value.set(x, y, rx, ry);
    this.uniforms.uClearTo!.value = to;
    if (camera) this.view.set(camera, pixels);
    for (const b of this.live) b.clear();
    const d = this.place.data;
    const far = this.made('far', farBody);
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
    const faces = camera ? this.reach(FACES, MOST_FACES) : FACES;
    const close = camera ? Math.max(FACE, this.reach(CLOSE, MOST_CLOSE)) : CLOSE, street = camera ? this.reach(STREET, MOST_STREET) : STREET;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i], dist = this.away[i];
      if (!p || dist < 0) continue;
      const level: Level = dist < faces ? this.finest : dist < close ? 1 : dist < street ? 2 : 3;
      const { outfit } = p, clip = CLIPS[p.clip];
      const inHand = this.inHand(outfit, p.clip);
      inHand?.batch(level)?.push(i);
      // Shadows come from a simpler shape. Nobody can tell, and it halves the work. Whoever comes apart has lost theirs half-way.
      const solid = d[this.place.offset(i, 2) + 1] < GONE + 0.45;
      if (solid && level < 2) {
        for (const q of outfit.solid) q.shade(2)?.push(i);
        inHand?.shade(2)?.push(i);
      } else if (solid && dist < SHADOWS) {
        if (!outfit.boxed) far.shade(3)?.push(i);
        for (const q of outfit.far) q.shade(3)?.push(i);
        inHand?.shade(3)?.push(i);
      }
      if (level === 3) {
        if (!outfit.boxed) far.batch(3)?.push(i);
        for (const q of outfit.far) q.batch(3)?.push(i);
        continue;
      }
      for (const q of outfit.parts) q.batch(level)?.push(i);
      // Across the street the mouth is part of the face.
      if (!outfit.boxed && level < 2) this.mouth(outfit.head, clip.mood).batch(level)?.push(i);
      if (p.clip === 'sob' && !outfit.boxed) this.tears(outfit.head).batch(1)?.push(i);
      if (p.clip === 'fish') this.line().batch(level)?.push(i);
      if (CLIPS[p.clip].keeps === 'bench' && p.raised > 0.04) { this.step().batch(level)?.push(i); if (level < 2) this.step().shade(2)?.push(i); }
    }
    for (const b of this.live) b.done();
  }

  /** How far out a level of detail goes: up to `limit`, or less when more than `most` people stand within it. */
  private reach(limit: number, most: number): number {
    let sum = 0;
    for (let k = 0; k < limit * STEPS; k++) if ((sum += this.near[k]) > most) return k / STEPS;
    return limit;
  }

  private mouth(head: HeadId, mood: Mood) { return this.fetched(`mouth_${head}_${mood}`); }
  private tears(head: HeadId) { return this.fetched(`tears_${head}`); }

  /** What the hands hold: the activity's tool first, then a tool the clip needs, then their own item. */
  private inHand(outfit: Outfit, clip: AnyClip): Part | null {
    const c = CLIPS[clip];
    // A phone goes in the pocket when the hands are needed. Other tools stay.
    if (outfit.tool) return c.empty && outfit.look.tool === 'phone' ? null : outfit.tool;
    if (clip === 'fish') return outfit.heldFor?.includes('rod') ? outfit.held : this.made('tool_fishing-rod', HAND_TOOLS['fishing-rod']);
    if (c.tool) return HAND_TOOLS[c.tool] ? this.made(`tool_${c.tool}`, HAND_TOOLS[c.tool]) : null;
    return c.empty ? null : outfit.held;
  }
}

/** Makes shapes that aren't there yet, one at each step: at these levels to be seen, and at those for the shadow. */
function* make(parts: (Part | null)[], seen: Level[], shadow: Level[]) {
  for (const q of parts) if (q) {
    for (const level of seen) yield void q.batch(level);
    for (const level of shadow) yield void q.shade(level);
  }
}

/** From here on the flash says how much of somebody is gone. The shaders know it too, see DISSOLVE. */
const GONE = 2;

/** How high the middle of somebody is who lies down, and how long legs are at most on a seat and on a skateboard. */
const LYING = 0.15, FOLDED = 1.12, SPREAD = 1.4;

/**
 * How long somebody's legs are and how far up they are while they do something. Clips are made for an ordinary body, so whoever isn't one
 * would sink into a seat or float over it, and not reach a rope. See `keeps` in clipKit.ts.
 */
export function settle(size: Physique, clip: AnyClip, k: Track, time: number): { legs: number; up: number } {
  const { keeps, reaches, leaves } = CLIPS[clip], { legs, upper } = size;
  if (keeps === undefined || (legs === 1 && upper === 1)) return { legs, up: 0 };
  if (typeof keeps === 'number' || keeps === 'ground') {
    const there = Math.min(1, reaches ? Math.max(0, time / reaches) : 1, leaves ? Math.max(0, (leaves[1] - time) / (leaves[1] - leaves[0])) : 1);
    // On a seat long legs are folded up out of sight, or they would go through the floor and into whoever sits in front.
    const now = keeps !== 'ground' && keeps < 1 ? legs + (Math.min(legs, keeps < 0.3 ? SPREAD : FOLDED) - legs) * there : legs, at = keeps === 'ground' ? LYING : keeps;
    return { legs: now, up: (at - heightOn({ legs: now, upper }, at, k.hips)) * there };
  }
  const up = k.hands - heightOn(size, k.hands, k.hips);
  if (clip === 'hang') return { legs, up };
  if (keeps !== 'legs' && up > 0) return { legs, up };
  // Long legs bend, or short ones stretch, until the hands are where they should be. At a worktop that goes only part of the way.
  return { legs: legs + (up / k.hips) * (keeps === 'bench' ? 0.6 : 1), up: 0 };
}

/** What short people stand on to reach a worktop. */
function stepBox(s: Sculpt) {
  s.box(0, 0, 0.02, 0.5, 1, 0.42, C.wood, { bevel: 0.02 });
  for (const y of [0.1, 0.78]) s.box(0, y, 0.02, 0.53, 0.12, 0.45, C.woodDark, { bevel: 0.02 });
}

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
    hex = build ? averageColour(garment(id, build, 2)) : 0x888888;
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
