import * as THREE from 'three';
import { noGear, type Clip, type FigureLook, type Gear } from '../../shared';
import { MODELS, type ModelId } from '../catalogue';
import { rng } from '../kit/rng';
import { CLIPS } from '../people/clips';
import { PeopleCrowd } from '../people/crowd';
import { HAIR_COLORS, HAIR_STYLES, SHIRT_COLORS, SKIN_COLORS, TROUSER_COLORS } from '../people/hairStyles';
import { WorldField, buildModel } from '../world/field';
import { RECIPES } from '../world/registry';
import { Stage } from './stage';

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
interface Figure { clip?: Clip; gear?: Partial<Gear>; hair?: string; tool?: FigureLook['tool']; u?: number; seed?: number; look?: Partial<FigureLook['appearance']>; turn?: number }

export function randomLook(seed: number, f: Figure = {}): FigureLook {
  const r = rng(seed * 7919 + 13);
  const appearance = { skin: r.pick(SKIN_COLORS), hair: f.hair ?? r.pick(HAIR_STYLES), hairColor: r.pick(HAIR_COLORS), topColor: r.pick(SHIRT_COLORS), legsColor: r.pick(TROUSER_COLORS), ...f.look };
  return { appearance, gear: { ...noGear(), ...f.gear }, tool: f.tool };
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
    crowd.add(randomLook(f.seed ?? (o.seed ?? 1) + i, f));
    crowd.setTransform(i, i * 50, 0, 0, 0);
    crowd.pose(i, f.clip ?? 'idle', f.u ?? o.u ?? 0);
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

Object.assign(window, { sheet: { world, people, measure, ids: Object.keys(MODELS), clips: Object.keys(CLIPS), hair: HAIR_STYLES } });
