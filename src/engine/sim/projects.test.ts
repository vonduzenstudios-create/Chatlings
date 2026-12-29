import { beforeEach, describe, expect, it } from 'vitest';
import type { ChatInput, GameEvent } from '../../shared';
import { MODELS } from '../../models/catalogue';
import { Ground } from '../brawl/ground';
import { groundHeight } from './land';
import { FEAST_FOR, FEAST_HELPS, LIBRARY_HELPS, PLANS } from './projects';
import { RAIL } from './rail';
import { Sim } from './sim';
import { BRIDGE, SITES, STANDING } from './sites';
import { onStreet } from './streets';
import { CAST, makeWorld } from './world';

const world = makeWorld();
let sim: Sim;
const say = (name: string, command: ChatInput['command']) => sim.hear({ userId: name, name, color: null, command })!;
/** Only what the test itself does. */
const quiet = (residents = 0) => { sim = new Sim({ residents, seed: 4, world }); sim.schedule.upcoming.forEach((e) => (e.start += 1e6)); };
const builder = (name: string) => { say(name, 'birth'); const c = say(name, 'build'); return c; };
/** As if somebody had walked to the site already. */
const lay = (c: ReturnType<typeof builder>, times: number) => { for (let i = 0; i < times; i++) sim.projects.lay(c); };

beforeEach(() => quiet());

describe('building together', () => {
  it('sends whoever types !build to the site, and teaches them Building', () => {
    const c = builder('Ada');
    c.materials = { 'pine-log': 200, stone: 200 };
    sim.tick(200);
    expect(c.phase).toBe('doing');
    expect(sim.placeOf(c)).toBe('The guest house');
    expect(sim.describe(c)).toBe('building the guest house');
    expect(sim.skill(c, 'Building')).toBeGreaterThan(0);
    expect(sim.projects.share).toBeGreaterThan(0);
    expect(c.materials['pine-log']! + c.materials.stone!).toBeLessThan(400);
  });

  it('takes the cheapest logs first, and whatever is lacking', () => {
    const c = builder('Ada');
    c.materials = { 'oak-log': 5, 'pine-log': 1, stone: 3 };
    lay(c, 1);
    expect(c.materials).toEqual({ 'oak-log': 5, stone: 3 });
    lay(c, 1);
    expect(c.materials).toEqual({ 'oak-log': 5, stone: 2 });
    sim.projects.stone = 1;
    lay(c, 1);
    expect(c.materials).toEqual({ 'oak-log': 4, stone: 2 });
  });

  it('moves on without materials too, but slowly', () => {
    const [rich, poor] = [builder('Rich'), builder('Poor')];
    rich.materials = { 'pine-log': 50, stone: 50 };
    lay(rich, 40);
    const fast = sim.projects.share;
    lay(poor, 40);
    const slow = sim.projects.share - fast;
    expect(slow).toBeGreaterThan(0);
    expect(slow).toBeLessThan(fast / 3);
  });

  it('is sized for the crowd, so that a thousand players are not done in a minute', () => {
    const c = builder('Ada');
    c.materials = { 'pine-log': 1 };
    lay(c, 1);
    const alone = sim.projects.wood;
    quiet();
    for (let i = 0; i < 500; i++) say(`P${i}`, 'birth');
    const one = say('P0', 'build');
    one.materials = { 'pine-log': 1 };
    lay(one, 1);
    expect(sim.projects.wood).toBeCloseTo(alone / 20, 5);
  });

  it('finishes with a plaque, thanks for everybody who helped, and the next project', () => {
    const news: GameEvent[] = [];
    sim.onEvent((e) => news.push(e));
    const [ada, bram, idle] = [builder('Ada'), builder('Bram'), say('Idle', 'birth')];
    ada.materials = { 'pine-log': 10, stone: 10 };
    lay(ada, 10);
    lay(bram, 3);
    const before = [ada, bram, idle].map((c) => c.coins + c.xp);
    sim.projects.wood = sim.projects.stone = 1;
    sim.takeMoments();
    sim.tick(0.1);
    expect(sim.projects.built).toBe(1);
    expect(sim.projects.plaques.guesthouse).toEqual({ names: ['Ada', 'Bram'], builders: 2 });
    expect(news.find((e) => e.kind === 'built')?.text).toBe('and 1 other finished building the guest house');
    expect(ada.finds.length).toBe(1);
    expect(ada.coins + ada.xp).toBeGreaterThan(before[0] + 25);
    expect(bram.coins + bram.xp).toBeGreaterThan(before[1] + 25);
    expect(idle.coins + idle.xp).toBeLessThan(before[2] + 1);
    expect(sim.takeMoments().find((m) => m.kind === 'built')).toMatchObject({ built: { id: 'guesthouse', floor: 0 }, title: { text: 'The guest house is finished', note: 'Built by 2 people' } });
    expect(sim.projects.plan.id).toBe('footbridge');
    expect(sim.projects.share).toBe(0);
  });

  it('waits for an event to be over before it cuts the ribbon', () => {
    builder('Ada');
    sim.schedule.upcoming[0].start = sim.time + 5;
    sim.tick(1);
    expect(sim.schedule.open).not.toBe(null);
    sim.projects.wood = sim.projects.stone = 1;
    sim.tick(3);
    expect(sim.projects.built).toBe(0);
  });

  it('takes the builders along to the next site', () => {
    const c = builder('Ada');
    sim.tick(150);
    expect(sim.placeOf(c)).toBe('The guest house');
    sim.projects.wood = sim.projects.stone = 1;
    sim.tick(200);
    expect(sim.placeOf(c)).toBe('The footbridge');
  });

  it('goes on for ever with a tower that costs more for every floor', () => {
    const c = builder('Ada');
    const sizes = [5, 6, 14].map((built) => {
      sim.projects.built = built - 1;
      sim.projects.wood = 0;
      sim.projects.stone = 1;
      c.materials = { 'pine-log': 1 };
      lay(c, 1);
      return 1 / sim.projects.wood;
    });
    expect(sizes[1]).toBeGreaterThan(sizes[0]);
    expect(sizes[2]).toBeGreaterThan(sizes[1] * 1.5);
    expect(sim.projects.status().title).toBe('Sky tower, floor 10');
  });

  it('is still there after a restart, half-built or finished', () => {
    const c = builder('Ada');
    c.materials = { 'pine-log': 30, stone: 30 };
    sim.projects.built = 2;
    sim.projects.plaques = { guesthouse: { names: ['Ada'], builders: 4 } };
    sim.projects.feastUntil = sim.time + 100;
    lay(c, 20);
    const saves = new Map([sim.save(c.id)].map(({ key, data }) => [key, JSON.parse(JSON.stringify(data))]));
    const town = JSON.parse(JSON.stringify(sim.saveTown()));
    const { wood, stone } = sim.projects;
    quiet();
    sim.restoreTown(town);
    sim.restore(saves);
    expect(sim.projects.built).toBe(2);
    expect(sim.projects.wood).toBeCloseTo(wood, 5);
    expect(sim.projects.stone).toBeCloseTo(stone, 5);
    expect(sim.projects.plaques.guesthouse?.builders).toBe(4);
    expect(sim.projects.feastUntil).toBeCloseTo(sim.time + 100, 0);
    const back = sim.byUser.get('Ada')!;
    expect([back.laid, back.laidFor, back.activity]).toEqual([c.laid, 2, 'build']);
  });

  it('starts from nothing in a town that was saved before there were projects', () => {
    sim.restoreTown({ age: 5000 });
    expect(sim.projects.built).toBe(0);
  });
});

describe('what a finished project is good for', () => {
  it('puts most people without a home up in the guest house', () => {
    const count = (built: number) => {
      quiet(60);
      sim.projects.built = built;
      const homeless = sim.characters.filter((c) => c.homeless);
      for (const c of homeless) (sim as unknown as { assign(c: unknown, a: string, o: boolean): void }).assign(c, 'home', false);
      sim.tick(80);
      return homeless.filter((c) => sim.placeOf(c) === 'The guest house').length;
    };
    expect(count(0)).toBe(0);
    expect(count(1)).toBeGreaterThan(2);
  });

  it('lets anglers onto the island once the bridge is there, and never before', () => {
    const onIsland = (built: number) => {
      quiet();
      sim.projects.built = built;
      for (let i = 0; i < 60; i++) say(`P${i}`, 'birth');
      const all = Array.from({ length: 60 }, (_, i) => say(`P${i}`, 'fish'));
      return all.filter((c) => c.spot!.place === 'island').length;
    };
    expect(onIsland(1)).toBe(0);
    expect(onIsland(2)).toBeGreaterThan(8);
  });

  it('has water under every float at the island', () => {
    const spots = world.spots.island;
    expect(spots.length).toBeGreaterThan(80);
    for (const s of spots) {
      const x = s.x + Math.sin(s.heading) * CAST, z = s.z + Math.cos(s.heading) * CAST;
      expect(groundHeight(x, z), `${s.x} ${s.z}`).toBeLessThan(-0.55);
      expect(Math.abs(groundHeight(s.x, s.z) - s.y), `${s.x} ${s.z}`).toBeLessThan(0.01);
      expect(Math.abs(x - BRIDGE.x) > 1.6 || z > 100, `${s.x} ${s.z}`).toBe(true);
    }
  });

  it('teaches everybody faster with a library, and for a while after every project', () => {
    const learned = (set: () => void) => {
      quiet();
      const c = say('Ada', 'birth');
      set();
      (sim as unknown as { gain(c: unknown, s: string, m: number): void }).gain(c, 'Fishing', 0.5);
      return c.progress.Fishing! / 0.5;
    };
    const plain = learned(() => {});
    expect(learned(() => { sim.projects.built = 4; })).toBeCloseTo(plain * (1 + LIBRARY_HELPS), 5);
    expect(learned(() => { sim.projects.feastUntil = sim.time + FEAST_FOR; })).toBeCloseTo(plain * (1 + FEAST_HELPS), 5);
  });
});

describe('the sites', () => {
  it('have room beside the streets, the railway and each other', () => {
    for (const [id, { parts }] of Object.entries(SITES)) for (const { model, x, z, yaw } of parts) {
      if (id === 'footbridge') continue;
      const { w, d } = MODELS[model];
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, 1], [0, -1]]) {
        const px = x + (i * w * Math.cos(yaw) + j * d * Math.sin(yaw)) / 2, pz = z + (j * d * Math.cos(yaw) - i * w * Math.sin(yaw)) / 2;
        expect(onStreet(px, pz, 1) || !!RAIL.nearest(px, pz, 2.6), `${id} at ${px}, ${pz}`).toBe(false);
        expect(Math.abs(groundHeight(px, pz) + 0.05), `${id} at ${px}, ${pz}`).toBeLessThan(0.12);
      }
    }
  });

  it('have places to work that nothing stands on, on level ground', () => {
    const ground = new Ground(world);
    for (const { place } of [...PLANS, { place: 'skytower' as const }]) {
      expect(world.spots[place].length, place).toBeGreaterThan(8);
      for (const s of world.spots[place]) {
        const y = ground.at(s.x, s.z);
        // Close to the wall is close enough to hit it.
        if (y !== null) expect(Math.abs(y - s.y), `${place} ${s.x} ${s.z}`).toBeLessThan(0.12);
        const inside = STANDING.filter((p) => p.model !== 'trestle').find((p) => {
          const { w, d } = MODELS[p.model as keyof typeof MODELS], dx = s.x - p.x, dz = s.z - p.z;
          return Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) < w / 2 && Math.abs(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) < d / 2;
        });
        expect(inside?.model, `${place} ${s.x} ${s.z}`).toBe(undefined);
        const [close] = world.placements.filter((p) => Math.hypot(p.x - s.x, p.z - s.z) < 0.5);
        expect(close?.model, `${place} ${s.x} ${s.z}`).toBe(undefined);
      }
    }
  });
});
