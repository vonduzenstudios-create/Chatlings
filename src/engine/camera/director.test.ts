import * as THREE from 'three';
import { expect, it } from 'vitest';
import { PLACE_NAMES } from '../../shared';
import { LocalFeed } from '../feed';
import { EVENT_TIMING } from '../sim/events';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import { Director } from './director';

const STEP = 0.1;

it.each([0, 1, 2])('gives scheduled event %i the main camera to itself, from its opening to its winner', (n) => {
  const sim = new Sim({ seed: 7 + n });
  const feed = new LocalFeed(sim);
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const director = new Director(feed, makeWorld().blockers, { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random });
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
