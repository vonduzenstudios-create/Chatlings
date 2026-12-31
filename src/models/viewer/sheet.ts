import * as THREE from 'three';
import { ITEMS, noGear, type AnimalClip, type AnimalKind, GuardDogClip, type Clip, type FigureLook, type Gear, type ItemId, type Slot } from '../../shared';
import { Herd } from '../animals';
import { Beast } from '../beast';
import { GuardDog } from '../guardDog';
import { createKraken, createTentacle, HULLS, makeClock, ShipModel, STAGES, type ShipType } from '../ships';
import { createCheese } from '../solo';
import { ANIMALS, BEAST, MODELS, type BeastClip, type ModelId } from '../catalogue';
import { createFigure, createItem } from '../figure';
import { fetchPeople } from '../fine/shelf';
import { rng } from '../kit/rng';
import type { Lod } from '../kit/sculpt';
import { CLIPS } from '../people/clips';
import { PeopleCrowd } from '../people/crowd';
import { HAIR_COLORS, HEADS, SHIRT_COLORS, SKIN_COLORS, TROUSER_COLORS, withFeatures } from '../people/looks';
import { WorldField, buildModel } from '../world/field';
import { RECIPES } from '../world/registry';
import { Stage } from './stage';
import { BRIDGE_PARTS } from '../../engine/bridges/pieces';
import { BRIDGES, onBridge, type BridgeId } from '../../engine/bridges/plan';

/** Contact sheets for checking models. Run `npm run dev` and open models.html, or call these from a script. */

const stage = new Stage();
document.body.append(stage.renderer.domElement);
stage.renderer.domElement.style.cssText = 'display:block;max-width:100%';

interface SheetOptions { cell?: number; cols?: number; turn?: number; tilt?: number; night?: number; seed?: number; fov?: number; zoom?: number; far?: number }

function world(ids: string[], o: SheetOptions = {}) {
  const cell = o.cell ?? 320, cols = o.cols ?? Math.min(5, ids.length), rows = Math.ceil(ids.length / cols);
  const { renderer, scene } = stage;
  const field = new WorldField();
  scene.add(field.object);
  field.setNight(o.night ?? 0);
  stage.night(o.night ?? 0);
  ids.forEach((id, i) => field.add(id, { x: i * 200, y: 0, z: 0, yaw: 0, seed: (o.seed ?? 1) + i }));
  field.update(1);
  renderer.setSize(cell * cols, cell * rows, false);
  renderer.setScissorTest(true);
  const cam = new THREE.PerspectiveCamera(o.fov ?? 25, 1, 0.1, 5000);
  ids.forEach((id, i) => {
    const m = MODELS[id as ModelId];
    const size = (Math.hypot(m.w, m.d, m.h) / 2) * (o.far ? 1 : 1.02) / (o.zoom ?? 1);
    const at = new THREE.Vector3(i * 200, m.h * 0.46, 0);
    stage.lightAt(at, size);
    stage.frame(cam, at, size * (o.far ?? 1), o.turn ?? 0.6, o.tilt ?? 0.38);
    field.prepare(cam);
    const x = (i % cols) * cell, y = (rows - 1 - Math.floor(i / cols)) * cell;
    renderer.setViewport(x, y, cell, cell);
    renderer.setScissor(x, y, cell, cell);
    renderer.render(scene, cam);
  });
  scene.remove(field.object);
}

interface PersonOptions extends SheetOptions {
  /** Where to look, in metres above the ground, and how much to fit in. */
  at?: number; size?: number;
  /** Moment in the clip, 0 to 1. */
  u?: number;
}
interface Figure { clip?: Clip; gear?: Partial<Gear>; head?: string; tool?: FigureLook['tool']; slung?: ItemId; pack?: FigureLook['pack']; crew?: boolean; /** How much of them is stone, 0 to 1. */ stone?: number; u?: number; seed?: number; look?: Partial<FigureLook['appearance']>; turn?: number }

export function randomLook(seed: number, f: Figure = {}): FigureLook {
  const r = rng(seed * 7919 + 13);
  const appearance = { ...withFeatures({ skin: r.pick(SKIN_COLORS), head: f.head ?? r.pick(HEADS), hairColor: r.pick(HAIR_COLORS), topColor: r.pick(SHIRT_COLORS), legsColor: r.pick(TROUSER_COLORS) }), ...f.look };
  return { appearance, gear: { ...noGear(), ...f.gear }, tool: f.tool, pack: f.pack, slung: f.slung, crew: f.crew };
}

/** One person per cell. */
function people(figures: Figure[], o: PersonOptions = {}) {
  const cell = o.cell ?? 320, cols = o.cols ?? Math.min(6, figures.length), rows = Math.ceil(figures.length / cols);
  const { renderer, scene } = stage;
  const crowd = new PeopleCrowd();
  scene.add(crowd.object);
  crowd.setNight(o.night ?? 0);
  stage.night(o.night ?? 0);
  figures.forEach((f, i) => {
    const who = crowd.add(randomLook(f.seed ?? (o.seed ?? 1) + i, f));
    crowd.setTransform(who, i * 50, 0, 0, 0);
    crowd.pose(who, f.clip ?? 'idle', f.u ?? o.u ?? 0);
    if (f.stone) crowd.setStone(who, f.stone);
  });
  crowd.update(0);
  renderer.setSize(cell * cols, cell * rows, false);
  renderer.setScissorTest(true);
  const cam = new THREE.PerspectiveCamera(o.fov ?? 25, 1, 0.1, 5000);
  figures.forEach((f, i) => {
    const size = o.size ?? 0.98;
    const at = new THREE.Vector3(i * 50, o.at ?? 0.86, 0);
    stage.lightAt(at, Math.max(size, 1));
    stage.frame(cam, at, size * (o.far ?? 1), f.turn ?? o.turn ?? 0.5, o.tilt ?? 0.12);
    crowd.prepare(cam);
    const x = (i % cols) * cell, y = (rows - 1 - Math.floor(i / cols)) * cell;
    renderer.setViewport(x, y, cell, cell);
    renderer.setScissor(x, y, cell, cell);
    renderer.render(scene, cam);
  });
  scene.remove(crowd.object);
}

/**
 * What a crowd costs. n people in full loot stand 1.4 m apart, seen from `away` metres. Gives triangles with
 * shadows, draw calls and the milliseconds of work per frame before the graphics card takes over.
 */
function load(n: number, away: number, draw = true) {
  const { renderer, scene } = stage, crowd = new PeopleCrowd(), r = rng(5), side = Math.ceil(Math.sqrt(n));
  const bySlot = (slot: Slot) => (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].slot === slot);
  const all = Object.fromEntries((['hat', 'top', 'legs', 'feet', 'back', 'held'] as Slot[]).map((slot) => [slot, bySlot(slot)])) as Record<Slot, ItemId[]>;
  scene.add(crowd.object);
  for (let i = 0; i < n; i++) {
    const gear = noGear();
    for (const slot of Object.keys(all) as Slot[]) if (r.chance(0.5)) gear[slot] = r.pick(all[slot]);
    const who = crowd.add(randomLook(i, { gear }));
    crowd.setTransform(who, ((i % side) - side / 2) * 1.4, 0, (Math.floor(i / side) - side / 2) * 1.4, r() * 6);
    crowd.play(who, r.pick(['idle', 'walk', 'punch', 'cheer'] as Clip[]));
  }
  const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 5000), at = new THREE.Vector3(0, 1, 0);
  renderer.setSize(1280, 720, false);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, 1280, 720);
  stage.lightAt(at, side * 0.8);
  cam.position.set(away * 0.5, away * 0.45, away * 0.74);
  cam.lookAt(at);
  crowd.update(0.016);
  crowd.prepare(cam);
  const t0 = performance.now();
  for (let k = 0; k < 30; k++) { crowd.update(0.016); crowd.prepare(cam); }
  const ms = (performance.now() - t0) / 30;
  let triangles = 0, calls = 0;
  if (draw) { renderer.info.autoReset = false; renderer.info.reset(); renderer.render(scene, cam); triangles = renderer.info.render.triangles; calls = renderer.info.render.calls; renderer.info.autoReset = true; }
  scene.remove(crowd.object);
  return { n, away, thousandTriangles: Math.round(triangles / 1000), calls, ms: +ms.toFixed(2) };
}

/** Moments of the beast's clips: [clip, 0 to 1]. */
function beasts(shots: [BeastClip, number][], o: SheetOptions = {}) {
  const cell = o.cell ?? 400, cols = o.cols ?? 4, rows = Math.ceil(shots.length / cols);
  const { renderer, scene } = stage;
  const b = new Beast();
  scene.add(b.object);
  stage.night(o.night ?? 0);
  b.setNight(o.night ?? 0);
  renderer.setSize(cell * cols, cell * rows, false);
  renderer.setScissorTest(true);
  const cam = new THREE.PerspectiveCamera(25, 1, 0.1, 5000), at = new THREE.Vector3(0, 8, -1);
  stage.lightAt(at, 20);
  shots.forEach(([clip, u], i) => {
    b.play('idle', { fade: 0 });
    b.play(clip, { fade: 0 });
    b.update(u * BEAST.clips[clip].seconds);
    stage.frame(cam, at, (o.far ?? 1) * 17, o.turn ?? 0.7, o.tilt ?? 0.2);
    b.prepare(cam);
    const x = (i % cols) * cell, y = (rows - 1 - Math.floor(i / cols)) * cell;
    renderer.setViewport(x, y, cell, cell);
    renderer.setScissor(x, y, cell, cell);
    renderer.render(scene, cam);
  });
  scene.remove(b.object);
  return renderer.info.render.triangles;
}

/** The guard dog, one per cell: [clip, seconds into it, look]. With a person next to it, for size. */
function guardDogs(shots: [GuardDogClip, number, number?, number?][], o: SheetOptions = {}) {
  const cell = o.cell ?? 400, cols = o.cols ?? 4, rows = Math.ceil(shots.length / cols);
  const { renderer, scene } = stage, crowd = new PeopleCrowd();
  stage.night(o.night ?? 0);
  scene.add(crowd.object);
  crowd.pose(crowd.add(randomLook(4)), 'idle', 0.3);
  crowd.setTransform(0, 1.7, 0.04, 0.3, 0.3);
  crowd.update(0);
  renderer.setSize(cell * cols, cell * rows, false);
  renderer.setScissorTest(true);
  const cam = new THREE.PerspectiveCamera(25, 1, 0.1, 5000), at = new THREE.Vector3(0, 1.2, 0.2);
  stage.lightAt(at, 6);
  shots.forEach(([clip, t, look, turn], i) => {
    const dog = new GuardDog();
    scene.add(dog.object);
    dog.setNight(o.night ?? 0);
    dog.play(clip);
    dog.look(look ?? 0);
    for (let k = 0; k < 60; k++) dog.update(t / 60);
    stage.frame(cam, at, (o.far ?? 1) * 2.9, turn ?? o.turn ?? 0.6, o.tilt ?? 0.15);
    dog.prepare(cam);
    crowd.prepare(cam);
    const x = (i % cols) * cell, y = (rows - 1 - Math.floor(i / cols)) * cell;
    renderer.setViewport(x, y, cell, cell);
    renderer.setScissor(x, y, cell, cell);
    renderer.render(scene, cam);
    scene.remove(dog.object);
  });
  scene.remove(crowd.object);
  return renderer.info.render.triangles;
}

/** Animals at a moment of a clip, one per cell: [kind, clip, 0 to 1, seed, turn]. `far` 2 or 3 shows the simpler shapes. */
function animals(shots: [AnimalKind, AnimalClip, number, number?, number?][], o: SheetOptions & { size?: number; lod?: Lod } = {}) {
  const cell = o.cell ?? 260, cols = o.cols ?? 7, rows = Math.ceil(shots.length / cols);
  const { renderer, scene } = stage, herd = new Herd();
  scene.add(herd.object);
  stage.night(o.night ?? 0);
  herd.setNight(o.night ?? 0);
  shots.forEach(([kind, clip, u, seed], i) => { herd.add(kind, seed ?? 0); herd.setTransform(i, i * 20, 0, 0, 0); herd.pose(i, clip, u); });
  herd.update(0);
  renderer.setSize(cell * cols, cell * rows, false);
  renderer.setScissorTest(true);
  const cam = new THREE.PerspectiveCamera(25, 1, 0.01, 5000);
  shots.forEach(([kind, , , , turn], i) => {
    const h = ANIMALS[kind].h, at = new THREE.Vector3(i * 20, h * 0.48, 0), size = h * 0.8 * (o.size ?? 1);
    stage.lightAt(at, Math.max(size, 0.5));
    stage.frame(cam, at, size, turn ?? o.turn ?? 0.7, o.tilt ?? 0.2);
    herd.prepare(cam, o.lod === 2 ? 20 : o.lod === 1 ? 100 : 20000);
    const x = (i % cols) * cell, y = (rows - 1 - Math.floor(i / cols)) * cell;
    renderer.setViewport(x, y, cell, cell);
    renderer.setScissor(x, y, cell, cell);
    renderer.render(scene, cam);
  });
  scene.remove(herd.object);
}

/** Items as worn, one person each, framed on the part of the body where they go. */
function wear(slot: Slot, o: PersonOptions & { clip?: Clip; ids?: ItemId[] } = {}) {
  const frame = { hat: [1.45, 0.5], top: [0.75, 0.62], legs: [0.42, 0.52], feet: [0.16, 0.28], back: [0.9, 0.95], held: [0.85, 1.1] }[slot];
  const ids = o.ids ?? (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].slot === slot);
  people(ids.map((id, i) => ({ gear: { [slot]: id }, seed: i + 3, clip: o.clip })), { at: frame[0], size: frame[1], cols: 7, cell: 260, ...o });
}

/** Every item by itself, as on the website. */
function items(ids = Object.keys(ITEMS) as ItemId[], o: SheetOptions = {}) {
  const cell = o.cell ?? 200, cols = o.cols ?? 8, rows = Math.ceil(ids.length / cols);
  const { renderer, scene } = stage;
  stage.night(0);
  stage.ground.visible = false;
  renderer.setSize(cell * cols, cell * rows, false);
  renderer.setScissorTest(true);
  const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 100);
  ids.forEach((id, i) => {
    const object = createItem(ITEMS[id].slot, id, randomLook(1).appearance);
    if (!object) return;
    if (ITEMS[id].slot === 'held') object.rotation.z = -0.6;
    scene.add(object);
    const ball = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere());
    stage.lightAt(ball.center, Math.max(0.5, ball.radius));
    stage.frame(cam, ball.center, ball.radius * 0.95, o.turn ?? 0.45, o.tilt ?? 0.25);
    const x = (i % cols) * cell, y = (rows - 1 - Math.floor(i / cols)) * cell;
    renderer.setViewport(x, y, cell, cell);
    renderer.setScissor(x, y, cell, cell);
    renderer.render(scene, cam);
    scene.remove(object);
  });
  stage.ground.visible = true;
}

/** One figure from src/models/figure.ts in a scene of its own: gear put on one slot at a time. */
function figure(gear: Partial<Gear> = {}, asleep = false) {
  const { renderer, scene } = stage;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const f = createFigure(randomLook(3).appearance);
  scene.add(f.object);
  for (const [slot, item] of Object.entries(gear)) f.wear(slot as Slot, item);
  f.setAsleep(asleep);
  for (let t = 0; t < 1.5; t += 0.05) f.pose(t);
  const box = new THREE.Box3().setFromObject(f.object);
  renderer.setSize(700, 700, false);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, 700, 700);
  const target = new THREE.Vector3(0, 0.92, 0);
  stage.lightAt(target, 1.2);
  stage.frame(cam, target, 1.08, 0.4, 0.1);
  renderer.render(scene, cam);
  scene.remove(f.object);
  return [box.min.toArray(), box.max.toArray()];
}

/** Models and people together in one picture. Places are [x, z, yaw]; the camera looks at `at` from `size` metres' worth of view. */
function scene(models: [string, number, number, number][], folk: (Figure & { at: [number, number, number] })[], o: SheetOptions & { at?: [number, number, number]; size?: number; width?: number; height?: number; year?: number; snow?: number; cheese?: [number, number, number, number, number, number][] } = {}) {
  const { renderer, scene } = stage;
  const cheeses = (o.cheese ?? []).map(([x, y, z, rx, ry, rz]) => { const c = createCheese(); c.position.set(x, y, z); c.rotation.set(rx, ry, rz); scene.add(c); return c; });
  const field = new WorldField(), crowd = new PeopleCrowd();
  scene.add(field.object, crowd.object);
  stage.night(o.night ?? 0);
  field.setNight(o.night ?? 0);
  crowd.setNight(o.night ?? 0);
  for (const [id, x, z, yaw] of models) field.add(id, { x, y: 0, z, yaw, seed: o.seed ?? 1 });
  folk.forEach((f, i) => {
    const id = crowd.add({ ...randomLook(f.seed ?? i + 1, f), tool: f.tool });
    crowd.setTransform(id, f.at[0], 0.04, f.at[1], f.at[2]);
    crowd.pose(id, f.clip ?? 'idle', f.u ?? 0.3);
  });
  if (o.year !== undefined) field.setClimate({ year: o.year, snowCover: o.snow ?? 0, wetness: 0, wind: 0.15 });
  field.update(1);
  crowd.update(0);
  const w = o.width ?? 1200, h = o.height ?? 800, at = new THREE.Vector3(...(o.at ?? [0, 1, 0])), size = o.size ?? 4;
  renderer.setSize(w, h, false);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
  const cam = new THREE.PerspectiveCamera(o.fov ?? 30, w / h, 0.1, 5000);
  stage.lightAt(at, size * 1.6);
  stage.frame(cam, at, size, o.turn ?? 0.4, o.tilt ?? 0.15);
  field.prepare(cam);
  crowd.prepare(cam);
  renderer.render(scene, cam);
  scene.remove(field.object, crowd.object, ...cheeses);
}

/** Real size and triangle count of every model, to compare with the catalogue. */
function measure() {
  return (Object.keys(MODELS) as ModelId[]).map((id) => {
    const box = new THREE.Box3();
    const tris = ([0, 1, 2] as const).map((lod) => {
      let t = 0;
      for (let v = 0; v < (RECIPES[id].variants ?? 1); v++) {
        const g = buildModel(id, v, lod);
        if (lod === 0) box.union(g.boundingBox!);
        t = Math.max(t, g.index!.count / 3);
      }
      return t;
    });
    const r = (n: number) => Math.round(n * 100) / 100;
    return { id, w: r(2 * Math.max(box.max.x, -box.min.x)), d: r(2 * Math.max(box.max.z, -box.min.z)), h: r(box.max.y), low: r(box.min.y), tris, now: MODELS[id] };
  });
}

/** One arm of the kraken, on its way to somebody. */
function arm() {
  const { object, bend } = createTentacle(1.25), points = [[0, -1, 0], [0.4, 3, 0], [1.6, 6.5, 0.4], [4, 8, 1], [6, 6.6, 1.5], [6.2, 4.6, 1.2], [5.2, 4.2, 0.8]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  bend(points, new THREE.Vector3(1, -0.6, 0));
  return object;
}

/** Ships, one per cell: "brig", or "brig 2" for one that is still being built. "kraken" and "arm" work too. `at`, `turns` and `zooms` say where on the ship to look for each cell, from which side and how closely. */
function ships(ids: string[], o: SheetOptions & { sails?: number; at?: [x: number, y: number, z: number][]; turns?: number[]; zooms?: number[] } = {}) {
  const cell = o.cell ?? 480, cols = o.cols ?? Math.min(4, ids.length), rows = Math.ceil(ids.length / cols);
  const { renderer, scene } = stage, clock = makeClock(), all = new THREE.Group();
  clock.uNight.value = o.night ?? 0;
  stage.night(o.night ?? 0);
  scene.add(all);
  renderer.setSize(cell * cols, cell * rows, false);
  renderer.setScissorTest(true);
  const cam = new THREE.PerspectiveCamera(o.fov ?? 25, 1, 0.1, 5000);
  ids.forEach((id, i) => {
    const [type, built] = id.split(' ') as [ShipType, string?];
    const thing = id === 'kraken' ? createKraken(clock) : id === 'arm' ? arm() : new ShipModel(type, built ? Number(built) : STAGES - 1, clock);
    if (thing instanceof ShipModel) thing.setSails(o.sails ?? 1);
    const object = thing instanceof ShipModel ? thing.object : thing;
    object.position.x = i * 200;
    all.add(object);
    const { length, masts } = HULLS[type] ?? { length: 12, masts: [{ h: 9 }] }, h = Math.max(...masts.map((m) => m.h));
    const at = o.at ? new THREE.Vector3(...o.at[i]).setX(i * 200 + o.at[i][0]) : new THREE.Vector3(i * 200, h * 0.42, 0), size = Math.hypot(length, h) * 0.56 / (o.zooms?.[i] ?? o.zoom ?? 1);
    stage.lightAt(at, size);
    stage.frame(cam, at, size, o.turns?.[i] ?? o.turn ?? 0.9, o.tilt ?? 0.25);
    const x = (i % cols) * cell, y = (rows - 1 - Math.floor(i / cols)) * cell;
    renderer.setViewport(x, y, cell, cell);
    renderer.setScissor(x, y, cell, cell);
    renderer.render(scene, cam);
  });
  scene.remove(all);
}

/** A bridge to the islands, by itself over plain ground: from `eye` to `look`, both as how far along it, how high and how far to the left of its middle. */
function bridge(id: BridgeId, eye: [s: number, y: number, side: number], look: [s: number, y: number, side: number], o: { night?: number; fov?: number; w?: number; h?: number; sea?: boolean } = {}) {
  const { renderer, scene } = stage, field = new WorldField(), b = BRIDGES[id], V = ([s, y, side]: [number, number, number]) => { const p = onBridge(b, s, side); return new THREE.Vector3(p.x, y, p.z); };
  scene.add(field.object);
  field.setNight(o.night ?? 0);
  stage.night(o.night ?? 0);
  for (const p of BRIDGE_PARTS) field.add(p.model, p);
  field.update(1);
  const w = o.w ?? 1280, h = o.h ?? 720, cam = new THREE.PerspectiveCamera(o.fov ?? 40, w / h, 0.1, 5000);
  renderer.setSize(w, h, false);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
  cam.position.copy(V(eye));
  cam.lookAt(V(look));
  cam.updateMatrixWorld();
  stage.lightAt(V(look), Math.min(60, V(look).distanceTo(V(eye)) * 0.6));
  stage.ground.position.y = -0.5;
  (stage.ground.material as THREE.MeshStandardMaterial).color.set(o.sea === false ? 0x8fbb6b : 0x2b8fb0);
  field.prepare(cam);
  renderer.info.autoReset = false;
  renderer.info.reset();
  renderer.render(scene, cam);
  const { triangles, calls } = renderer.info.render;
  renderer.info.autoReset = true;
  scene.remove(field.object);
  return { triangles, calls };
}

await fetchPeople();
Object.assign(window, { sheet: { world, bridge, ships, people, wear, load, beasts, guardDogs, animals, items, figure, scene, measure, ids: Object.keys(MODELS), clips: Object.keys(CLIPS), heads: HEADS } });
