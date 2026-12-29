import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { BrawlStatus } from '../feed';
import { PARK } from '../games/paintball/field';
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

it('lights the paintball field after dark, but not over a street fight', () => {
  const lamp = new FightLight(), light = lamp.object.children[0] as THREE.SpotLight, eye = new THREE.Vector3(PARK.x + 30, 5, PARK.z);
  lamp.update(5, [], 0);
  lamp.follow(eye);
  expect(light.intensity).toBe(0);
  lamp.update(5, [fight(1, 0)], 1);
  lamp.follow(eye);
  expect(light.intensity).toBeGreaterThan(1);
  expect(light.target.position.x).toBe(PARK.x);
  lamp.follow(new THREE.Vector3(3, 2, 5));
  expect(light.target.position.x).toBe(0);
});
