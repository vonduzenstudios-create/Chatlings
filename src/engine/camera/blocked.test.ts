import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MODELS, type ModelId } from '../../models/catalogue';
import { isSeeThrough } from '../../models/seeThrough';
import { SOLIDS } from '../../models/solids';
import { RECIPES } from '../../models/world/registry';
import type { ModelInfo } from '../../shared';
import { ROYALE_GROUNDS } from '../arena/royale/grounds';
import { Ground } from '../brawl/ground';
import { findSite, MOBS_BETWEEN } from '../brawl/site';
import type { BrawlStatus, Person } from '../feed';
import { PLATFORM, makeWorld } from '../sim/world';
import { clearView } from '../sim/world';
import { HALTS, trainAt, trainIn, TRAIN_PERIOD, TRAINS } from '../sim/transit';
import { RAIL } from '../sim/rail';
import { POOL, round, STAIRS } from '../skate/pool';
import { brawlRig } from './brawlShots';
import { nearbyOf } from './nearby';
import { passing, type Traffic } from './passing';
import { bestAngle, openAir, overLand, type Pose, type Surroundings } from './rigs';

const world = makeWorld(), { blockers } = world;
const QUIET: Traffic = { trip: null, battle: false, streets: () => [] };
const head = (p: { x: number; y: number; z: number }) => ({ x: p.x, y: p.y + 1.35, z: p.z });
/** Seconds at which a train stands in a town station, and at which the line there is empty for a while. */
const times = Array.from({ length: Math.ceil(TRAIN_PERIOD / TRAINS) * 2 }, (_, t) => t);
const standing = times.find((t) => trainIn('town', t) !== null && trainIn('town', t + 5) !== null)!;
const empty = times.find((t) => t > standing + 20 && trainIn('town', t) === null && trainIn('town', t + 8) === null && !passing(t, 8, QUIET).some(nearTown))!;
/** The line in town is still empty, but a train is on its way. */
const coming = times.find((t) => !passing(t, 0, QUIET).some(nearTown) && passing(t, 8, QUIET).some(nearTown))!;
const arrives = times.find((t) => t > 1 && trainIn('town', t) === null && trainIn('town', t + 4) !== null)!;
function nearTown(b: { x0: number; x1: number; z0: number; z1: number; h: number }) { return b.x1 > -45 && b.x0 < 5 && b.z1 > 30 && b.z0 < 45 && b.h < 5; }

const someone = (x: number, y: number, z: number, more: Partial<Person> = {}) => ({ id: 0, x, y, z, yaw: 0, speed: 0, visible: true, pose: 'stand', ...more }) as Person;
function around(people: Person[], extra: Surroundings['blockers'] = []): Surroundings {
  let state = 9;
  const at = people[0];
  return { people, blockers: [...nearbyOf(blockers).at(at.x, at.z), ...extra], palms: [], sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), time: () => 0, lift: () => 0, random: () => (state = (state * 16807) % 2147483647) / 2147483647 };
}

describe('what stands in the way of the cameras', () => {
  it('knows every large model', () => {
    const forgotten = (Object.keys(RECIPES) as ModelId[]).filter((id) => MODELS[id] && !isSeeThrough(id, MODELS[id] as ModelInfo) && !SOLIDS[id]);
    // These hide nobody: a bare tree, a narrow jetty and a ramp into the water.
    expect(forgotten.sort(), 'run `npx tsx scripts/solids.ts`').toEqual(['jetty', 'slipway', 'tree_dead']);
  });

  it('can\u2019t see through the walls of the Deep End, from any side', () => {
    for (let a = 0.35; a < Math.PI * 2; a += 0.35) {
      const swims = head({ ...round(a, 20, 2) }), outside = { ...round(a, POOL.wall + 9, 4) };
      expect(clearView(blockers, outside, swims), `at ${a}`).toBe(false);
      expect(openAir(blockers, round(a, 50, 5)), `in the wall at ${a}`).toBe(false);
    }
    // Over the rim everybody in there can be seen.
    expect(clearView(blockers, round(Math.PI, 30, 22), head(round(1, 20, 2)))).toBe(true);
  });

  it('finds a clear side of somebody on the way up to the Deep End', () => {
    for (const z of [STAIRS.foot - 3, STAIRS.foot + 2, (STAIRS.foot + STAIRS.top) / 2, STAIRS.top + 1]) {
      const y = POOL.rim * Math.min(1, Math.max(0, (z - STAIRS.foot) / (STAIRS.top - STAIRS.foot))), p = someone(POOL.x + 2, y, z), s = around([p]);
      const angle = bestAngle(s, [0], 9, 3);
      expect(angle, `at ${z}`).not.toBeNull();
      const eye = { x: p.x + Math.sin(angle!) * 9, y: y + 4.35, z: p.z + Math.cos(angle!) * 9 };
      expect(openAir(s.blockers, eye) && clearView(s.blockers, eye, head(p))).toBe(true);
    }
  });

  it('leaves room for people wherever they stand', () => {
    let hidden = 0, all = 0;
    for (const spots of Object.values(world.spots)) for (const p of spots) { all++; if (!openAir(nearbyOf(blockers).at(p.x, p.z).filter((b) => !b.open), head(p), 0)) hidden++; }
    expect(hidden / all).toBeLessThan(0.02);
  });

  it('can\u2019t see through the crowns of trees on the battle royale island, but can look under them', () => {
    const oaks = ROYALE_GROUNDS.placements.filter((p) => p.model === 'tree_forest_oak');
    expect(oaks.length).toBeGreaterThan(50);
    for (const { x, y, z, scale: k } of oaks) {
      const near = nearbyOf(ROYALE_GROUNDS.blockers).at(x, z), own = near.filter((b) => b.x0 > x - 4 * k && b.x1 < x + 4 * k && b.z0 > z - 4 * k && b.z1 < z + 4 * k);
      expect(clearView(own, { x: x - 9 * k, y: y + 5.5 * k, z }, { x: x + 9 * k, y: y + 5.5 * k, z })).toBe(false);
      const beside = own.filter((b) => b.from !== undefined);
      expect(clearView(beside, { x: x - 9 * k, y: y + 1.6, z: z + k }, { x: x + 9 * k, y: y + 1.6, z: z + k })).toBe(true);
    }
  });

  it('can\u2019t see through a hill', () => {
    const { x, z } = HALTS.mountain;
    expect(overLand({ x, y: 400, z }, { x: x + 10, y: 395, z })).toBe(true);
    expect(overLand({ x, y: -30, z }, { x: x + 40, y: -30, z })).toBe(false);
  });
});

describe('what drives past', () => {
  const here = { x: (PLATFORM.x0 + PLATFORM.x1) / 2, z: 37 };

  it('knows where the trains are now, and where they will be', () => {
    expect(passing(standing, 0, QUIET).some(nearTown)).toBe(true);
    expect(passing(empty, 0, QUIET).some(nearTown)).toBe(false);
    expect(passing(coming, 0, QUIET).some(nearTown)).toBe(false);
    expect(passing(coming, 8, QUIET).some(nearTown)).toBe(true);
  });

  it('films somebody on the platform from a side where the train that pulls in doesn\u2019t hide them', () => {
    const p = someone(here.x, PLATFORM.y, PLATFORM.z1 - 0.6), s = around([p], passing(arrives, 8, QUIET));
    const nose = trainAt(arrives + 5, trainIn('town', arrives + 5)!).s;
    expect(Math.hypot(RAIL.at(nose).x - p.x, RAIL.at(nose).z - p.z)).toBeLessThan(60);
    for (let n = 0; n < 12; n++) {
      const angle = bestAngle(s, [0], 6, 1);
      if (angle === null) continue;
      const eye = { x: p.x + Math.sin(angle) * 6, y: p.y + 2.35, z: p.z + Math.cos(angle) * 6 };
      expect(clearView(passing(arrives + 5, 0, QUIET), eye, head(p))).toBe(true);
    }
  });

  const pair = (front: number, x: number, y: number, z: number) => {
    const side = { x: Math.cos(front) * 2.7, z: -Math.sin(front) * 2.7 };
    const people = [someone(x - side.x, y, z - side.z), someone(x + side.x, y, z + side.z, { id: 1 })];
    return { people, b: { id: 1, phase: 'fight', ids: [0, 1], x, y, z, front, winner: null, mobs: [{}, {}] } as unknown as BrawlStatus };
  };

  it('looks over a train that has stopped between the camera and a mob battle', () => {
    const on = RAIL.nearest(here.x, here.z, 20)!, rail = RAIL.at(on.s), { people, b } = pair(0, rail.x, 0, rail.z - 4.4), train = passing(standing, 0, QUIET);
    const middle = { x: b.x, y: 0.8, z: b.z }, s = around(people, train);
    s.blockers = train;
    const { rig } = brawlRig('brawl-side', s, new Ground({ placements: [] }), b), pose: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 };
    // From the usual height it would only see the carriages.
    expect(clearView(train, { x: b.x, y: 1.3, z: b.z + 6.4 }, middle)).toBe(false);
    for (let t = 0; t < 5; t += 0.5) {
      rig.move(t, 0.5, pose);
      expect(openAir(train, pose.eye, 0.2) && clearView(train, pose.eye, middle), `after ${t} s`).toBe(true);
    }
  });

  it('picks a place for a fight where no train drives between it and the camera, if there is one', () => {
    const ground = new Ground(world);
    let found = 0;
    for (const x of [-34, -28, -22, -16, -10]) {
      const site = findSite(ground, blockers, { x, z: 32 }, { x: x + 1.6, z: 32.2 }, MOBS_BETWEEN);
      if (!site) continue;
      found++;
      const eye = { x: site.x + Math.sin(site.front) * 6, y: site.y + 1.7, z: site.z + Math.cos(site.front) * 6 };
      expect(clearView(passing(standing, 0, QUIET), eye, { x: site.x, y: site.y + 1.2, z: site.z }), `at ${x}`).toBe(true);
    }
    expect(found).toBe(5);
  });
});
