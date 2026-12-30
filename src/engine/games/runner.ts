import type { GameBoard } from '../../shared';
import { Buses } from '../coach/buses';
import { FADE } from '../heal/fallen';
import { Lift } from '../lift/lift';
import { isRemote, type Character } from '../sim/character';
import { EVENT_TIMING, type GameEventDef, type OpenEvent } from '../sim/events';
import { between } from '../sim/rng';
import { GAMES } from './games';
import type { Game, GameHost, GameResult, GameRules, GameStatus, Meeting, Player } from './game';

/** Runs one game after another, each by its own rules: from the first entry until everybody is back in town. */

/** What the runner needs from the town, on top of what it passes on to the game. */
export interface RunnerHost extends Omit<GameHost, 'letGo' | 'recruit' | 'die'> {
  readonly characters: readonly Character[];
  /** Break off a chat, a row or a street fight, and leave the house or the bed. */
  freeUp(c: Character): void;
  /** Go on with life in town from where they are standing now. */
  resume(c: Character): void;
  /** The game is over, and these players have died in it, the first in the result first. They come back at the clinic. */
  revive(dead: Character[]): void;
  announce(event: string, text: string, start?: boolean): void;
  /** The result, once: prizes for everybody, and a moment on camera for the winner. */
  finish(event: GameEventDef, result: GameResult): void;
}

/** Seconds that everyone cheers the winner before they go home. */
export const WON_FOR = 11;
/** No round of any game takes this long, by far. One that does is stuck, and would keep all later events from starting. */
export const LONGEST = 7 * 60;
/** How fast people go to where the game begins, as a multiple of their walking speed. */
const HASTE = 1.7;
/** They set out only if they can be there this many seconds before the start. */
const EARLY = 2;
const FALL_FROM = 34;
const FALL_TAKES = 2.6;
const LEAVE_TAKES = 1.6;
const RETURN_FROM = 20;
const RETURN_TAKES = 2;
/** Latest names that the screen may show. */
const LATEST = 6;

export class Games {
  stage: 'closed' | GameStatus['stage'] = 'closed';
  rules: GameRules | null = null;
  game: Game | null = null;
  /** The latest to enter, newest first. */
  entrants: { id: number; at: number }[] = [];
  entered = 0;
  private open: OpenEvent | null = null;
  private stageAt = 0;
  /** Everybody whom a game has taken out of their life in town. */
  private players: Player[] = [];
  private volunteers: { id: number; at: number }[] = [];
  /** Players who typed the command while its game was closed. They enter as soon as it opens. */
  private early = new Map<string, Set<number>>();
  /** The countdown is over, but viewers a few seconds behind can still get in. */
  private forgiving = false;

  /** What a game gets to work with. */
  private lent: GameHost;
  readonly buses: Buses;
  readonly lift: Lift;

  constructor(private host: RunnerHost) {
    this.lent = Object.create(host, { letGo: { value: (p: Player) => this.letGo(p) }, recruit: { value: () => this.recruit() }, die: { value: (p: Player, lies?: number) => this.die(p, lies) } }) as GameHost;
    this.buses = new Buses(host);
    this.lift = new Lift(host);
  }

  // --- Entering -----------------------------------------------------------

  /** A player wants to take part in a game. Too early or too late counts for the next time. */
  enter(c: Character, id: string) {
    if (this.rules?.id === id && this.stage === 'gathering') this.join(c);
    else if (this.rules?.id === id && this.forgiving) this.joinLate(c);
    else this.early.set(id, (this.early.get(id) ?? new Set()).add(c.id));
  }

  private join(c: Character) {
    const { joined, start } = this.open!, { host } = this;
    if (joined.has(c.id)) return;
    joined.add(c.id);
    this.entrants.unshift({ id: c.id, at: host.time });
    this.entrants.length = Math.min(this.entrants.length, LATEST);
    if (this.stage !== 'gathering') return;
    const meet = this.rules!.meet(joined.size - 1, this.lent);
    this.meets.set(c.id, meet);
    // Still on the way home from the last event. They come with the last bus, or at the start.
    if (c.arena || c.game) return;
    if (this.rules!.bus) return this.byBus(c, meet);
    if (this.rules!.lift) return this.byLift(c, meet);
    // Those who are too far away, on a train, or up in the mountains, carry on until the start, and come down from the sky.
    if (isRemote(c) || (c.ride && c.ride.phase !== 'wait') || host.wayTo(c, meet.node) / (c.walkSpeed * HASTE) > start - host.time - EARLY) return;
    const p = this.take(c, meet);
    p.task = 'coming';
    p.doing = `on the way to ${this.name}`;
    host.send(p, meet.node, [meet], HASTE);
  }

  /** To a game out of town. Those who can't be at the station in time are among the crowd that gets off at the other end. */
  private byBus(c: Character, meet: Meeting) {
    const { buses, host } = this, there = host.time >= buses.trip!.there;
    if (!there && (isRemote(c) || (c.ride && c.ride.phase !== 'wait') || !buses.canCatch(c))) return;
    const p = this.take(c, meet);
    p.task = 'coming';
    if (there) buses.stepOff(p, host.random());
    else buses.walk(p);
  }

  /** To an event on a mountain. Whoever enters too late to run there from the upper station is fetched at the start. */
  private byLift(c: Character, meet: Meeting) {
    const { lift, host } = this, there = host.time >= lift.there;
    if (there ? !lift.inTime : isRemote(c) || (c.ride && c.ride.phase !== 'wait') || !lift.canCatch(c)) return;
    const p = this.take(c, meet);
    p.task = 'coming';
    if (there) lift.stepOff(p, host.random());
    else lift.walk(p);
  }

  /** The buses are there, or the last cabins, and so is everybody who entered. */
  private allOff() {
    for (const id of this.open!.joined) {
      const c = this.host.characters[id];
      if (c.game || c.arena) continue;
      const p = this.take(c, this.meets.get(id)!);
      p.task = 'coming';
      if (this.rules!.lift) {
        this.lift.stepOff(p, this.host.random() * 6);
        continue;
      }
      this.buses.stepOff(p, 0);
      p.bus!.at = Infinity;
    }
    this.came = true;
  }
  private came = false;

  private meets = new Map<number, Meeting>();

  private joinLate(c: Character) {
    if (this.open!.joined.has(c.id) || c.arena || c.game) return;
    this.join(c);
    const p = this.take(c, this.rules!.meet(this.players.length, this.lent));
    this.fetch(p, 0);
    this.game!.add(p);
    this.entered++;
  }

  /** One more resident for a game that can't do without. */
  private recruit(): boolean {
    const spare = this.host.characters.filter((c) => !c.userId && !this.open!.joined.has(c.id) && !c.arena && !c.game);
    if (!spare.length) return false;
    this.joinLate(spare[Math.floor(this.host.random() * spare.length)]);
    return true;
  }

  /** From here on the game decides where they are. */
  private take(c: Character, meet: Meeting): Player {
    this.host.freeUp(c);
    const p: Player = { c, task: 'waiting', since: this.host.time, meet, pose: 'stand', speed: 0, visible: true, doing: `waiting for ${this.name} to begin`, place: '', health: null, inTown: true };
    c.game = p;
    this.players.push(p);
    return p;
  }

  /** Brings someone to the start: on a beam of light, off the last bus, or out of a door. */
  private fetch(p: Player, delay: number) {
    if (this.rules!.bus) {
      p.task = 'dropping';
      this.buses.stepOff(p, delay);
      return;
    }
    if (this.rules!.lift && this.lift.hasDoor) {
      p.task = 'dropping';
      this.lift.comeOut(p, delay);
      return;
    }
    const { x, y, z, heading } = p.meet;
    this.host.put(p, x, y, z, heading);
    p.task = 'dropping';
    p.since = this.host.time + delay;
    p.visible = false;
    p.pose = 'float';
    p.speed = 0;
  }

  // --- From one stage to the next -----------------------------------------

  openEntries(event: OpenEvent, id: string) {
    const { host } = this;
    this.open = event;
    this.rules = GAMES[id as keyof typeof GAMES]!;
    this.game = null;
    this.entrants = [];
    this.entered = 0;
    this.meets.clear();
    this.setStage('gathering');
    // Whoever is still on the way home from the last game is home now.
    for (const p of this.players) {
      if (p.lift) this.lift.bring(p);
      this.letGo(p);
    }
    this.players = [];
    this.came = false;
    if (this.rules.bus) this.buses.open(this.rules.bus, event.start, this.rules.way);
    if (this.rules.lift) this.lift.open(this.rules.lift, event.start);
    const seconds = event.start - host.time;
    this.volunteers = host.characters
      .filter((c) => !c.userId && host.random() < 0.4 + c.temperament.sociable / 300)
      .map((c) => ({ id: c.id, at: host.time + between(host.random, 0.04, 0.9) * seconds }))
      .sort((a, b) => a.at - b.at);
    for (const early of this.early.get(id) ?? []) if (!host.characters[early].asleep) this.join(host.characters[early]);
    this.early.delete(id);
  }

  /** The countdown is over. False when there is nobody to play. */
  begin(): boolean {
    const { host, rules } = this;
    const { joined } = this.open!;
    const spare = host.characters.filter((c) => !c.userId && !joined.has(c.id));
    while (joined.size < rules!.fewest && spare.length) this.join(spare.splice(Math.floor(host.random() * spare.length), 1)[0]);
    this.volunteers = [];
    if (joined.size < 2) {
      this.sendHome();
      this.close();
      return false;
    }
    for (const id of joined) {
      const c = host.characters[id];
      if (!c.game && !c.arena) this.take(c, this.meets.get(id) ?? rules!.meet(this.players.length, this.lent)).task = 'dropping';
    }
    for (const p of this.players) {
      if (p.bus || p.lift) p.task = 'dropping';
      else if (p.task === 'dropping') this.fetch(p, host.random() * 1.2);
      else p.task = 'playing';
    }
    this.entered = this.players.length;
    this.game = rules!.start(this.lent, this.players);
    this.setStage('playing');
    this.forgiving = true;
    return true;
  }

  private closeEntries() {
    this.forgiving = false;
    this.host.announce(this.name, `has begun with ${this.entered.toLocaleString('en')} players`, true);
  }

  private die(p: Player, lies = FADE.lies) {
    if (p.task === 'dead') return;
    Object.assign(p, { task: 'dead', since: this.host.time, fadesAt: this.host.time + lies, speed: 0, health: null, shot: null, bus: null, lift: null, doing: 'out, and back at the clinic when it is over' });
    p.c.moving = false;
  }

  /** Hands out the honours, and gives the winner their moment. */
  private won(result: GameResult) {
    this.order = result.places.flat();
    this.setStage('won');
    this.host.finish(this.open!.def as GameEventDef, result);
  }

  /** Something has gone wrong, and nobody is ever going to win. */
  private giveUp() {
    console.error(`${this.name} was stopped after ${LONGEST} seconds, in its part "${this.game!.part}" with ${this.game!.left} left.`);
    this.stop('ran out of time');
  }

  /** It ends without a winner. Everybody gets something for taking part, and life goes on. */
  private stop(won: string) {
    this.won({ places: [[...this.open!.joined].map((id) => this.host.characters[id])], won, note: '', lost: true });
  }

  /** For the admin page: ends the game right now. */
  cutShort() {
    this.forgiving = false;
    if (this.stage === 'playing') return this.stop('called it off');
    if (this.stage !== 'gathering') return;
    this.volunteers = [];
    this.sendHome();
    this.close();
  }

  /** Everybody who took part, best first, once it is over. */
  private order: Character[] = [];

  private setStage(stage: Games['stage']) {
    this.stage = stage;
    this.stageAt = this.host.time;
  }

  private sendHome() {
    const { home, bus, lift } = this.rules!;
    if (bus) this.buses.leave();
    this.bringBack();
    for (const p of this.players) {
      p.health = null;
      p.held = undefined;
      p.shot = null;
      p.paint = null;
      p.stone = 0;
      p.crew = null;
      p.board = false;
      // Whoever is somewhere that nobody can walk away from doesn't get to the bus.
      if (bus && !(typeof home === 'function' && home(p) === 'beam')) {
        p.task = 'leaving';
        this.buses.home(p);
        continue;
      }
      if (lift && this.lift.takesHome) {
        p.task = 'leaving';
        p.dress = null;
        this.lift.home(p);
        continue;
      }
      // Too few came to play, and somebody is still on the way up.
      if (p.lift && p.lift.phase !== 'walk') this.lift.bring(p);
      if ((typeof home === 'function' ? home(p) : home) === 'walk' && p.visible && p.task !== 'dropping') this.letGo(p);
      else {
        p.task = 'leaving';
        p.since = this.host.time + this.host.random();
        p.speed = 0;
      }
    }
    this.players = this.players.filter((p) => p.c.game === p);
  }

  private bringBack() {
    const dead = new Set(this.players.filter((p) => p.task === 'dead').map((p) => p.c));
    if (!dead.size) return;
    for (const c of dead) c.game = null;
    this.players = this.players.filter((p) => p.c.game === p);
    this.host.revive([...new Set([...this.order, ...dead])].filter((c) => dead.has(c)));
  }

  /** A battle wants somebody who is still on the way home from the last game. */
  release(c: Character) {
    const p = c.game;
    if (!p) return;
    if (p.lift) this.lift.bring(p);
    this.letGo(p);
    this.players = this.players.filter((o) => o !== p);
  }

  private letGo(p: Player) {
    p.bus = p.lift = null;
    p.c.game = null;
    this.host.resume(p.c);
  }

  private close() {
    this.setStage('closed');
    this.game = this.open = this.rules = null;
  }

  // --- Time ---------------------------------------------------------------

  private get name() { return this.open!.def.name; }

  /** Moves everything on. True once, when the event is over. */
  step(dt: number): boolean {
    const { host, stage } = this;
    const { time } = host;
    if (stage === 'gathering') while (this.volunteers.length && this.volunteers[0].at <= time) this.join(host.characters[this.volunteers.shift()!.id]);
    if (this.forgiving && time - this.stageAt >= EVENT_TIMING.forgives) this.closeEntries();
    if (stage === 'gathering' && !this.came && time >= (this.rules!.bus ? this.buses.trip!.there : this.rules!.lift ? this.lift.there : Infinity)) this.allOff();
    for (const p of this.players) if (p.task !== 'playing') this.move(p, dt);
    if (this.players.some((p) => p.c.game !== p)) this.players = this.players.filter((p) => p.c.game === p);
    if (stage === 'playing' || stage === 'won') this.game!.step(dt);
    // Nobody can win before the last latecomers are in.
    if (stage === 'playing' && this.game!.result && !this.forgiving) this.won(this.game!.result);
    else if (stage === 'playing' && time - this.stageAt > LONGEST) this.giveUp();
    if (stage !== 'won' || time - this.stageAt < WON_FOR) return false;
    this.sendHome();
    this.close();
    return true;
  }

  private move(p: Player, dt: number) {
    const { c } = p, { host } = this;
    const age = host.time - p.since;
    if (p.bus || p.lift) {
      if (!(p.bus ? this.buses : this.lift).step(p, dt)) return;
      p.bus = p.lift = null;
      if (p.task === 'leaving') return this.letGo(p);
      p.task = p.task === 'dropping' ? 'playing' : 'waiting';
      p.doing = `waiting for ${this.name} to begin`;
    }
    switch (p.task) {
      case 'coming':
        if (host.stride(p, dt)) {
          p.task = 'waiting';
          p.doing = `waiting for ${this.name} to begin`;
          p.speed = 0;
          c.heading = p.meet.heading;
        }
        p.pose = p.speed > 2.8 ? 'run' : p.speed > 0 ? 'walk' : 'stand';
        break;
      case 'waiting':
        // They can't stand still.
        p.pose = Math.sin(host.time * 0.7 + c.id * 2.4) > 0.86 ? 'cheer' : 'stand';
        break;
      case 'dropping': {
        const u = Math.min(1, age / FALL_TAKES);
        p.visible = u > 0;
        c.y = p.meet.y + FALL_FROM * (1 - Math.max(0, u)) ** 1.6;
        if (u < 1) break;
        host.put(p, c.x, p.meet.y, c.z);
        p.pose = 'stand';
        p.task = 'playing';
        break;
      }
      case 'dead':
        if (host.time >= p.fadesAt! + FADE.takes) p.visible = false;
        break;
      case 'leaving':
        if (age < 0) break;
        p.pose = 'float';
        c.y += 14 * age * dt;
        if (age < LEAVE_TAKES) break;
        // Back to where the town last saw them, or home if that was indoors.
        host.put(p, c.baseX, c.baseY, c.baseZ);
        p.task = 'returning';
        p.since = host.time;
        break;
      case 'returning': {
        const u = Math.min(1, age / RETURN_TAKES);
        c.y = c.baseY + RETURN_FROM * (1 - u) ** 1.7;
        if (u === 1) this.letGo(p);
      }
    }
  }

  // --- Telling the cameras and the screen ---------------------------------

  /** Is this person in the game that is on? */
  has(c: Character) { return this.stage !== 'closed' && c.game !== null && c.game.task !== 'leaving' && c.game.task !== 'returning' && (c.game.task !== 'dead' || c.game.visible); }

  status(): GameStatus | null {
    const { stage, rules, game } = this;
    if (stage === 'closed') return null;
    return {
      id: rules!.id, stage, part: game?.part ?? '', partAt: game?.partAt ?? this.stageAt,
      entered: game ? this.entered : this.open!.joined.size, left: game?.left ?? 0, spots: game?.spots ?? [], facts: game?.facts() ?? null,
    };
  }

  /** Gone as soon as somebody has won, because the prizes take its place. */
  board(): GameBoard | null { return this.stage === 'playing' ? this.game!.board() : null; }
}
