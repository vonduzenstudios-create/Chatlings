import { COMMANDS, levelAt, MOBS, MOST_DOING, noGear } from '../shared';
import { withFeatures } from '../models/people/looks';
import { onShip } from './sea/charts';
import { PIRATE_SHIP, STRANGERS } from './sea/fight';
import type { SeaStatus } from './sea/sea';
import type { Activity, Appearance, ArenaState, BrawlState, FaithId, CommandName, FightStyle, Gear, GoodsId, ItemId, PlaceId, StreamState, TickerLine } from '../shared';
import type { Arena, ArenaPhase } from './arena/battle';
import { roundName, type Cup } from './arena/bouts';
import type { VenueId } from './arena/venues';
import type { Leg } from './arena/airship';
import { HEALTH, opening, type FighterPose, type Shot, type Supply } from './arena/fighter';
import type { Spot } from './arena/report';
import type { Circle, Storm } from './arena/storm';
import { BRAWL_TIMING, type Brawl, type BrawlPose } from './brawl/brawls';
import type { Trip } from './coach/trips';
import { carriedOf, type Carried } from './carried';
import { footingOf, type Footing } from './footing';
import { holding, outside } from './holding';
import type { FistPose } from './fight/moves';
import type { Bike, GameStatus } from './games/game';
import type { IcePose } from './games/ice/ice';
import type { TomatoPose } from './games/tomato/tomato';
import type { SkatePose } from './skate/skater';
import type { PullPose } from './games/pull/pull';
import type { CarePose, StretcherStatus } from './heal/clinic';
import { FADE, type Fade } from './heal/fallen';
import type { Dog, SneakPose } from './sneak/sneaking';
import { isTester, type Character, type ShowOff } from './sim/character';
import { MOB_TIMING, type MobBattle } from './brawl/mobBattle';
import { THROW_TAKES, type Summon } from './taming/summons';
import type { TamePose, WildAnimal } from './taming/taming';
import type { Point } from './taming/taming';
import type { Chatter } from './sim/chatter';
import { Schedule, type OpenEvent } from './sim/events';
import type { GamePose } from './games/game';
import { isHidden } from './sim/riders';
import { poolOf } from './sim/prizes';
import { isSeated, sleepsRough, type Moment, type Sim, type Watch } from './sim/sim';
import { seatOf } from './fair/fair';
import type { Seat } from './fair/rides';
import type { Stall } from './sim/stands';
import { onLaughIsland } from './wilds/land';
import { QUENCH } from './sim/smithing';
import type { ProjectStatus } from './sim/projects';
import type { Felled } from './sim/woodland';
import type { Scout } from './scout';

/** What a body is doing, for whoever draws it. */
export type Pose =
  | 'stand' | 'walk' | 'fish' | 'train' | 'mine' | 'chop' | 'sell' | 'carry' | 'chat' | 'argue' | 'cheer' | 'sit' | 'show-off' | 'sleep' | 'cook' | 'eat'
  /** Walking with a trade pack on the back, and tying one up. */
  | 'haul' | 'pack'
  /** At the shipyard. */
  | 'hammer'
  /** At a shrine, on their knees. */
  | 'pray'
  /** At the forge. `quench` is a glowing blade going into the water, at the end of every piece. */
  | 'smith' | 'quench' | 'build'
  /** In the arena. `float` is inside a beam of light, `floored` is on the ground but still in the battle. */
  | FighterPose
  /** With bare hands, here and there. */
  | FistPose
  /** In street fights. */
  | BrawlPose
  /** At the scrapyard. `box` is under a cardboard box, on the move or not. */
  | SneakPose
  /** Where magic creatures live, with a glowberry. `stalk` is on tiptoe, `offer` holds it out. */
  | TamePose
  /** On a rescue. */
  | CarePose
  /** In musical chairs. */
  | 'strut' | 'plop' | 'bumped'
  /** On thin ice, and in the water under it. */
  | IcePose
  /** In the tomato fight. */
  | TomatoPose
  /** In games. */
  | GamePose
  /** In the cheese roll: head over heels, and on the belly. */
  | 'tumble' | 'slide'
  /** On the rope in the tug of war. */
  | PullPose
  /** On a skateboard. */
  | SkatePose
  /** On the rides at Whirligig Pier: hands up, holding on tight, and on a wooden horse. */
  | 'whee' | 'grip' | 'astride';

/** One person as the cameras and the renderer see them. */
export interface Person {
  id: number;
  name: string;
  player: boolean;
  color: string | null;
  /** How much they chat, for a player who is around. See sim/chatter.ts. Null for everybody else. */
  chat: Chatter | null;
  /** Their overall level, for the badge by their name. */
  level: number;
  /** What they believe in, for the ring round that badge. */
  faith: FaithId | null;
  x: number; y: number; z: number;
  yaw: number;
  /** The ship they are on, and where on it, in the ship's own terms. Null on land and in the water. */
  aboard: number | null;
  deck: { x: number; y: number; z: number; yaw: number } | null;
  /** Their seat on a ride at Whirligig Pier, which says where they are at any time. */
  seat: Seat | null;
  /** Their place on a train, a bus or a cable car, which says the same. */
  carried: Carried | null;
  /** What they stand on or hang from, while it moves with them: a lift, a cart. */
  footing: Footing | null;
  /** Their seat at an event, for a player who isn't in chat. That is where they are drawn. To everything else they are at home, and not `visible`. */
  stall: Stall | null;
  /** Metres per second right now. */
  speed: number;
  pose: Pose;
  /** How they fight without a weapon. */
  style: FightStyle;
  /** Taking part in the event that is open now, and already there. */
  inEvent: boolean;
  /** False while indoors. */
  visible: boolean;
  /** Coming apart after they died in an event, or together again at the clinic, since a game time. See heal/fallen.ts. */
  fade: Fade | null;
  /** 0 to 1, for anyone whose health should show in a small bar over their head. */
  health: number | null;
  /** 0 to 1: how much of them is covered in tomato, water or snow. */
  stain: number;
  /** 0 to 1: how much of them is stone. */
  stone: number;
  /** Cooks for this team. See Player.crew in games/game.ts. */
  crew: number | null;
  /** The last thing they shot or threw in the arena. */
  shot: Shot | null;
  appearance: Appearance;
  /** What they wear, and in `held` only what is in their hand right now. */
  gear: Gear;
  /** Their weapon, when it hangs on them where it can be seen. See holding.ts. */
  slung: ItemId | null;
  /** In a paintball team. See Player.paint in games/game.ts. */
  paint: { team: number; by: number | null } | null;
  /** Their bike in the triathlon. See Bike in games/game.ts. */
  bike: Bike | null;
  /** Has a skateboard, under the feet or under an arm. */
  board: boolean;
  /** What they are holding up for everyone to see. It floats over their head. */
  show: ShowOff | null;
  /** Their mob, while it is out of its orb. */
  summon: Summon | null;
  /** The trade pack on their back, or the blanket round them. */
  pack: GoodsId | 'blanket' | null;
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
  /** Where it is, the command to enter, and what reads after "won the". */
  venue: VenueId;
  command: string;
  prize: string;
  phase: Exclude<ArenaPhase, 'closed'>;
  /** Game time that this phase began. */
  phaseAt: number;
  entered: number;
  left: number;
  /** Null where a battle has none. */
  storm: Storm | null;
  /** The round of duels that is on, in a cup. */
  cup: Cup | null;
  /** With what can be seen in a crate, null once it is empty, and whether somebody is getting it open. */
  supplies: (Pick<Supply, 'id' | 'kind' | 'x' | 'z' | 'yaw' | 'landsAt'> & { prize: ItemId | null; busy: boolean })[];
  spots: Spot[];
  /** Whoever the opening follows. */
  star: number | null;
  /** The part of the island that they fight on, once everybody is in. */
  field: Circle;
  /** Where the star comes down, once it has jumped. */
  mark: { x: number; z: number } | null;
}

export type TownStatus = Pick<StreamState, 'upcoming' | 'live' | 'population' | 'entrants' | 'arena' | 'board' | 'pool' | 'results'> & {
  battle: BattleStatus | null;
  /** Where the airship is on its way to, or has been since its last trip. See arena/airship.ts. */
  airship: Leg;
  game: GameStatus | null;
  /** The buses to a game out of town, from the moment that people can enter until they are back. See coach/trips.ts. */
  trip: Trip | null;
  brawls: BrawlStatus[];
  /** What the town is building, and the plaques of what it has built. Null until the town has been heard from. */
  project: ProjectStatus | null;
  /** The event that is open: people are gathering, or it has started. For the cameras. */
  event: { name: string; command: string; places: PlaceId[]; /** Game time. */ startsAt: number } | null;
  /** Every ship, the one at the shipyard, and the fight at sea if there is one. */
  sea: SeaStatus;
  /** The guard dog at the scrapyard. */
  dog: Dog;
  /** The magic creatures in wild country, and those that were won over a moment ago. */
  wilds: { /** Whether the sky rays fly to Last Laugh Island: not while there is a battle on it. */ isle: boolean; herd: readonly WildAnimal[]; won: (Point & { at: number; grade: number })[] };
  /** Stretchers out in the town, in the hands of two medics or standing beside them. */
  stretchers: StretcherStatus[];
  /** How many are in bed for the night. */
  abed: number;
  /** Trees in the forest that aren't fully grown: about to fall, lying there, or growing back. */
  felled: Felled[];
  /** Best first. */
  liveLeaders: number[];
  /** When the town first opened, in game time: 0 or before. The hour, the season and the weather follow from it. */
  opened: number;
  /** Somebody or somewhere that the main camera has to stay with, for the admin page. */
  watch: Watch | null;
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
  /** What has happened and will only be shown in a few seconds, if this feed runs behind the town. */
  readonly ahead?: Scout | null;
}

/** Centimetres are enough, and take less to send. */
const short = (n: number) => Math.round(n * 100) / 100;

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
    const out = outside(this.sim.age);
    for (let i = 0; i < characters.length; i++) {
      const c = characters[i];
      const p = (this.people[i] ??= newPerson(c));
      p.x = c.x; p.y = c.y; p.z = c.z; p.yaw = c.heading;
      const f = c.arena, m = c.game, v = f || m ? null : c.voyage;
      p.aboard = v?.aboard ? v.ship.id : null;
      p.deck = v?.aboard ? { x: v.x, y: v.y, z: v.z, yaw: v.yaw } : null;
      p.speed = f ? f.speed : m ? m.speed : v ? v.speed : c.brawl ? c.brawl.speed : c.care ? c.care.speed : c.sneak && !c.social ? c.sneak.speed : c.run && !c.social ? c.run.speed : c.taming && !c.social && !c.show ? c.taming.speed : c.fun && !c.moving && !c.social ? c.fun.speed : c.skating && !c.moving && !c.social ? c.skating.speed : c.moving ? c.walkSpeed * c.pace * c.hurry : 0;
      // Putting words together is slow for a crowd, so only do it when something has changed.
      const g = c.gear;
      const pose = poseOf(c, this.sim);
      const inEvent = this.sim.isTakingPart(c);
      const { held, slung } = holding(c, pose, this.sim, out);
      const b = c.brawl;
      const brawl = b && `${b.brawl.id}|${b.brawl.phase}|${b.task}`;
      const battle = f && `${f.stage}|${f.visible}|${f.mode}|${f.weapon}|${f.foe?.c.id}|${f.supply?.kind}|${f.clear}|${f.shot?.at}|${barOf(f.health)}|${this.sim.arena.phase}`;
      const game = m && `${m.task}|${m.visible}|${m.doing}|${m.place}|${m.held}|${m.health}|${m.stain}|${m.stone}|${m.crew}|${m.board}|${m.shot?.at}|${m.paint?.team}|${m.paint?.by}|${m.bike?.how}|${m.dress?.look.topColor}|${m.dress?.blanket}`;
      const level = levelAt(c.xp);
      const voyage = v && `${v.aboard}|${v.visible}|${v.health}|${v.task}|${v.ship.id}|${v.ship.stage}|${this.sim.sea.fight?.phase}`;
      const footing = footingOf(c), carried = carriedOf(c), place = carried && Object.values(carried).join();
      const dress = m?.dress ?? (c.stained && c.stained.until > this.sim.time ? c.stained : null);
      const stall = this.sim.stands.of(c);
      const w = c.fallen, fadesAt = f ? (f.stage === 'down' ? f.since + FADE.falls : undefined) : m?.task === 'dead' ? m.fadesAt : w?.visible ? w.at : undefined;
      const key = `${c.chat.at}|${c.faith}|${stall && `${stall.hall} ${stall.x} ${stall.z}`}|${fadesAt}|${w?.visible}|${c.style}|${place}|${footing?.on}|${footing?.n}|${dress?.look.topColor}|${level}|${voyage}|${battle}|${game}|${brawl}|${c.show?.at}|${inEvent}|${c.name}|${c.color}|${pose}|${c.inside}|${c.ride?.phase}|${c.ride?.to}|${c.asleep}|${c.abed}|${c.activity}|${c.phase}|${c.social?.other}|${c.spot?.place}|${c.spot?.sit}|${c.spot?.tree}|${c.sneak?.task}|${c.sneak?.step}|${c.sneak?.haul}|${c.taming?.task}|${c.taming?.kind}|${c.summon?.at}|${c.summon?.until}|${c.summon?.bout?.act.kind}|${c.summon?.bout?.act.at}|${c.run?.stage}|${c.run?.task}|${c.run?.held}|${c.fun && this.sim.fair.keyOf(c.fun)}|${c.skating && this.sim.skatepark.keyOf(c.skating)}${c.skating && this.sim.skatepark.isVisible(c.skating)}|${c.care?.crew.phase}|${c.care?.crew.id}|${this.sim.placeOf(c)}|${g.hat}|${g.top}|${g.legs}|${g.feet}|${g.back}|${held}|${slung}|${c.restyled}|${c.cooking?.name}|${c.work?.name}|${c.meal}|${c.pack?.goods}|${c.pack?.to}|${c.packing?.goods}`;
      if (key === this.keys[i]) continue;
      this.keys[i] = key;
      p.name = c.name; p.color = c.color; p.chat = c.userId && !c.asleep ? c.chat : null; p.level = level; p.faith = c.faith; p.style = c.style; p.pose = pose; p.visible = stall ? false : f ? f.visible : m ? m.visible : v ? v.visible : w ? w.visible : !c.inside && !isHidden(c) && (!c.skating || this.sim.skatepark.isVisible(c.skating)); p.inEvent = inEvent;
      p.health = f && this.sim.arena.phase === 'fight' && (f.stage === 'fighting' || f.stage === 'down') ? barOf(f.health) : m ? m.health : v ? v.health : null;
      p.fade = fadesAt === undefined ? null : { at: fadesAt, back: !!w };
      p.stain = m?.stain ?? 0;
      p.stone = m?.stone ?? 0;
      p.crew = m?.crew ?? null;
      p.shot = f?.shot ?? m?.shot ?? null;
      p.paint = m?.paint ?? null;
      p.bike = m?.bike ?? null;
      p.board = m ? m.board ?? false : !!c.skating && 'wait drop skate leaving'.includes(c.skating.stage);
      p.gear = { ...g, held };
      p.slung = slung;
      p.show = c.show;
      p.seat = seatOf(c);
      p.carried = carried;
      p.footing = footing;
      p.stall = stall;
      // Whoever is called away to an event leaves their pack somewhere safe.
      p.pack = c.pack && !f && !m && !b && (v ? v.task !== 'aboard' || this.sim.sea.fight?.ship !== v.ship : !c.care && this.sim.packs.carries(c)) ? c.pack.goods : dress?.blanket ? 'blanket' : null;
      p.appearance = { ...c.appearance, ...dress?.look };
      for (const slot of dress?.off ?? []) p.gear[slot] = null;
      p.summon = c.summon;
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
    let players = 0, residents = 0, asleep = 0, abed = 0;
    for (const c of characters) if (c.abed && c.phase === 'doing') abed++;
    for (const c of characters) if (c.userId && !(c.asleep && isTester(c))) { players++; if (c.asleep) asleep++; } else if (!c.userId) residents++;
    const ranking = live ? Schedule.ranking(live) : [];
    return {
      upcoming: schedule.upcoming.map((e) => ({ name: e.def.name, command: e.def.command, startsIn: Math.max(0, e.start - time), joined: open && !live && open.start === e.start ? open.joined.size : null })),
      // A game is over as soon as somebody has won it, and the prizes take its place on the screen.
      live: live && games.stage !== 'won' ? {
        name: live.def.name, command: live.def.command, endsIn: live.end === Infinity ? 0 : Math.max(0, live.end - time), joined: live.joined.size,
        scores: ranking.slice(0, 10).map(([id, n]) => ({ name: characters[id].name, player: characters[id].userId !== null, score: scoreOf(live, n), share: ranking[0][1] > 0 ? n / ranking[0][1] : 0 })),
      } : null,
      pool: open && poolOf(open.joined.size),
      results: this.sim.results,
      entrants: arena.phase === 'entries' || games.stage === 'gathering' ? (arena.phase === 'entries' ? arena : games).entrants.map(({ id, at }) => ({ name: characters[id].name, player: characters[id].userId !== null, ago: time - at })) : [],
      arena: arenaState(arena, time),
      battle: arena.phase === 'closed' ? null : {
        venue: arena.def.venue, command: arena.def.command, prize: arena.def.prize, phase: arena.phase, phaseAt: arena.phaseAt, entered: arena.entered, left: arena.left, storm: arena.storm, cup: arena.cup, spots: arena.spots, star: arena.star,
        field: arena.field, mark: arena.mark,
        supplies: arena.supplies.map(({ id, kind, x, z, yaw, landsAt, weapons, opener }) => ({ id, kind, x, z, yaw, landsAt, prize: kind === 'crate' ? weapons[0]?.item ?? null : null, busy: !!opener && !!opening(opener) })),
      },
      airship: arena.ship,
      game: games.status(),
      trip: games.buses.trip && { ...games.buses.trip },
      board: games.board(),
      brawls: brawls.active.map((b) => this.brawlStatus(b)),
      event: open && { name: open.def.name, command: open.def.command, places: open.def.places, startsAt: open.start },
      sea: this.sim.sea.status(),
      project: this.sim.projects.status(),
      dog: { ...this.sim.scrapyard.dog },
      wilds: { isle: !this.sim.battleOnIsland, herd: this.sim.wilds.herd.filter((b) => !this.sim.battleOnIsland || !onLaughIsland(b.to.x, b.to.z)).map(({ id, kind, look, from, to, at, speed, clip, face }) => ({ id, kind, look, from: { x: short(from.x), z: short(from.z) }, to: { x: short(to.x), z: short(to.z) }, at: short(at), speed: short(speed), clip, face: face === null ? null : short(face) })), won: this.sim.wilds.won },
      stretchers: this.sim.clinic.stretchers,
      liveLeaders: ranking.slice(0, 5).map(([id]) => id),
      abed,
      felled: this.sim.woodland.felled,
      population: { residents, players, asleep, doing: doingOf(characters) },
      watch: this.sim.watch,
      opened: time - this.sim.age,
    };
  }

  private brawlStatus(b: Brawl): BrawlStatus {
    const { sim } = this;
    const { x, y, z, front } = b.site;
    const fighter = ({ role: { c }, health }: Brawl['fighters'][0], i: number) => ({
      name: c.name, player: c.userId !== null, level: levelAt(c.xp), faith: c.faith, health: Math.max(0, health) / 100,
      selfDefense: sim.skill(c, 'Self-defense'), toughness: sim.skill(c, 'Toughness'),
      style: c.style, won: c.fightsWon - (b.winner === i ? 1 : 0), lost: c.fightsLost - (b.winner === 1 - i ? 1 : 0),
    });
    const [left, right] = b.fighters;
    return {
      id: b.id, phase: b.phase === 'done' ? 'over' : b.phase, phaseAt: b.phaseAt, endsAt: b.phase === 'fight' ? b.phaseAt + (b.mobs ? MOB_TIMING : BRAWL_TIMING).most : null,
      about: b.about, fighters: [fighter(left, 0), fighter(right, 1)], winner: b.winner, taken: b.taken,
      mobs: b.mobs && this.mobBattle(b, b.mobs),
      x, y, z, front, ids: [left.role.c.id, right.role.c.id], watching: sim.brawls.watching(b),
    };
  }

  private mobBattle(b: Brawl, { sides, move }: MobBattle): BrawlStatus['mobs'] {
    const [left, right] = sides.map(({ c, team, now }, i) => {
      const { name, kind } = team[now].mob;
      return { name, kind: MOBS[kind].name, grade: MOBS[kind].grade, team: team.map((m) => m.health), now, taming: this.sim.skill(c, 'Taming'), won: c.mobWins - (b.winner === i ? 1 : 0) };
    });
    return { teams: [left, right], move: move && { id: move.at, side: move.side, name: move.name, missed: move.done && !move.hits } };
  }

  /** Changes with whatever has to be on screen at once: a blow and the health it costs, a dog that barks, or the next part of a game. */
  urgentKey(): string {
    const { game } = this.sim.games;
    return `${game?.part}${game?.partAt}${!!game?.climax}${game?.result ? 'over' : ''}` + this.sim.sea.urgentKey() + this.sim.scrapyard.dog.mood + this.sim.wilds.stir + this.sim.clinic.stretchers.map((s) => `${s.id}${s.at?.x}${s.liftsAt}`).join() + this.sim.brawls.active.map((b) => `${b.id}${b.phase}${b.fighters.map((f) => Math.round(f.health))}${b.mobs?.move?.at}${b.mobs?.move?.done}${b.mobs?.sides.map((s) => s.now)}`).join();
  }

  takeMoments() { return this.sim.takeMoments(); }
  nextTickerLine() { return this.sim.nextNews(); }
}

/** In steps, so that a scratch doesn't count as news. */
const barOf = (health: number) => Math.ceil((Math.max(0, health) / HEALTH) * 25) / 25;

/** The command behind each activity. Going home is left out: at night nearly everybody does, without being told. */
const COMMAND_FOR = new Map((Object.entries(COMMANDS) as [CommandName, (typeof COMMANDS)[CommandName]][])
  .filter(([name, c]) => c.activity && name !== 'home').map(([name, c]) => [c.activity as Activity, name]));

/** What the players who are awake are up to, most popular first. */
export function doingOf(characters: readonly Pick<Character, 'userId' | 'asleep' | 'activity'>[]): StreamState['population']['doing'] {
  const people = new Map<CommandName, number>();
  for (const c of characters) {
    const command = c.userId !== null && !c.asleep && COMMAND_FOR.get(c.activity);
    if (command) people.set(command, (people.get(command) ?? 0) + 1);
  }
  return [...people].sort(([a, n], [b, m]) => m - n || a.localeCompare(b)).slice(0, MOST_DOING).map(([command, n]) => ({ command, people: n }));
}

const scoreOf = ({ def }: OpenEvent, n: number) => (def.kind === 'contest' ? def.score(n) : def.kind === 'game' ? '' : `${n} ${n === 1 ? 'knockout' : 'knockouts'}`);

function arenaState({ def, cup, phase, left, entered, last, storm, knockouts, winner }: Arena, time: number): ArenaState | null {
  if (phase === 'closed' || phase === 'entries') return null;
  const closing = storm !== null && time >= storm.closesAt;
  return {
    name: def.name, phase, left, entered, last,
    round: cup && { name: roundName(cup), fighting: cup.part === 'fight', seconds: Math.max(0, cup.endsAt - time) },
    storm: storm && phase === 'fight' ? { closing, seconds: Math.max(0, (closing ? storm.closedAt : storm.closesAt) - time) } : null,
    knockouts: knockouts.map(({ name, player, by }) => ({ name, player, by })),
    winner,
  };
}

function newPerson(c: Character): Person {
  return {
    id: c.id, name: c.name, player: c.userId !== null, color: c.color, chat: null, level: levelAt(c.xp), faith: c.faith, x: c.x, y: c.y, z: c.z, yaw: c.heading, aboard: null, deck: null, seat: null, carried: null, footing: null, stall: null, speed: 0,
    pose: 'stand', style: 'box', inEvent: false, visible: false, fade: null, health: null, stain: 0, stone: 0, crew: null, shot: null, paint: null, bike: null, board: false, appearance: { ...c.appearance }, gear: { ...c.gear, held: null }, slung: null, show: null, summon: null, pack: null, place: '', doing: '', rev: 0,
  };
}

/** Metres per second. Anybody faster than this is running. */
const RUNS = 3;

function stranger(id: number): Person {
  return {
    id, name: '', player: false, color: null, chat: null, level: 0, faith: null, x: 0, y: -50, z: 0, yaw: 0, aboard: null, deck: null, seat: null, carried: null, footing: null, stall: null, speed: 0,
    pose: 'stand', style: 'box', inEvent: false, visible: false, fade: null, health: null, stain: 0, stone: 0, crew: null, shot: null, paint: null, bike: null, board: false, appearance: withFeatures({ skin: '#dca679', head: 'quiff', hairColor: '#2b2024', topColor: '#5b6470', legsColor: '#3c4a63' }), gear: noGear(), slung: null, show: null, summon: null, pack: null, place: '', doing: '', rev: 0,
  };
}

function poseOf(c: Character, { time, woodland, packs, sea, fair, skatepark }: Sim): Pose {
  if (c.arena) return c.arena.pose;
  if (c.game) return c.game.pose;
  if (c.fallen) return 'stand';
  if (c.voyage) return c.voyage.pose;
  if (c.brawl) return c.brawl.pose;
  if (c.care) return c.care.pose;
  if (c.show) return time < c.show.until ? 'show-off' : 'cheer';
  if (c.ride && !c.moving) return c.ride.phase === 'aboard' ? 'sit' : 'stand';
  // People on a bench stay seated for a chat.
  if (c.social) return c.social.kind === 'chat' && isSeated(c) ? 'sit' : c.social.kind;
  // Good runners do it everywhere, unless they have to wait behind somebody.
  if (c.moving) return packs.carries(c) ? 'haul' : c.walkSpeed * c.hurry >= RUNS && c.pace > 0.75 ? 'run' : 'walk';
  if (sleepsRough(c)) return 'sleep';
  // Whoever has just brought something out may cheer. Whoever is still inside had better not.
  if (c.sneak && (time >= c.cheerUntil || c.sneak.speed || c.sneak.task !== 'waiting')) return c.sneak.pose;
  if (c.taming && (time >= c.cheerUntil || c.taming.task !== 'waiting')) return c.taming.pose;
  if (c.run && (time >= c.cheerUntil || c.run.stage !== 'rest')) return c.run.pose;
  if (c.fun && (time >= c.cheerUntil || c.fun.stage !== 'line')) return fair.poseOf(c.fun);
  if (c.skating && (time >= c.cheerUntil || c.skating.stage !== 'wait')) return skatepark.poseOf(c.skating);
  if (time < c.cheerUntil) return 'cheer';
  if (c.summon && !c.summon.caught && c.summon.until > time + 1 && time < c.summon.at + THROW_TAKES) return 'throw';
  if (c.phase === 'going') return 'stand';
  switch (c.activity) {
    case 'fish': return 'fish';
    case 'train': return 'train';
    case 'mine': return 'mine';
    case 'build': return 'build';
    // Everybody stands back while it falls.
    case 'chop': return c.spot?.tree === undefined || woodland.stands(c.spot.tree) ? 'chop' : 'stand';
    case 'work': return c.spot?.chore?.pose ?? (c.spot?.place === 'station' ? 'carry' : 'sell');
    case 'cook': return 'cook';
    case 'pray': return 'pray';
    // Until there is a ship on the slip again, there is nothing to hammer on.
    case 'ship': return sea.yard.busy ? 'hammer' : 'stand';
    case 'sail': return c.spot?.place === 'depot' ? 'pack' : 'stand';
    case 'pack': return c.spot?.place === 'depot' ? 'pack' : c.pack ? 'sell' : 'stand';
    case 'heal': return c.spot?.bench ? 'cook' : 'tend';
    // Whoever has no anvil waits for one. The last thing they do to every piece is to drop it into the water.
    case 'smith': return c.spot && Math.hypot(c.x - c.spot.x, c.z - c.spot.z) > 0.3 ? 'stand' : c.work && c.nextResult - time < QUENCH ? 'quench' : 'smith';
    case 'eat': return c.spot?.sit ? 'sit' : 'eat';
    default: return c.spot?.sit ? 'sit' : 'stand';
  }
}
