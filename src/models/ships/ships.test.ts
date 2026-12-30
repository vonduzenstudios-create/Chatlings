import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createKraken, HULLS, makeClock, ShipModel, STAGES, type ShipType } from '.';

const drawn = (o: THREE.Object3D) => { const out: THREE.Mesh[] = []; o.traverseVisible((q) => { if ((q as THREE.Mesh).isMesh) out.push(q as THREE.Mesh); }); return out; };
const triangles = (m: THREE.Mesh) => m.geometry.index!.count / 3;

describe('ships', () => {
  it('take two shapes to draw, unless their sails are on the move', () => {
    const camera = new THREE.PerspectiveCamera();
    for (const type of Object.keys(HULLS) as ShipType[]) {
      const ship = new ShipModel(type, STAGES - 1, makeClock());
      for (const [distance, most] of [[10, 160_000], [100, 26_000], [300, 6_500]]) {
        camera.position.set(0, 0, distance);
        camera.updateMatrixWorld();
        ship.object.traverse((o) => { if (o instanceof THREE.LOD) o.update(camera); });
        for (const sails of [0, 1]) {
          ship.setSails(sails);
          const shapes = drawn(ship.object);
          expect(shapes.length, `${type} at ${distance}`).toBe(2);
          expect(shapes.reduce((n, m) => n + triangles(m), 0), `${type} at ${distance}`).toBeLessThan(most);
        }
      }
      ship.setSails(0.5);
      expect(drawn(ship.object).length).toBeGreaterThan(2);
    }
  }, 30_000);

  it('share their shapes with others of their kind', () => {
    const [a, b] = [1, 2].map(() => drawn(new ShipModel('sloop', STAGES - 1, makeClock()).object)[0].geometry);
    expect(a.getAttribute('position')).toBe(b.getAttribute('position'));
  });

  it('leave their decks free where people walk', () => {
    for (const type of Object.keys(HULLS) as ShipType[]) {
      const { half, aft, deck, masts } = HULLS[type], ship = drawn(new ShipModel(type, STAGES - 1, makeClock()).object)[0], at = ship.geometry.getAttribute('position');
      // The way along both sides of the hatch, at knee height.
      let inTheWay = 0;
      for (let i = 0; i < at.count; i++) {
        const x = Math.abs(at.getX(i)), y = at.getY(i) - deck, z = at.getZ(i);
        if (x > half * 0.52 && x < half * 0.62 && y > 0.35 && y < 1.4 && z > aft + 2.6 && z < masts[0].z - 0.8) inTheWay++;
      }
      expect(inTheWay, type).toBe(0);
    }
  }, 30_000);

  it('are nothing next to the kraken', () => {
    const [head] = drawn(createKraken(makeClock()));
    expect(triangles(head)).toBeLessThan(60_000);
    head.geometry.computeBoundingBox();
    expect(head.geometry.boundingBox!.max.y).toBeGreaterThan(12);
    // It starts out this deep under water, see headAt in engine/sea/arms.ts.
    expect(head.geometry.boundingBox!.max.y).toBeLessThan(15.6);
  });
});
