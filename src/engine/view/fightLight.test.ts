import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { BrawlStatus } from '../feed';
import { ROYALE } from '../arena/royale/land';
import { PIT } from '../sim/titansPit';
import { PARK } from '../games/paintball/field';
import { FightLight } from './fightLight';

const fight = (id: number, x: number, z = 0) => ({ id, x, y: 0, z, front: 0 }) as BrawlStatus;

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

it('shines on the titans after dark, unless there is a fight right in front of the camera', () => {
  const lamp = new FightLight();
  const light = lamp.object.children[0] as THREE.SpotLight;
  const at = (x: number) => { lamp.follow(new THREE.Vector3(x, 9, PIT.z)); return light.intensity; };
  lamp.update(5, [], 0);
  expect(at(PIT.x - 40)).toBe(0);
  lamp.update(5, [], 1);
  const full = at(PIT.x - 40);
  expect(full).toBeGreaterThan(1);
  expect(at(PIT.x - 160)).toBeLessThan(full);
  expect(at(PIT.x + 230)).toBe(0);
  lamp.update(5, [fight(1, PIT.x - 140, PIT.z)], 1);
  expect(at(PIT.x - 40)).toBe(full);
  expect(light.target.position.z).toBe(PIT.z);
  at(PIT.x - 141);
  expect(light.target.position.x).toBe(PIT.x - 140);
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

it('shines moonlight on whatever is in front of the camera on Last Laugh Island', () => {
  const lamp = new FightLight(), light = lamp.object.children[0] as THREE.SpotLight, eye = new THREE.Vector3(ROYALE.x + 120, 9, ROYALE.z), ahead = new THREE.Vector3(0, 0, -1);
  lamp.update(5, [], 0);
  lamp.follow(eye, ahead);
  expect(light.intensity).toBe(0);
  lamp.update(5, [], 1);
  lamp.follow(eye, ahead);
  expect(light.intensity).toBeGreaterThan(1);
  expect(light.target.position.z).toBeLessThan(ROYALE.z);
  lamp.follow(new THREE.Vector3(0, 9, 0), ahead);
  expect(light.intensity).toBe(0);
});
