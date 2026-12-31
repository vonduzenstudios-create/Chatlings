import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandName } from '../shared';
import { carriedAt, type Carried } from './carried';
import { busAt } from './coach/trips';
import { LocalFeed } from './feed';
import { LINES } from './lift/line';
import { RemoteFeed } from './remoteFeed';
import { Sim } from './sim/sim';
import { carAt, OPEN_CARS, trainAt } from './sim/transit';
import { rayAt, rayPlace } from './wilds/rays';
import { packPlaces } from './wire';

/** The line between a town and a stream page, without the network. */
let page: { onmessage: ((m: { data: unknown }) => void) | null; onopen: (() => void) | null };
beforeEach(() => { vi.stubGlobal('WebSocket', class { static OPEN = 1; readyState = 1; onmessage = null; onopen = null; constructor() { page = this as unknown as typeof page; } send() {} }); });
afterEach(() => vi.unstubAllGlobals());

function town(players: number) {
  const sim = new Sim({ seed: 3, residents: 0 }), here = new LocalFeed(sim), there = new RemoteFeed('', () => {});
  for (const e of sim.schedule.upcoming) e.start += 1e6;
  const tell = (m: unknown) => page.onmessage!({ data: JSON.stringify(m) });
  tell({ type: 'hello', run: '1', rate: 1, time: sim.time });
  const say = (command: CommandName) => { for (let i = 0; i < players; i++) sim.hear({ userId: `${i}`, name: `Dan${i}`, color: null, command }); };
  const send = () => {
    here.sync();
    tell({ type: 'people', people: here.people });
    tell({ type: 'status', status: here.status() });
    page.onmessage!({ data: packPlaces(sim.time, here.people.map(({ id, x, y, z, yaw, speed }) => ({ id, x, y, z, yaw, speed }))) });
  };
  /** One picture after another, 60 a second. The town reports ten times a second, more or less on time. */
  let frame = 0, next = 0;
  const watch = (seconds: number, look: () => void) => {
    for (const end = frame + seconds * 60; frame < end; frame++) {
      if (frame % 3 === 0) sim.tick(0.05);
      if (frame >= next) { send(); next = frame + 5 + (frame * 7) % 4; }
      there.update(1 / 60);
      look();
    }
  };
  return { sim, there, say, watch };
}

/** What they sit or stand in, as it is drawn. */
function vehicle(c: Carried, time: number, feed: RemoteFeed) {
  if (c.by === 'lift') return [LINES[c.line].cabinAt(c.cabin, time)];
  if (c.by === 'bus') return [busAt(feed.status().trip, c.bus, time)];
  return c.by === 'laugh' ? [rayPlace(rayAt(time, c.train).s)] : OPEN_CARS.map((car) => carAt(trainAt(time, c.train).s, car));
}

describe.each([['rail', 'mine', null], ['laugh', 'tame', null], ['bus', 'chairs', 'chairs'], ['lift', 'ice', 'ice']] as const)('passengers of a %s', (by, command, event) => {
  it('keep their place in it in every picture', () => {
    const { sim, there, say, watch } = town(12);
    say('birth');
    sim.tick(20);
    if (event) sim.schedule.bringForward(event, sim.time + 1);
    sim.tick(2);
    say(command);
    const was = new Map<number, { at: string; x: number; y: number; z: number; v: { x: number; z: number } }>();
    /** Pictures of somebody in it while it was moving, and the most that anybody moved in it from one to the next. */
    let pictures = 0, shaken = 0;
    const look = () => {
      for (const p of there.people) {
        if (p?.carried?.by !== by) { was.delete(p?.id); continue; }
        const at = JSON.stringify(p.carried), all = vehicle(p.carried, there.time, there);
        // The car that they are in.
        const v = all.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));
        const dx = p.x - v.x, dz = p.z - v.z, sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), climb = 'climb' in v ? v.climb : 0, ahead = dx * sin + dz * cos;
        const now = { at, x: dx * cos - dz * sin, y: p.y - v.y - ahead * climb, z: ahead, v }, last = was.get(p.id);
        if (last?.at === at) { if (Math.hypot(v.x - last.v.x, v.z - last.v.z) > 0.02) pictures++; shaken = Math.max(shaken, Math.hypot(now.x - last.x, now.y - last.y, now.z - last.z)); }
        was.set(p.id, now);
        expect(carriedAt(p.carried, there.time, there.status().trip).yaw).toBe(p.yaw);
      }
    };
    for (let t = 0; t < 400 && pictures < 3000; t += 5) watch(5, look);
    expect(pictures).toBeGreaterThan(1500);
    expect(shaken).toBeLessThan(1e-6);
  });
});
