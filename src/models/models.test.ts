import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ITEMS, noGear, type Appearance, type ItemId } from '../shared';
import { BeastPose, BEAST_BONES, solve } from './beast/rig';
import { poseOf } from './beast/clips';
import { BEAST, MODELS, type BeastClip, type ModelId } from './catalogue';
import { createFigure, createItem } from './figure';
import { Sculpt, type Lod } from './kit/sculpt';
import { buildPart, PeopleCrowd } from './people/crowd';
import { motion } from './people/motion';
import { SHAPES } from './people/wardrobe';
import { RECIPES } from './world/registry';

const someone: Appearance = { skin: '#c68642', hair: 'bob', hairColor: '#4a2f1d', topColor: '#d9483b', legsColor: '#3a4a63' };
const items = Object.entries(ITEMS) as [ItemId, (typeof ITEMS)[ItemId]][];
const triangles = (g: THREE.BufferGeometry) => g.index!.count / 3;
const sound = (g: THREE.BufferGeometry) => g.getAttribute('position').array.every(Number.isFinite) && g.getAttribute('normal').array.every(Number.isFinite);

describe('loot', () => {
  it('has a model for every item', () => {
    expect(items.filter(([id, i]) => !SHAPES[i.slot][id]).map(([id]) => id)).toEqual([]);
  });
  it('has an item for every model', () => {
    expect(Object.values(SHAPES).flatMap((s) => Object.keys(s)).filter((id) => !(id in ITEMS))).toEqual([]);
  });
  it('gets simpler with distance', () => {
    for (const [id, i] of items) {
      const [close, street, far] = ([0, 1, 2] as Lod[]).map((lod) => buildPart(SHAPES[i.slot][id], lod));
      expect(sound(close) && sound(street) && sound(far), id).toBe(true);
      expect(triangles(street), id).toBeLessThan(triangles(close));
      expect(triangles(street), id).toBeLessThan(2600);
      expect(triangles(far), id).toBeLessThan(720);
    }
  });
  it('can stand by itself for a picture', () => {
    for (const [id, i] of items) {
      const size = new THREE.Box3().setFromObject(createItem(i.slot, id, someone)!).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.y, size.z), id).toBeGreaterThan(0.1);
      expect(Math.max(size.x, size.y, size.z), id).toBeLessThan(2.8);
    }
  });
});

describe('town', () => {
  it('matches the sizes in the catalogue', () => {
    for (const [id, m] of Object.entries(MODELS)) {
      const { build, variants = 1 } = RECIPES[id as ModelId];
      for (let v = 0; v < variants; v++) {
        const s = new Sculpt(0);
        build(s, v);
        const g = s.build(), box = g.boundingBox!;
        expect(sound(g), id).toBe(true);
        // Steps, awnings and leaves may stick out a little.
        expect(box.max.y, `${id} height`).toBeLessThan(m.h * 1.1 + 0.3);
        expect(box.max.x - box.min.x, `${id} width`).toBeLessThan(m.w * 1.15 + 0.4);
        expect(box.max.z - box.min.z, `${id} depth`).toBeLessThan(m.d * 1.15 + 1.4);
      }
    }
  });
});

describe('people', () => {
  it('has sound animations', () => {
    expect((motion().texture.image.data as Float32Array).every(Number.isFinite)).toBe(true);
  });
  it('changes one slot at a time', () => {
    const f = createFigure(someone);
    const shown = () => f.object.children.filter((c) => c.visible && /_0_seen$/.test(c.name)).map((c) => c.name);
    expect(shown()).toContain('plain_top_0_seen');
    f.wear('top', 'hoodie');
    expect(shown()).toContain('hoodie_0_seen');
    expect(shown()).not.toContain('plain_top_0_seen');
    expect(shown()).toContain('plain_legs_0_seen');
    f.wear('top', null);
    expect(shown()).toContain('plain_top_0_seen');
  });
  it('draws everyone in a crowd that keeps growing', () => {
    const crowd = new PeopleCrowd();
    for (let i = 0; i < 3000; i++) crowd.setTransform(crowd.add({ appearance: someone, gear: noGear() }), i, 0, 0, 0);
    crowd.update(0.016);
    crowd.prepare();
    const body = crowd.object.children.find((c) => c.name === 'plain_top_0_seen') as THREE.Mesh<THREE.InstancedBufferGeometry>;
    expect(body.geometry.instanceCount).toBe(3000);
    crowd.remove(5);
    crowd.prepare();
    expect(body.geometry.instanceCount).toBe(2999);
  });
});

describe('beast', () => {
  it('has sound animations whose blows land inside the clip', () => {
    const pose = new BeastPose(), out = new Float32Array(BEAST_BONES * 12);
    for (const [clip, info] of Object.entries(BEAST.clips) as [BeastClip, (typeof BEAST.clips)[BeastClip]][]) {
      for (let u = 0; u <= 1; u += 0.05) { solve(poseOf(clip, pose, u, u * info.seconds), out); expect(out.every(Number.isFinite), `${clip} at ${u}`).toBe(true); }
      if (info.hits) expect(info.hits.time).toBeLessThan(info.seconds);
    }
  });
});
