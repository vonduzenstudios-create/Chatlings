import { expect, it } from 'vitest';
import type { CommandName } from '../../shared';
import { groundHeight, SEA_LEVEL } from '../view/terrain';
import { Sim } from './sim';
import { CAST, makeWorld, PIER } from './world';

const isDeck = (x: number, z: number) => Math.abs(x - PIER.x) < PIER.halfWidth && z > PIER.z0 && z < PIER.z1;

it('has water under every float', () => {
  const { spots } = makeWorld(1);
  expect(spots.pier.length + spots.beach.length).toBeGreaterThan(200);
  for (const s of [...spots.pier, ...spots.beach]) {
    const x = s.x + Math.sin(s.heading) * CAST, z = s.z + Math.cos(s.heading) * CAST;
    expect(isDeck(x, z), `${s.x} ${s.z}`).toBe(false);
    expect(groundHeight(x, z), `${s.x} ${s.z}`).toBeLessThan(SEA_LEVEL - 0.05);
    if (s.place === 'beach') expect(Math.abs(groundHeight(s.x, s.z) - s.y)).toBeLessThan(0.01);
  }
});

it('turns people back to the water after a talk', () => {
  const sim = new Sim({ residents: 0, seed: 5 });
  const say = (name: string, text: CommandName) => sim.hear({ userId: name, name, color: null, command: text })!;
  const fishers = Array.from({ length: 40 }, (_, i) => say(`Angler${i}`, 'birth').id);
  for (let i = 0; i < 40; i++) say(`Angler${i}`, 'fish');
  let talks = 0, checked = 0;
  const free = new Map<number, number>();
  for (let t = 0; t < 330; t += 0.1) {
    sim.tick(0.1);
    for (const id of fishers) {
      const c = sim.characters[id];
      if (c.social) talks++;
      if (c.social || c.brawl || c.arena || c.activity !== 'fish' || c.phase !== 'doing') { free.delete(id); continue; }
      free.set(id, (free.get(id) ?? 0) + 1);
      if (free.get(id)! < 15) continue;
      checked++;
      expect(Math.cos(c.heading - c.spot!.heading), c.name).toBeGreaterThan(0.999);
    }
  }
  expect(talks).toBeGreaterThan(0);
  expect(checked).toBeGreaterThan(1000);
});

it('still has water under every float when the shore is packed', () => {
  const sim = new Sim({ residents: 0, seed: 6 });
  const say = (name: string, text: CommandName) => sim.hear({ userId: name, name, color: null, command: text })!;
  for (const text of ['birth', 'fish'] as const) for (let i = 0; i < 900; i++) say(`Angler${i}`, text);
  sim.tick(110);
  const there = sim.characters.filter((c) => c.phase === 'doing' && c.activity === 'fish' && !c.social && !c.brawl);
  expect(there.length).toBeGreaterThan(600);
  for (const { spot, baseX: x, baseZ: z, y } of there) {
    const floatX = x + Math.sin(spot!.heading) * CAST, floatZ = z + Math.cos(spot!.heading) * CAST;
    expect(isDeck(floatX, floatZ), `${x} ${z}`).toBe(false);
    expect(groundHeight(floatX, floatZ), `${x} ${z}`).toBeLessThan(SEA_LEVEL - 0.05);
    if (!isDeck(x, z)) expect(Math.abs(groundHeight(x, z) - y), `${x} ${z}`).toBeLessThan(0.02);
    expect(y).toBeGreaterThan(-1.2);
  }
});
