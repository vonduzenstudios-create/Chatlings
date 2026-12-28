import * as THREE from 'three';
import { expect, it } from 'vitest';
import { PLACE_NAMES } from '../../shared';
import { ISLAND_NAME, ISLAND_PLAN } from '../arena/island';
import { LocalFeed } from '../feed';
import { EVENT_TIMING } from '../sim/events';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import { Director } from './director';

const STEP = 0.1;

function film(seed: number) {
  const sim = new Sim({ seed });
  const feed = new LocalFeed(sim);
  let state = 1;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const director = new Director(feed, [...makeWorld().blockers, ...ISLAND_PLAN.blockers], { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random });
  return { sim, feed, director };
}

// The arena is number 0.
it.each([1, 2, 3])('gives scheduled event %i the main camera to itself, from its opening to its winner', (n) => {
  const { sim, feed, director } = film(7 + n);
  const start = EVENT_TIMING.first + n * EVENT_TIMING.every;
  sim.tick(start - 30);
  feed.sync();
  feed.takeMoments();

  const kinds: string[] = [];
  const titles = new Set<string>();
  while (feed.time < start + EVENT_TIMING.lasts + 5) {
    sim.tick(STEP);
    feed.sync();
    const status = feed.status();
    director.update(STEP, feed.takeMoments(), status);
    const main = director.info('main', STEP);
    const { kind, subjects } = director.showing('main');
    if (kinds.at(-1) !== kind) kinds.push(kind);
    const title = director.title();
    if (title) titles.add(title.note);
    if (status.live && !kind.startsWith('opening')) {
      const venues = status.event!.places.map((id) => PLACE_NAMES[id]);
      if (subjects.length) expect(subjects.every((id) => sim.isTakingPart(sim.characters[id])), `${main.caption} at ${feed.time}`).toBe(true);
      else expect(venues).toContain(main.place);
    }
  }
  const opening = kinds.indexOf('opening-swoop');
  expect(kinds.slice(opening, opening + 3)).toEqual(['opening-swoop', 'opening-faces', 'opening-reveal']);
  expect(titles).toContain('Starts in 1');
  expect([...titles].at(-1)).toMatch(/^Won the /);
  expect(kinds.at(-1)).toBe('winner');
});

it('films the arena from the call to fight to the winner, and nothing else once the battle is on', () => {
  const { sim, feed, director } = film(3);
  const kinds: string[] = [];
  const titles: string[] = [];
  let onOtherFighters = 0;
  while (sim.arena.phase !== 'closed' || feed.time < EVENT_TIMING.first) {
    sim.tick(STEP);
    feed.sync();
    const status = feed.status();
    director.update(STEP, feed.takeMoments(), status);
    const main = director.info('main', STEP);
    const { kind, subjects } = director.showing('main');
    if (kinds.at(-1) !== kind) kinds.push(kind);
    const title = director.title();
    if (title && titles.at(-1) !== title.text) titles.push(title.text);
    if (status.battle?.phase === 'fight') {
      expect(subjects.every((id) => sim.isTakingPart(sim.characters[id])), `${main.caption} at ${feed.time}`).toBe(true);
      expect(main.place).toBe(ISLAND_NAME);
      const { subjects: other } = director.showing('alt');
      expect(other.some((id) => subjects.includes(id))).toBe(false);
      if (other.some((id) => sim.isTakingPart(sim.characters[id]))) onOtherFighters++;
    }
  }
  expect(kinds.filter((k) => k.startsWith('arena-'))).toEqual(['arena-call', 'arena-countdown', 'arena-taken', 'arena-everyone', 'arena-crossing', 'arena-landing']);
  expect(kinds).toContain('duel');
  expect(kinds.filter((k) => k === 'last-two')).toHaveLength(1);
  expect(titles).toContain('The last two');
  expect(kinds.at(-1)).toBe('winner');
  expect(titles[0]).toBe('The arena is open');
  expect(titles.at(-1)).toBe(sim.arena.winner);
  expect(onOtherFighters).toBeGreaterThan(50);
});
