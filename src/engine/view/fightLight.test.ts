import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { BrawlStatus } from '../feed';
import { FightLight } from './fightLight';

const fight = (id: number, x: number) => ({ id, x, y: 0, z: 0, front: 0 }) as BrawlStatus;

it('lights the fight nearest to each camera after dark, and fades away after it', () => {
  const lamp = new FightLight();
  const light = lamp.object.children[0] as THREE.SpotLight;
  const at = (x: number) => { lamp.follow(new THREE.Vector3(x, 2, 5)); return light.intensity; };
  const fights = [fight(1, 0), fight(2, 50)];
  lamp.update(5, fights, 0);
  expect(at(0)).toBe(0);
  lamp.update(5, fights, 1);
  expect(at(1)).toBeGreaterThan(1);
  expect(light.target.position.x).toBe(0);
  at(45);
  expect(light.target.position.x).toBe(50);
  const full = at(0);
  lamp.update(0.5, [], 1);
  expect(at(0)).toBeGreaterThan(0);
  expect(at(0)).toBeLessThan(full);
  lamp.update(5, [], 1);
  expect(at(0)).toBe(0);
});
