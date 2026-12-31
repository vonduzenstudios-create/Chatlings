import { expect, it } from 'vitest';
import type { CommandName } from '../../shared';
import { groundHeight, SEA_LEVEL } from '../view/terrain';
import { Sim } from './sim';
import { CAST, makeWorld, PIER } from './world';

const isDeck = (x: number, z: number) => Math.abs(x - PIER.x) < PIER.halfWidth && z > PIER.z0 && z < PIER.z1;

it('has water under every float', () => {
  const { spots } = makeWorld(1);
  // The west of the beach is Whale Bay, and the bridge to Arena Island takes some room as well. Whoever finds all of these taken stands closer: see standing.ts.
  expect(spots.pier.length + spots.beach.length).toBeGreaterThan(125);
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
      if (c.social || c.brawl || c.show || c.arena || c.activity !== 'fish' || c.phase !== 'doing') { free.delete(id); continue; }
      free.set(id, (free.get(id) ?? 0) + 1);
      if (free.get(id)! < 15) continue;
      checked++;
      expect(Math.cos(c.heading - c.spot!.heading), c.name).toBeGreaterThan(0.999);
    }
  }
  expect(talks).toBeGreaterThan(0);
  expect(checked).toBeGreaterThan(1000);
});

it('sends a crowd of anglers further out, never back onto the sand', () => {
  const sim = new Sim({ residents: 0, seed: 5 });
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  for (let i = 0; i < 900; i++) sim.hear({ userId: `${i}`, name: `Angler${i}`, color: null, command: 'birth' });
  for (let i = 0; i < 900; i++) sim.hear({ userId: `${i}`, name: `Angler${i}`, color: null, command: 'fish' });
  const ends = sim.characters.map((c) => ({ ...c.route.at(-1)!, heading: c.spot!.heading }));
  for (const s of ends) {
    const x = s.x + Math.sin(s.heading) * CAST, z = s.z + Math.cos(s.heading) * CAST;
    expect(isDeck(x, z), `${s.x} ${s.z}`).toBe(false);
    expect(groundHeight(x, z), `${s.x} ${s.z}`).toBeLessThan(SEA_LEVEL - 0.05);
    // Up to the waist, and not over their heads.
    expect(s.y).toBeGreaterThan(SEA_LEVEL - 0.75);
  }
});
