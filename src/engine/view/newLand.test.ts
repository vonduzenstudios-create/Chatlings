import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { Field } from '../../shared';
import { continentOf } from '../explore/continents';
import { NewLand } from './newLand';
import { seaMaterial } from './water';

it('lays new ground a little at a time, clears the mist where people have been, and tidies up before the next one', () => {
  let things = 0;
  const field = { add: () => ++things, remove: () => things-- } as unknown as Field, sea = seaMaterial(), view = new NewLand(field, new THREE.MeshBasicMaterial(), sea);
  const explored = (id: number, sites: number[]) => ({ land: { id, name: 'Bobland', by: 'Bob', opened: sites.map((site) => ({ site, name: '', by: '', at: -1000 })), regions: continentOf(id).sites.length }, lands: 1, regions: 0, seas: 0 });
  const mist = view.object.children[0] as THREE.Mesh<THREE.InstancedBufferGeometry>, puffs = () => { const s = mist.geometry.getAttribute('size'); return Array.from({ length: mist.geometry.instanceCount }, (_, i) => s.getX(i)).filter((k) => k > 0).length; };
  const run = (id: number, sites: number[], people: { x: number; z: number; visible: boolean }[] = []) => {
    let frames = 0;
    for (; frames < 3000 && (view as unknown as { work: unknown }).work !== null || frames < 80; frames++) view.update(0.1, frames / 10, explored(id, sites), people);
    return frames;
  };
  expect(run(0, [])).toBeGreaterThan(20);
  expect(view.object.children.length).toBeGreaterThan(8);
  expect(things).toBeGreaterThan(400);
  expect(sea.uniforms.island.value.x).toBe(continentOf(0).x);
  const covered = puffs(), [a, b] = continentOf(0).sites;
  expect(covered).toBeGreaterThan(300);
  run(0, [], [{ x: a.x, z: a.z, visible: true }]);
  const parted = puffs();
  expect(parted).toBeLessThan(covered);
  run(0, [a.id, b.id]);
  expect(puffs()).toBeLessThan(parted - 20);
  run(0, continentOf(0).sites.map((s) => s.id));
  expect(mist.visible).toBe(false);
  const { length } = view.object.children, before = things;
  run(1, []);
  expect(Math.abs(view.object.children.length - length)).toBeLessThan(length);
  expect(things).toBeLessThan(before * 1.6);
  expect(mist.visible).toBe(true);
}, 30_000);
