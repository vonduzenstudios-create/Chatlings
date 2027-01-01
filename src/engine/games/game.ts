import { MOST_NAMES, PRIORITY, type Appearance, type ChartName, type EventChart, type GameBoard, type ItemId, type Skill, type Slot, type Vec3 } from '../../shared';
import type { Shot } from '../arena/fighter';
import type { Ground } from '../brawl/ground';
import type { BusRide } from '../coach/buses';
import type { BusStopId } from '../coach/roads';
import type { Pose } from '../feed';
import type { Footing } from '../footing';
import type { Character } from '../sim/character';
import type { Season } from '../sim/climate';
import type { Rng } from '../sim/rng';
import type { World } from '../sim/world';

/**
 * What a game is: an event that people join with one command, and that then plays by its own rules until
 * somebody has won. Hide and seek is one. The runner in runner.ts does everything that games have in common:
 * entries, volunteers, getting people there, latecomers, the winner's moment, prizes and the way home.
 * No three.js in here. The cameras of a game are in camera/games, its scenery and effects in view/games.
 */

export type GameId = 'hide' | 'beast' | 'cheese' | 'ice' | 'chairs' | 'race' | 'paintball' | 'bulls' | 'gauntlet' | 'tomato' | 'statues' | 'pull' | 'triathlon' | 'skate' | 'cookoff';

/** `box-sneeze` is the same sneeze under a cardboard box. `statue` is frozen in some silly position. */
export type GamePose = 'count' | 'sneeze' | 'box-sneeze' | 'found' | 'net' | 'statue' | 'aim' | 'fire' | 'hands-up'
  /** In the triathlon. `crawl` is swimming fast, and `no-hands` is on a bike in the air. */
  | 'dive' | 'crawl' | 'pedal' | 'no-hands' | 'push-bike'
  /** In the cook-off: chopping, running with a dish, and showing it to the chef. */
  | 'dice' | 'serve' | 'present';

/** Someone in a game. While this exists, the game decides where they are; their life in town waits for them. */
export interface Player {
  c: Character;
  /**
   * The runner moves people while they are on their way there or back. The game moves whoever is `playing`. `dropping` is on the
   * last stretch after the start: down from the sky, or off a bus and running, which can take many seconds. Whoever is `dead`
   * lies there, comes apart and is gone, and the game has nothing more to do with them. See `die` below.
   */
  task: 'coming' | 'waiting' | 'dropping' | 'playing' | 'dead' | 'leaving' | 'returning';
  /** When they began this task. */
  since: number;
  /** Where they gather. */
  meet: Meeting;
  pose: Pose;
  /** Metres per second right now, for the way their legs move. */
  speed: number;
  visible: boolean;
  /** Reads on from their name and "is": "hiding behind the bakery". */
  doing: string;
  /** Where they are: "Town square". Left empty, it is worked out from where they stand. */
  place: string;
  /** What they have in their hand. Their own weapon is put away, so a game that needs it says so. */
  held?: ItemId | null;
  /** What the game puts on them, such as the shirt of their side. */
  dress?: Dress | null;
  /** The last thing they shot or threw, if this game has any of that. See Shot in arena/fighter.ts. */
  shot?: Shot | null;
  /** 0 to 1: how much of them is covered in tomato, water or snow. Left out, none of it. */
  stain?: number;
  /** 0 to 1: how much of them has turned to stone. Left out, nothing. */
  stone?: number;
  /** In a cook's hat and apron of this team. See TEAMS in paintball/field.ts. Anything beyond them is white. */
  crew?: number | null;
  /** In a paintball team: which one, and the team whose paint is on them once they have been hit. See TEAMS in paintball/field.ts. */
  paint?: { team: number; by: number | null } | null;
  /** Their bike in the triathlon. */
  bike?: Bike | null;
  /** Has a skateboard, under the feet or under an arm. */
  board?: boolean;
  /** 0 to 1, for a bar over their head. */
  health: number | null;
  /** Game time that they begin to come apart, once they are dead. */
  fadesAt?: number;
  /** What they stand on, while that moves with them on it. */
  footing?: Footing | null;
  /** On their way by bus, to a game out of town or back. */
  bus?: BusRide | null;
  /** False while they are somewhere off the streets, so that nobody in town steps aside for them. */
  inTown: boolean;
}

/** Somebody's bike: its place in the racks, what has been going on with it since `at`, in game time, and how many were in the heap before it. The bike itself is drawn from that. */
export interface Bike { rack: number; how: 'rack' | 'push' | 'ride' | 'down' | 'mend' | 'heap'; at: number; heap?: number }

/** Other colours for somebody's looks, whatever has to come off for them to show, and whether they are wrapped in a blanket. */
export interface Dress { look: Partial<Appearance>; off: Slot[]; blanket?: boolean }

/** A place to stand, and the path node to come from. */
export interface Meeting extends Vec3 { node: number; heading: number }

/** The way back to the streets for someone who is off them: past these points, onto the path between these two nodes. */
export interface Exit { way: Vec3[]; ends: [number, number] }

/** Something worth filming, best first. A score of about 30 is somebody busy, 60 a good story, 90 the climax. */
export interface GameSpot {
  /** The game's own word for it, so that its cameras can film each kind in its own way. */
  kind: string;
  /** One or two people. The first is the one it is about. */
  subjects: number[];
  score: number;
  /** One plain sentence with their names in it. */
  caption: string;
  /**
   * A large title, as short as possible. The main camera turns to it at once, and shows each title only once. Below a score of 90 it is dropped
   * if there has just been another one. The caption is enough then.
   */
  title?: { text: string; note: string };
  /** For something that is soon over: how long to look at it at most. */
  seconds?: number;
}

/**
 * It is about to be decided. While a game says so, the main camera shows nothing but this, nothing else can pull it away, and it stays
 * for a moment after it is over. Say it in time for a cut and a good look, which is 5 to 10 seconds before the earliest end, and not much sooner.
 * It may come to nothing: then it goes back to null, and the camera moves on.
 */
export interface Climax {
  /** Whoever can still win right now, best first: the ones close to the finish, or all who are left. Right after the finish, whoever has just won. */
  ids: number[];
  /** Seconds until it may be over, at the earliest. */
  within: number;
}

/** What the town lends to a game. */
export interface GameHost {
  readonly time: number;
  /** The time of year that this event was announced for. It stays the same until the end of the game. */
  readonly season: Season;
  random: Rng;
  readonly world: World;
  readonly ground: Ground;
  /** Has the town built its watchtower? */
  readonly watchtower?: boolean;
  skill(c: Character, s: Skill): number;
  /** Minutes of practice. */
  gain(c: Character, s: Skill, minutes: number): void;
  /** A line on the ticker and in the diaries: "found Bea in a bush". Lower priorities go first; see PRIORITY. */
  tell(priority: number, who: Character[], text: string, more?: { group?: string; plural?: string }): void;
  /**
   * Sends a player along the streets to a path node, and from there past the points in `way`, in straight lines. `hurry` multiplies their walking speed.
   * Without an `exit` they take the straight line to the streets. Without a node they go straight from the exit to the first point.
   */
  send(p: Player, node: number | null, way: Vec3[], hurry?: number, exit?: Exit): void;
  /** Moves someone on along the way that `send` gave them, round everyone they meet. True once they are there. Sets their speed, not their pose. */
  stride(p: Player, dt: number): boolean;
  /** Metres along the streets from where someone is. */
  wayTo(c: Character, node: number): number;
  /** Puts someone down somewhere, right away. */
  put(p: Player, x: number, y: number, z: number, heading?: number): void;
  /**
   * This player is dead: they stay as they are, in the pose and the place they have now, lie there for some seconds and then come
   * apart, with little lights rising from them. When the game is over they are back in front of the clinic. From here on the game leaves
   * them alone. They keep their place in the result. Call it once the body has come to rest. Whoever can't be seen just stays away until the end.
   */
  die(p: Player, lies?: number): void;
  /** Gives somebody back to the town before the game is over, from where they are standing now. */
  letGo(p: Player): void;
  /** Has one more resident come and join in, if there is one to spare. They get there on a beam of light, and `add` is called for them. */
  recruit?(): boolean;
  /** The path node that is easiest to reach from here. */
  nodeBy(x: number, z: number): number;
}

/** One round of a game, from the end of the countdown until it is over. */
export interface Game {
  /** The game's own word for what is happening: "count", "seek". The cameras and the view go by it. */
  readonly part: string;
  /** Game time that this part began. */
  readonly partAt: number;
  /** How many still have a chance to win. */
  readonly left: number;
  readonly spots: GameSpot[];
  /** Leave it out if the end has cameras of its own anyway, as parts of the opening. */
  readonly climax?: Climax | null;
  /** Set as soon as there is a winner, or it is over some other way. */
  readonly result: GameResult | null;
  /** Somebody who typed the command as the countdown reached the viewers. Only in the first EVENT_TIMING.forgives seconds. */
  add(p: Player): void;
  /** Whether somebody in town who isn't playing should wait before they walk on from one point to the next, because of what is coming. */
  blocks?(from: { x: number; z: number }, to: { x: number; z: number }): boolean;
  /** Moves the round on. Goes on being called while the winner is cheered. */
  step(dt: number): void;
  /** What the events panel shows. */
  board(): GameBoard;
  /** Anything else that the cameras or the view need. Plain JSON, and small: it is sent twice a second. */
  facts(): unknown;
}

export interface GameResult {
  /** Everybody who took part, best first. People who share a place are together. */
  places: Character[][];
  /** Reads on from the winner's name: "won hide and seek". */
  won: string;
  /** Under the name of the winner, or of the team, in the large title: "The last one hidden". */
  note: string;
  /** When everybody wins together, as against the beast: the large title, instead of one winner's name. */
  together?: string;
  /**
   * The team that won, in a game between teams, as it reads at the start of a sentence: "The Red team". Then `places[0]` is that whole
   * team, also those who are out, and they share the prizes evenly. The camera goes to the first of them. Everybody after them gets
   * the prize for taking part. `won` reads on from the name of anyone on the team: "won the paintball with the Red team".
   */
  team?: string;
  /** Everybody lost together. Then nobody gets a winner's moment, and the game's own camera part goes on until people go home. */
  lost?: boolean;
}

/** What the runner has to know about a game before it starts. */
export interface GameRules {
  id: GameId;
  /** Residents make up the numbers when fewer people than this enter. */
  fewest: number;
  /**
   * Where people wait for the start. Whoever can get there in time walks; all the others come down from the sky as it begins.
   * Asked once per person, with 0, 1, 2…
   */
  meet(i: number, host: GameHost): Meeting;
  /**
   * `meet` gives out places at a start line, the best first. With few people it goes by who entered first. With a large crowd nobody
   * behind the first rows could still win, so then the places are drawn by lot.
   */
  lots?: true;
  /** How people get back afterwards: on foot from where they are, or on a beam of light. It may depend on where each of them ended up. */
  home: 'walk' | 'beam' | ((p: Player) => 'walk' | 'beam');
  start(host: GameHost, players: Player[]): Game;
  /**
   * A game out of town: people come by bus and go home by bus, whatever `home` says. Everybody gets off at this stop and runs
   * straight to where they meet. Whoever is out of the game has to stay until the bus leaves.
   */
  bus?: BusStopId;
  /** The game ends back in town, so nobody needs the train home. */
  endsInTown?: true;
  /** What people run past between the gate of that place and a spot in it, if things are in the way. They go home the same way. */
  way?(x: number, z: number): { x: number; z: number; /** 0, the level of the lawn, unless it says otherwise. */ y?: number }[];
}

/** What the cameras, the view and the sound need to know about a game. */
export interface GameStatus<Facts = unknown> {
  id: GameId;
  /** `gathering` is before the start, and `won` from the moment somebody has won. */
  stage: 'gathering' | 'playing' | 'won';
  /** The game's own word for what is happening. Empty while people gather. */
  part: string;
  /** Game time that this part, or the gathering, began. */
  partAt: number;
  entered: number;
  left: number;
  spots: GameSpot[];
  climax: Climax | null;
  facts: Facts | null;
}

/** The priority of a line about somebody losing or being caught: players' own names matter to them, residents' don't. */
export const lineFor = (c: Character) => (c.userId ? PRIORITY.milestone : PRIORITY.filler);

// --- Graphs for the events panel ------------------------------------------

export const named = (c: Character): ChartName => ({ name: c.name, player: c.userId !== null });

/** How many are left. `still` is those people, and the last few of them are named. */
export const ringOf = (still: readonly Character[], of: number, label: string): EventChart =>
  ({ kind: 'ring', left: still.length, of, label, names: still.length <= MOST_NAMES && of > still.length ? still.map(named) : [] });

/** In a larger field only some of the people have a dot of their own. */
const MOST_DOTS = 150;
/** A race. `order` is everybody, best first, and `far` how far somebody has come, from 0 to 1. */
export function raceOf<T extends { c: Character; place: number | null }>(order: readonly T[], far: (r: T) => number): EventChart {
  const one = Math.ceil(order.length / MOST_DOTS), front = order.slice(0, MOST_NAMES);
  // Everybody keeps to their own side of the track, and goes by their id, so that nobody jumps about when the order changes.
  const dot = (r: T): [number, number] => [Math.round((r.place !== null ? 1 : Math.min(1, Math.max(0, far(r)))) * 1000) / 1000, Math.round(((r.c.id * 0.618034) % 1) * 100) / 100];
  return { kind: 'race', front: front.map((r) => named(r.c)), dots: [...front, ...order.slice(front.length).filter((r) => r.c.id % one === 0)].map(dot) };
}
