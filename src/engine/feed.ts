import { levelAt, noGear } from '../shared';
import { withFeatures } from '../models/people/looks';
import { onShip } from './sea/charts';
import { PIRATE_SHIP, STRANGERS } from './sea/fight';
import type { SeaStatus } from './sea/sea';
import type { Appearance, ArenaState, BrawlState, Gear, GoodsId, PlaceId, StreamState, TickerLine } from '../shared';
import type { Arena, ArenaPhase } from './arena/battle';
import { HEALTH, type FighterPose, type Shot, type Supply } from './arena/fighter';
import type { Spot } from './arena/report';
import type { Storm } from './arena/storm';
import { BRAWL_TIMING, type Brawl, type BrawlPose } from './brawl/brawls';
import type { GameStatus } from './games/game';
import type { IcePose } from './games/ice/ice';
import type { Dog, SneakPose } from './sneak/sneaking';
import type { Character, ShowOff } from './sim/character';
import { Schedule, type OpenEvent } from './sim/events';
import type { GamePose } from './games/game';
import { isHidden } from './sim/riders';
import { poolOf } from './sim/prizes';
import { isSeated, sleepsRough, type Moment, type Sim } from './sim/sim';
import type { Felled } from './sim/woodland';

/** What a body is doing, for whoever draws it. */
export type Pose =
  | 'stand' | 'walk' | 'fish' | 'train' | 'mine' | 'chop' | 'sell' | 'carry' | 'chat' | 'argue' | 'cheer' | 'sit' | 'show-off' | 'sleep' | 'cook' | 'eat'
  /** Walking with a trade pack on the back, and tying one up. */
  | 'haul' | 'pack'
  /** At the shipyard. */
  | 'hammer'
  /** In the arena. `float` is inside a beam of light, `floored` is on the ground but still in the battle. */
  | FighterPose
  /** In street fights. */
  | BrawlPose
  /** At the scrapyard. `box` is under a cardboard box, on the move or not. */
  | SneakPose
  /** In musical chairs. */
  | 'strut' | 'plop' | 'bumped'
  /** On thin ice, and in the water under it. */
  | IcePose
  /** In games. */
  | GamePose
  /** In the cheese roll: head over heels, and on the belly. */
  | 'tumble' | 'slide';

/** One person as the cameras and the renderer see them. */
export interface Person {
  id: number;
  name: string;
  player: boolean;
  color: string | null;
  /** Their overall level, for the badge by their name. */
  level: number;
  x: number; y: number; z: number;
  yaw: number;
  /** The ship they are on, and where on it, in the ship's own terms. Null on land and in the water. */
  aboard: number | null;
  deck: { x: number; y: number; z: number; yaw: number } | null;
  /** Metres per second right now. */
  speed: number;
  pose: Pose;
  /** Taking part in the event that is open now, and already there. */
  inEvent: boolean;
  /** False while indoors. */
  visible: boolean;
  /** 0 to 1, for anyone whose health should show in a small bar over their head. */
  health: number | null;
  /** The last thing they shot or threw in the arena. */
  shot: Shot | null;
  appearance: Appearance;
  gear: Gear;
  /** What they are holding up for everyone to see. It floats over their head. */
  show: ShowOff | null;
  /** The trade pack on their back. */
  pack: GoodsId | null;
  place: string;
  /** Reads on from their name: "is fishing off the pier". */
  doing: string;
  /** Goes up whenever anything but the position changes. */
  rev: number;
}

/** A street fight, for the cameras, the sound and the screen. */
export interface BrawlStatus extends Omit<BrawlState, 'left'> {
  /** Game times that this phase began, and that the fight has to end. Null before and after the fight itself. */
  phaseAt: number;
  endsAt: number | null;
  /** Where it is, and the direction from there to the ring's open side, where the camera stands. */
  x: number; y: number; z: number;
  front: number;
  /** Ids of the two, in the order they stand from the left. */
  ids: [number, number];
  /** How many stand round it. */
  watching: number;
}

/** What the cameras and the world view need to know about a battle. */
export interface BattleStatus {
  phase: Exclude<ArenaPhase, 'closed'>;
  /** Game time that this phase began. */
  phaseAt: number;
  entered: number;
  left: number;
  storm: Storm | null;
  supplies: Pick<Supply, 'id' | 'kind' | 'x' | 'z' | 'yaw' | 'landsAt'>[];
  spots: Spot[];
  /** Whoever the opening follows. */
  star: number | null;
  /** The island they fight on. Pass it to islandOf. */
  island: { r: number; seed: number };
}

export type TownStatus = Pick<StreamState, 'upcoming' | 'live' | 'population' | 'entrants' | 'arena' | 'board' | 'pool' | 'results'> & {
  battle: BattleStatus | null;
  game: GameStatus | null;
  brawls: BrawlStatus[];
  /** The event that is open: people are gathering, or it has started. For the cameras. */
  event: { name: string; command: string; places: PlaceId[]; /** Game time. */ startsAt: number } | null;
  /** Every ship, the one at the shipyard, and the fight at sea if there is one. */
  sea: SeaStatus;
  /** The guard dog at the scrapyard. */
  dog: Dog;
  /** How many are in bed for the night. */
  abed: number;
  /** Trees in the forest that aren't fully grown: about to fall, lying there, or growing back. */
  felled: Felled[];
  /** Best first. */
  liveLeaders: number[];
  /** When the town first opened, in game time: 0 or before. The hour, the season and the weather follow from it. */
  opened: number;
};

/**
 * Everything the stream page needs from a running town.
 * The town may live in this page (LocalFeed) or in its own program (RemoteFeed).
 */
export interface TownFeed {
  readonly time: number;
  /** Indexed by id. */
  readonly people: readonly Person[];
  /** People who don't live here, such as pirates. Their ids start at STRANGERS, and they are in the order of those. */
  readonly others: readonly Person[];
  status(): TownStatus;
  takeMoments(): Moment[];
  nextTickerLine(): TickerLine | null;
}

export class LocalFeed implements TownFeed {
  readonly people: Person[] = [];
  readonly others: Person[] = [];
  private keys: string[] = [];
  private otherKeys: string[] = [];

  constructor(private sim: Sim) { this.sync(); }

  get time() { return this.sim.time; }

  /** Copy the simulation's latest state. Call after every tick. */
  sync() {
    const { characters } = this.sim;
    this.syncOthers();
    for (let i = 0; i < characters.length; i++) {
      const c = characters[i];
      const p = (this.people[i] ??= newPerson(c));
      p.x = c.x; p.y = c.y; p.z = c.z; p.yaw = c.heading;
      const f = c.arena, m = c.game, v = f || m ? null : c.voyage;
      p.aboard = v?.aboard ? v.ship.id : null;
      p.deck = v?.aboard ? { x: v.x, y: v.y, z: v.z, yaw: v.yaw } : null;
      p.speed = f ? f.speed : m ? m.speed : v ? v.speed : c.brawl ? c.brawl.speed : c.sneak && !c.social ? c.sneak.speed : c.moving ? c.walkSpeed * c.pace * c.hurry : 0;
      // Putting words together is slow for a crowd, so only do it when something has changed.
      const g = c.gear;
      const pose = poseOf(c, this.sim);
      const inEvent = this.sim.isTakingPart(c);
      const b = c.brawl;
      const brawl = b && `${b.brawl.id}|${b.brawl.phase}|${b.task}`;
      const battle = f && `${f.stage}|${f.visible}|${f.mode}|${f.weapon}|${f.foe?.c.id}|${f.supply?.kind}|${f.clear}|${f.shot?.at}|${barOf(f.health)}|${this.sim.arena.phase}`;
      const game = m && `${m.task}|${m.visible}|${m.doing}|${m.place}|${m.held}|${m.health}|${m.shot?.at}`;
      const level = levelAt(c.xp);
      const voyage = v && `${v.aboard}|${v.visible}|${v.health}|${v.task}|${v.ship.id}|${v.ship.stage}|${this.sim.sea.fight?.phase}`;
      const key = `${level}|${voyage}|${battle}|${game}|${brawl}|${c.show?.at}|${inEvent}|${c.name}|${c.color}|${pose}|${c.inside}|${c.ride?.phase}|${c.ride?.to}|${c.asleep}|${c.abed}|${c.activity}|${c.phase}|${c.social?.other}|${c.spot?.place}|${c.spot?.sit}|${c.spot?.tree}|${c.sneak?.task}|${c.sneak?.step}|${c.sneak?.haul}|${this.sim.placeOf(c)}|${g.hat}|${g.top}|${g.legs}|${g.feet}|${g.back}|${g.held}|${c.restyled}|${c.cooking?.name}|${c.meal}|${c.pack?.goods}|${c.pack?.to}|${c.packing?.goods}`;
      if (key === this.keys[i]) continue;
      this.keys[i] = key;
      p.name = c.name; p.color = c.color; p.level = level; p.pose = pose; p.visible = f ? f.visible : m ? m.visible : v ? v.visible : !c.inside && !isHidden(c); p.inEvent = inEvent;
      p.health = f && this.sim.arena.phase === 'fight' && (f.stage === 'fighting' || f.stage === 'down') ? barOf(f.health) : m ? m.health : v ? v.health : null;
      p.shot = f?.shot ?? m?.shot ?? null;
      // Fighters hold what they found on the island. Their own things wait at home.
      p.gear = f ? { ...g, held: f.weapon } : m && m.held !== undefined ? { ...g, held: m.held } : b?.task === 'fighter' ? { ...g, held: null } : { ...g };
      p.show = c.show;
      // Whoever is called away to an event leaves their pack somewhere safe.
      p.pack = c.pack && !f && !m && !b && (v ? v.task !== 'aboard' || this.sim.sea.fight?.ship !== v.ship : this.sim.packs.carries(c)) ? c.pack.goods : null;
      p.appearance = { ...c.appearance };
      p.place = this.sim.placeOf(c);
      p.doing = `is ${this.sim.describe(c)}`;
      p.rev++;
    }
  }

  private syncOthers() {
    const { fight } = this.sim.sea, strangers = fight?.strangers ?? [];
    const own = fight && this.sim.sea.attitude(fight.ship), theirs = strangers.length ? this.sim.sea.pirateAttitude() : null;
    for (let i = 0; i < Math.max(strangers.length, this.others.length); i++) {
      const s = strangers[i], p = (this.others[i] ??= stranger(STRANGERS + i));
      const key = s ? `${fight!.id}|${s.aboard}|${s.pose}|${s.visible}|${s.health}|${s.name}|${s.gear.held}|${s.appearance.topColor}` : '';
      if (s) {
        const a = s.aboard === PIRATE_SHIP ? theirs! : own!, at = onShip(a, s);
        [p.x, p.y, p.z, p.yaw, p.speed] = [at.x, at.y, at.z, s.yaw + a.yaw, s.speed];
        p.deck = { x: s.x, y: s.y, z: s.z, yaw: s.yaw };
      }
      if (key === this.otherKeys[i]) continue;
      this.otherKeys[i] = key;
      if (s) Object.assign(p, { name: s.name, aboard: s.aboard, pose: s.pose, visible: s.visible, health: s.health, appearance: s.appearance, gear: s.gear });
      else p.visible = false;
      p.rev++;
    }
  }

  status(): TownStatus {
    const { time, schedule, characters, arena, brawls, games } = this.sim;
    const { live, open } = schedule;
    let players = 0, asleep = 0, abed = 0;
    for (const c of characters) if (c.abed && c.phase === 'doing') abed++;
    for (const c of characters) if (c.userId) { players++; if (c.asleep) asleep++; }
    const ranking = live ? Schedule.ranking(live) : [];
    return {
      upcoming: schedule.upcoming.map((e) => ({ name: e.def.name, command: e.def.command, startsIn: Math.max(0, e.start - time), joined: open && !live && open.start === e.start ? open.joined.size : null })),
      // A game is over as soon as somebody has won it, and the prizes take its place on the screen.
      live: live && games.stage !== 'won' ? {
        name: live.def.name, command: live.def.command, endsIn: live.end === Infinity ? 0 : Math.max(0, live.end - time), joined: live.joined.size,
        scores: ranking.slice(0, 10).map(([id, n]) => ({ name: characters[id].name, player: characters[id].userId !== null, score: scoreOf(live, n) })),
      } : null,
      pool: open && poolOf(open.joined.size),
      results: this.sim.results,
      entrants: arena.phase === 'entries' || games.stage === 'gathering' ? (arena.phase === 'entries' ? arena : games).entrants.map(({ id, at }) => ({ name: characters[id].name, player: characters[id].userId !== null, ago: time - at })) : [],
      arena: arenaState(arena, time),
      battle: arena.phase === 'closed' ? null : {
        phase: arena.phase, phaseAt: arena.phaseAt, entered: arena.entered, left: arena.left, storm: arena.storm, spots: arena.spots, star: arena.star,
        island: { r: arena.island.r, seed: arena.island.seed },
        supplies: arena.supplies.map(({ id, kind, x, z, yaw, landsAt }) => ({ id, kind, x, z, yaw, landsAt })),
      },
      game: games.status(),
      board: games.board(),
      brawls: brawls.active.map((b) => this.brawlStatus(b)),
      event: open && { name: open.def.name, command: open.def.command, places: open.def.places, startsAt: open.start },
      sea: this.sim.sea.status(),
      dog: { ...this.sim.scrapyard.dog },
      liveLeaders: ranking.slice(0, 5).map(([id]) => id),
      abed,
      felled: this.sim.woodland.felled,
      population: { residents: characters.length - players, players, asleep },
      opened: time - this.sim.age,
    };
  }

  private brawlStatus(b: Brawl): BrawlStatus {
    const { sim } = this;
    const { x, y, z, front } = b.site;
    const fighter = ({ role: { c }, health }: Brawl['fighters'][0], i: number) => ({
      name: c.name, player: c.userId !== null, color: c.color, level: levelAt(c.xp), health: Math.max(0, health) / 100,
      selfDefense: sim.skill(c, 'Self-defense'), toughness: sim.skill(c, 'Toughness'),
      won: c.fightsWon - (b.winner === i ? 1 : 0), lost: c.fightsLost - (b.winner === 1 - i ? 1 : 0),
    });
    const [left, right] = b.fighters;
    return {
      id: b.id, phase: b.phase === 'done' ? 'over' : b.phase, phaseAt: b.phaseAt, endsAt: b.phase === 'fight' ? b.phaseAt + BRAWL_TIMING.most : null,
      about: b.about, fighters: [fighter(left, 0), fighter(right, 1)], winner: b.winner, taken: b.taken,
      x, y, z, front, ids: [left.role.c.id, right.role.c.id], watching: sim.brawls.watching(b),
    };
  }

  /** Changes with whatever has to be on screen at once: a blow and the health it costs, a dog that barks, or the next part of a game. */
  urgentKey(): string {
    const { game } = this.sim.games;
    return `${game?.part}${game?.partAt}` + this.sim.sea.urgentKey() + this.sim.scrapyard.dog.mood + this.sim.brawls.active.map((b) => `${b.id}${b.phase}${b.fighters.map((f) => Math.round(f.health))}`).join();
  }

  takeMoments() { return this.sim.takeMoments(); }
  nextTickerLine() { return this.sim.ticker.next(this.sim.time); }
}

/** In steps, so that a scratch doesn't count as news. */
const barOf = (health: number) => Math.ceil((Math.max(0, health) / HEALTH) * 25) / 25;

const scoreOf = ({ def }: OpenEvent, n: number) => (def.kind === 'contest' ? def.score(n) : def.kind === 'game' ? '' : `${n} ${n === 1 ? 'knockout' : 'knockouts'}`);

function arenaState({ phase, left, entered, storm, knockouts, winner }: Arena, time: number): ArenaState | null {
  if (phase === 'closed' || phase === 'entries') return null;
  const closing = storm !== null && time >= storm.closesAt;
  return {
    phase, left, entered,
    storm: storm && phase === 'fight' ? { closing, seconds: Math.max(0, (closing ? storm.closedAt : storm.closesAt) - time) } : null,
    knockouts: knockouts.map(({ name, player, by }) => ({ name, player, by })),
    winner,
  };
}

function newPerson(c: Character): Person {
  return {
    id: c.id, name: c.name, player: c.userId !== null, color: c.color, level: levelAt(c.xp), x: c.x, y: c.y, z: c.z, yaw: c.heading, aboard: null, deck: null, speed: 0,
    pose: 'stand', inEvent: false, visible: false, health: null, shot: null, appearance: { ...c.appearance }, gear: { ...c.gear }, show: null, pack: null, place: '', doing: '', rev: 0,
  };
}

function stranger(id: number): Person {
  return {
    id, name: '', player: false, color: null, level: 0, x: 0, y: -50, z: 0, yaw: 0, aboard: null, deck: null, speed: 0,
    pose: 'stand', inEvent: false, visible: false, health: null, shot: null, appearance: withFeatures({ skin: '#dca679', hair: 'short', hairColor: '#2b2024', topColor: '#5b6470', legsColor: '#3c4a63' }), gear: noGear(), show: null, pack: null, place: '', doing: '', rev: 0,
  };
}

function poseOf(c: Character, { time, woodland, packs, sea }: Sim): Pose {
  if (c.arena) return c.arena.pose;
  if (c.game) return c.game.pose;
  if (c.voyage) return c.voyage.pose;
  if (c.brawl) return c.brawl.pose;
  if (c.show) return time < c.show.until ? 'show-off' : 'cheer';
  if (c.ride && !c.moving) return c.ride.phase === 'aboard' ? 'sit' : 'stand';
  // People on a bench stay seated for a chat.
  if (c.social) return c.social.kind === 'chat' && isSeated(c) ? 'sit' : c.social.kind;
  if (c.moving) return packs.carries(c) ? 'haul' : 'walk';
  if (sleepsRough(c)) return 'sleep';
  // Whoever has just brought something out may cheer. Whoever is still inside had better not.
  if (c.sneak && (time >= c.cheerUntil || c.sneak.speed || c.sneak.task !== 'waiting')) return c.sneak.pose;
  if (time < c.cheerUntil) return 'cheer';
  if (c.phase === 'going') return 'stand';
  switch (c.activity) {
    case 'fish': return 'fish';
    case 'train': return 'train';
    case 'mine': return 'mine';
    // Everybody stands back while it falls.
    case 'chop': return c.spot?.tree === undefined || woodland.stands(c.spot.tree) ? 'chop' : 'stand';
    case 'work': return c.spot?.place === 'station' ? 'carry' : 'sell';
    case 'cook': return 'cook';
    // Until there is a ship on the slip again, there is nothing to hammer on.
    case 'ship': return sea.yard.busy ? 'hammer' : 'stand';
    case 'sail': return c.spot?.place === 'depot' ? 'pack' : 'stand';
    case 'pack': return c.spot?.place === 'depot' ? 'pack' : c.pack ? 'sell' : 'stand';
    case 'eat': return c.spot?.sit ? 'sit' : 'eat';
    default: return c.spot?.sit ? 'sit' : 'stand';
  }
}
