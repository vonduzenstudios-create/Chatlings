import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandName } from '../shared';
import { LocalFeed, type Person } from './feed';
import { footingAt, footingOf, within, type Footing } from './footing';
import { RemoteFeed } from './remoteFeed';
import type { Character } from './sim/character';
import { Sim } from './sim/sim';
import { packPlaces } from './wire';

/** The line between a town and a stream page, without the network. */
let page: { onmessage: ((m: { data: unknown }) => void) | null };
beforeEach(() => { vi.stubGlobal('WebSocket', class { static OPEN = 1; readyState = 1; onmessage = null; constructor() { page = this as unknown as typeof page; } send() {} }); });
afterEach(() => vi.unstubAllGlobals());

/** A town that a page watches. Everything comes in the order and as often as server/town.ts sends it, and there are 60 pictures a second. */
function watched(sim: Sim) {
  const here = new LocalFeed(sim), there = new RemoteFeed('', () => {});
  const tell = (m: unknown) => page.onmessage!({ data: JSON.stringify(m) }), status = () => tell({ type: 'status', status: here.status() });
  let urgent = '', next = 0;
  const send = () => {
    tell({ type: 'people', people: here.people });
    page.onmessage!({ data: packPlaces(sim.time, here.people.map((p) => ({ ...(p.deck ?? p), id: p.id, speed: p.speed }))) });
    const now = here.urgentKey();
    if (now !== urgent) { urgent = now; status(); }
  };
  here.sync();
  tell({ type: 'hello', run: '1', rate: 1, time: sim.time });
  status();
  const watch = (seconds: number, look: () => void) => {
    for (let frame = 0; frame < seconds * 60; frame++) {
      if (frame % 3 === 0) { sim.tick(0.05); here.sync(); }
      if (frame >= next) { send(); next = frame + 5 + (frame * 7) % 4; }
      if (frame % 30 === 0) status();
      there.update(1 / 60);
      look();
    }
  };
  return { sim, here, there, watch };
}

/** People who say one thing after another, in a town where nothing else is going on. */
function town(players: number, ...words: CommandName[]) {
  const sim = new Sim({ seed: 5, residents: 0 });
  for (const e of sim.schedule.upcoming) e.start += 1e6;
  for (const command of words) for (let i = 0; i < players; i++) sim.hear({ userId: `${i}`, name: `Dan${i}`, color: null, command });
  return sim;
}
function during(event: string, command: CommandName) {
  const sim = town(24, 'birth');
  sim.schedule.bringForward(event, sim.time + 1);
  sim.tick(2);
  for (const c of sim.characters) sim.command(c, command);
  return sim;
}
function atSea() {
  const sim = town(10, 'birth');
  sim.sea.expects = 'kraken';
  for (const c of sim.characters) { sim.gather(c, 'oak-log', 12); sim.command(c, 'sail'); }
  return sim;
}
/** Somebody has been knocked out in the square, and there are medics. */
function rescue() {
  const sim = town(2, 'birth');
  sim.time = 620;
  const [a, b] = ['Rook', 'Vex'].map((name) => sim.hear({ userId: name, name, color: null, command: 'birth' })!);
  for (const c of sim.characters) { c.socialReadyAt = Infinity; sim.command(c, c === a || c === b ? 'fish' : 'heal'); }
  sim.tick(90);
  for (const c of [a, b]) c.socialReadyAt = 0;
  const s = sim.world.spots.square.filter((o) => !o.sit)[5];
  [a, b].forEach((c, i) => Object.assign(c, { social: null, x: s.x + i * 0.8, baseX: s.x + i * 0.8, z: s.z, baseZ: s.z, y: s.y, baseY: s.y, offX: 0, offZ: 0, route: [], phase: 'doing' }));
  expect(sim.brawls.start(a, b, 'a boat')).toBeTruthy();
  return sim;
}

/** How far somebody is from where the town has them, both measured from what they are on, in metres: up or down, and sideways. */
function offBy(t: ReturnType<typeof watched>, p: Person, on: Footing): { up: number; side: number } | null {
  const q = t.here.people[p.id], drawn = footingAt(on, t.there.time, t.there.status()), real = footingAt(on, t.sim.time, t.here.status());
  if (!drawn || !real || q.footing?.on !== on.on) return null;
  const a = within(drawn, p.deck ?? p), b = within(real, q.deck ?? q);
  return { up: Math.abs(a.y - b.y), side: Math.hypot(a.x - b.x, a.z - b.z) };
}

/** What it is, a town where somebody gets onto one, the seconds of getting on, which is a move of their own, and how long to watch. */
const CASES: [Footing['on'], () => Sim, number, number][] = [
  ['cage', () => during('skate', 'shred'), 0.3, 8],
  ['record', () => during('chairs', 'chairs'), 0.3, 12],
  ['cart', () => during('cookoff', 'cookoff'), 1.5, 30],
  ['beast', () => during('beast', 'defend'), 0.3, 30],
  ['stretcher', rescue, 0.3, 3],
  ['arm', atSea, 0.3, 6],
];

describe.each(CASES)('people on a %s', (on, prepare, getsOn, seconds) => {
  it('stay in their place on it while it moves', () => {
    const sim = prepare(), isOn = (c: Character) => footingOf(c)?.on === on;
    for (let i = 0; i < 9000 && !sim.characters.some(isOn); i++) sim.tick(0.1);
    expect(sim.characters.some(isOn)).toBe(true);
    const t = watched(sim), since = new Map<number, number>(), off = { up: 0, side: 0 };
    let pictures = 0;
    t.watch(seconds, () => {
      for (const p of t.there.people) {
        if (p?.footing?.on !== on) { since.delete(p?.id); continue; }
        if (!since.has(p.id)) since.set(p.id, t.there.time);
        if (t.there.time - since.get(p.id)! < getsOn) continue;
        const by = offBy(t, p, p.footing);
        if (!by) continue;
        pictures++;
        off.up = Math.max(off.up, by.up);
        off.side = Math.max(off.side, by.side);
      }
    });
    expect(pictures).toBeGreaterThan(50);
    expect(off.up).toBeLessThan(0.02);
    // On the record they are still walking to their places.
    if (on !== 'record') expect(off.side).toBeLessThan(0.02);
  }, 60_000);
});
