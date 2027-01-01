import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CommandName } from '../../shared';
import { crowdShot } from '../camera/crowdShot';
import type { Pose, Surroundings } from '../camera/rigs';
import type { Person } from '../feed';
import { onTrack } from '../run/track';
import { Sim } from '../sim/sim';
import { bySize, sizeOf } from '../sim/sizes';
import { makeWorld } from '../sim/world';
import type { GameId, GameStatus } from './game';
import type { HideAndSeek } from './hide/hide';
import type { TugOfWar } from './pull/pull';
import type { Race } from './race/race';

/** Exactly so many people type the command, and it begins. Nobody else lives in this town. */
function open(id: GameId, command: CommandName, players: number, seed: number) {
  const sim = new Sim({ residents: 0, seed });
  const say = (word: CommandName) => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command: word }); };
  say('birth');
  sim.schedule.bringForward(id, sim.time + 1);
  sim.tick(2);
  say(command);
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return sim;
}

describe('the three sizes of an event', () => {
  it('follow from how many take part', () => {
    expect([1, 25, 26, 100, 101, 1000, 5000].map(sizeOf)).toEqual(['small', 'small', 'medium', 'medium', 'large', 'large', 'large']);
    expect(bySize(60, { small: 1, medium: 2, large: 3 })).toBe(2);
  });

  it.each([2, 3, 5])('let %i people finish a tug of war', (players) => {
    for (const seed of [1, 2, 3]) {
      const sim = open('pull', 'pull', players, seed), game = sim.games.game as TugOfWar, began = sim.time;
      while (!game.result) { sim.tick(0.1); expect(sim.time - began, `seed ${seed}`).toBeLessThan(240); }
      expect(game.result.places.flat()).toHaveLength(players);
    }
  }, 30_000);

  it('give a large race its start places by lot, and a small one by who came first', () => {
    /** How far back in the field the first tenth of those who entered stand. */
    const early = (players: number) => {
      const { runners } = open('race', 'race', players, 3).games.game as Race;
      const from = [...runners].sort((a, b) => b.p.meet.x - a.p.meet.x || a.p.meet.z - b.p.meet.z), first = runners.filter((r) => Number(r.c.userId!.slice(1)) < players / 10);
      expect(new Set(runners.map((r) => `${r.p.meet.x.toFixed(2)} ${r.p.meet.z.toFixed(2)}`)).size).toBe(players);
      const rows = first.map((r) => from.indexOf(r) / players);
      return Math.max(...rows) - Math.min(...rows);
    };
    expect(early(40)).toBeLessThan(0.35);
    expect(early(300)).toBeGreaterThan(0.6);
  }, 30_000);

  it('send out more seekers for a large crowd', () => {
    for (const [players, seekers] of [[20, 1], [100, 1], [300, 6]]) {
      const sim = open('hide', 'hide', players, 2), facts = (sim.games.game as HideAndSeek).facts();
      expect(facts.seekers, `${players}`).toHaveLength(seekers);
      expect(new Set(facts.seekers).size).toBe(seekers);
    }
  }, 30_000);
});

describe('the shot of the crowd', () => {
  const { blockers } = makeWorld();
  /** People on the track, each `gap` metres behind the one before, and the shot made for them. */
  const film = (count: number, gap: number, entered: number) => {
    const people = Array.from({ length: count }, (_, id) => ({ id, name: `V${id}`, ...onTrack(220 - id * gap, ((id % 5) - 2) * 0.8), y: 0, speed: 5, inEvent: true, visible: true })) as unknown as Person[];
    const game = { id: 'race', part: 'race', stage: 'playing', entered, facts: { front: [0, 1, 2], lead: 220, wonAt: null } } as unknown as GameStatus;
    const around = { people, blockers, time: () => 0, random: () => 0.2 } as unknown as Surroundings;
    return { people, shot: crowdShot(game, around) };
  };

  it('is for small and large crowds only', () => {
    expect(film(12, 2, 12).shot).not.toBeNull();
    expect(film(60, 1, 60).shot).toBeNull();
    expect(film(400, 0.2, 400).shot).not.toBeNull();
  });

  it.each([[12, 2], [400, 0.2]])('has whoever leads %i people in the picture', (count, gap) => {
    const { people, shot } = film(count, gap, count), out: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 45 } as Pose;
    shot!.rig.move(0, 1 / 30, out);
    const camera = new THREE.PerspectiveCamera(out.fov, 1456 / 1008, 0.1, 1000);
    camera.position.copy(out.eye);
    camera.lookAt(out.at);
    camera.updateMatrixWorld();
    for (const p of people.slice(0, 3)) {
      const { x, y } = new THREE.Vector3(p.x, p.y + 1, p.z).project(camera);
      expect(Math.max(Math.abs(x), Math.abs(y)), p.name).toBeLessThan(0.95);
    }
  });
});
