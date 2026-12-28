import { Box3, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, Sphere, Vector3, WebGLRenderer } from 'three';
import type { Appearance, ItemId, Slot } from '../../../src/shared';
import { createItem } from '../../../src/models/figure';

const SIZE = 192;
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

/** A picture of one item, or null if this browser cannot draw it. Each is drawn once. */
export function thumbnail(slot: Slot, item: ItemId | null, appearance: Appearance): string | null {
  const key = item ?? `${slot} ${Object.values(appearance)}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  studio ??= studio === undefined ? openStudio() : null;
  const object = studio && createItem(slot, item, appearance);
  let picture: string | null = null;
  if (studio && object) {
    object.rotation.set(0, -0.5, slot === 'held' ? -0.7 : 0);
    const ball = new Box3().setFromObject(object).getBoundingSphere(new Sphere());
    // Nothing here fills its bounding ball, so crop in a little.
    const reach = ball.radius * (slot === 'held' ? 0.86 : slot === 'hat' && item ? 0.84 : 0.95);
    const { camera, scene, renderer } = studio;
    Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    camera.position.copy(ball.center).add(new Vector3(0, 5, 14));
    camera.lookAt(ball.center);
    camera.updateProjectionMatrix();
    scene.add(object);
    renderer.render(scene, camera);
    picture = renderer.domElement.toDataURL('image/png');
    scene.remove(object);
  }
  cache.set(key, picture);
  return picture;
}
