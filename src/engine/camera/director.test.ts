import * as THREE from 'three';
import { ISLAND } from '../arena/island';
import { expect, it } from 'vitest';
import { PLACE_NAMES } from '../../shared';
import { VENUES } from '../arena/venues';
import { groundsAt } from '../arena/venues';
import { Ground } from '../brawl/ground';
import { LocalFeed } from '../feed';
import { EVENT_TIMING, EVENTS } from '../sim/events';
import { groundHeight } from '../sim/land';
import { PLANS } from '../sim/projects';
import { BUILT_SHOT } from './projectShots';
import { Sim } from '../sim/sim';
import { clearView, makeWorld } from '../sim/world';
import { beastAt, type BeastFacts } from '../games/beast/moves';
import { Director } from './director';
import { openAir } from './rigs';
import { armsInFront } from './seaShots';

const STEP = 0.1;
const world = makeWorld();

function film(seed: number) {
  const sim = new Sim({ seed });
  const feed = new LocalFeed(sim);
  let state = 1;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const director = new Director(feed, world.blockers, new Ground(world), { sun: new THREE.Vector3(0.4, 0.8, 0.4).normalize(), lift: () => 0, random, placements: world.placements });
  return { sim, feed, director };
}

/** Where the first three contests are in the running order. */
const CONTESTS = EVENTS.flatMap((e, n) => (e.kind === 'contest' ? [n] : [])).slice(0, 3);

it.each(CONTESTS)('gives scheduled event %i the main camera to itself, from its opening to its winner', (n) => {
  const { sim, feed, director } = film(7 + n);
  const start = EVENT_TIMING.first + n * EVENT_TIMING.every;
  sim.tick(start - 30);
  feed.sync();
  feed.takeMoments();

  const kinds: string[] = [];
  const titles = new Set<string>();
  let gone = 0;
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
      // Somebody who gives up near the end may stay in the picture for the rest of the shot.
      gone = subjects.every((id) => sim.isTakingPart(sim.characters[id])) ? 0 : gone + STEP;
      expect(gone, `${main.caption} at ${feed.time}`).toBeLessThan(5);
      if (!subjects.length) expect(venues).toContain(main.place);
    }
  }
  const opening = kinds.indexOf('opening-swoop');
  expect(kinds.slice(opening, opening + 3)).toEqual(['opening-swoop', 'opening-faces', 'opening-reveal']);
  expect(titles).toContain('Starts in 1');
  expect([...titles].at(-1)).toMatch(/^Won the /);
  expect(kinds.at(-1)).toBe('winner');
});

it('stays with hide and seek from the counting to the winner', () => {
  const { sim, feed, director } = film(4);
  sim.schedule.bringForward('hide', sim.time);
  const kinds = new Set<string>(), titles: string[] = [];
  let away = 0, on = 0;
  while (sim.time < 60 || sim.games.stage !== 'closed') {
    sim.tick(STEP);
    feed.sync();
    const status = feed.status();
    director.update(STEP, feed.takeMoments(), status);
    const { kind, subjects } = director.showing('main'), title = director.title();
    if (title && titles.at(-1) !== title.text) titles.push(title.text);
    if (status.game?.stage !== 'playing') continue;
    kinds.add(kind);
    on++;
    if (!subjects.every((id) => sim.isTakingPart(sim.characters[id]))) away++;
  }
  expect(titles.slice(0, 4)).toEqual(['Hide and seek', 'Hide!', 'Ready or not!', 'The last two']);
  expect(sim.characters.map((c) => c.name)).toContain(titles[4]);
  expect(on).toBeGreaterThan(0);
  expect(away).toBe(0);
  expect(kinds.size).toBeGreaterThan(5);
});

it('shows who won before anything else that happens in the same second', () => {
  const { sim, feed, director } = film(7 + CONTESTS[0]);
  const over = EVENT_TIMING.first + CONTESTS[0] * EVENT_TIMING.every + EVENT_TIMING.lasts;
  sim.tick(over - 20);
  feed.sync();
  feed.takeMoments();
  let named = Infinity;
  while (sim.time < named + 3) {
    sim.tick(STEP);
    feed.sync();
    const moments = feed.takeMoments(), winner = moments.find((m) => m.kind === 'winner');
    if (winner) {
      named = sim.time;
      const other = feed.people.find((p) => p.visible && !winner.subjects.includes(p.id))!;
      moments.push({ ...winner, kind: 'birth', score: 120, title: undefined, subjects: [other.id] });
    }
    director.update(STEP, moments, feed.status());
    expect(director.showing('main').kind).not.toBe('birth');
    expect(sim.time).toBeLessThan(over + 5);
  }
  expect(director.showing('main').kind).toBe('winner');
});

it('films the town race from the start line to the winner, and always sees whom it is about', () => {
  const { sim, feed, director } = film(6);
  sim.schedule.bringForward('race', sim.time);
  const kinds = new Set<string>(), titles: string[] = [];
  while (sim.time < 60 || sim.games.stage !== 'closed') {
    sim.tick(STEP);
    feed.sync();
    const status = feed.status();
    director.update(STEP, feed.takeMoments(), status);
    const { kind, subjects } = director.showing('main'), title = director.title();
    if (title && titles.at(-1) !== title.text) titles.push(title.text);
    if (status.game?.stage !== 'playing') continue;
    kinds.add(kind);
    expect(subjects.every((id) => sim.isTakingPart(sim.characters[id])), kind).toBe(true);
  }
  for (const title of ['Once round the town', '1', 'Go!', 'The home straight']) expect(titles).toContain(title);
  for (const kind of ['game-line-up', 'game-ready', 'game-away', 'game-wide', 'ending']) expect(kinds).toContain(kind);
  // Between the pictures of everybody there is time for more than one kind of shot of somebody.
  expect([...kinds].filter((kind) => ['game-tumble', 'game-hurdle', 'game-climb', 'game-lead', 'game-last', 'game-train', 'game-stitch', 'game-line'].includes(kind)).length).toBeGreaterThan(1);
});

it('gives everybody time to read each title in a tug of war, and leaves pauses between its small stories', () => {
  const { sim, feed, director } = film(4);
  for (let i = 0; i < 150; i++) sim.hear({ userId: `t${i}`, name: `TestOddPickle${i}`, color: null, command: 'birth' });
  sim.schedule.bringForward('pull', sim.time);
  const { start } = sim.schedule.upcoming[0];
  sim.tick(1);
  for (let i = 0; i < 150; i++) sim.hear({ userId: `t${i}`, name: `TestOddPickle${i}`, color: null, command: 'pull' });
  sim.tick(start - sim.time - 12);
  feed.sync();
  feed.takeMoments();
  const shown: { text: string; from: number; to: number; story: boolean }[] = [];
  while (sim.games.stage !== 'closed') {
    sim.tick(STEP);
    feed.sync();
    director.update(STEP, feed.takeMoments(), feed.status());
    const title = director.title(), last = shown.at(-1);
    if (!title) continue;
    if (last?.text === title.text && sim.time - last.to < 1) last.to = sim.time;
    else shown.push({ text: title.text, from: sim.time, to: sim.time, story: /^(hanging|topple)$/.test(director.showing('main').kind.replace('game-', '')) });
  }
  const stories = shown.filter((t) => t.story);
  expect(stories.length).toBeGreaterThan(0);
  // Only the end of a round may cut a story short that has just come up, and even that waits 1.5 seconds (PATIENCE in banner.ts).
  const short = shown.filter((t) => !/^\d$/.test(t.text) && t.to - t.from <= 2);
  expect(short.length, short.map((t) => t.text).join()).toBeLessThan(2);
  for (const t of short) {
    expect(t.story, t.text).toBe(true);
    expect(t.to - t.from, t.text).toBeGreaterThan(1.4);
    expect(shown[shown.indexOf(t) + 1].text).toBe('Over the edge!');
  }
  for (const t of stories) {
    const before = shown[shown.indexOf(t) - 1];
    expect(t.from - before.to, `${before.text}, then ${t.text}`).toBeGreaterThan(9);
  }
});

it('films paintball from the paint can to the winner, who can be seen when their name is up', () => {
  const { sim, feed, director } = film(3);
  sim.schedule.bringForward('paintball', sim.time);
  const kinds = new Set<string>(), titles: string[] = [];
  let won = 0, seen = 0;
  while (sim.time < 60 || sim.games.stage !== 'closed') {
    sim.tick(STEP);
    feed.sync();
    const status = feed.status();
    director.update(STEP, feed.takeMoments(), status);
    const { kind, subjects } = director.showing('main'), title = director.title();
    if (title && titles.at(-1) !== title.text) titles.push(title.text);
    if (kind === 'winner') {
      const p = feed.people[subjects[0]];
      won++;
      if (clearView(world.blockers, director.mainCamera.position, { x: p.x, y: p.y + 1.5, z: p.z })) seen++;
    }
    if (status.game?.stage !== 'playing') continue;
    kinds.add(kind);
    expect(subjects.every((id) => sim.isTakingPart(sim.characters[id])), kind).toBe(true);
  }
  expect(titles).toContain('One hit and you are out');
  expect(titles.some((t) => /^(Two|Three|Four|Five) teams of \d+$/.test(t))).toBe(true);
  for (const kind of ['game-land', 'game-teams', 'game-spread', 'game-ready', 'game-wide', 'game-duel']) expect(kinds).toContain(kind);
  expect(won).toBeGreaterThan(20);
  expect(seen / won).toBeGreaterThan(0.9);
});

it.each([9, 10, 11])('turns the main camera to everyone who shows off what came with a medal (seed %i)', (seed) => {
  const { sim, feed, director } = film(seed);
  // A street fight would keep the camera, and so would a ship that meets the kraken.
  sim.brawls.mayStart = () => false;
  sim.sea.step = () => {};
  sim.tick(EVENT_TIMING.first + EVENT_TIMING.every + EVENT_TIMING.lasts - 2);
  feed.sync();
  feed.takeMoments();
  const shows = new Set<number>(), filmed = new Set<number>(), titles = new Set<string>();
  for (const until = sim.time + 80; sim.time < until; ) {
    sim.tick(STEP);
    feed.sync();
    const moments = feed.takeMoments();
    // One that begins at the very end can't be filmed any more.
    if (sim.time < until - 10) for (const m of moments) if (m.medal) shows.add(m.subjects[0]);
    director.update(STEP, moments, feed.status());
    const { kind, subjects } = director.showing('main');
    if (kind === 'loot') filmed.add(subjects[0]);
    const title = director.title();
    if (title) titles.add(title.note.replace(/ with .*/, ''));
  }
  expect(shows.size).toBeGreaterThanOrEqual(2);
  for (const id of shows) expect(filmed).toContain(id);
  expect(titles).toContain('Won the fishing derby');
});

it('films the arena from the call to fight to the winner, and nothing else once the battle is on', () => {
  const { sim, feed, director } = film(3);
  const kinds: string[] = [];
  const titles: string[] = [];
  let onOtherFighters = 0, shots = 0, ofRock = 0;
  const point = new THREE.Vector3();
  while (sim.arena.phase !== 'closed' || feed.time < EVENT_TIMING.first) {
    sim.tick(STEP);
    feed.sync();
    const status = feed.status();
    director.update(STEP, feed.takeMoments(), status);
    const main = director.info('main', STEP);
    const { kind, subjects } = director.showing('main');
    // Once it is over, the camera may turn to something else in the same moment.
    const over = sim.arena.phase === 'closed' && feed.time > EVENT_TIMING.first;
    if (kinds.at(-1) !== kind && !over) kinds.push(kind);
    const title = director.title();
    if (title && titles.at(-1) !== title.text) titles.push(title.text);
    if (kinds.includes('winner') && status.battle) expect(kind).toBe('winner');
    if (status.battle?.phase === 'fight') {
      expect(subjects.every((id) => sim.isTakingPart(sim.characters[id])), `${main.caption} at ${feed.time}`).toBe(true);
      expect(main.place).toBe(VENUES.royale.grounds.name);
      // How often is there nothing to see but a cliff?
      shots++;
      const { x, y, z } = director.mainCamera.getWorldDirection(point).multiplyScalar(1.5).add(director.mainCamera.position);
      if (VENUES.royale.grounds.heightAt(x, z) > y) ofRock++;
      const { subjects: other } = director.showing('alt');
      expect(other.some((id) => subjects.includes(id)), `${kind} and ${director.showing('alt').kind} at ${feed.time}`).toBe(false);
      if (other.some((id) => sim.isTakingPart(sim.characters[id]))) onOtherFighters++;
    }
  }
  expect(kinds.filter((k) => k.startsWith('arena-'))).toEqual(['arena-call', 'arena-ship', 'arena-countdown', 'arena-taken', 'arena-everyone', 'arena-crossing', 'arena-landing']);
  expect(kinds).toContain('duel');
  expect(kinds.filter((k) => k === 'last-two')).toHaveLength(1);
  expect(titles).toContain('The last two');
  expect(kinds.at(-1)).toBe('winner');
  expect(titles[0]).toBe('The arena is open');
  expect(titles.at(-1)).toBe(sim.arena.winner);
  expect(onOtherFighters).toBeGreaterThan(50);
  expect(ofRock).toBeLessThan(shots * 0.01);
});

it('never puts a camera inside a rock, a tree or a ruin on the arena island', () => {
  let frames = 0, inside = 0;
  for (const seed of [3, 4, 5]) {
    const { sim, feed, director } = film(seed);
    while (sim.arena.phase !== 'won') {
      sim.tick(STEP);
      feed.sync();
      director.update(STEP, feed.takeMoments(), feed.status());
      if (sim.arena.phase !== 'fight') continue;
      for (const { position: eye } of [director.mainCamera, director.altCamera]) {
        if (!groundsAt(eye.x, eye.z)) continue;
        frames++;
        if (ISLAND.bulky.some((b) => eye.y < b.top + 0.1 && Math.hypot(eye.x - b.x, eye.z - b.z) < b.r + 0.3)) inside++;
      }
    }
  }
  expect(frames).toBeGreaterThan(3000);
  expect(inside / frames).toBeLessThan(0.002);
}, 30_000);

it('gives a street fight the main camera from the first shove to the winner, but never over an event', () => {
  const { sim, feed, director } = film(5);
  const start = (sim.schedule.upcoming[0].start += 300);
  const kinds: string[] = [];
  const run = (until: () => boolean) => {
    for (let i = 0; i < 4000 && !until(); i++) {
      sim.tick(STEP);
      feed.sync();
      director.update(STEP, feed.takeMoments(), feed.status());
      director.info('main', STEP);
      const { kind } = director.showing('main');
      if (kinds.at(-1) !== kind) kinds.push(kind);
    }
  };
  const fight = () => {
    for (const c of sim.characters) if (c.brawl) sim.brawls.drop(c);
    const free = sim.characters.filter((c) => !c.inside && !c.social && !c.arena);
    for (const a of free) for (const b of free) {
      const brawl = a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 6 && sim.brawls.start(a, b, 'a hat');
      if (brawl) return brawl;
    }
    throw new Error('Nobody to fight');
  };
  run(() => sim.time > 12);
  const first = fight();
  const began = sim.time;
  run(() => sim.time > began + 4.5 && first.phase === 'fight');
  expect(director.brawl?.id).toBe(first.id);
  const { ids } = director.brawl!;
  // Seen from the camera, the first of the two is on the left.
  const at = ids.map((id) => new THREE.Vector3(feed.people[id].x, 1, feed.people[id].z).project(director.mainCamera).x);
  expect(at[0]).toBeLessThan(at[1]);
  run(() => first.phase === 'done');
  const shown = kinds.filter((k) => k.startsWith('brawl'));
  expect(shown[0]).toBe('brawl-intro');
  expect(shown).toContain('brawl-side');
  expect(shown.at(-1)).toBe('brawl-over');

  // The arena's call to fight comes half-way through this one.
  run(() => sim.time > start - EVENT_TIMING.arenaGathers - 6 && !!fight());
  run(() => sim.schedule.open !== null && sim.time > start - EVENT_TIMING.arenaGathers + 1);
  expect(director.showing('main').kind).toBe('arena-call');
});

it('keeps both mobs in the picture for the whole of a mob battle', () => {
  const { sim, feed, director } = film(5);
  sim.schedule.upcoming.forEach((e) => (e.start += 3000));
  const step = () => { sim.tick(STEP); feed.sync(); director.update(STEP, feed.takeMoments(), feed.status()); };
  while (sim.time < 12) step();
  let filmed = 0, frames = 0, seen = 0;
  for (const c of sim.characters.filter((o) => !o.inside && !o.social).slice(0, 30)) {
    if (filmed === 3 || !sim.stageMobBattle(c)) continue;
    // Somebody else may be fighting elsewhere.
    const b = c.brawl!.brawl;
    filmed++;
    while (b.phase !== 'done') {
      step();
      if (director.brawl?.id !== b.id || b.phase === 'over') continue;
      const eye = director.mainCamera.position;
      // It may still be flying down from an aerial while the two square up.
      if (b.phase === 'face-off') continue;
      expect(Math.hypot(eye.x - b.site.x, eye.z - b.site.z)).toBeLessThan(11);
      for (const { c: { summon } } of b.mobs!.sides) if (summon?.bout) {
        const { x, y, z } = summon.bout, p = new THREE.Vector3(x, y + 0.3, z).project(director.mainCamera);
        frames++;
        if (Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95) seen++;
      }
    }
    for (let i = 0; i < 40; i++) step();
  }
  expect(filmed).toBeGreaterThan(1);
  expect(seen / frames).toBeGreaterThan(0.97);
}, 30_000);

it('stays with a find from its reveal until its owner wears it', () => {
  // How many finds get filmed differs a lot from town to town. In this one it is many.
  const { sim, feed, director } = film(18);
  sim.schedule.upcoming[0].start += 3000;
  const step = () => {
    sim.tick(STEP);
    feed.sync();
    director.update(STEP, feed.takeMoments(), feed.status());
    return director.info('main', STEP);
  };
  let seen = 0;
  for (let i = 0; i < 12_000 && seen < 4; i++) {
    step();
    const { kind, subjects } = director.showing('main');
    if (kind !== 'loot') continue;
    seen++;
    const [id] = subjects;
    const { show } = feed.people[id];
    expect(show!.until - feed.time).toBeGreaterThan(3);
    const { shotNumber } = director;
    while (feed.time < show!.until) {
      const { tags } = step();
      expect(director.shotNumber, `cut away at ${feed.time}`).toBe(shotNumber);
      expect(tags.some((t) => t.id === id)).toBe(true);
      // The find floats 2.4 m up, and all of it is in the picture.
      const { x, y, z } = feed.people[id];
      const top = new THREE.Vector3(x, y + 2.85, z).project(director.mainCamera);
      expect(top.y).toBeLessThan(1);
    }
    const { caption } = step();
    expect(director.shotNumber).toBe(shotNumber);
    if (show!.wears) expect(caption).toMatch(/ (put (it|them) on|is keeping it to hand)$/);
    while (director.shotNumber === shotNumber) step();
  }
  expect(seen).toBe(4);
});

it('names someone only when the main camera has them in view, also after flying down from an aerial', () => {
  let named = 0, flights = 0;
  const point = new THREE.Vector3();
  // Not every town happens to have such a flight that ends at somebody.
  for (let seed = 4; seed <= 9 && !flights; seed++) {
    const { sim, feed, director } = film(seed);
    let before = '';
    while (feed.time < EVENT_TIMING.first + EVENT_TIMING.every - 40) {
      sim.tick(STEP);
      feed.sync();
      director.update(STEP, feed.takeMoments(), feed.status());
      const { caption } = director.info('main', STEP);
      const { kind, subjects } = director.showing('main');
      if (kind !== before) {
        if (before.startsWith('aerial') && subjects.length && !caption) flights++;
        before = kind;
      }
      const who = subjects.length ? feed.people[subjects[0]] : null;
      if (!who || !caption.startsWith(who.name)) continue;
      named++;
      // The shape of the main picture on the stream (src/ui/layout.ts), which the page sets when it draws.
      director.mainCamera.aspect = 1456 / 1008;
      director.mainCamera.updateProjectionMatrix();
      const { x, y, z } = point.set(who.x, who.y + 1.2, who.z).project(director.mainCamera);
      // The caption goes once nothing of them is left on screen, which is a little past the edge.
      expect(Math.max(Math.abs(x), Math.abs(y)), `${caption} at ${feed.time} in ${kind}`).toBeLessThan(1.12);
      expect(z).toBeLessThan(1);
    }
  }
  expect(named).toBeGreaterThan(500);
  expect(flights).toBeGreaterThan(0);
}, 120_000);

it('takes a fight at sea to the main camera when players are in it, from the first sight to the end', () => {
  const { sim, feed, director } = film(3);
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  sim.sea.expects = 'pirates';
  const say = (command: 'birth' | 'sail') => Array.from({ length: 6 }, (_, i) => sim.hear({ userId: `${i}`, name: `Dan${i}`, color: null, command })!);
  const crew = say('birth');
  say('sail');
  while (!crew.some((c) => c.voyage && sim.sea.fight?.ship === c.voyage.ship) && sim.time < 700) sim.tick(STEP);
  feed.sync();
  feed.takeMoments();
  const { id } = sim.sea.fight!, kinds = new Set<string>(), titles = new Set<string>();
  while (sim.sea.fight?.id === id && !sim.sea.fight.done) {
    sim.tick(STEP);
    feed.sync();
    director.update(STEP, feed.takeMoments(), feed.status());
    const { kind, subjects } = director.showing('main'), eye = director.mainCamera.position;
    if (kind.startsWith('sea-')) {
      kinds.add(kind);
      expect(director.seaBattle?.id).toBe(id);
      // Always above the water, and never far from the ship.
      const at = sim.sea.attitude(sim.sea.fight.ship);
      expect(eye.y).toBeGreaterThan(-0.4);
      expect(Math.hypot(eye.x - at.x, eye.z - at.z)).toBeLessThan(130);
      for (const s of subjects) expect(feed.people[s].aboard).not.toBeNull();
      expect(director.showing('alt').kind.startsWith('sea-')).toBe(false);
    }
    const title = director.title();
    if (title) titles.add(title.text);
  }
  expect(kinds.size).toBeGreaterThan(4);
  expect([...kinds].at(-1)).toMatch(/^sea-(over|lost)$/);
  expect([...titles].some((t) => /Pirates beaten|overpowered/.test(t))).toBe(true);
});

it('turns to what the town has just finished building, and stays until everybody could read the plaque', () => {
  for (const id of ['guesthouse', 'footbridge', 'watchtower', 'library', 'skytower'] as const) {
    const { sim, feed, director } = film(5);
    sim.projects.built = id === 'skytower' ? 9 : PLANS.findIndex((p) => p.id === id);
    const run = (seconds: number, each?: () => void) => {
      for (let t = 0; t < seconds; t += STEP) {
        sim.tick(STEP);
        feed.sync();
        director.update(STEP, feed.takeMoments(), feed.status());
        each?.();
      }
    };
    run(12);
    sim.projects.wood = sim.projects.stone = 1;
    let shown = 0;
    run(20, () => {
      if (director.showing('main').kind !== 'built') return;
      shown += STEP;
      const { x, y, z } = director.mainCamera.position;
      expect(world.blockers.some((b) => !b.askew && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y < b.h && y > (b.from ?? -1)), `${id} after ${shown}`).toBe(false);
    });
    expect(shown, id).toBeCloseTo(BUILT_SHOT, 0);
    expect(director.showing('alt').kind).not.toBe('built');
  }
});

it('shows the world about as often as its people between events, and never leaves it for long', () => {
  const { sim, feed, director } = film(12);
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  for (let i = 0; i < 25; i++) sim.hear({ userId: `${i}`, name: `Dan${i}`, color: null, command: 'birth' });
  sim.tick(120);
  feed.sync();
  feed.takeMoments();
  let wide = 0, all = 0, since = 0, longest = 0;
  for (let t = 0; t < 900; t += STEP) {
    sim.tick(STEP);
    feed.sync();
    director.update(STEP, feed.takeMoments(), feed.status());
    const { kind } = director.showing('main');
    // A fight on land or at sea is told to its end.
    if (/^(brawl|sea)-/.test(kind)) { since = 0; continue; }
    all++;
    if (/^(aerial|place|train|coaster|sail)/.test(kind)) { wide++; since = 0; }
    else longest = Math.max(longest, since += STEP);
  }
  expect(wide / all).toBeGreaterThan(0.4);
  expect(longest).toBeLessThan(75);
});

it.each(CONTESTS)('films contest %i in its own way', (n) => {
  const start = EVENT_TIMING.first + n * EVENT_TIMING.every, own = { derby: /^derby-/, dojo: /^dojo-/, market: /^rush-/ }[EVENTS[n].id]!;
  const watch = (seed: number) => {
    const { sim, feed, director } = film(seed), kinds = new Set<string>();
    sim.tick(start);
    while (sim.time < start + EVENT_TIMING.lasts - 2) {
      sim.tick(STEP);
      feed.sync();
      director.update(STEP, feed.takeMoments(), feed.status());
      kinds.add(director.showing('main').kind);
    }
    expect([...kinds].some((k) => own.test(k)), [...kinds].join()).toBe(true);
    return [...kinds].some((k) => k.startsWith('contest-'));
  };
  // The dice decide about each wide shot, so once in a while a whole contest goes by without this one. Hardly ever two.
  expect(watch(20 + n) || watch(120 + n)).toBe(true);
});

it('opens every round of a cup with a picture of all its rings, and then films duels', () => {
  const { sim, feed, director } = film(4);
  sim.schedule.bringForward('duels', sim.time + 1);
  for (let i = 0; i < 20; i++) for (const command of ['birth', 'duel'] as const) sim.hear({ userId: `u${i}`, name: `v${i}`, color: null, command });
  const titles: string[] = [], rounds = new Map<number, string[]>();
  for (let i = 0; i < 6000 && sim.arena.phase !== 'won'; i++) {
    sim.tick(STEP);
    feed.sync();
    const status = feed.status(), { battle } = status;
    director.update(STEP, feed.takeMoments(), status);
    if (!battle?.cup) continue;
    const { kind } = director.showing('main'), { round } = battle.cup, seen = rounds.get(round) ?? [];
    if (seen.at(-1) !== kind) rounds.set(round, [...seen, kind]);
    const title = director.title()?.text;
    if (title && titles.at(-1) !== title) titles.push(title);
  }
  const all = [...rounds.values()];
  expect(all.length).toBeGreaterThan(4);
  for (const seen of all.slice(0, -1)) {
    expect(seen).toContain('cup-round');
    expect(seen).toContain('duel');
  }
  expect(all.at(-1)).toContain('last-two');
  expect(titles.slice(-3)).toEqual(['Quarterfinals', 'Semifinals', 'The final']);
}, 40_000);

it('stays on the beast with the main camera for the whole fight, with the people around it in the picture', () => {
  const { sim, feed, director } = film(4);
  sim.schedule.bringForward('beast', sim.time);
  for (let i = 0; i < 60; i++) for (const command of ['birth', 'defend'] as const) sim.hear({ userId: `u${i}`, name: `Dan${i}`, color: null, command });
  let steps = 0, whole = 0, crowd = 0, people = 0;
  const kinds = new Set<string>(), camera = director.mainCamera;
  // As narrow as the main picture is.
  camera.aspect = 1.44;
  const seen = (x: number, y: number, z: number) => { const p = new THREE.Vector3(x, y, z).project(camera); return p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1; };
  for (let t = 0; t < 400; t += STEP) {
    sim.tick(STEP);
    feed.sync();
    const status = feed.status(), { game } = status;
    if (game?.stage === 'won') break;
    director.update(STEP, feed.takeMoments(), status);
    const { kind, subjects } = director.showing('main');
    if (game?.stage !== 'playing' || kind.startsWith('game-beast-')) continue;
    steps++;
    kinds.add(kind);
    expect(subjects).toEqual([]);
    const b = beastAt((game.facts as BeastFacts).acts, feed.time), { position } = camera;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    expect(seen(b.x, 6, b.z)).toBe(true);
    if (seen(b.x, 1, b.z) && seen(b.x, 12, b.z)) whole++;
    expect(openAir(world.blockers, position, 0)).toBe(true);
    const there = feed.people.filter((p) => p.inEvent && p.visible);
    people += there.length;
    crowd += there.filter((p) => seen(p.x, p.y + 1, p.z)).length;
  }
  expect(steps).toBeGreaterThan(600);
  expect([...kinds]).toEqual(['game-wide']);
  expect(whole / steps).toBeGreaterThan(0.95);
  expect(crowd / people).toBeGreaterThan(0.75);
}, 40_000);

it('knows every building of the town from its first shot on, wherever the last person it filmed was', () => {
  const { sim, feed, director } = film(4);
  for (const e of sim.schedule.upcoming) e.start += 10_000;
  let shots = 0, inside = 0;
  for (let t = 0; t < 300; t += STEP) {
    sim.tick(STEP);
    feed.sync();
    director.update(STEP, feed.takeMoments(), feed.status());
    shots++;
    if (!openAir(world.blockers, director.mainCamera.position, 0)) inside++;
  }
  expect(inside / shots).toBeLessThan(0.02);
}, 40_000);

it('keeps the arms of the kraken from standing in front of the camera', () => {
  const { sim, feed, director } = film(2);
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  sim.sea.expects = 'kraken';
  for (const command of ['birth', 'sail'] as const) for (let i = 0; i < 8; i++) sim.hear({ userId: `${i}`, name: `Dan${i}`, color: null, command });
  while (!sim.sea.fight && sim.time < 900) sim.tick(STEP);
  feed.sync();
  feed.takeMoments();
  const { id } = sim.sea.fight!, kinds = new Set<string>(), chart = () => ({ sea: feed.status().sea, time: feed.time });
  let steps = 0, behind = 0, run = 0, longest = 0;
  while (sim.sea.fight?.id === id && !sim.sea.fight.done) {
    sim.tick(STEP);
    feed.sync();
    director.update(STEP, feed.takeMoments(), feed.status());
    const { kind } = director.showing('main');
    if (!kind.startsWith('sea-') || sim.sea.fight.phase !== 'fight') continue;
    kinds.add(kind);
    steps++;
    const covers = armsInFront(chart, director['ops'][0].pose) > 0.15;
    run = covers ? run + STEP : 0;
    if (covers) behind++;
    longest = Math.max(longest, run);
  }
  expect(kinds).toContain('sea-foe');
  expect(steps).toBeGreaterThan(200);
  expect(behind / steps).toBeLessThan(0.08);
  // Between a third of a second and 1.6 seconds, in eight different towns.
  expect(longest).toBeLessThan(2);
}, 40_000);

it('shows new land from the ship, and every new region from the air', () => {
  const { sim, feed, director } = film(12);
  sim.schedule.upcoming.forEach((e) => (e.start += 1e6));
  const say = (command: 'birth' | 'explore') => Array.from({ length: 7 }, (_, i) => sim.hear({ userId: `${i}`, name: `Dan${i}`, color: null, command })!);
  say('birth');
  say('explore');
  while (!sim.sea.ships.some((s) => s.explores && s.stage === 'open-sea') && sim.time < 900) sim.tick(STEP);
  feed.sync();
  feed.takeMoments();
  const kinds = new Set<string>(), titles = new Set<string>();
  while (!sim.sea.ships.some((s) => s.explores && s.stage === 'returning') && sim.time < 2000) {
    sim.tick(STEP);
    feed.sync();
    director.update(STEP, feed.takeMoments(), feed.status());
    const { kind } = director.showing('main'), { position: p } = director.mainCamera;
    kinds.add(kind);
    titles.add(director.title()?.text ?? '');
    expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    if (kind === 'discovery' || kind === 'new-land') expect(p.y).toBeGreaterThan(groundHeight(p.x, p.z) + 5);
  }
  const [land] = sim.sea.expeditions.lands;
  expect([...kinds]).toEqual(expect.arrayContaining(['ship-land-ho', 'discovery']));
  expect(titles).toContain(land.name);
  expect(land.regions.filter((o) => titles.has(o.name)).length).toBeGreaterThan(0);
}, 60_000);
