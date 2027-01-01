import { Box3, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, Vector3, WebGLRenderer, type Object3D } from 'three';
import { MOB_LOOKS, type Appearance, type ItemId, type Mob, type Slot } from '../../../src/shared';
import { Herd } from '../../../src/models/animals';
import { ANIMALS } from '../../../src/models/catalogue';
import { createFigure, createItem, neededFor, type Figure } from '../../../src/models/figure';
import { fetchModels, has } from '../../../src/models/fine/shelf';
import { physiqueOf, taller } from '../../../src/models/people/physique';
import { quickTiles } from '../../../src/models/fine/tiles';

quickTiles();

const SIZE = 192;
const TILT = 0.34;
const cache = new Map<string, string | null>();
let studio: { renderer: WebGLRenderer; scene: Scene; camera: OrthographicCamera } | null | undefined;

function openStudio() {
  try {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(SIZE, SIZE, false);
    const scene = new Scene();
    const sun = new DirectionalLight('#fff3dc', 2.6);
    sun.position.set(-3, 6, 5);
    scene.add(sun, new HemisphereLight('#e6f6ff', '#8a9a7a', 2));
    return { renderer, scene, camera: new OrthographicCamera(-1, 1, 1, -1, 0.1, 50) };
  } catch {
    return null;
  }
}

let model: Figure | undefined;

/** Whether what a picture needs has been fetched. If not, it is, and the page draws itself again (see useModels). */
function fetched(...names: Parameters<typeof has>): boolean {
  if (has(...names)) return true;
  // Whoever is without a connection gets no picture, and another try the next time that the page changes.
  fetchModels(...names).catch(() => {});
  return false;
}

/** A picture of someone's whole body or of their head, in their own plain clothes. Null if this browser cannot draw it, or not yet. */
export function lookPicture(appearance: Appearance, of: 'body' | 'head'): string | null {
  const key = `${of} ${Object.values(appearance)}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  if (!fetched(...neededFor(appearance))) return null;
  studio ??= studio === undefined ? openStudio() : null;
  let picture: string | null = null;
  if (studio) {
    model ??= createFigure(appearance, undefined, true);
    model.restyle(appearance);
    model.object.rotation.y = of === 'head' ? -0.3 : 0;
    // Always from the same spot, so that a tall body looks taller than a short one.
    picture = shoot(model.object, of === 'head' ? { reach: 0.55, at: new Vector3(0, 1.42 + taller(physiqueOf(appearance), { at: 1.42 }), 0) } : { reach: 1.3, at: new Vector3(0, 1.19, 0) }, 0.05);
  }
  cache.set(key, picture);
  return picture;
}

/** A picture of one item, or null if this browser cannot draw it, or not yet. Each is drawn once. */
export function thumbnail(slot: Slot, item: ItemId | null, appearance: Appearance): string | null {
  // Without a hat there is only their hair.
  if (slot === 'hat' && !item) return lookPicture(appearance, 'head');
  const key = item ?? `${slot} ${Object.values(appearance)}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  if (!fetched('body_1')) return null;
  studio ??= studio === undefined ? openStudio() : null;
  const object = studio && createItem(slot, item, appearance);
  let picture: string | null = null;
  if (studio && object) {
    object.rotation.set(0, -0.5, slot === 'held' ? -0.7 : 0);
    const box = new Box3().setFromObject(object);
    const [size, middle] = [box.getSize(new Vector3()), box.getCenter(new Vector3())];
    // Seen from a little above, so depth adds to the height.
    const reach = (Math.max(size.x, size.y * Math.cos(TILT) + size.z * Math.sin(TILT)) / 2) * 1.12;
    picture = shoot(object, { reach, at: middle }, TILT);
  }
  cache.set(key, picture);
  return picture;
}

let herd: Herd | undefined;

/** A picture of somebody's mob. */
export function mobPicture({ kind, look: any }: Pick<Mob, 'kind' | 'look'>): string | null {
  const look = any % MOB_LOOKS;
  const key = `mob ${kind} ${look}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  studio ??= studio === undefined ? openStudio() : null;
  let picture: string | null = null;
  if (studio) {
    herd ??= new Herd();
    const one = herd.add(kind, look), { h } = ANIMALS[kind];
    herd.setTransform(one, 0, 0, 0, 0.85);
    herd.pose(one, 'idle', 0);
    herd.update(0);
    herd.prepare();
    // Lying lengthwise, most of them are a good deal longer than they are tall.
    picture = shoot(herd.object, { reach: h * 0.8, at: new Vector3(0, h * 0.5, 0) }, 0.2);
    herd.setVisible(one, false);
  }
  cache.set(key, picture);
  return picture;
}

function shoot(object: Object3D, { reach, at }: { reach: number; at: Vector3 }, tilt: number): string {
  const { camera, scene, renderer } = studio!;
  Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach });
  camera.position.copy(at).add(new Vector3(0, 15 * Math.sin(tilt), 15 * Math.cos(tilt)));
  camera.lookAt(at);
  camera.updateProjectionMatrix();
  scene.add(object);
  renderer.render(scene, camera);
  scene.remove(object);
  return renderer.domElement.toDataURL('image/png');
}
