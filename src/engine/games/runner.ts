import { PRIORITY, type GameBoard } from '../../shared';
import type { Character } from '../sim/character';
import { EVENT_TIMING, type OpenEvent } from '../sim/events';
import { between } from '../sim/rng';
import type { Moment } from '../sim/sim';
import { GAMES } from './games';
import type { Game, GameHost, GameRules, GameStatus, Meeting, Player } from './game';

/** Runs one game after another, each by its own rules: from the first entry until everybody is back in town. */

/** What the runner needs from the town, on top of what it passes on to the game. */
export interface RunnerHost extends Omit<GameHost, 'letGo'> {
  readonly characters: readonly Character[];
  /** Break off a chat, a row or a street fight, and leave the house or the bed. */
  freeUp(c: Character): void;
  /** Go on with life in town from where they are standing now. */
  resume(c: Character): void;
  announce(event: string, text: string, start?: boolean): void;
  moment(m: Moment): void;
  /** The result, once. `won` reads on from the winner's name. */
  finish(event: string, places: Character[][], won: string, together: boolean): void;
}

/** Seconds that everyone cheers the winner before they go home. */
export const WON_FOR = 11;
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

  constructor(private host: RunnerHost) {
    this.lent = Object.create(host, { letGo: { value: (p: Player) => this.letGo(p) } }) as GameHost;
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
    if (this.stage !== 'gathering' || c.arena || c.game) return;
    const meet = this.rules!.meet(joined.size - 1, this.lent);
    this.meets.set(c.id, meet);
    // Those who are too far away, on a train, or up in the mountains, carry on until the start, and come down from the sky.
    if (c.y > 2 || (c.ride && c.ride.phase !== 'wait') || host.wayTo(c, meet.node) / (c.walkSpeed * HASTE) > start - host.time - EARLY) return;
    const p = this.take(c, meet);
    p.task = 'coming';
    p.doing = `on the way to ${this.name}`;
    host.send(p, meet.node, meet, HASTE);
  }

  private meets = new Map<number, Meeting>();

  private joinLate(c: Character) {
    if (this.open!.joined.has(c.id) || c.arena || c.game) return;
    this.join(c);
    const p = this.take(c, this.rules!.meet(this.players.length, this.lent));
    this.fetch(p, 0);
    this.game!.add(p);
    this.entered++;
  }

  /** From here on the game decides where they are. */
  private take(c: Character, meet: Meeting): Player {
    this.host.freeUp(c);
    const p: Player = { c, task: 'waiting', since: this.host.time, meet, pose: 'stand', speed: 0, visible: true, doing: `waiting for ${this.name} to begin`, place: '', health: null, inTown: true };
    c.game = p;
    this.players.push(p);
    return p;
  }

  /** Brings someone to the start on a beam of light. */
  private fetch(p: Player, delay: number) {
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
      if (p.task === 'dropping') this.fetch(p, host.random() * 1.2);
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

  /** Hands out the honours, and gives the winner their moment. */
  private won() {
    const { host } = this;
    const { places, won, note, together } = this.game!.result!;
    const best = places[0], star = best.find((c) => c.userId) ?? best[0];
    this.setStage('won');
    host.finish(this.name, places, won, !!together);
    host.moment({
      kind: 'winner', score: 95, subjects: [star.id], place: star.game!.place,
      caption: together ? `${star.name} and everybody else ${won}` : `${star.name} ${won}`,
      title: { text: together ?? star.name, note },
    });
  }

  private setStage(stage: Games['stage']) {
    this.stage = stage;
    this.stageAt = this.host.time;
  }

  private sendHome() {
    const { home } = this.rules!;
    for (const p of this.players) {
      p.health = null;
      p.held = undefined;
      if ((typeof home === 'function' ? home(p) : home) === 'walk' && p.visible && p.task !== 'dropping') this.letGo(p);
      else {
        p.task = 'leaving';
        p.since = this.host.time + this.host.random();
        p.speed = 0;
      }
    }
    this.players = this.players.filter((p) => p.c.game === p);
  }

  private letGo(p: Player) {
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
    for (const p of this.players) if (p.task !== 'playing') this.move(p, dt);
    if (this.players.some((p) => p.c.game !== p)) this.players = this.players.filter((p) => p.c.game === p);
    if (stage === 'playing' || stage === 'won') this.game!.step(dt);
    // Nobody can win before the last latecomers are in.
    if (stage === 'playing' && this.game!.result && !this.forgiving) this.won();
    if (stage !== 'won' || time - this.stageAt < WON_FOR) return false;
    this.sendHome();
    this.close();
    return true;
  }

  private move(p: Player, dt: number) {
    const { c } = p, { host } = this;
    const age = host.time - p.since;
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
  has(c: Character) { return this.stage !== 'closed' && c.game !== null && c.game.task !== 'leaving' && c.game.task !== 'returning'; }

  status(): GameStatus | null {
    const { stage, rules, game } = this;
    if (stage === 'closed') return null;
    return {
      id: rules!.id, stage, part: game?.part ?? '', partAt: game?.partAt ?? this.stageAt,
      entered: game ? this.entered : this.open!.joined.size, left: game?.left ?? 0, spots: game?.spots ?? [], facts: game?.facts() ?? null,
    };
  }

  board(): GameBoard | null { return this.game?.board() ?? null; }
}

/** The priority of a line about somebody losing or being caught: players' own names matter to them, residents' don't. */
export const lineFor = (c: Character) => (c.userId ? PRIORITY.milestone : PRIORITY.filler);
