import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MODELS, type ModelId } from '../catalogue';
import { cardKind, FADE, sideOf, SMALL_GONE } from './cards';
import { buildModel, WorldField } from './field';
import { RECIPES } from './registry';

/** A field that thinks its pictures have been taken, which takes a graphics card. */
function field() {
  const f = new WorldField();
  (f as unknown as { showCards(): void }).showCards();
  // Every list draws somebody out of sight once, so that is over with before anything is counted.
  return f;
}
const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 6000);
const drawn = (f: WorldField) => {
  f.prepare(camera); f.prepare(camera);
  return f.live.filter((b) => b.count > 0 && !b.mesh.name.endsWith('shade')).map((b) => b.mesh.name).sort();
};
const KINDS = (Object.keys(MODELS) as ModelId[]).filter(cardKind);

describe('trees far away', () => {
  it('fit into their pictures', () => {
    const p = new THREE.Vector3();
    for (const id of KINDS) for (let v = 0; v < (RECIPES[id].variants ?? 1); v++) {
      const { w, h, d } = MODELS[id], half = Math.hypot(w, h, d) / 2 + 0.3, at = buildModel(id, v, 1).getAttribute('position');
      let most = 0;
      for (let i = 0; i < at.count; i++) most = Math.max(most, p.fromBufferAttribute(at, i).setY(p.y - h / 2).length());
      expect(most, `${id} ${v}`).toBeLessThan(half * 1.05);
    }
  });

  it('are photographed standing up, from the side that they are looked at from', () => {
    for (let h = 0; h < 3; h++) for (let s = 0; s < 12; s++) {
      const { out, right, up } = sideOf(s, h);
      expect(up.y).toBeGreaterThan(0.4);
      expect(right.clone().cross(up).distanceTo(out)).toBeLessThan(1e-9);
    }
  });

  it('are drawn at every distance, and by two things while one melts into the other', () => {
    const f = field(), id = 'tree_forest_oak';
    const i = f.add(id, { x: 0, y: 0, z: 0, yaw: 0, seed: 3 }), { w, h, d } = MODELS[id], radius = Math.hypot(w, h, d) / 2 + 0.3;
    for (let away = 1; away < 4000; away *= 1.02) {
      f.move(i, { x: 0, y: -h / 2, z: -(away + radius + 6), yaw: 0 });
      const names = drawn(f), a = FADE.a(radius), b = FADE.b(radius), has = (end: string) => names.some((n) => n.endsWith(end));
      // Numbers are rounded on their way to the graphics card.
      if ([a, a * FADE.aTo, b * FADE.bFrom, b].some((at) => Math.abs(away - at) < 0.1)) continue;
      expect(has('_0'), `full at ${away}`).toBe(away < a * FADE.aTo);
      expect(has('_1'), `simpler at ${away}`).toBe(away > a && away < b);
      expect(has('cards_tall'), `card at ${away}`).toBe(away > b * FADE.bFrom);
      expect(has('_2')).toBe(false);
    }
  });

  it('are never cards while they fall or grow', () => {
    const f = field(), i = f.add('tree_birch', { x: 0, y: 0, z: -400, yaw: 0, seed: 1 });
    expect(drawn(f)).toEqual(['cards_tall']);
    f.move(i, { x: 0, y: 0, z: -400, yaw: 0, tilt: 1.2 });
    expect(drawn(f)).toHaveLength(1);
    expect(drawn(f)[0]).toMatch(/^tree_birch_\d_1$/);
  });

  it('stand in groves that are all cards from afar, whose bushes go first', () => {
    const f = field(), kinds = ['tree_oak', 'rock', 'bush'], put = (kind: number, x: number) => [kind, x, 0, 0, 0, 1];
    f.plant(kinds, new Float32Array([put(0, 0), put(0, 5), put(1, 8), put(2, 10), put(1, 12), put(2, 14)].flat()), 0, 6, 2);
    const cards = (z: number) => {
      camera.position.set(0, 3, z);
      drawn(f);
      return Object.fromEntries(f.live.filter((b) => b.mesh.name.startsWith('cards') || (b.count && !b.mesh.name.endsWith('shade'))).map((b) => [b.mesh.name, b.count]));
    };
    expect(cards(600)).toEqual({ cards_tall: 2, cards_small: 2 });
    expect(cards(SMALL_GONE[1] + 100)).toEqual({ cards_tall: 2, cards_small: 0 });
    camera.position.set(0, 0, 0);
  });

  it('are still there without any pictures', () => {
    const f = new WorldField();
    f.add('tree_oak', { x: 0, y: 0, z: -500, yaw: 0 });
    expect(drawn(f)).toHaveLength(1);
    expect(drawn(f)[0]).toMatch(/_2$/);
  });
});
