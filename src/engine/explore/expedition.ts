import { PRIORITY } from '../../shared';
import type { Vec3 } from '../../shared';
import { HULLS } from '../../models/ships/hulls';
import { SEA_LEVEL, type Attitude, type Leg, fromWorld } from '../sea/charts';
import type { Sailor, Ship, Stage, Task } from '../sea/sailor';
import type { SeaTown } from '../sea/sea';
import { attitudeOf, deckWay, hatchOf, postsOf } from '../sea/ships';
import { isTester, type Character } from '../sim/character';
import { rollLoot } from '../sim/loot';
import { pick } from '../sim/rng';
import { whole } from '../sim/save';
import { continentOf, type Continent, type Landmark } from './continents';
import { nameContinent, nameRegion, nameSea } from './names';

/**
 * Exploring. Whoever is in the harbour for it goes out together, past the edge of the map. Until the next land is found, each
 * trip charts another piece of ocean. Then every trip lands somewhere new, and the crew walks on into the mist in small groups,
 * from one region to the next. Whoever gets somewhere first gives it their name, and the town remembers that for good.
 *
 * A ship does the same here as on any other voyage, and belongs to sea.ts. This is only what is different about it.
 */

/** The most people on one trip. Whoever doesn't fit on deck is below until they land. */
export const MOST_EXPLORERS = 48;
/** How many trips it takes to find the next land: the first is always lucky, and later ones lie further out. */
export const tripsTo = (lands: number) => Math.min(4, lands ? 1 + lands : 1);
/** Seconds after which no group goes on into the mist any more, and after which whoever has lost their way is fetched. */
const DAYLIGHT = 130, GIVES_UP = 330;
/** People in one group, more or less, and how many groups there are at most. */
const GROUP = 4, GROUPS = 6;
/** Metres per second, on foot and in the water. */
const WALK = 2.9, SWIM = 1.7;
/** How far under the surface the feet of a swimmer are. */
export const SWIMS = 1.15;
/** Seconds that they look at what they have found. */
const MARVEL = 10;
const NEXT = 0.4, ALL = 14;
/** Coins and experience for a new region, for a new continent, and for whoever is first. Ten experience is a minute of ordinary work. */
const REGION = { coins: 35, xp: 20 }, LAND = { coins: 100, xp: 60 }, FIRST = 60, SEA = { coins: 40, xp: 20 };
/** Minutes of practice that a discovery is worth. */
const TEACHES = 4;
/** How often a find turns up at a new place. */
const FINDS = 0.35;

/** A place on the new map, and whose name it has. `at` is the game time, for whoever wants to see the mist lift. */
export interface Opened { site: number; name: string; by: string; at: number; /** By a test player, so it is forgotten at a restart. */ test?: boolean }
interface Land { id: number; name: string; by: string; test?: boolean; regions: Opened[] }
export interface SavedMap { lands: { id: number; name: string; by: string; regions: Omit<Opened, 'at'>[] }[]; seas: { name: string; by: string }[]; trips: number }

export interface ExploreStatus {
  /** The land that is on the way, or that the last trip went to. Null until the first. */
  land: { id: number; /** Null as long as nobody has seen it. */ name: string | null; by: string; opened: Opened[]; regions: number } | null;
  /** How many continents, regions and seas are on the map. */
  lands: number; regions: number; seas: number;
}

export interface Look { land: number; site: number | null }

/** Whose name goes on the map: a player's before a resident's, and a test player's only if there is nobody else. */
const rank = (c: Character) => (isTester(c) ? 0 : c.userId ? 2 : 1);
/** How a name is saved. */
const named = ({ name, by }: { name: string; by: string }) => ({ name: whole(name), by: whole(by) });
const tested = (c: Character) => (isTester(c) ? { test: true } : {});

/** What it needs from the sea. */
export interface Deck {
  readonly town: SeaTown;
  go(ship: Ship, leg: Leg, cruise?: number): void;
  setStage(ship: Ship, stage: Stage): void;
  walk(s: Sailor, speed: number, dt: number): boolean;
  takePost(s: Sailor): void;
  attitude(ship: Ship): Attitude;
  /** Into the harbour at home, as after any other voyage. */
  bringHome(ship: Ship): void;
}

interface Group {
  members: Sailor[];
  /** The site where they are, or that they are on their way to. */
  at: number; to: number | null;
  /** The way there, how far along it they are, and since when they have been standing still. */
  way: { x: number; y: number; z: number; s: number }[]; s: number; since: number;
  heading: 'on' | 'back';
}
interface Trip { ship: Ship; land: Continent | null; site: number; groups: Group[]; landed: number; ashore: boolean; found: number }

export class Expeditions {
  readonly lands: Land[] = [];
  private seas: { name: string; by: string; test?: boolean }[] = [];
  /** Trips since the last land was found. */
  private trips = 0;
  private trip: Trip | null = null;
  /** The land that pages should have ready. */
  private near: number | null = null;

  constructor(private deck: Deck) {}

  /** One at a time, so that everybody who wants to go is on the same ship. */
  get isOut() { return this.trip !== null; }
  private get names() { return new Set([...this.lands.flatMap((l) => [l.name, ...l.regions.map((o) => o.name)]), ...this.seas.map((s) => s.name)]); }
  private landOf(id: number) { return this.lands.find((l) => l.id === id); }
  private isOpen(land: number, site: number) { return this.landOf(land)?.regions.some((o) => o.site === site) ?? false; }

  // --- There and back --------------------------------------------------------

  /** Out of the harbour, and on to the edge of the map. */
  leave(ship: Ship) {
    this.trip = { ship, land: null, site: 0, groups: [], landed: 0, ashore: false, found: 0 };
    this.deck.go(ship, 'beyond');
    this.deck.setStage(ship, 'venturing');
  }

  /** A ship that got to the end of one part of its way, or that lies at anchor. */
  sail(ship: Ship, arrived: boolean, dt: number) {
    const { deck, trip } = this, { town } = deck;
    if (!trip) return deck.bringHome(ship);
    switch (ship.stage) {
      case 'venturing':
        if (!arrived) return;
        if (!ship.crew.length) return this.home(ship);
        this.plan(trip);
        deck.go(ship, 'open-sea');
        deck.setStage(ship, 'open-sea');
        return;
      case 'open-sea':
        if (!arrived) return;
        if (!trip.land || !ship.crew.length) { this.chart(ship); return this.home(ship); }
        deck.go(ship, `in ${trip.land.id} ${trip.site}`);
        deck.setStage(ship, 'nearing');
        if (this.landOf(trip.land.id)) this.look(trip, `${ship.name} is back at ${this.landOf(trip.land.id)!.name}`, 'land-ho', 55);
        else this.discover(trip);
        return;
      case 'nearing':
        if (arrived) this.goAshore(trip);
        return;
      case 'anchored':
        this.explore(trip, dt);
        if (!ship.crew.every((s) => s.task === 'aboard' || s.task === 'below') || town.time - ship.since < 4) return;
        deck.go(ship, `out ${trip.land!.id} ${trip.site}`);
        deck.setStage(ship, 'departing');
        return;
      case 'departing':
        if (arrived) this.home(ship);
    }
  }

  private home(ship: Ship) {
    this.trip = null;
    this.deck.bringHome(ship);
  }

  /** Where this trip goes: to what is left of a land that is known, or to the next one if they get that far. */
  private plan(trip: Trip) {
    const { town } = this.deck, open = this.lands.find((l) => l.regions.length < continentOf(l.id).sites.length);
    if (!open && ++this.trips < tripsTo(this.lands.length)) return;
    let id = open?.id ?? 0;
    while (!open && this.landOf(id)) id++;
    const land = continentOf(id), ports = land.sites.filter((s) => s.landing), fresh = ports.filter((s) => !this.isOpen(id, s.id));
    trip.land = land;
    this.near = id;
    // On a new stretch of coast for as long as there is one, and then wherever it isn't far to the rest.
    trip.site = (fresh.length ? pick(town.random, fresh) : ports.reduce((a, b) => (this.toMist(land, b.id) < this.toMist(land, a.id) ? b : a))).id;
  }
  private toMist(land: Continent, from: number) { return this.route(land, from, (id) => !this.isOpen(land.id, id))?.length ?? 99; }

  /** Whoever has done this the most sees it first. */
  private lookout(crew: readonly Sailor[]): Character | null {
    const { town } = this.deck, sharp = (c: Character) => 1000 * rank(c) + town.skill(c, 'Exploring') * 0.3 + town.random() * 40;
    return crew.map(({ c }) => ({ c, k: sharp(c) })).sort((a, b) => b.k - a.k)[0]?.c ?? null;
  }

  private look(trip: Trip, caption: string, what: 'land-ho' | 'horizon' | 'overboard', score: number, title?: { text: string; note: string }) {
    const { ship } = trip;
    this.deck.town.moment({ kind: 'ship', score, subjects: ship.crew.slice(0, 5).map((s) => s.c.id), place: 'Beyond the map', caption, title, ship: { id: ship.id, what } });
  }

  private pay(c: Character, { coins, xp }: { coins: number; xp: number }, minutes = TEACHES) {
    const { town } = this.deck;
    c.coins += coins;
    town.earn(c, xp);
    town.gain(c, 'Exploring', minutes);
  }

  /** Nothing but water this time. It gets a name all the same. */
  private chart(ship: Ship) {
    const { town } = this.deck, by = this.lookout(ship.crew);
    if (!by) return;
    const name = nameSea(town.random, by.name, this.names);
    this.seas.push({ name, by: by.name, ...tested(by) });
    for (const { c } of ship.crew) this.pay(c, SEA);
    town.emit(PRIORITY.big, 'explore', [by], `charted a new stretch of ocean, now called ${name}`);
    town.note(by, `${name} was put on the map`);
    this.look({ ship } as Trip, `${by.name} has charted ${name}. No land in sight yet`, 'horizon', 70, { text: name, note: `Charted by ${by.name}. Nothing in it so far` });
  }

  private discover(trip: Trip) {
    const { town } = this.deck, { ship } = trip, by = this.lookout(ship.crew)!, id = trip.land!.id, name = nameContinent(town.random, by.name, this.names);
    this.lands.push({ id, name, by: by.name, regions: [], ...tested(by) });
    this.trips = 0;
    for (const { c } of ship.crew) {
      this.pay(c, LAND, 2 * TEACHES);
      c.cheerUntil = town.time + 12;
      if (c.userId && c !== by) town.note(c, `was aboard ${ship.name} when ${name} was discovered`);
    }
    by.coins += FIRST;
    town.emit(PRIORITY.event, 'explore', [by], `has discovered a new continent: ${name}`);
    this.look(trip, `${by.name} has sighted land`, 'land-ho', 97, { text: name, note: `A new continent, discovered by ${by.name}` });
  }

  // --- On land -----------------------------------------------------------------

  /** Over the side, through the water and up the beach, one after another. */
  private goAshore(trip: Trip) {
    const { deck } = this, { town } = deck, { ship } = trip;
    deck.setStage(ship, 'anchored');
    trip.landed = town.time;
    this.look(trip, `The crew of ${ship.name} swims ashore in ${this.goal}`, 'overboard', 72);
    const next = Math.min(NEXT, ALL / (ship.crew.length || 1));
    // Not always the captain first.
    [...ship.crew].map((s) => ({ s, k: town.random() })).sort((a, b) => a.k - b.k).forEach(({ s }, i) => Object.assign(s, { task: 'landing' satisfies Task, since: town.time + 1 + i * next, way: this.overboard(trip, s, i) }));
  }

  private overboard({ ship, land, site }: Trip, s: Vec3, i: number): Sailor['way'] {
    const at = attitudeOf(ship, this.deck.town.time, true), hull = HULLS[ship.type], home = land!.sites[site], { shore, out } = home.landing!, side = Math.sign(fromWorld(at, { ...shore, y: 0 }).x) || 1;
    const lane = ((i % 5) - 2) * 1.5, along = { x: -out.z, z: out.x }, world = (sea: number, off = lane) => ({ x: shore.x + out.x * sea + along.x * off, y: SEA_LEVEL, z: shore.z + out.z * sea + along.z * off });
    const rail = { x: side * (hull.half - 0.4), y: hull.deck, z: ((i % 3) - 1) * 1.3 }, a = i * 2.4, d = 3 + 1.1 * Math.sqrt(i);
    return [
      ...[...deckWay(hull, s, rail), { x: side * (hull.beam / 2 + 1.6), y: 0, z: rail.z }].map((p) => ({ p, aboard: true })),
      ...[world(10), world(0), world(-14, lane * 0.7), { x: home.x + Math.sin(a) * d, y: home.y, z: home.z + Math.cos(a) * d }].map((p) => ({ p, aboard: false })),
    ];
  }

  private explore(trip: Trip, dt: number) {
    const { town } = this.deck, { ship } = trip, land = trip.land!, home = land.sites[trip.site], { time } = town;
    if (!trip.ashore) {
      const there = ship.crew.filter((s) => s.task === 'exploring');
      // The first one out of the water is the first one there.
      if (there.length && !this.isOpen(land.id, trip.site)) this.open(trip, trip.site, there);
      if (there.length === ship.crew.length || time - trip.landed > 45) {
        for (const s of ship.crew) if (s.task !== 'exploring') Object.assign(s, { task: 'exploring', way: [], aboard: false, x: home.x, y: home.y, z: home.z, visible: true });
        trip.ashore = true;
        this.split(trip);
      }
      return;
    }
    if (time - trip.landed > GIVES_UP) for (const s of ship.crew) if (s.task !== 'aboard' && s.task !== 'below') this.deck.takePost(s);
    for (const g of trip.groups) this.lead(trip, g, dt);
  }

  /** Into small groups, each with a player in it if there are enough of them. */
  private split(trip: Trip) {
    const { ship } = trip, sorted = [...ship.crew].sort((a, b) => Number(!!b.c.userId) - Number(!!a.c.userId) || a.c.id - b.c.id), n = Math.max(1, Math.min(GROUPS, Math.ceil(sorted.length / GROUP)));
    const { time } = this.deck.town;
    trip.groups = Array.from({ length: n }, (_, i) => ({ members: sorted.filter((_, k) => k % n === i), at: trip.site, to: null, way: [], s: 0, since: time - MARVEL + 3 + i * 2.2, heading: 'on' as const }));
  }

  /** The way over known ground to the nearest site that is wanted, or null. */
  private route(land: Continent, from: number, wanted: (id: number) => boolean): number[] | null {
    const before = new Map<number, number>([[from, from]]), line = [from];
    for (const id of line) {
      if (id !== from && wanted(id)) {
        const way = [id];
        while (way[0] !== from) way.unshift(before.get(way[0])!);
        return way;
      }
      // Not through the mist to somewhere else.
      if (id !== from && !this.isOpen(land.id, id)) continue;
      for (const n of land.sites[id].next) if (!before.has(n)) { before.set(n, id); line.push(n); }
    }
    return null;
  }

  private send(land: Continent, g: Group, route: number[]) {
    let s = 0;
    const points = route.slice(1).flatMap((id, i) => land.trail(route[i], id).slice(i ? 1 : 0));
    g.way = points.map((p, i) => { if (i) s += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z); return { ...p, s }; });
    g.s = 0;
    g.to = route[route.length - 1];
  }

  private lead(trip: Trip, g: Group, dt: number) {
    const { town } = this.deck, { time } = town, land = trip.land!;
    g.members = g.members.filter((m) => m.c.voyage === m && m.task === 'exploring');
    if (!g.members.length) return;
    if (g.to === null) {
      this.gather(land, g, dt);
      if (time - g.since < MARVEL) return;
      const others = new Set(trip.groups.filter((o) => o !== g && o.heading === 'on').map((o) => o.to));
      const on = g.heading === 'on' && time - trip.landed < DAYLIGHT ? this.route(land, g.at, (id) => !this.isOpen(land.id, id) && !others.has(id)) : null;
      if (on) return this.send(land, g, on);
      // Every way on is taken. Beyond what the others find there may be more.
      if (g.heading === 'on' && time - trip.landed < DAYLIGHT && this.route(land, g.at, (id) => others.has(id) && !this.isOpen(land.id, id))) return;
      g.heading = 'back';
      const back = g.at === trip.site ? null : this.route(land, g.at, (id) => id === trip.site);
      if (back) return this.send(land, g, back);
      return this.embark(trip, g);
    }
    // At the pace of the slowest: whoever is far behind is waited for.
    const end = g.way[g.way.length - 1].s, first = g.members[0], lead = this.along(g, g.s);
    if (Math.hypot(first.x - lead.x, first.z - lead.z) < 5) g.s = Math.min(end, g.s + WALK * dt);
    g.members.forEach((m, i) => {
      const p = this.along(g, Math.max(0, g.s - i * 1.25)), side = (i % 2 ? 1 : -1) * (i ? 0.7 : 0);
      this.stepTo(land, m, p.x + Math.cos(p.yaw) * side, p.z - Math.sin(p.yaw) * side, dt);
    });
    if (g.s < end || Math.hypot(first.x - lead.x, first.z - lead.z) > 3) return;
    g.at = g.to;
    g.to = null;
    g.since = this.isOpen(land.id, g.at) ? time - MARVEL + 1 : time;
    if (this.isOpen(land.id, g.at)) return;
    this.open(trip, g.at, g.members);
    // One new place for each group is enough for a day. The rest is for the next trip.
    g.heading = 'back';
  }

  private along(g: Group, s: number) {
    const { way } = g;
    let i = 1;
    while (i < way.length - 1 && way[i].s < s) i++;
    const a = way[i - 1], b = way[i], t = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1)));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  /** On foot over the ground, at up to a jog for whoever has fallen behind. */
  private stepTo(land: Continent, m: Sailor, x: number, z: number, dt: number) {
    const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz), top = WALK * (d > 2.5 ? 1.45 : 1.08), far = Math.min(d, top * dt);
    if (d > 0.02) {
      m.x += (dx / d) * far;
      m.z += (dz / d) * far;
      const yaw = Math.atan2(dx, dz);
      if (d > 0.1) m.yaw += Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw)) * Math.min(1, dt * 8);
    }
    m.speed = far / dt > 0.4 ? far / dt : 0;
    m.pose = !m.speed ? 'stand' : m.speed > 3.4 ? 'run' : 'walk';
    this.settle(land, m);
  }

  /** On the ground, or in the water where that is deeper than they are tall. */
  private settle(land: Continent, m: Sailor) {
    const y = land.heightAt(m.x, m.z);
    if (y > SEA_LEVEL - SWIMS) { m.y = y + 0.05; return; }
    m.y = SEA_LEVEL - SWIMS;
    m.pose = 'swim';
  }

  /** Round what there is to see, everybody facing it. */
  private gather(land: Continent, g: Group, dt: number) {
    const { time } = this.deck.town, site = land.sites[g.at], mark = site.landmark, toward = Math.atan2(site.x - mark.x, site.z - mark.z);
    g.members.forEach((m, i) => {
      const a = toward + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.7) / (mark.room + 2.4), d = mark.room + 2.4 + (Math.floor(i / 7) % 3) * 1.2;
      this.stepTo(land, m, mark.x + Math.sin(a) * d, mark.z + Math.cos(a) * d, dt);
      if (m.speed) return;
      const yaw = Math.atan2(mark.x - m.x, mark.z - m.z);
      m.yaw += Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw)) * Math.min(1, dt * 5);
      if (time < m.c.cheerUntil) m.pose = 'cheer';
    });
  }

  /** The mist lifts. */
  private open(trip: Trip, id: number, who: readonly Sailor[]) {
    const { town } = this.deck, land = trip.land!, map = this.landOf(land.id)!, site = land.sites[id], by = this.lookout(who)!;
    const name = nameRegion(town.random, by.name, site.biome, this.names);
    map.regions.push({ site: id, name, by: by.name, at: town.time, ...tested(by) });
    trip.found++;
    for (const { c } of who) {
      this.pay(c, REGION);
      c.cheerUntil = town.time + 7;
      if (town.random() < FINDS / Math.sqrt(who.length)) town.find(c, rollLoot(town.random, 10), `in ${name}`);
      if (c !== by) town.befriend(by, c);
    }
    by.coins += FIRST;
    const { text } = site.landmark;
    town.emit(PRIORITY.big, 'explore', [by], `was first to reach ${name} in ${map.name}, and found ${text}`);
    town.moment({
      kind: 'explore', score: 84, subjects: who.slice(0, 5).map((s) => s.c.id), place: map.name, caption: `${by.name} has found ${text}`,
      title: { text: name, note: `${map.regions.length} of ${land.sites.length} regions of ${map.name} explored` }, look: { land: land.id, site: id },
    });
    if (map.regions.length < land.sites.length) return;
    town.announce(map.name, 'is on the map from coast to coast. Whatever comes next lies further out', PRIORITY.big);
  }

  /** Back to the ship, the way they came. */
  private embark(trip: Trip, g: Group) {
    const { town } = this.deck, { ship } = trip;
    g.members.forEach((s, i) => {
      const post = postsOf(ship.type)[s.post] ?? hatchOf(HULLS[ship.type]), way = this.overboard(trip, post, i);
      Object.assign(s, { task: 'returning' satisfies Task, since: town.time + i * 0.3, way: [...way.slice(0, -1).reverse(), { p: post, aboard: true }] });
    });
  }

  /** Somebody on their way between the ship and the land. False once they are there. */
  wade(s: Sailor, dt: number): boolean {
    const land = this.trip?.land;
    if (!land) return false;
    s.visible = true;
    const wet = !s.aboard && land.heightAt(s.x, s.z) < SEA_LEVEL - SWIMS, on = this.deck.walk(s, wet ? SWIM : WALK, dt);
    if (!s.aboard) this.settle(land, s);
    return on;
  }

  // --- Reporting -----------------------------------------------------------------

  status(): ExploreStatus {
    const { near } = this, land = near === null ? undefined : this.landOf(near);
    return {
      land: near === null ? null : { id: near, name: land?.name ?? null, by: land?.by ?? '', opened: land?.regions ?? [], regions: continentOf(near).sites.length },
      lands: this.lands.length, regions: this.lands.reduce((n, l) => n + l.regions.length, 0), seas: this.seas.length,
    };
  }

  /** What the land that this ship goes to is called. */
  get goal(): string { const { land } = this.trip ?? {}; return (land && this.landOf(land.id)?.name) || 'the edge of the map'; }
  /** The region that somebody stands in. */
  regionAt(x: number, z: number): string | null {
    const land = this.trip?.land, map = land && this.landOf(land.id), site = land?.siteOf(x, z);
    return map ? map.regions.find((o) => o.site === site!.id)?.name ?? null : null;
  }
  /** What a group is looking at, if they are. */
  landmarkFor(s: Sailor): Landmark | null {
    const g = this.trip?.groups.find((o) => o.members.includes(s));
    return g && g.to === null ? this.trip!.land!.sites[g.at].landmark : null;
  }
  isGoingBack(s: Sailor): boolean { return this.trip?.groups.find((o) => o.members.includes(s))?.heading === 'back'; }

  save(): SavedMap {
    const lands = this.lands.map((l) => ({ ...l, regions: l.regions.filter((o) => !o.test) })).filter((l) => !l.test || l.regions.length);
    return {
      lands: lands.map(({ id, regions, ...land }) => ({ id, ...named(land), regions: regions.map(({ site, ...region }) => ({ site, ...named(region) })) })),
      seas: this.seas.filter((s) => !s.test).map(named), trips: this.trips,
    };
  }

  restore({ lands = [], seas = [], trips = 0 }: Partial<SavedMap>) {
    this.lands.splice(0, Infinity, ...lands.map((l) => ({ ...l, regions: l.regions.filter((o) => o.site < continentOf(l.id).sites.length).map((o) => ({ ...o, at: -1000 })) })));
    this.seas = [...seas];
    this.trips = trips;
    this.near = this.lands.at(-1)?.id ?? null;
  }
}
