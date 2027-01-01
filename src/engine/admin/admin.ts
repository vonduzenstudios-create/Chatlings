import { parseCommand } from '../../chat/parse';
import { viewerName } from '../../chat/viewerNames';
import {
  ADMIN_SPEEDS, COMMANDS, item, ITEMS, levelAt, MAX_LEVEL, MAX_SKILL, MAX_TESTERS, PLACE_NAMES, SKILLS, xpAt,
  type AdminState, type CommandName, type ItemId, type PlaceId, type Skill,
} from '../../shared';
import { isAway, TESTER, type Character } from '../sim/character';
import { dayTimeAt, SEASONS, WEATHER_KINDS } from '../sim/climate';
import { EVENTS, type OpenEvent } from '../sim/events';
import { oneOf } from '../sim/loot';
import { AWAKE_FOR, type Sim } from '../sim/sim';

/**
 * Everything the admin page can do to a town, and what it shows of it. Orders come from outside, so each is checked here.
 * Nothing in here is saved: a restart brings back the usual speed, calendar and events, and test players are gone.
 */

/** Game seconds per second while it races on to the start of an event. The town really lives through all of them, so buses and airships are where they belong. */
const RACE = 20;
/** Seconds that are left of a countdown then. */
const COUNTDOWN = 6;
/** Seconds in which all test players arrive, however many there are. */
const ARRIVE_IN = 8;
/** Their share that enters an event, and the part of the time for entries in which they do. */
const ENTER = 0.85, ENTER_WITHIN = 0.6;
/** Finding the way home for everybody at once would hold up the town. */
const LEAVE_AT_ONCE = 40;
/** The cameras choose for themselves again after this, in case somebody forgets. In milliseconds. */
const WATCH_FOR = 5 * 60_000;
const CREW = 8;
/** If no ship has met them by then, it won't. */
const SEA_WAITS = 15 * 60;
const LOG = 8, NAMES = { players: 60, testers: 40 };

export interface AdminOptions {
  live?: boolean;
  pages?: () => number;
  reload?: () => void;
  random?: () => number;
  now?: () => number;
}

/** What can't be done, in words for whoever asked. */
class Refused extends Error {}

export class Admin {
  private speed = 1;
  private racing: AdminState['racing'] = null;
  private next: string | null = null;
  /** Every test player there has been. Characters are never deleted, so those who left are woken up again before new ones are born. */
  private testers: Character[] = [];
  private here = new Set<Character>();
  private leaving = new Set<Character>();
  /** One for everybody who is still to arrive: what they do then, if anything in particular. */
  private coming: (CommandName | null)[] = [];
  private due = 0;
  private arrivals = 0;
  private join = true;
  private seen: OpenEvent | null = null;
  private entries: { c: Character; at: number }[] = [];
  private wokenAt = 0;
  private watchedAt = 0;
  private seaUntil = 0;
  private log: AdminState['log'] = [];
  private count = 0;

  constructor(private sim: Sim, private options: AdminOptions = {}) {}

  // --- Time ---------------------------------------------------------------

  /** Game seconds per second right now. */
  get pace() { return this.racing ? RACE : this.speed; }

  /** How far to move the town on in this many seconds. */
  passes(seconds: number): number {
    const passed = seconds * this.pace, { open } = this.sim.schedule;
    return this.racing === 'start' && open ? Math.max(0, Math.min(passed, open.start - COUNTDOWN - this.sim.time)) : passed;
  }

  /** Call this after every step of the town. */
  step(dt: number) {
    const { sim } = this, { schedule, time } = sim, { open, live } = schedule;
    if (this.racing === 'start' && (!open || live || open.start - time <= COUNTDOWN + 0.01)) this.racing = null;
    if (!open) {
      if (this.racing === 'end') this.racing = null;
      if (this.next) schedule.bringForward(this.next, time);
      this.next = null;
    }
    if (open !== this.seen) this.askTesters(open);
    while (this.entries.length && this.entries[0].at <= time) this.enter(this.entries.shift()!.c);
    this.arrive(dt);
    let left = LEAVE_AT_ONCE;
    for (const c of this.leaving) {
      if (!left) break;
      if (!sim.sendAway(c)) continue;
      left--;
      this.leaving.delete(c);
    }
    if (time - this.wokenAt > 60) {
      this.wokenAt = time;
      // Nobody types for them. But like everybody else they may go to bed at night, some minutes after they were last heard from.
      for (const c of this.here) if (c.awakeUntil - time < AWAKE_FOR / 5) c.awakeUntil = time + AWAKE_FOR / 2;
    }
    if (sim.watch && this.now() - this.watchedAt > WATCH_FOR) sim.watch = null;
    if (sim.sea.expects && this.seaUntil && (sim.sea.fight?.kind === sim.sea.expects || time > this.seaUntil)) sim.sea.expects = null;
  }

  private now() { return (this.options.now ?? Date.now)(); }
  private random() { return (this.options.random ?? Math.random)(); }

  // --- Test players -------------------------------------------------------

  /** An event has opened, or closed. */
  private askTesters(open: OpenEvent | null) {
    this.seen = open;
    this.entries = [];
    if (!open || !this.join) return;
    for (const c of this.here) if (this.random() < ENTER) this.entries.push({ c, at: this.sim.time + this.random() * ENTER_WITHIN * open.def.gathers });
    this.entries.sort((a, b) => a.at - b.at);
  }

  private enter(c: Character) {
    if (!this.seen || !this.here.has(c)) return;
    const command = parseCommand(this.seen.def.command);
    if (command) this.sim.command(c, command);
    // After a contest they go back to their own ideas.
    if (this.seen.def.kind === 'contest') c.ordered = false;
  }

  private arrive(dt: number) {
    if (!this.coming.length) return;
    for (this.due += this.arrivals * dt; this.due >= 1 && this.coming.length; this.due--) {
      const command = this.coming.shift()!, c = this.testers.find((t) => !this.here.has(t) && !this.leaving.has(t)) ?? this.newTester();
      this.here.add(c);
      this.sim.command(c, 'birth');
      if (command) this.sim.command(c, command);
      else if (this.join && this.seen && !this.sim.schedule.live && this.random() < ENTER) this.enter(c);
    }
  }

  private newTester(): Character {
    const n = this.testers.length;
    const c = this.sim.hear({ userId: `${TESTER}${n}`, name: `Test${viewerName(n)}`, color: null, command: 'birth' })!;
    this.testers.push(c);
    return c;
  }

  private add(count: number, command: CommandName | null = null): number {
    count = Math.min(count, MAX_TESTERS - this.here.size - this.coming.length);
    // Those who are only waiting to be let go can stay.
    for (const c of this.leaving) {
      if (count <= 0) break;
      this.leaving.delete(c);
      this.here.add(c);
      count--;
      if (command) this.sim.command(c, command);
    }
    for (let i = 0; i < count; i++) this.coming.push(command);
    this.arrivals = Math.max(4, this.coming.length / ARRIVE_IN);
    return count;
  }

  // --- Orders -------------------------------------------------------------

  /** Carries out an `AdminOrder`, and notes what came of it. */
  order(wanted: unknown) {
    let ok = true, text: string;
    try {
      text = this.carryOut(wanted && typeof wanted === 'object' ? (wanted as Record<string, unknown>) : {});
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      [ok, text] = [false, error.message];
    }
    this.log.unshift({ n: ++this.count, ok, text });
    this.log.length = Math.min(this.log.length, LOG);
  }

  private carryOut(o: Record<string, unknown>): string {
    const { sim } = this, { schedule } = sim, { open } = schedule;
    switch (o.do) {
      case 'event': {
        const def = EVENTS.find((e) => e.id === o.id);
        if (!def) throw new Refused('This town does not have that event yet. It may need an update.');
        this.next = def.id;
        if (!open) return `${def.name}: people are gathering.`;
        sim.callOff();
        // One that was only gathering is gone already.
        if (schedule.open) this.racing = 'end';
        return `${def.name} comes next. ${open.def.name} is being ended first.`;
      }
      case 'skip':
        if (!open || schedule.live) throw new Refused('There is no countdown to skip.');
        this.racing = 'start';
        return `Racing to the start of ${open.def.name}.`;
      case 'stop':
        if (!open) throw new Refused('No event is on.');
        this.next = null;
        sim.callOff();
        this.racing = schedule.open ? 'end' : null;
        return `${open.def.name} is being ended.`;
      case 'hold':
        schedule.held = o.on === true;
        return schedule.held ? 'Events wait until you start them.' : 'Events start by themselves again.';
      case 'add-testers': {
        const count = whole(o.count, 1, MAX_TESTERS), before = this.here.size + this.coming.length;
        this.add(count);
        const added = this.here.size + this.coming.length - before;
        if (!added) throw new Refused(`There can't be more than ${MAX_TESTERS.toLocaleString('en')} test players.`);
        return `${added.toLocaleString('en')} test ${added === 1 ? 'player is' : 'players are'} on the way.`;
      }
      case 'remove-testers': {
        const count = this.here.size + this.coming.length;
        if (!count) throw new Refused('There are no test players.');
        this.coming = [];
        for (const c of this.here) this.leaving.add(c);
        this.here.clear();
        return 'The test players are leaving. Those in an event or a fight go when it is over.';
      }
      case 'testers-join':
        this.join = o.on === true;
        if (this.join) this.askTesters(schedule.live ? null : open);
        else this.entries = [];
        this.seen = open;
        return this.join ? 'Test players enter every event.' : 'Test players stay out of events.';
      case 'testers-do': {
        const command = commandIn(o.command);
        if (!this.here.size) throw new Refused('Add some test players first.');
        for (const c of this.here) sim.command(c, command);
        return `All test players: !${command}.`;
      }
      case 'command': {
        const c = this.find(o.who), command = commandIn(o.command);
        sim.command(c, command);
        return `${c.name}: !${command}.`;
      }
      case 'coins': {
        const c = this.find(o.who), count = whole(o.count, 1, 1_000_000);
        c.coins += count;
        return `${c.name} got ${count.toLocaleString('en')} coins.`;
      }
      case 'item': {
        const c = this.find(o.who);
        if (typeof o.item !== 'string' || !Object.hasOwn(ITEMS, o.item)) throw new Refused('This town does not have that item.');
        const found = item(o.item as ItemId);
        sim.reward(c, found, `found ${oneOf(found, found.grade)}`);
        return `${c.name} got ${oneOf(found, found.grade)}, and shows it off as soon as they can.`;
      }
      case 'level': {
        const c = this.find(o.who), level = whole(o.level, 1, MAX_LEVEL);
        c.xp = xpAt(level);
        return `${c.name} is level ${level} now.`;
      }
      case 'skill': {
        const c = this.find(o.who), skill = oneIn(SKILLS, o.skill, 'skill') as Skill, level = whole(o.level, 0, MAX_SKILL);
        sim.setSkill(c, skill, level);
        return `${c.name} has ${skill} ${level} now.`;
      }
      case 'fight': return this.fight(o.who, o.mobs === true);
      case 'sea': {
        const foe = oneIn(['pirates', 'kraken'] as const, o.foe, 'enemy');
        const crew = [...this.here].filter((c) => !isAway(c)).slice(0, CREW);
        for (const c of crew) sim.command(c, 'sail');
        if (crew.length < CREW) this.add(CREW - crew.length, 'sail');
        sim.sea.expects = foe;
        this.seaUntil = sim.time + SEA_WAITS;
        return `The next ship out meets ${foe === 'kraken' ? 'the kraken' : 'pirates'}. Test players are going to the harbour, which takes a few minutes.`;
      }
      case 'watch': return this.watch(o);
      case 'sky': return this.sky(o);
      case 'speed':
        this.speed = oneIn(ADMIN_SPEEDS, o.speed, 'speed');
        this.racing = null;
        return this.speed === 1 ? 'The town lives at its usual speed.' : `The town lives at ${this.speed} times its usual speed.`;
      case 'reload':
        if (!this.options.reload) throw new Refused('Reload this page yourself.');
        this.options.reload();
        return 'The stream page is loading again.';
    }
    throw new Refused('This town does not know that order. It may need an update.');
  }

  private fight(who: unknown, mobs: boolean): string {
    const { sim } = this, named = typeof who === 'string' && who.trim() ? this.find(who) : null;
    const start = (c: Character) => (mobs ? sim.stageMobBattle(c) : sim.stageFight(c));
    // Players first, because they are the ones that people watch for.
    const any = () => sim.characters.map((c) => ({ c, key: this.random() + Number(!!c.userId) })).sort((a, b) => b.key - a.key).slice(0, 30).map(({ c }) => c);
    const c = (named ? [named] : any()).find(start);
    if (c) return `${c.name} is in a ${mobs ? 'mob battle' : 'street fight'}.`;
    throw new Refused(named ? `${named.name} is busy, or has nobody near and no room for a fight.` : 'There is nobody with time and room for a fight. Try again in a moment.');
  }

  private watch({ who, place }: Record<string, unknown>): string {
    const { sim } = this;
    this.watchedAt = this.now();
    if (typeof place === 'string') {
      if (!Object.hasOwn(PLACE_NAMES, place)) throw new Refused('This town does not have that place.');
      sim.watch = { place: place as PlaceId };
      return `The main camera is on ${this.watching}, for five minutes at most.`;
    }
    if (who === undefined) {
      sim.watch = null;
      return 'The cameras choose for themselves again.';
    }
    sim.watch = { person: this.find(who).id };
    return `The main camera stays with ${this.watching}, for five minutes at most.`;
  }

  private get watching(): string | null {
    const { watch, characters } = this.sim;
    return watch && ('place' in watch ? PLACE_NAMES[watch.place].replace(/^The /, 'the ') : characters[watch.person].name);
  }

  private sky(o: Record<string, unknown>): string {
    const { sim } = this;
    const season = o.season === undefined ? undefined : oneIn(SEASONS, o.season, 'season'), weather = o.weather === undefined ? undefined : oneIn(WEATHER_KINDS, o.weather, 'weather');
    const hour = o.hour === undefined ? undefined : whole(o.hour, 0, 23);
    if (season === undefined && weather === undefined && hour === undefined) {
      sim.visit(null);
      return 'Back to the real season, weather and hour.';
    }
    sim.visit({ season, weather, hour });
    if ((season && sim.season !== season) || (weather && sim.weather !== weather)) {
      sim.visit(null);
      throw new Refused(`That does not happen${season ? ` in ${season}` : ''}. Try another season.`);
    }
    return `It is ${sim.season} now, with the weather "${sim.weather}", at about ${Math.round(dayTimeAt(sim.age) * 24) % 24}:00.`;
  }

  private find(who: unknown): Character {
    const name = typeof who === 'string' ? who.trim().replace(/^@/, '').toLowerCase() : '';
    if (!name) throw new Refused('Type a name first.');
    const all = this.sim.characters.filter((c) => c.name.toLowerCase() === name);
    const c = all.find((x) => x.userId && !x.userId.startsWith(TESTER)) ?? all[0];
    if (!c) throw new Refused(`Nobody in town is called ${String(who).trim().slice(0, 40)}.`);
    if (this.testers.includes(c) && !this.here.has(c)) throw new Refused(`${c.name} has left.`);
    return c;
  }

  // --- For the page -------------------------------------------------------

  state(): AdminState {
    const { sim, options } = this, { schedule, time } = sim, { open, live } = schedule;
    const players = sim.characters.filter((c) => c.userId && !c.userId.startsWith(TESTER)).sort((a, b) => Number(a.asleep) - Number(b.asleep) || b.awakeUntil - a.awakeUntil);
    const show = (list: Character[], most: number, tester: boolean) => list.slice(0, most).map((c) => ({ name: c.name, tester, level: levelAt(c.xp), doing: sim.describe(c) }));
    return {
      live: options.live ?? false, pages: options.pages?.() ?? null,
      hour: dayTimeAt(sim.age) * 24, season: sim.season, weather: sim.weather, visiting: sim.isVisiting,
      speed: this.speed, racing: this.racing, held: schedule.held,
      event: open && {
        id: open.def.id, name: open.def.name, command: open.def.command, joined: open.joined.size,
        stage: !live ? 'gathering' : sim.arena.phase === 'won' || sim.games.stage === 'won' ? 'won' : 'on',
        seconds: !live ? open.start - time : open.end === Infinity ? null : Math.max(0, open.end - time),
      },
      next: EVENTS.find((e) => e.id === this.next)?.name ?? null,
      upcoming: schedule.upcoming.slice(open && !live ? 1 : 0, 4).map((e) => ({ name: e.def.name, seconds: Math.max(0, e.start - time) })),
      events: EVENTS.map(({ id, name, command }) => ({ id, name, command })),
      people: { residents: sim.characters.length - players.length - this.testers.length, players: players.length, awake: players.filter((c) => !c.asleep).length },
      testers: { here: this.here.size, coming: this.coming.length, leaving: this.leaving.size, join: this.join },
      names: [...show(players, NAMES.players, false), ...show([...this.here], NAMES.testers, true)],
      watching: this.watching, log: this.log,
    };
  }
}

function whole(n: unknown, least: number, most: number): number {
  if (typeof n !== 'number' || !Number.isInteger(n) || n < least || n > most) throw new Refused(`That has to be a whole number from ${least.toLocaleString('en')} to ${most.toLocaleString('en')}.`);
  return n;
}

function oneIn<T>(list: readonly T[], x: unknown, what: string): T {
  if (!list.includes(x as T)) throw new Refused(`This town does not know that ${what}.`);
  return x as T;
}

function commandIn(x: unknown): CommandName {
  if (typeof x !== 'string' || !Object.hasOwn(COMMANDS, x) || !COMMANDS[x as CommandName].ready || x === 'birth') throw new Refused('This town does not know that command.');
  return x as CommandName;
}
