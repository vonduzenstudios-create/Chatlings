import * as THREE from 'three';
import { expect, it } from 'vitest';
import { PLACE_NAMES } from '../../shared';
import { GROUNDS } from '../arena/venues';
import { PLOTS, type Plot } from '../sim/plots';
import { makeWorld } from '../sim/world';
import { viewIn } from '../view/sky';
import { groundHeight } from '../view/terrain';
import { gladeShots, glide, openAir, type Pose, type Surroundings } from './rigs';
import { Vistas, type VistaKind } from './vistas';

const { blockers, glades } = makeWorld();
const vistas = new Vistas(blockers);
const chance = (seed: number) => { let n = seed; return () => (n = (n * 16807) % 2147483647) / 2147483647; };
const around = (seed: number) => ({ random: chance(seed), sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize() }) as Surroundings;
const CLEAR = viewIn({ rain: 0, snow: 0, fog: 0 })[1];
const pose = (): Pose => ({ eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 });

it('knows every large place in the world without a list of them', () => {
  const names = vistas.sights.map((s) => s.name), plots: Plot[] = Object.values(PLOTS);
  for (const g of GROUNDS) expect(names).toContain(g.name);
  for (const p of plots) if (Math.hypot(p.w, p.d) > 60) expect(names).toContain(PLACE_NAMES[p.place]);
});

it.each(vistas.sights.map((s) => [s.name, s] as const))('finds wide shots of %s that stay clear of everything', (_, sight) => {
  let found = 0;
  for (const kind of ['round', 'away', 'towards', 'across', 'world'] as VistaKind[]) {
    if (kind === 'world' && sight !== vistas.sights[0]) continue;
    const vista = vistas.film(kind, sight, around(5 + found), CLEAR);
    if (!vista) continue;
    found++;
    const now = pose();
    for (let t = 0; t <= vista.seconds; t += 0.25) {
      vista.rig.move(t, 0.25, now);
      expect(openAir(blockers, now.eye, 1), `${kind} at ${t} s`).toBe(true);
      expect(now.eye.y - groundHeight(now.eye.x, now.eye.z), `${kind} at ${t} s`).toBeGreaterThan(6);
    }
  }
  expect(found).toBeGreaterThan(1);
});

it('films the homes of magic creatures from the air above them, not from inside a hill or a tree', () => {
  const homes = glades.filter((g) => !g.isle && !g.place), now = pose();
  expect(gladeShots(homes)).toHaveLength(homes.length * 2);
  gladeShots(homes).forEach(({ from, to }, i) => {
    const rig = glide(from, to, 42, 9), { title, biome } = homes[i >> 1];
    for (let t = 0; t <= 9; t += 0.5) {
      rig.move(t, 0.5, now);
      expect(openAir(blockers, now.eye, 0.3), `${title}, ${biome}, at ${t} s`).toBe(true);
      expect(now.eye.y - groundHeight(now.eye.x, now.eye.z), `${title}, ${biome}, at ${t} s`).toBeGreaterThan(0.5);
    }
  });
});

it('goes round the world before it comes back to the same place, and stays near in fog', () => {
  const s = around(9), lately: string[] = [];
  for (let i = 0; i < 40; i++) {
    const vista = vistas.pick(s, lately, CLEAR)!;
    const seen = vista.kind === 'world' ? 'world' : vista.sight.name;
    expect(lately).not.toContain(seen);
    lately.unshift(seen);
    lately.length = Math.min(lately.length, 10);
  }
  const fog = viewIn({ rain: 0, snow: 0, fog: 1 })[1], now = pose();
  for (let i = 0; i < 30; i++) {
    const vista = vistas.pick(s, [], fog);
    if (!vista || vista.kind === 'across') continue;
    for (const t of [0, vista.seconds]) {
      vista.rig.move(t, 0, now);
      expect(now.eye.distanceTo(now.at)).toBeLessThan(fog * 1.3);
    }
  }
});
